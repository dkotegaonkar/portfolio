/**
 * Audio-locked frame sync for the MuseTalk avatar.
 *
 * MuseTalk runs out-of-process on a GPU, so video frames arrive over a separate
 * path from the audio and with variable latency. Rather than trying to keep two
 * streams aligned, we make **audio the master clock**: every audio chunk and
 * every frame is tagged with the sample offset it starts at, and the renderer
 * always draws the newest frame whose offset has already been played.
 *
 * Consequences that make this robust:
 *   - A late frame is simply never drawn. It cannot push video out of sync.
 *   - A dropped frame holds the previous one. Mouth stalls, never desyncs.
 *   - Jitter is absorbed by playing slightly behind the newest audio.
 */

/** Gemini Live emits 24kHz PCM16; all offsets are in samples at this rate. */
export const OUTPUT_SAMPLE_RATE = 24_000;

export type AvatarFrame = {
  /** Sample offset (at OUTPUT_SAMPLE_RATE) this frame should first appear at. */
  sampleOffset: number;
  /** Decoded frame ready to draw. */
  image: ImageBitmap;
};

export function samplesToSeconds(samples: number): number {
  return samples / OUTPUT_SAMPLE_RATE;
}

export function secondsToSamples(seconds: number): number {
  return Math.round(seconds * OUTPUT_SAMPLE_RATE);
}

/**
 * Ordered ring of pending frames, queried by playback position.
 *
 * Frames may arrive out of order (separate socket, variable GPU latency), so
 * insertion keeps the buffer sorted rather than assuming append-only.
 */
export type AvatarBufferStats = {
  /** Frames accepted into the buffer. */
  pushed: number;
  /** Frames evicted unplayed because the buffer hit its cap. */
  evicted: number;
  /** Frames skipped past because playback had already moved beyond them. */
  skippedStale: number;
  /** Frames that were actually shown. */
  drawn: number;
  /** Highest offset ever accepted — how far the video reached. */
  maxOffset: number;
};

export class AvatarFrameBuffer {
  private frames: AvatarFrame[] = [];
  private lastDrawn: AvatarFrame | null = null;
  /** Hard cap so a stalled consumer can't grow the buffer without bound. */
  private readonly maxFrames: number;
  private readonly counters: AvatarBufferStats = {
    pushed: 0,
    evicted: 0,
    skippedStale: 0,
    drawn: 0,
    maxOffset: 0,
  };

  constructor(maxFrames = 240) {
    this.maxFrames = maxFrames;
  }

  get stats(): Readonly<AvatarBufferStats> {
    return this.counters;
  }

  resetStats(): void {
    this.counters.pushed = 0;
    this.counters.evicted = 0;
    this.counters.skippedStale = 0;
    this.counters.drawn = 0;
    this.counters.maxOffset = 0;
  }

  get size(): number {
    return this.frames.length;
  }

  push(frame: AvatarFrame): void {
    const at = this.insertionIndex(frame.sampleOffset);
    this.frames.splice(at, 0, frame);
    this.counters.pushed++;
    if (frame.sampleOffset > this.counters.maxOffset) {
      this.counters.maxOffset = frame.sampleOffset;
    }

    // Drop the oldest frames first — they're the ones already behind playback.
    while (this.frames.length > this.maxFrames) {
      this.frames.shift()?.image.close();
      this.counters.evicted++;
    }
  }

  /** Binary search for the first index whose offset exceeds `sampleOffset`. */
  private insertionIndex(sampleOffset: number): number {
    let lo = 0;
    let hi = this.frames.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.frames[mid].sampleOffset <= sampleOffset) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * Newest frame at or before `playbackSample`, consuming everything older.
   *
   * Returns the previously drawn frame when nothing new has come due, so the
   * caller can keep rendering a steady image through a gap instead of flashing.
   */
  frameAt(playbackSample: number): ImageBitmap | null {
    let candidate: AvatarFrame | null = null;

    while (
      this.frames.length > 0 &&
      this.frames[0].sampleOffset <= playbackSample
    ) {
      // Everything we skip past is stale — release it rather than leaking.
      if (candidate) {
        candidate.image.close();
        this.counters.skippedStale++;
      }
      candidate = this.frames.shift()!;
    }

    if (candidate) {
      if (this.lastDrawn) this.lastDrawn.image.close();
      this.lastDrawn = candidate;
      this.counters.drawn++;
    }

    return this.lastDrawn?.image ?? null;
  }

  /** Release every retained bitmap. Call on disconnect or interruption. */
  clear(): void {
    for (const frame of this.frames) frame.image.close();
    this.frames = [];
    this.lastDrawn?.image.close();
    this.lastDrawn = null;
  }
}

/**
 * Tracks how many samples of agent audio have actually been heard.
 *
 * Wall-clock time is the wrong clock — it keeps running while the audio queue
 * is starved. This advances only while audio is genuinely playing, derived from
 * the AudioContext's own timeline.
 */
export class PlaybackClock {
  /** Context time at which sample 0 was scheduled to play. */
  private originContextTime: number | null = null;
  /** Samples fully scheduled ahead of the origin. */
  private scheduledSamples = 0;
  private readonly getContextTime: () => number;

  constructor(getContextTime: () => number) {
    this.getContextTime = getContextTime;
  }

  /** Register a chunk queued for playback at `startContextTime`. */
  enqueue(startContextTime: number, sampleCount: number): void {
    this.originContextTime ??= startContextTime;
    this.scheduledSamples += sampleCount;
  }

  /** Current playback position in samples, clamped to what's been scheduled. */
  position(): number {
    if (this.originContextTime === null) return 0;
    const elapsed = this.getContextTime() - this.originContextTime;
    const played = secondsToSamples(Math.max(0, elapsed));
    return Math.min(played, this.scheduledSamples);
  }

  /** True once every scheduled sample has been played out. */
  get drained(): boolean {
    return this.position() >= this.scheduledSamples;
  }

  /** Samples scheduled but not yet heard. */
  get remainingSamples(): number {
    return Math.max(0, this.scheduledSamples - this.position());
  }

  /** Reset on interruption — barge-in discards everything still queued. */
  reset(): void {
    this.originContextTime = null;
    this.scheduledSamples = 0;
  }
}
