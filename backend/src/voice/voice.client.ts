import { Logger } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { detectLanguage, type VoiceLanguage } from './language';

/**
 * Cloned-voice speech: Maya 2 Native on Modal (see avatar/voice_app.py).
 *
 * gemini-live-1 can only answer in audio, so it keeps doing the listening and
 * the thinking, and its reply TEXT (the output transcription) is spoken again
 * here in Dhruv's cloned voice. Gemini's own audio is thrown away.
 *
 * gemini-live-1 writes its reply at SPEAKING pace: measured, one second of
 * text per second, a few words at a time. Whatever waits for text waits in
 * real time. Waiting for whole sentences therefore put Maya one full sentence
 * behind, made the first word wait for the whole first sentence, and left a
 * pause whenever the next sentence was longer than the one being spoken (2-3s
 * after a short "Thanks!"). So text is cut into short phrases instead: at a
 * sentence end, at a clause break, or every few words, and each phrase is
 * spoken as soon as it is complete.
 *
 * When Maya still runs dry, short silences are sent in its place (see
 * FILL_*). The browser hears the same pause either way, but Ditto keeps
 * getting audio, which it needs to finish the frames of the last syllable;
 * without it the mouth froze at the end of every phrase before a pause.
 *
 * Off unless VOICE_ENDPOINT is set. If the service cannot be warmed, the
 * gateway falls back to Gemini's preset voice rather than going silent.
 */

/** Cold start with a GPU snapshot is seconds; a full load is ~90s. */
const WARM_TIMEOUT_MS = 150_000;

/**
 * Phrase length. A clause break (comma, semicolon, colon, dash) is cut at
 * once it ends a phrase of at least MIN_CLAUSE_WORDS; with no break, a phrase
 * is cut once it reaches MAX_PHRASE_WORDS (two to three seconds of speech). Shorter phrases
 * are spoken with flatter, choppier prosody; longer ones are waited for in
 * real time.
 */
const MIN_CLAUSE_WORDS = 4;
const MAX_PHRASE_WORDS = 8;
const CLAUSE_END = /[,;:–—]\s+/g;

/**
 * Silence fill. When less than FILL_MARGIN_MS of sent audio is left to play
 * and nothing new has arrived, FILL_CHUNK_MS of silence is sent. Small, so the
 * next phrase is delayed by at most that much once it does arrive.
 */
const FILL_MARGIN_MS = 250;
const FILL_CHUNK_MS = 100;
const SILENCE = Buffer.alloc((24_000 * 2 * FILL_CHUNK_MS) / 1000);

/**
 * Sentence end: . ! ? or the Devanagari full stop । (with an optional closing
 * quote or bracket), then space.
 */
const SENTENCE_END = /[.!?…।॥]+["')\]]?\s+/g;

/**
 * Speaking pace, as a multiple of Maya's natural speed (1 = unchanged). The
 * service speeds up the audio without changing the pitch. Unset leaves the
 * service's default.
 */
const VOICE_SPEED = process.env.VOICE_SPEED
  ? Number(process.env.VOICE_SPEED)
  : undefined;

export interface VoiceEvents {
  /** First audio of a reply. */
  start: [];
  /** PCM16 LE mono @24kHz. */
  audio: [Buffer];
  /** Everything for the reply has been spoken (after end()). */
  done: [];
}

export class VoiceClient extends EventEmitter<VoiceEvents> {
  private readonly logger = new Logger(VoiceClient.name);
  private readonly endpoint?: string;
  private readonly token?: string;

  /** Reply text not yet cut into a sentence. */
  private text = '';
  private readonly queue: { text: string; language: VoiceLanguage }[] = [];
  /** Language of the reply being spoken, and its text so far. */
  private language: VoiceLanguage | null = null;
  private replyText = '';
  private ended = false;
  private running = false;
  private started = false;
  /** Bumped by reset(), so output from an abandoned reply is dropped. */
  private generation = 0;
  private controller?: AbortController;
  /** Wall-clock time at which the audio sent so far will have played out. */
  private playedOutAt = 0;
  private filler?: NodeJS.Timeout;

  constructor() {
    super();
    this.endpoint = process.env.VOICE_ENDPOINT;
    // Same shared secret as the Ditto service (Modal secret "avatar-auth").
    this.token = process.env.VOICE_TOKEN ?? process.env.AVATAR_TOKEN;
  }

  get enabled(): boolean {
    return Boolean(this.endpoint && this.token);
  }

  /** Spin up the GPU container. Resolves false rather than throwing. */
  async warm(): Promise<boolean> {
    if (!this.enabled) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WARM_TIMEOUT_MS);
    const started = Date.now();
    try {
      const response = await fetch(`${this.endpoint}/warm`, {
        method: 'POST',
        headers: { 'x-avatar-token': this.token! },
        signal: controller.signal,
      });
      const elapsed = Date.now() - started;
      if (!response.ok) {
        this.logger.error(
          `Voice warm failed: HTTP ${response.status} after ${elapsed}ms, using Gemini's voice`,
        );
        return false;
      }
      this.logger.log(`Voice container ready in ${elapsed}ms`);
      return true;
    } catch {
      this.logger.warn(
        `Voice did not warm within ${WARM_TIMEOUT_MS}ms, using Gemini's voice`,
      );
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Add a fragment of reply text. */
  push(fragment: string): void {
    this.ended = false;
    this.text += fragment;
    this.cut(false);
  }

  /** The reply text is complete: speak whatever is left, then emit 'done'. */
  end(): void {
    this.ended = true;
    this.cut(true);
  }

  /** Drop the current reply: abort the sentence being spoken and the queue. */
  reset(): void {
    this.generation++;
    this.controller?.abort();
    this.controller = undefined;
    this.text = '';
    this.queue.length = 0;
    this.ended = false;
    this.started = false;
    this.language = null;
    this.replyText = '';
    this.stopFiller();
  }

  private cut(final: boolean): void {
    let rest = this.text;
    let match: RegExpExecArray | null;
    let last = 0;
    SENTENCE_END.lastIndex = 0;
    while ((match = SENTENCE_END.exec(rest))) {
      this.enqueue(rest.slice(last, match.index + match[0].length));
      last = match.index + match[0].length;
    }
    rest = rest.slice(last);

    if (!final) {
      // Last clause break that closes a long enough phrase.
      let clauseCut = -1;
      CLAUSE_END.lastIndex = 0;
      while ((match = CLAUSE_END.exec(rest))) {
        const before = rest.slice(0, match.index);
        if (wordCount(before) >= MIN_CLAUSE_WORDS) {
          clauseCut = match.index + match[0].length;
        }
      }
      if (clauseCut > 0) {
        this.enqueue(rest.slice(0, clauseCut));
        rest = rest.slice(clauseCut);
      }
      if (wordCount(rest) >= MAX_PHRASE_WORDS) {
        this.enqueue(rest);
        rest = '';
      }
    }

    if (final) {
      this.enqueue(rest);
      rest = '';
    }
    this.text = rest;
    void this.run();
  }

  private enqueue(sentence: string): void {
    const clean = sentence.replace(/\s+/g, ' ').trim();
    if (!/[\p{L}\p{N}]/u.test(clean)) return;
    this.replyText += ` ${clean}`;
    this.language = detectLanguage(clean, this.language, this.replyText);
    this.queue.push({ text: clean, language: this.language });
  }

  /** Speak queued sentences one at a time, in order. */
  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const generation = this.generation;
    try {
      while (this.queue.length > 0 && generation === this.generation) {
        const next = this.queue.shift()!;
        await this.speak(next.text, next.language, generation);
      }
      if (
        generation === this.generation &&
        this.ended &&
        this.queue.length === 0
      ) {
        this.ended = false;
        this.started = false;
        this.language = null;
        this.replyText = '';
        this.stopFiller();
        this.emit('done');
      }
    } finally {
      this.running = false;
    }
    // Work that arrived while this loop was busy or after a reset() cut it
    // short: calls to run() made meanwhile returned early.
    if (this.queue.length > 0 || this.ended) void this.run();
  }

  private async speak(
    sentence: string,
    language: VoiceLanguage,
    generation: number,
  ): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    const sent = Date.now();
    let first = true;
    /** Odd trailing byte, so every emitted chunk is whole samples. */
    let carry: Buffer | null = null;

    try {
      const response = await fetch(`${this.endpoint}/speak`, {
        method: 'POST',
        headers: {
          'x-avatar-token': this.token!,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          text: sentence,
          language,
          ...(VOICE_SPEED ? { speed: VOICE_SPEED } : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        this.logger.error(`Voice /speak failed: HTTP ${response.status}`);
        return;
      }

      for await (const part of response.body) {
        if (generation !== this.generation) return;
        let chunk = Buffer.from(part as Uint8Array);
        if (carry) {
          chunk = Buffer.concat([carry, chunk]);
          carry = null;
        }
        if (chunk.length % 2) {
          carry = chunk.subarray(chunk.length - 1);
          chunk = chunk.subarray(0, chunk.length - 1);
        }
        if (chunk.length === 0) continue;

        if (first) {
          first = false;
          this.logger.log(
            `Voice first audio in ${Date.now() - sent}ms [${language}]: "${sentence.slice(0, 40)}"`,
          );
        }
        this.sendAudio(chunk);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.logger.error(`Voice stream error: ${(error as Error).message}`);
      }
    } finally {
      if (this.controller === controller) this.controller = undefined;
    }
  }

  /** Forward audio, starting the reply on its first chunk. */
  private sendAudio(chunk: Buffer): void {
    const now = Date.now();
    if (!this.started) {
      this.started = true;
      this.playedOutAt = now;
      this.emit('start');
      this.filler = setInterval(() => this.fill(), 50);
    }
    this.playedOutAt = Math.max(this.playedOutAt, now) + chunk.length / 48;
    this.emit('audio', chunk);
  }

  /** Send a short silence when the audio sent so far is about to run out. */
  private fill(): void {
    if (!this.started) return;
    if (Date.now() < this.playedOutAt - FILL_MARGIN_MS) return;
    this.sendAudio(SILENCE);
  }

  private stopFiller(): void {
    clearInterval(this.filler);
    this.filler = undefined;
  }
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
