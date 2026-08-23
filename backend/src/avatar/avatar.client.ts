import { Logger } from '@nestjs/common';

/**
 * Client for the MuseTalk service on Modal.
 *
 * Gemini emits speech in small chunks; MuseTalk wants a chunk big enough to be
 * worth a round trip. This buffers audio until CHUNK_SECONDS has accumulated,
 * ships it, and hands back JPEG frames tagged with the sample offset they
 * belong to.
 *
 * Measured on an A10 at 12fps: GPU ~730ms per 2s of speech (~2.7x realtime),
 * so inference is not the constraint. The round trip is — see CHUNK_SECONDS.
 * Cold start is ~78s, hence `warm()` firing the moment a socket opens.
 */

/** Gemini Live output rate. Offsets are in samples at this rate. */
const OUTPUT_SAMPLE_RATE = 24_000;

/**
 * Chunk length. Directly sets how long the idle video shows before lip-synced
 * frames take over at the start of a turn, so shorter is better for the seam —
 * but each request has fixed overhead, and too short starves the GPU.
 */
// 1s, not 2s. This value directly sets how far ahead the CLIENT must schedule
// audio, because frames for a chunk cannot exist until the whole chunk has
// been accumulated AND round-tripped:
//
//     required sync lead  =  CHUNK_SECONDS + round trip
//
// Measured from India to Modal in the US:
//
//     chunk   round trip   required lead
//     0.5s      ~2.0s          ~2.5s
//     1.0s      ~2.9s          ~3.9s
//     2.0s      ~3.5s          ~5.5s
//
// At 2s the lead needed to be 5.5s while the client used 4.5s, so every
// chunk's frames landed after the audio they belonged to. The frame buffer
// dropped them as stale in a burst — the mouth raced through a second of
// movement and then starved. Shrinking the chunk shrinks the lead, because
// only part of the round trip is fixed overhead.
//
// Not smaller than 1s: GPU headroom is ample either way (390ms per 1s chunk),
// but each request carries ~2s of fixed cost, so halving again buys ~1.4s of
// lead at the price of doubling the number of chances to hit a slow request.
// See NEXT_PUBLIC_AVATAR_SYNC_DELAY_MS in frontend/src/lib/agentClient.ts.
const CHUNK_SECONDS = 1.0;

/**
 * Cold start is ~78s measured end to end: ~30s to pull the image and load the
 * UNet/VAE/Whisper weights, plus ~45s to unpack the 707MB prepared-avatar
 * bundle onto local disk.
 *
 * This MUST stay comfortably above that. At 60s it sat *below* the real cold
 * start, so `warm()` timed out on every cold visitor, the gateway greeted them
 * anyway, and the whole turn played over the idle loop — indistinguishable
 * from lip sync being broken.
 */
const WARM_TIMEOUT_MS = 150_000;
const CHUNK_BYTES = OUTPUT_SAMPLE_RATE * 2 * CHUNK_SECONDS;

/**
 * One repainted region, plus where it belongs.
 *
 * The service sends only the area MuseTalk actually changes; the browser
 * composites it over the source frame named by `cycleIdx`. See PATCH_MODE in
 * avatar/modal_app.py.
 */
export type AvatarPatch = {
  /** Index into the source cycle (frames + reversed(frames)). */
  cycleIdx: number;
  /** Destination box in source-frame pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  jpeg: Buffer;
};

export type AvatarFrames = {
  sampleOffset: number;
  fps: number;
  /** GPU time as reported by the service, excluding transport. */
  inferenceSeconds: number;
  /** Edge length of a source frame, in px. */
  sourceSize: number;
  /** Unique source frames; the cycle is twice this, mirrored. */
  sourceFrames: number;
  patches: AvatarPatch[];
};

export class AvatarClient {
  private readonly logger = new Logger(AvatarClient.name);
  private readonly endpoint?: string;
  private readonly token?: string;

  /**
   * Requests still in flight.
   *
   * When a turn ends, everything still being generated for it is worthless —
   * and worse than worthless, because a single GPU container serves requests
   * in order, so abandoned work delays the NEXT turn's frames behind it. That
   * is what made the first reply of a conversation arrive with no lip sync at
   * all and the second arrive 1-2s late.
   */
  private readonly inFlight = new Set<AbortController>();

  /** Audio accumulated but not yet worth a round trip. */
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  /** Sample offset the pending buffer starts at. */
  private pendingOffset = 0;
  private nextOffset = 0;

  constructor() {
    this.endpoint = process.env.AVATAR_ENDPOINT;
    this.token = process.env.AVATAR_TOKEN;

    // Loud on purpose. Missing config silently degrades to the idle loop,
    // which looks identical to "lip sync is broken" — this says which.
    if (this.enabled) {
      this.logger.log(`Lip sync enabled → ${this.endpoint}`);
    } else {
      this.logger.warn(
        'Lip sync DISABLED: set AVATAR_ENDPOINT and AVATAR_TOKEN in backend/.env, then restart',
      );
    }
  }

  get enabled(): boolean {
    return Boolean(this.endpoint && this.token);
  }

  /**
   * Spin up the GPU container and resolve once it can actually serve.
   *
   * Awaited before the agent is allowed to speak: a cold container takes ~20s,
   * and greeting into it means the first reply — the one that matters most —
   * is the one reply with no lip sync.
   *
   * Resolves false rather than throwing on timeout or error, so a broken
   * avatar service degrades to a working conversation with the idle loop
   * instead of blocking it.
   */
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
        // A non-2xx here is a live service that cannot serve — a stopped Modal
        // app answers 404, for instance. Logging "ready" on any response at
        // all made a dead deployment look like a healthy one, so the status
        // has to be part of the message.
        this.logger.error(
          `Avatar warm failed: HTTP ${response.status} after ${elapsed}ms — ` +
            'continuing without lip sync. If this is 404, the Modal app is not ' +
            'deployed: cd avatar && modal deploy modal_app.py',
        );
        return false;
      }
      this.logger.log(`Avatar container ready in ${elapsed}ms`);
      return true;
    } catch {
      this.logger.warn(
        `Avatar did not warm within ${WARM_TIMEOUT_MS}ms — continuing without lip sync`,
      );
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Discard buffered audio. Called on barge-in and at turn boundaries. */
  reset(): void {
    // Abandon the previous turn's work before starting a new one, so it does
    // not sit ahead of this turn's chunks in the GPU queue.
    if (this.inFlight.size > 0) {
      this.logger.log(
        `Abandoning ${this.inFlight.size} in-flight request(s) from the previous turn`,
      );
    }
    for (const controller of this.inFlight) controller.abort();
    this.inFlight.clear();

    this.pending = [];
    this.pendingBytes = 0;
    this.pendingOffset = 0;
    this.nextOffset = 0;
  }

  /** In-flight request count, for logging. */
  get pendingRequests(): number {
    return this.inFlight.size;
  }

  /**
   * Feed one chunk of agent speech (PCM16 @24kHz).
   *
   * Returns frames once enough audio has accumulated, otherwise null. Errors
   * are swallowed to null: losing lip sync should degrade to the idle video,
   * never break the conversation.
   */
  async push(pcm24k: Buffer): Promise<AvatarFrames | null> {
    if (!this.enabled) return null;

    if (this.pendingBytes === 0) this.pendingOffset = this.nextOffset;
    this.pending.push(pcm24k);
    this.pendingBytes += pcm24k.length;
    this.nextOffset += pcm24k.length / 2;

    if (this.pendingBytes < CHUNK_BYTES) return null;

    const audio = Buffer.concat(this.pending);
    const offset = this.pendingOffset;
    this.pending = [];
    this.pendingBytes = 0;

    try {
      const started = Date.now();
      const result = await this.generate(audio, offset);
      const total = Date.now() - started;
      const gpuMs = Math.round(result.inferenceSeconds * 1000);
      // Splitting GPU from transport matters: inference is comfortably faster
      // than realtime, so if the total is not, the cost is in the round trip.
      this.logger.log(
        `${result.patches.length} patches @${offset} — total ${total}ms ` +
          `(gpu ${gpuMs}ms, transport ${total - gpuMs}ms)`,
      );
      return result;
    } catch (error) {
      // An abort is us cancelling a turn that no longer matters, not a fault.
      if ((error as Error).name === 'AbortError') return null;
      this.logger.warn(
        `Avatar generation failed, falling back to idle: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /** Flush a partial buffer at end of turn so the last words still animate. */
  /**
   * Minimum tail worth a round trip.
   *
   * A very short remainder yields at most a frame or two, and the service has
   * returned 500 on sub-100ms clips — Whisper feature extraction has nothing
   * to chunk. Holding the last sliver back costs an imperceptible amount of
   * mouth movement and removes a failure mode from the end of every turn.
   */
  private static readonly MIN_FLUSH_BYTES = OUTPUT_SAMPLE_RATE * 2 * 0.15;

  async flush(): Promise<AvatarFrames | null> {
    if (!this.enabled || this.pendingBytes === 0) return null;
    if (this.pendingBytes < AvatarClient.MIN_FLUSH_BYTES) {
      this.logger.log(
        `flush skipped: ${this.pendingBytes} bytes is below the ` +
          `${AvatarClient.MIN_FLUSH_BYTES} byte floor`,
      );
      this.pending = [];
      this.pendingBytes = 0;
      return null;
    }

    const audio = Buffer.concat(this.pending);
    const offset = this.pendingOffset;
    this.pending = [];
    this.pendingBytes = 0;

    try {
      const started = Date.now();
      const result = await this.generate(audio, offset);
      this.logger.log(
        `flush ${result.patches.length} patches @${offset} — ${Date.now() - started}ms`,
      );
      return result;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return null;
      this.logger.warn(`Avatar flush failed: ${(error as Error).message}`);
      return null;
    }
  }

  private async generate(
    pcm24k: Buffer,
    sampleOffset: number,
  ): Promise<AvatarFrames> {
    const controller = new AbortController();
    this.inFlight.add(controller);

    let response: Response;
    try {
      response = await fetch(
        `${this.endpoint}/generate?offset=${sampleOffset}`,
        {
          method: 'POST',
          headers: {
            'x-avatar-token': this.token!,
            'content-type': 'audio/wav',
          },
          body: new Uint8Array(wrapWav(pcm24k, OUTPUT_SAMPLE_RATE)),
          signal: controller.signal,
        },
      );
    } finally {
      this.inFlight.delete(controller);
    }

    if (!response.ok) {
      throw new Error(`avatar service ${response.status}`);
    }

    // Binary layout, matching modal_app.py:
    //   uint32 sampleOffset | uint16 fps     | uint16 frameCount |
    //   uint32 inferenceMs  | uint16 srcSize | uint16 srcFrames  |
    //   then per frame:
    //     uint16 cycleIdx | uint16 x | uint16 y | uint16 w | uint16 h |
    //     uint32 length   | JPEG
    const buffer = Buffer.from(await response.arrayBuffer());

    const echoedOffset = buffer.readUInt32LE(0);
    const fps = buffer.readUInt16LE(4);
    const frameCount = buffer.readUInt16LE(6);
    const inferenceMs = buffer.readUInt32LE(8);
    const sourceSize = buffer.readUInt16LE(12);
    const sourceFrames = buffer.readUInt16LE(14);

    const patches: AvatarPatch[] = [];
    let cursor = 16;
    for (let i = 0; i < frameCount; i++) {
      const cycleIdx = buffer.readUInt16LE(cursor);
      const x = buffer.readUInt16LE(cursor + 2);
      const y = buffer.readUInt16LE(cursor + 4);
      const width = buffer.readUInt16LE(cursor + 6);
      const height = buffer.readUInt16LE(cursor + 8);
      const length = buffer.readUInt32LE(cursor + 10);
      cursor += 14;
      // subarray, not slice: this is a view, so no copy per frame.
      patches.push({
        cycleIdx,
        x,
        y,
        width,
        height,
        jpeg: buffer.subarray(cursor, cursor + length),
      });
      cursor += length;
    }

    return {
      sampleOffset: echoedOffset,
      fps,
      inferenceSeconds: inferenceMs / 1000,
      sourceSize,
      sourceFrames,
      patches,
    };
  }
}

/**
 * Wrap raw PCM16 mono in a 44-byte WAV header.
 *
 * MuseTalk loads audio with librosa, which resamples to 16kHz itself — so we
 * send the native 24kHz rather than downsampling here. Its resampler is better
 * than anything worth hand-rolling, and it keeps this file free of DSP.
 */
function wrapWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2; // mono, 16-bit

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // format: PCM
  header.writeUInt16LE(1, 22); // channels
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}
