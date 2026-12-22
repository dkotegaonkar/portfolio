import { EventEmitter } from 'node:events';
import {
  EndSensitivity,
  FunctionDeclaration,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  type LiveConnectConfig,
  type LiveServerMessage,
  type Session,
} from '@google/genai';

/** BCP-47 code for the agent's speech; en-IN gives it an Indian English accent. */
const LANGUAGE_CODE = process.env.GEMINI_LANGUAGE_CODE ?? 'en-IN';

/**
 * Wrapper around a Gemini Live bidirectional session.
 *
 * Ported from the mple-nestjs gateway's session wrapper, with the changes
 * required by `gemini-3.1-flash-live-preview`:
 *
 *  1. Authenticates with an AI Studio API key rather than Vertex project/location.
 *  2. Mid-conversation text goes through `sendRealtimeInput({ text })`.
 *     `sendClientContent` is now only valid for seeding initial context.
 *  3. `thinkingLevel` replaces the removed `thinkingBudget`, and is pinned to
 *     'minimal' — anything higher delays first audio, which is fatal for voice.
 *  4. No `languageCode` in speechConfig: native-audio models choose the language
 *     themselves and reject being told.
 *  5. Every part of every server event is processed — a single event can now
 *     carry audio and transcript together, so `parts[0]` would silently drop audio.
 *
 * Removed as products of the original codebase rather than the protocol:
 * ambience mixing, candidate blocking, S3 capture and usage billing.
 */

/** Live API contract: PCM16 mono in at 16kHz, out at 24kHz. */
export const INPUT_SAMPLE_RATE = 16_000;
export const OUTPUT_SAMPLE_RATE = 24_000;

/** PCM16 at 24kHz is 48 bytes per millisecond of audio. */
const BYTES_PER_MS_OUTPUT = (OUTPUT_SAMPLE_RATE * 2) / 1000;

export type GeminiSessionOptions = {
  apiKey: string;
  model: string;
  systemInstruction: string;
  /** Prebuilt voice name. Native-audio models accept any TTS voice. */
  voice: string;
  tools?: FunctionDeclaration[];
  /** Resume a prior session after a `goAway`. */
  resumptionHandle?: string;
  /** Silence before the model treats a turn as finished. */
  silenceDurationMs?: number;
  prefixPaddingMs?: number;
};

export interface GeminiSessionEvents {
  open: [];
  setupComplete: [];
  /** PCM16 24kHz chunk of model speech. */
  audio: [Buffer];
  aiStartSpeaking: [];
  aiStopSpeaking: [];
  /** Model generation was cut off by the user talking over it. */
  interrupted: [];
  userTranscript: [string];
  aiTranscript: [string];
  /**
   * Reply text as it streams, a fragment at a time. Feeds the cloned-voice
   * TTS, which speaks this text in place of the model's own audio.
   */
  aiTextDelta: [string];
  turnComplete: [];
  toolCall: [{ id?: string; name?: string; args?: Record<string, unknown> }[]];
  /** New handle to reconnect with; store and pass as `resumptionHandle`. */
  resumptionToken: [string];
  /** Server is about to close the session. Reconnect using the last token. */
  goAway: [number];
  error: [Error];
  /**
   * The connection closed, with the server's code and reason. A refusal to
   * start (for example code 1011 "You exceeded your current quota") arrives
   * here, before setupComplete, and nowhere else.
   */
  close: [code: number, reason: string];
}

export class GeminiSession extends EventEmitter<GeminiSessionEvents> {
  private readonly ai: GoogleGenAI;
  private readonly options: GeminiSessionOptions;
  private session: Session | null = null;

  private closed = false;
  private setupComplete = false;
  /** Bumped per connect(), so a retried attempt ignores the one it replaced. */
  private attempt = 0;

  /**
   * Sends issued before `live.connect()` resolves.
   *
   * The SDK invokes `onmessage` — and therefore emits `setupComplete` — while
   * the connect promise is still pending, so a listener that immediately sends
   * would hit a null session and be dropped on the floor. Queue instead, and
   * flush the moment the handle exists.
   */
  private pendingSends: ((session: Session) => void)[] = [];

  /**
   * Wall-clock time at which queued model audio will have finished playing.
   * Tracking this lets us answer "is the agent still speaking?" without waiting
   * for the client to report playback progress.
   */
  private playbackEndsAt = 0;
  private speaking = false;

  /**
   * Set when the user interrupts. Audio already in flight from the cancelled
   * turn keeps arriving for a moment; it must be discarded rather than played.
   */
  private discardingAudio = false;

  private aiTranscriptBuffer = '';
  private userTranscriptBuffer = '';

  constructor(options: GeminiSessionOptions) {
    super();
    this.options = options;
    this.ai = new GoogleGenAI({ apiKey: options.apiKey });
  }

  /**
   * Open the Live connection. Safe to call again after a 'close', to retry:
   * listeners stay attached.
   */
  async connect(): Promise<void> {
    const attempt = ++this.attempt;
    this.closed = false;
    const session = await this.ai.live.connect({
      model: this.options.model,
      config: this.buildConfig(),
      callbacks: {
        onopen: () => this.emit('open'),
        onmessage: (message: LiveServerMessage) => {
          if (attempt === this.attempt) this.onMessage(message);
        },
        onerror: (event: ErrorEvent) => {
          if (attempt !== this.attempt) return;
          this.emit('error', new Error(event.message ?? 'Live API error'));
        },
        onclose: (event: CloseEvent) => {
          if (attempt !== this.attempt) return;
          this.closed = true;
          this.setupComplete = false;
          this.session = null;
          this.emit('close', event.code, event.reason ?? '');
        },
      },
    });
    // Refused during the handshake (onclose has already reported it), closed
    // locally while connecting, or replaced by a retry: drop this connection.
    if (this.closed || attempt !== this.attempt) {
      session.close();
      return;
    }
    this.session = session;

    const queued = this.pendingSends;
    this.pendingSends = [];
    for (const send of queued) send(this.session);
  }

  /**
   * Run `fn` against the live session, deferring it if connect() is still in
   * flight. Never silently drops — that was the failure mode this replaces.
   */
  private withSession(fn: (session: Session) => void): void {
    if (this.closed) return;
    if (this.session) fn(this.session);
    else this.pendingSends.push(fn);
  }

  private buildConfig(): LiveConnectConfig {
    return {
      responseModalities: [Modality.AUDIO],
      systemInstruction: {
        parts: [{ text: this.options.systemInstruction }],
      },

      // Voice agents must not think before speaking. This replaces the removed
      // thinkingBudget knob.
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },

      // Only one response modality is allowed per session, so transcripts have
      // to come from these rather than by also requesting TEXT.
      inputAudioTranscription: {},
      outputAudioTranscription: {},

      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: this.options.voice },
        },
        // The accent comes from here, not from the prompt. Measured on
        // gemini-live-1 with voice Orus: a strong "speak with an Indian accent"
        // instruction alone was still rated General American (1/10), while
        // en-IN was rated unmistakably Indian English (9/10). Set
        // GEMINI_LANGUAGE_CODE to an empty string to let the model choose.
        ...(LANGUAGE_CODE ? { languageCode: LANGUAGE_CODE } : {}),
      },

      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
          endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
          prefixPaddingMs: this.options.prefixPaddingMs ?? 20,
          // How long the visitor must be quiet before their turn ends. Every
          // millisecond here is heard as lag before the answer.
          silenceDurationMs:
            this.options.silenceDurationMs ??
            Number(process.env.VAD_SILENCE_MS ?? 350),
        },
      },

      // A connection lives ~10 minutes. Resumption lets us reconnect across
      // that boundary without losing the conversation.
      sessionResumption: this.options.resumptionHandle
        ? { handle: this.options.resumptionHandle }
        : {},

      // Keeps long conversations inside the context window instead of erroring.
      contextWindowCompression: { slidingWindow: {} },

      ...(this.options.tools?.length
        ? { tools: [{ functionDeclarations: this.options.tools }] }
        : {}),
    };
  }

  private onMessage(message: LiveServerMessage): void {
    try {
      if (message.setupComplete) {
        this.setupComplete = true;
        this.emit('setupComplete');
      }

      if (message.sessionResumptionUpdate?.resumable) {
        const handle = message.sessionResumptionUpdate.newHandle;
        if (handle) this.emit('resumptionToken', handle);
      }

      if (message.goAway) {
        this.emit('goAway', this.parseSeconds(message.goAway.timeLeft));
      }

      if (message.toolCall?.functionCalls?.length) {
        this.emit(
          'toolCall',
          message.toolCall.functionCalls.map((call) => ({
            id: call.id,
            name: call.name,
            args: call.args,
          })),
        );
      }

      if (message.serverContent) this.onServerContent(message.serverContent);
    } catch (error) {
      this.emit('error', error as Error);
    }
  }

  private onServerContent(
    content: NonNullable<LiveServerMessage['serverContent']>,
  ): void {
    // Barge-in. Everything still queued from the cancelled turn is dead.
    if (content.interrupted) {
      this.discardingAudio = true;
      this.playbackEndsAt = 0;
      this.speaking = false;
      this.flushAiTranscript();
      this.emit('interrupted');
      return;
    }

    if (content.inputTranscription?.text) {
      this.userTranscriptBuffer += content.inputTranscription.text;
    }

    if (content.outputTranscription?.text) {
      this.aiTranscriptBuffer += content.outputTranscription.text;
      if (!this.discardingAudio) {
        // The cloned voice speaks from this text, so the visitor's turn has
        // to be closed here too: with Gemini's audio unused, this may be the
        // first sign that the agent has started its reply.
        this.flushUserTranscript();
        this.emit('aiTextDelta', content.outputTranscription.text);
      }
    }

    // A single event can carry several parts — audio *and* text together.
    // Iterating all of them is required; parts[0] would drop audio.
    for (const part of content.modelTurn?.parts ?? []) {
      if (!part.inlineData?.data) continue;
      if (this.discardingAudio) continue;

      const audio = Buffer.from(part.inlineData.data, 'base64');

      if (!this.speaking) {
        this.speaking = true;
        this.flushUserTranscript();
        this.emit('aiStartSpeaking');
      }

      // Extend the virtual playback cursor rather than trusting wall time —
      // chunks arrive faster than real time.
      const now = Date.now();
      if (now > this.playbackEndsAt) this.playbackEndsAt = now;
      this.playbackEndsAt += audio.length / BYTES_PER_MS_OUTPUT;

      this.emit('audio', audio);
    }

    if (content.turnComplete) {
      // A completed turn ends the discard window opened by an interruption.
      this.discardingAudio = false;
      this.speaking = false;
      this.flushUserTranscript();
      this.flushAiTranscript();
      this.emit('aiStopSpeaking');
      this.emit('turnComplete');
    }
  }

  private flushAiTranscript(): void {
    const text = this.aiTranscriptBuffer.trim();
    this.aiTranscriptBuffer = '';
    if (text) this.emit('aiTranscript', text);
  }

  private flushUserTranscript(): void {
    const text = this.userTranscriptBuffer.trim();
    this.userTranscriptBuffer = '';
    if (text) this.emit('userTranscript', text);
  }

  private parseSeconds(timeLeft: unknown): number {
    if (typeof timeLeft === 'number') return timeLeft;
    if (typeof timeLeft === 'string') return parseFloat(timeLeft);
    if (timeLeft && typeof timeLeft === 'object') {
      const { seconds, nanos } = timeLeft as {
        seconds?: string;
        nanos?: number;
      };
      return parseFloat(seconds ?? '0') + (nanos ?? 0) / 1e9;
    }
    return 0;
  }

  /** Stream microphone/telephony audio. Expects PCM16 mono at 16kHz. */
  sendAudio(pcm16: Buffer): void {
    this.withSession((session) =>
      session.sendRealtimeInput({
        audio: {
          data: pcm16.toString('base64'),
          mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
        },
      }),
    );
  }

  /**
   * Send text mid-conversation.
   *
   * Must be sendRealtimeInput — `sendClientContent` is restricted to seeding
   * initial context and is invalid once the conversation is underway.
   */
  sendText(text: string): void {
    this.discardingAudio = false;
    this.withSession((session) => session.sendRealtimeInput({ text }));
  }

  /** Return a tool result. Generation is blocked until this arrives. */
  sendToolResponse(
    responses: {
      id?: string;
      name?: string;
      response: Record<string, unknown>;
    }[],
  ): void {
    this.withSession((session) =>
      session.sendToolResponse({ functionResponses: responses }),
    );
  }

  /** True while queued model audio is still playing out. */
  isSpeaking(): boolean {
    // Small tail so the very end of a phrase isn't treated as silence.
    return Date.now() < this.playbackEndsAt + 300;
  }

  /** Locally cancel the current turn, e.g. on a client-side barge-in. */
  interrupt(): void {
    this.discardingAudio = true;
    this.playbackEndsAt = 0;
    this.speaking = false;
    this.flushAiTranscript();
    this.emit('interrupted');
  }

  get isSetupComplete(): boolean {
    return this.setupComplete;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  close(): void {
    this.closed = true;
    this.setupComplete = false;
    this.session?.close();
    this.session = null;
  }
}
