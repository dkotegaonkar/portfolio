/**
 * Browser client for the voice agent.
 *
 * Owns the microphone, the socket, and playback scheduling. The wire format is
 * defined by backend/src/gateway/browser.gateway.ts:
 *
 *   client -> server  binary : PCM16 LE mono @16kHz
 *   server -> client  binary : [uint32 LE sampleOffset][PCM16 LE mono @24kHz]
 *   both directions   text   : JSON events
 */
import { AvatarFrameBuffer, PlaybackClock, OUTPUT_SAMPLE_RATE } from "./avatarSync";
import { avatarAsset } from "./avatar";
import { FramePack } from "./framePack";

export const INPUT_SAMPLE_RATE = 16_000;

/**
 * How much lip-synced video must be buffered before a turn's audio is allowed
 * to start.
 *
 * This replaces a fixed head-start, which never worked: the delay before
 * frames exist is chunk time plus a round trip that varies from ~2s to ~7s
 * depending on how much work is queued on the single GPU container. Any
 * constant is either too short (frames arrive after their audio and get
 * dropped as stale — the mouth races, then starves) or needlessly slow.
 *
 * Waiting for the video itself is self-correcting: the audio starts exactly
 * when there is enough video to stay ahead of it, whatever the latency
 * happens to be that turn. On a fast round trip the reply starts sooner than
 * the old fixed 5s; on a slow one it stays in sync instead of desyncing.
 *
 * NEXT_PUBLIC_AVATAR_SYNC_DELAY_MS=0 disables the gate: audio plays the
 * instant it arrives and only long replies get lip sync.
 *
 * 600ms, down from 1500ms for MuseTalk: Ditto streams steadily once started,
 * so a small buffer is enough. Measured on Cloud Run + Modal L40S, 0.6s gave
 * zero late frames and starts the reply ~0.5s sooner than 1.5s did.
 */
const GATE_VIDEO_SECONDS =
  Number(process.env.NEXT_PUBLIC_AVATAR_SYNC_DELAY_MS ?? 600) / 1000;

/**
 * Give up waiting and play anyway. The avatar is a nicety; a visitor sitting
 * in silence because the GPU is slow is not an acceptable failure mode.
 */
const GATE_TIMEOUT_MS = 6000;

/**
 * Ceiling on how long the agent may sit in "thinking". Retrieval is about a
 * second; anything past this means the tool response never produced a turn,
 * and a frozen avatar reads as a hung page.
 */
const THINKING_TIMEOUT_MS = 10_000;

/** Small cushion so the first buffer is scheduled in the future, not the past. */
const GATE_START_EPSILON = 0.08;

/** Binary frames from the gateway are tagged by a leading byte. */
const TAG_AUDIO = 0x01;
const TAG_VIDEO = 0x02;
const AUDIO_HEADER_BYTES = 5; // tag + uint32 sampleOffset
// tag + uint8 turn + uint32 sampleOffset + uint16 cycleIdx
// + uint16 x + uint16 y + uint16 w + uint16 h
const VIDEO_HEADER_BYTES = 16;

/** Packed source frames the patches are composited over. */
const frameUrl = () => avatarAsset("frames.bin");

/**
 * Console tracing for lip sync. On by default while this is being tuned —
 * set NEXT_PUBLIC_AVATAR_DEBUG=0 to silence it.
 *
 * The number that matters is `lead`: how far ahead of playback a patch landed.
 * Positive is healthy. Negative means the patch arrived after the audio it
 * belongs to, and the buffer will discard it — which is what makes the mouth
 * race and then starve.
 */
const DEBUG = process.env.NEXT_PUBLIC_AVATAR_DEBUG !== "0";
const log = (...args: unknown[]) => {
  if (DEBUG) console.log("[avatar]", ...args);
};

export type AgentState =
  | "idle"
  | "connecting"
  | "preparing"
  | "listening"
  | "speaking"
  /** Blocked on a tool call — the agent cannot speak until it returns. */
  | "thinking"
  | "error";

export type AgentTranscript = { role: "user" | "agent"; text: string };

export type AgentHandlers = {
  onState?: (state: AgentState) => void;
  onTranscript?: (entry: AgentTranscript) => void;
  onError?: (message: string) => void;
};

type ServerEvent =
  | { type: "preparing" }
  | { type: "ready" }
  | { type: "state"; state: "listening" | "speaking"; turn: number }
  | { type: "thinking" }
  | { type: "transcript"; role: "user" | "agent"; text: string }
  | { type: "interrupted" }
  | { type: "closed"; reason: string }
  | { type: "error"; message: string };

function socketUrl(): string {
  const configured = process.env.NEXT_PUBLIC_AGENT_WS_URL;
  if (configured) return configured;
  if (typeof window === "undefined") return "";
  // Dev fallback: the gateway runs on 8080 while Next owns 3000.
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.hostname}:8080/ws/browser`;
}

export class AgentClient {
  private ws: WebSocket | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private worklet: AudioWorkletNode | null = null;
  /** Mirrors the last state pushed to the handler, so the mic gate can read it. */
  private state: AgentState = "idle";
  private thinkingTimer: ReturnType<typeof setTimeout> | null = null;

  /** Sources already scheduled, kept so barge-in can cancel them. */
  private scheduled: AudioBufferSourceNode[] = [];
  /** Playback cursor in the playback context's timeline. */
  private nextStartTime = 0;

  private clock: PlaybackClock | null = null;
  private readonly frames = new AvatarFrameBuffer();
  /**
   * Source frames the repainted patches are drawn over. Loaded once, in
   * parallel with the socket, because it is ~4.7MB and the GPU container takes
   * far longer to warm than this takes to fetch.
   */
  private framePack: FramePack | null = null;
  private framePackLoad: Promise<void> | null = null;
  /** Reused for compositing so we are not allocating a canvas per frame. */
  private composite: OffscreenCanvas | null = null;
  /**
   * The gateway restarts sampleOffset at 0 for every agent turn, so the
   * playback clock has to restart with it. Without this the clock keeps
   * counting across turns while frame offsets reset, every frame looks stale,
   * and the canvas freezes on whichever one was drawn last.
   *
   * Deferred to the first audio chunk of the turn rather than done on the
   * state event: audio from the previous turn may still be scheduled ahead,
   * and the new origin must be the moment this turn actually starts playing.
   */
  /** Audio held back until the gate opens. See GATE_VIDEO_SECONDS. */
  private gateOpen = false;
  private gatedAudio: Int16Array[] = [];
  private gateTimer: ReturnType<typeof setTimeout> | null = null;
  /** Turn the gateway is currently in; patches from any other are discarded. */
  private currentTurn = -1;
  private endOfTurnTimer: ReturnType<typeof setTimeout> | null = null;
  /** Per-turn tracing state; see DEBUG above. */
  private turnStartedAt = 0;
  private latePatches = 0;
  private audioSamples = 0;
  private handlers: AgentHandlers;
  private stopped = false;

  constructor(handlers: AgentHandlers = {}) {
    this.handlers = handlers;
  }

  /** Clock the avatar renderer reads to pick which frame to draw. */
  get playbackClock(): PlaybackClock | null {
    return this.clock;
  }

  /** Lip-synced frames, keyed by the audio position they belong to. */
  get frameBuffer(): AvatarFrameBuffer {
    return this.frames;
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.setState("connecting");

    // Fire and forget: patches cannot be composited without it, but it must
    // not block the socket or the microphone prompt.
    this.framePackLoad = FramePack.load(frameUrl())
      .then((pack) => {
        this.framePack = pack;
      })
      .catch(() => {
        // Without the pack there is nothing to composite onto, so lip sync
        // degrades to the idle loop rather than failing the conversation.
        this.framePack = null;
      });

    try {
      await this.openMicrophone();
      this.openPlayback();
      await this.openSocket();
    } catch (error) {
      this.fail(
        error instanceof Error ? error.message : "Could not start the agent",
      );
      throw error;
    }
  }

  private async openMicrophone(): Promise<void> {
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    // Asking for 16kHz up front avoids resampling entirely on most browsers.
    // Where it's ignored, the decimation below handles the difference.
    this.captureCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
    await this.captureCtx.audioWorklet.addModule("/worklets/mic-capture.js");

    const source = this.captureCtx.createMediaStreamSource(this.micStream);
    this.worklet = new AudioWorkletNode(this.captureCtx, "mic-capture");

    const ratio = this.captureCtx.sampleRate / INPUT_SAMPLE_RATE;
    this.worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
      // Hold the mic shut for the whole time the agent is speaking. Dropping
      // the frames here rather than muting downstream means Gemini never sees
      // them at all, so they cannot be transcribed and cannot end the turn.
      //
      // "speaking" covers more than the server's turn: `endTurnWhenDrained`
      // holds it until the browser has actually finished playing, which is the
      // window where the avatar's own voice is coming out of the speakers. The
      // gap between the last audio frame and "listening" is deliberate.
      //
      // This trades away barge-in. The `interrupted` event is now unreachable
      // in practice, because interrupting requires audio arriving mid-turn.
      if (this.state === "speaking") return;

      const pcm = floatToPcm16(event.data, ratio);
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(pcm);
    };

    source.connect(this.worklet);
    // Worklets need a path to the destination to be pulled, but we must not
    // hear ourselves — a zero gain node keeps the graph alive silently.
    const mute = this.captureCtx.createGain();
    mute.gain.value = 0;
    this.worklet.connect(mute).connect(this.captureCtx.destination);
  }

  private openPlayback(): void {
    this.playbackCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
    this.clock = new PlaybackClock(() => this.playbackCtx!.currentTime);
    this.nextStartTime = 0;
  }

  private openSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(socketUrl());
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("Could not reach the agent"));
      ws.onclose = () => {
        // The server went away without saying why (deploy, crash, network):
        // release the mic and audio too, not just the label, so Start works.
        if (this.stopped) return;
        const failed = this.state === "error";
        void this.stop().then(() => {
          if (failed) this.setState("error");
        });
      };

      ws.onmessage = (event: MessageEvent) => {
        if (!(event.data instanceof ArrayBuffer)) {
          this.handleEvent(JSON.parse(event.data as string) as ServerEvent);
          return;
        }
        const tag = new DataView(event.data).getUint8(0);
        if (tag === TAG_AUDIO) this.playAudio(event.data);
        else if (tag === TAG_VIDEO) void this.decodeVideo(event.data);
      };
    });
  }

  private handleEvent(event: ServerEvent): void {
    switch (event.type) {
      case "preparing":
        // The GPU container is spinning up. The agent deliberately stays
        // silent until it is ready, so the first reply is not the one reply
        // without lip sync.
        this.setState("preparing");
        break;
      case "ready":
        this.setState("listening");
        break;
      case "state":
        if (event.state === "speaking") {
          if (this.endOfTurnTimer) {
            clearTimeout(this.endOfTurnTimer);
            this.endOfTurnTimer = null;
          }
          this.beginTurn(event.turn);
          this.setState("speaking");
        } else {
          this.endTurnWhenDrained();
        }
        break;
      case "thinking":
        // Retrieval is ~1s of blocked generation. Show it rather than leaving
        // the avatar frozen, and guard against the model never coming back —
        // a stuck "thinking" reads as a hung page.
        this.setState("thinking");
        if (this.thinkingTimer) clearTimeout(this.thinkingTimer);
        this.thinkingTimer = setTimeout(() => {
          this.thinkingTimer = null;
          if (this.state === "thinking") this.setState("listening");
        }, THINKING_TIMEOUT_MS);
        break;
      case "transcript":
        this.handlers.onTranscript?.({ role: event.role, text: event.text });
        break;
      case "interrupted":
        // Barge-in: everything queued belongs to a turn the user talked over,
        // so there is nothing left to drain and no reason to hold the canvas.
        if (this.endOfTurnTimer) {
          clearTimeout(this.endOfTurnTimer);
          this.endOfTurnTimer = null;
        }
        this.flushPlayback();
        this.setState("listening");
        break;
      case "closed": {
        // The server sends "error" and then "closed" when it gives up: keep
        // showing the error (and "Try again") rather than dropping to idle.
        const failed = this.state === "error";
        void this.stop().then(() => {
          if (failed) this.setState("error");
        });
        break;
      }
      case "error":
        this.fail(event.message);
        break;
    }
  }

  /**
   * Decode one lip-synced JPEG and file it under the audio position it belongs
   * to.
   *
   * `createImageBitmap` is async, so frames can finish decoding out of order.
   * That is fine — the buffer sorts on insert, and the renderer picks by
   * playback position rather than arrival order.
   */
  private async decodeVideo(frame: ArrayBuffer): Promise<void> {
    const view = new DataView(frame);
    const turn = view.getUint8(1);
    const sampleOffset = view.getUint32(2, true);
    const cycleIdx = view.getUint16(6, true);
    const x = view.getUint16(8, true);
    const y = view.getUint16(10, true);
    // Destination box. Larger than the JPEG: patches ship downscaled to fit
    // the available bandwidth and are scaled back up here.
    const boxW = view.getUint16(12, true);
    const boxH = view.getUint16(14, true);
    const jpeg = frame.slice(VIDEO_HEADER_BYTES);

    // Offsets restart at 0 every turn, so without this a patch still in flight
    // from an abandoned turn composites into the current one at a completely
    // unrelated position.
    if (turn !== this.currentTurn) return;

    if (this.framePackLoad) await this.framePackLoad;
    const pack = this.framePack;
    if (!pack || this.stopped) return;

    try {
      const [source, patch] = await Promise.all([
        pack.frameAt(cycleIdx),
        createImageBitmap(new Blob([jpeg], { type: "image/jpeg" })),
      ]);
      if (!source) {
        patch.close();
        return;
      }

      // Composite once here rather than on every animation frame: the draw
      // loop then stays a single drawImage, and the buffer holds one finished
      // bitmap per frame instead of a source plus a patch.
      const canvas = this.ensureComposite(pack.size);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        source.close();
        patch.close();
        return;
      }
      ctx.drawImage(source, 0, 0);
      ctx.drawImage(patch, x, y, boxW, boxH);
      source.close();
      patch.close();

      const image = await createImageBitmap(canvas);
      // The turn may have been interrupted while this was decoding; dropping
      // the frame is correct, and closing it avoids leaking the bitmap.
      if (this.stopped) {
        image.close();
        return;
      }

      // Lead is the whole story: how far ahead of playback this landed.
      const position = this.clock?.position() ?? 0;
      const leadSamples = sampleOffset - position;
      if (this.gateOpen && leadSamples < 0) {
        this.latePatches++;
        log(
          `LATE off=${sampleOffset} cyc=${cycleIdx} pos=${position} ` +
            `lead=${(leadSamples / OUTPUT_SAMPLE_RATE).toFixed(2)}s — will be dropped`,
        );
      }
      this.frames.push({ sampleOffset, image });

      if (!this.gateOpen) {
        const buffered = this.frames.stats.maxOffset / OUTPUT_SAMPLE_RATE;
        if (buffered >= GATE_VIDEO_SECONDS) {
          this.openGate(`${buffered.toFixed(2)}s of video ready`);
        }
      }
    } catch {
      // A corrupt frame should cost one frame, not the conversation.
    }
  }

  private ensureComposite(size: number): OffscreenCanvas {
    if (!this.composite || this.composite.width !== size) {
      this.composite = new OffscreenCanvas(size, size);
    }
    return this.composite;
  }

  /**
   * Start a turn: discard the previous turn's frames and hold audio until
   * there is video to play alongside it.
   */
  private beginTurn(turn: number): void {
    this.currentTurn = turn;
    this.frames.clear();
    this.frames.resetStats();
    // Reset the clock HERE, not when the gate opens. Otherwise position()
    // still reports the previous turn's final offset, and the draw loop treats
    // every freshly arrived patch of this turn as long past due and discards
    // it. Safe because the turn-end transition below waits for the previous
    // turn's audio to drain before the next turn can begin.
    this.clock?.reset();
    this.turnStartedAt = performance.now();
    this.latePatches = 0;
    this.audioSamples = 0;

    this.gateOpen = false;
    this.gatedAudio = [];
    if (this.gateTimer) clearTimeout(this.gateTimer);
    this.gateTimer = setTimeout(
      () => this.openGate("timeout — no video"),
      GATE_TIMEOUT_MS,
    );

    log(`turn ${turn} start`);
    if (GATE_VIDEO_SECONDS <= 0) this.openGate("gate disabled");
  }

  /**
   * Release the held audio and anchor the playback clock to this moment.
   *
   * Everything buffered is scheduled contiguously from here, so the clock's
   * origin and the server's sample offsets share one zero point.
   */
  private openGate(reason: string): void {
    if (this.gateOpen) return;
    this.gateOpen = true;
    if (this.gateTimer) {
      clearTimeout(this.gateTimer);
      this.gateTimer = null;
    }

    const ctx = this.playbackCtx;
    if (!ctx || !this.clock) return;

    this.nextStartTime = ctx.currentTime + GATE_START_EPSILON;
    this.clock.reset();

    const held = this.gatedAudio;
    this.gatedAudio = [];
    for (const samples of held) this.scheduleAudio(samples);

    const waited = ((performance.now() - this.turnStartedAt) / 1000).toFixed(2);
    log(`gate open after ${waited}s (${reason}) — released ${held.length} chunks`);
  }

  /**
   * The gateway has stopped producing, but the browser has not finished
   * playing.
   *
   * Holding audio back to stay in sync means the browser trails the gateway by
   * however long the gate waited. Switching the UI to "listening" the moment
   * the server says so cut the canvas off mid-sentence, and the last few
   * seconds of every reply played over the idle loop with no lip sync.
   *
   * Opening the gate here matters too: on a short reply the video threshold
   * may never be reached, and this is the point where we know no more audio is
   * coming, so there is nothing left to wait for.
   */
  private endTurnWhenDrained(): void {
    this.openGate("turn complete — no more audio coming");

    const remaining = this.clock
      ? this.clock.remainingSamples / OUTPUT_SAMPLE_RATE
      : 0;

    if (this.endOfTurnTimer) clearTimeout(this.endOfTurnTimer);
    this.endOfTurnTimer = setTimeout(
      () => {
        this.endOfTurnTimer = null;
        if (this.stopped) return;
        if (this.turnStartedAt) this.logTurnSummary();
        this.setState("listening");
      },
      // A little past the end, so the final frame is not cut off by rounding.
      remaining * 1000 + 150,
    );

    if (remaining > 0.1) {
      log(`turn complete on server; ${remaining.toFixed(2)}s of audio left to play`);
    }
  }

  private playAudio(frame: ArrayBuffer): void {
    const samples = new Int16Array(frame.slice(AUDIO_HEADER_BYTES));
    // Held, not dropped: this audio still plays, just once video can keep up.
    if (!this.gateOpen) {
      this.gatedAudio.push(samples);
      return;
    }
    this.scheduleAudio(samples);
  }

  private scheduleAudio(samples: Int16Array): void {
    const ctx = this.playbackCtx;
    if (!ctx || !this.clock) return;

    const buffer = ctx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;

    // Schedule contiguously. Falling behind currentTime means the network
    // starved us, so restart the cursor from now rather than playing late.
    const startAt = Math.max(this.nextStartTime, ctx.currentTime);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(startAt);

    source.onended = () => {
      this.scheduled = this.scheduled.filter((s) => s !== source);
    };
    this.scheduled.push(source);

    this.clock.enqueue(startAt, samples.length);
    this.audioSamples += samples.length;
    this.nextStartTime = startAt + buffer.duration;
  }

  /** Cancel queued audio immediately. Used for barge-in and teardown. */
  private flushPlayback(): void {
    for (const source of this.scheduled) {
      try {
        source.stop();
      } catch {
        // Already ended — stop() on a finished source throws.
      }
    }
    this.scheduled = [];
    this.gatedAudio = [];
    this.nextStartTime = this.playbackCtx?.currentTime ?? 0;
    this.clock?.reset();
    // Queued frames belong to audio that will never play; releasing them here
    // is what keeps decoded bitmaps from leaking across a barge-in.
    this.frames.clear();
  }

  /**
   * Turn report. `video` under `audio` is the "mouth stopped early" symptom:
   * it means frames ran out before the speech did.
   */
  private logTurnSummary(): void {
    const s = this.frames.stats;
    const audio = this.audioSamples / OUTPUT_SAMPLE_RATE;
    const video = (s.maxOffset + OUTPUT_SAMPLE_RATE / 12) / OUTPUT_SAMPLE_RATE;
    log(
      `turn end: audio ${audio.toFixed(2)}s, video ${video.toFixed(2)}s ` +
        `(${(video - audio).toFixed(2)}s), patches ${s.pushed}, ` +
        `late ${this.latePatches}, staleSkipped ${s.skippedStale}, ` +
        `evicted ${s.evicted}, drawn ${s.drawn}, ` +
        `wall ${((performance.now() - this.turnStartedAt) / 1000).toFixed(1)}s`,
    );
    this.turnStartedAt = 0;
  }

  private setState(state: AgentState): void {
    if (state !== "thinking" && this.thinkingTimer) {
      clearTimeout(this.thinkingTimer);
      this.thinkingTimer = null;
    }
    this.state = state;
    this.handlers.onState?.(state);
  }

  private fail(message: string): void {
    this.handlers.onError?.(message);
    this.setState("error");
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.gateTimer) {
      clearTimeout(this.gateTimer);
      this.gateTimer = null;
    }
    if (this.endOfTurnTimer) {
      clearTimeout(this.endOfTurnTimer);
      this.endOfTurnTimer = null;
    }
    this.flushPlayback();

    this.worklet?.port.close();
    this.worklet?.disconnect();
    this.worklet = null;

    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;

    await this.captureCtx?.close().catch(() => undefined);
    await this.playbackCtx?.close().catch(() => undefined);
    this.captureCtx = null;
    this.playbackCtx = null;
    this.clock = null;

    if (this.ws?.readyState === WebSocket.OPEN) this.ws.close();
    this.ws = null;

    this.setState("idle");
  }
}

/**
 * Float32 [-1,1] to PCM16 LE bytes, decimating by `ratio` if the browser
 * ignored our requested capture rate.
 *
 * Averaging across each group is a cheap low-pass; plain sample-dropping
 * aliases and makes speech sound harsh to the model's VAD.
 */
export function floatToPcm16(input: Float32Array, ratio: number): ArrayBuffer {
  const step = Math.max(1, Math.round(ratio));
  const outLength = Math.floor(input.length / step);
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += input[i * step + j] ?? 0;
    const sample = Math.max(-1, Math.min(1, sum / step));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  return out.buffer;
}
