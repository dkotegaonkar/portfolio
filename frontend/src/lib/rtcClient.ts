/**
 * Browser client for the voice agent over WebRTC, through the Cloudflare
 * Realtime SFU (see agent/cf_transport.py for why an SFU).
 *
 * Same job and same events as AgentClient (lib/agentClient.ts), different
 * transport:
 *
 *   1. POST {agent}/session. The response is a server-sent event stream that
 *      stays open for the whole conversation: its first event is the
 *      conversation id, then the agent's events (preparing, ready, state,
 *      transcript, error, closed) in the same JSON as the WebSocket sends.
 *      Closing it ends the agent.
 *   2. Publish the microphone: an offer goes to {agent}/rtc/{id}/publish,
 *      which pushes it to Cloudflare (the API token never reaches the page).
 *      Once it is connected, {agent}/rtc/{id}/mic tells the agent to pull it.
 *   3. Subscribe to the agent's voice and face: {agent}/rtc/{id}/subscribe
 *      returns Cloudflare's offer, the page answers. The voice arrives as an
 *      audio track and the face as a video track.
 *
 * The agent mutes the microphone itself while it speaks (agent/bot.py
 * MicGate), so the mic simply stays on.
 */
import type { AgentHandlers, AgentState } from "./agentClient";
import { avatarName } from "./avatar";

const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];

/**
 * Keep showing the live face a moment after "listening": the event arrives on
 * the event stream a little ahead of the last of the voice, which sits in the
 * browser's jitter buffer.
 */
const LISTENING_DELAY_MS = 300;

type ServerEvent =
  | { type: "session"; id: string }
  | { type: "preparing" }
  | { type: "ready" }
  | { type: "state"; state: "listening" | "speaking"; turn: number; video?: boolean }
  | { type: "transcript"; role: "user" | "agent"; text: string }
  | { type: "closed"; reason: string }
  | { type: "error"; message: string }
  | { type: "ended" };

/** The agent's HTTP base URL, derived from the WebSocket URL the site already has. */
// Flow (11): Cloud Run's HTTPS base address, derived from NEXT_PUBLIC_AGENT_WS_URL.
export function agentHttpUrl(): string {
  const ws = process.env.NEXT_PUBLIC_AGENT_WS_URL;
  if (ws) {
    const url = new URL(ws);
    url.protocol = url.protocol === "wss:" ? "https:" : "http:";
    url.pathname = "";
    return url.toString().replace(/\/$/, "");
  }
  if (typeof window === "undefined") return "";
  return `${window.location.protocol}//${window.location.hostname}:8080`;
}

/**
 * Whether this page uses WebRTC (the default). ?rtc=ws, or
 * NEXT_PUBLIC_AGENT_TRANSPORT=websocket site-wide, falls back to the older
 * WebSocket transport, which the agent still serves.
 */
export function wantsRtc(): boolean {
  if (typeof window !== "undefined") {
    const choice = new URLSearchParams(window.location.search).get("rtc");
    if (choice === "ws") return false;
    if (choice === "cf") return true;
  }
  return process.env.NEXT_PUBLIC_AGENT_TRANSPORT !== "websocket";
}

export type RtcHandlers = AgentHandlers & {
  /** The agent's face as a playable stream; null when the call ends. */
  onStream?: (stream: MediaStream | null, video: boolean) => void;
};

/**
 * Cloudflare gives the voice and the face separate stream ids, and the browser
 * only keeps audio and video in step (lip sync) within one stream. Put both
 * tracks of the offer in the first track's stream.
 */
function oneStream(sdp: string): string {
  const first = /^a=msid:(\S+) /m.exec(sdp)?.[1];
  return first ? sdp.replace(/^a=msid:\S+ /gm, `a=msid:${first} `) : sdp;
}

/** With ?stats=1: logs what the browser sees of the face video every 2 s. */
function logStats(pc: RTCPeerConnection): () => void {
  if (new URLSearchParams(window.location.search).get("stats") !== "1") return () => undefined;
  const last: Record<string, number> = {};
  const timer = setInterval(async () => {
    const stats = await pc.getStats();
    stats.forEach((r) => {
      if (r.type !== "inbound-rtp") return;
      const now: Record<string, number> = {
        frames: r.framesDecoded ?? 0,
        dropped: r.framesDropped ?? 0,
        freezes: r.freezeCount ?? 0,
        freezeS: r.totalFreezesDuration ?? 0,
        jb: r.jitterBufferDelay ?? 0,
        jbN: r.jitterBufferEmittedCount ?? 0,
        lost: r.packetsLost ?? 0,
        nack: r.nackCount ?? 0,
        pli: r.pliCount ?? 0,
      };
      const key = r.kind as string;
      const prev = (last[`${key}.jbN`] !== undefined
        ? Object.fromEntries(Object.keys(now).map((k) => [k, last[`${key}.${k}`]]))
        : now) as Record<string, number>;
      const jbMs = now.jbN > prev.jbN ? ((now.jb - prev.jb) / (now.jbN - prev.jbN)) * 1000 : 0;
      if (key === "video") {
        console.log(
          `[rtc] video ${r.frameWidth}x${r.frameHeight} ${r.framesPerSecond ?? 0}fps ` +
            `decoded+${now.frames - prev.frames} dropped+${now.dropped - prev.dropped} ` +
            `freezes+${now.freezes - prev.freezes} (${(now.freezeS - prev.freezeS).toFixed(2)}s) ` +
            `jitterbuf ${jbMs.toFixed(0)}ms lost+${now.lost - prev.lost} nack+${now.nack - prev.nack} pli+${now.pli - prev.pli}`,
        );
      } else {
        console.log(`[rtc] audio jitterbuf ${jbMs.toFixed(0)}ms lost+${now.lost - prev.lost}`);
      }
      for (const [k, v] of Object.entries(now)) last[`${key}.${k}`] = v;
    });
  }, 2000);
  return () => clearInterval(timer);
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    let message = `Connection setup failed (${response.status})`;
    try {
      message = (await response.json()).error ?? message;
    } catch {
      // Not JSON: keep the generic message.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export class RtcClient {
  private session: AbortController | null = null;
  private push: RTCPeerConnection | null = null;
  private pull: RTCPeerConnection | null = null;
  private mic: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private stream: MediaStream | null = null;
  private video = true;
  private state: AgentState = "idle";
  private listeningTimer: ReturnType<typeof setTimeout> | null = null;
  private stopStats: (() => void) | null = null;
  private stopped = false;

  constructor(private handlers: RtcHandlers = {}) {}

  // Flow (7): the whole connection sequence: mic permission, session, publish + subscribe.
  async start(): Promise<void> {
    this.stopped = false;
    this.setState("connecting");
    try {
      // Ask for the mic first: if the visitor says no, no agent is started.
      // Flow (8): mic permission first; if the visitor refuses, nothing starts on the server.
      this.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      // Flow (9): POST /session (agent/app.py, Flow 13); resolves with the conversation id.
      const id = await this.openSession();
      const base = `${agentHttpUrl()}/rtc/${id}`;
      // Flow (12): send the mic (Flow 22) and receive voice + face (Flow 31) in parallel.
      await Promise.all([this.publish(base), this.subscribe(base)]);
    } catch (error) {
      if (!this.stopped) {
        const message =
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Microphone access is needed to talk to the agent"
            : error instanceof Error
              ? error.message
              : "Could not start the agent";
        this.fail(message);
        await this.stop(true);
      }
      throw error;
    }
  }

  /** Opens the session stream and resolves with the id from its first event. */
  private openSession(): Promise<string> {
    const controller = new AbortController();
    this.session = controller;
    return new Promise((resolve, reject) => {
      let settled = false;
      const run = async () => {
        const avatar = avatarName();
        const query = avatar === "dhruv" ? "" : `?avatar=${avatar}`;
        const response = await fetch(`${agentHttpUrl()}/session${query}`, {
          method: "POST",
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          let message = "Could not reach the agent";
          try {
            message = (await response.json()).error ?? message;
          } catch {
            // Not JSON: keep the generic message.
          }
          throw new Error(message);
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let end: number;
          while ((end = buffer.indexOf("\n\n")) >= 0) {
            const chunk = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const data = chunk
              .split("\n")
              .filter((line) => line.startsWith("data: "))
              .map((line) => line.slice(6))
              .join("");
            if (!data) continue; // keep-alive comment
            const event = JSON.parse(data) as ServerEvent;
            // Flow (10): the first SSE event is the agent's conversation id (not a Cloudflare id); later events go to handleEvent() (Flow 55).
            if (event.type === "session") {
              if (!settled) {
                settled = true;
                resolve(event.id);
              }
            } else {
              this.handleEvent(event);
            }
          }
        }
        // The agent finished (or Cloud Run dropped the stream): end the call.
        if (!this.stopped) void this.stop();
      };
      run().catch((error: unknown) => {
        if (!settled) {
          settled = true;
          reject(error instanceof Error ? error : new Error("Could not reach the agent"));
        } else if (!this.stopped) {
          void this.stop();
        }
      });
    });
  }

  private newPeerConnection(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS, bundlePolicy: "max-bundle" });
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" && !this.stopped) {
        this.fail("The connection to the agent was lost");
        void this.stop(true);
      }
    });
    return pc;
  }

  /** Sends the microphone to Cloudflare. */
  // Flow (22): first peer connection: send-only mic, STUN at stun.cloudflare.com, then an SDP offer.
  private async publish(base: string): Promise<void> {
    const pc = this.newPeerConnection();
    this.push = pc;
    const track = this.mic!.getAudioTracks()[0];
    const transceiver = pc.addTransceiver(track, { direction: "sendonly" });
    await pc.setLocalDescription(await pc.createOffer());
    // Flow (23): the offer goes to Cloud Run, never to Cloudflare: only Cloud Run holds the API token (app.py, Flow 24).
    const { sdp } = await postJson<{ sdp: string }>(`${base}/publish`, {
      sdp: pc.localDescription!.sdp,
      mid: transceiver.mid,
    });
    // Flow (26): with Cloudflare's answer applied, ICE + DTLS run directly with Cloudflare and the mic audio flows (Flow 27: wait for connected).
    await pc.setRemoteDescription({ type: "answer", sdp });
    // Only now can the agent pull the mic: pulled before any audio reached
    // Cloudflare, it gets an empty track and never hears the visitor.
    await new Promise<void>((resolve, reject) => {
      if (pc.connectionState === "connected") return resolve();
      const timer = setTimeout(() => reject(new Error("Could not connect the microphone")), 15000);
      pc.addEventListener("connectionstatechange", () => {
        if (pc.connectionState === "connected") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    // Flow (28): tell the agent the mic is live; it pulls it now (cf_transport.py subscribe_mic, Flow 30).
    await postJson(`${base}/mic`);
  }

  /** Receives the agent's voice and face from Cloudflare. */
  // Flow (31): second peer connection: receives the agent's voice (to <audio>) and face (to onStream -> AvatarStage).
  private async subscribe(base: string): Promise<void> {
    const pc = this.newPeerConnection();
    this.pull = pc;
    pc.addEventListener("track", (event) => {
      if (event.track.kind === "audio") {
        const audio = new Audio();
        audio.autoplay = true;
        audio.srcObject = new MediaStream([event.track]);
        void audio.play().catch(() => undefined);
        this.audio = audio;
      } else {
        this.stream = new MediaStream([event.track]);
        this.handlers.onStream?.(this.stream, this.video);
      }
    });
    // Flow (32): Cloud Run pulls the agent's voice + face into a new Cloudflare session (Flow 34); here Cloudflare makes the offer.
    const offer = await postJson<{ session: string; sdp: string }>(`${base}/subscribe`);
    // Flow (35): oneStream() puts voice and face in one media stream, so Chrome keeps the lips in sync.
    await pc.setRemoteDescription({ type: "offer", sdp: oneStream(offer.sdp) });
    this.stopStats = logStats(pc);
    await pc.setLocalDescription(await pc.createAnswer());
    // Flow (36): our answer goes back through Cloud Run to Cloudflare (app.py, Flow 37).
    await postJson(`${base}/subscribe/answer`, {
      session: offer.session,
      sdp: pc.localDescription!.sdp,
    });
  }

  // Flow (55, 70): SSE events from the agent: preparing / ready (GPU warm-up), state (speaking / listening), transcript, closed, error.
  private handleEvent(event: ServerEvent): void {
    switch (event.type) {
      case "preparing":
        this.setState("preparing");
        break;
      case "ready":
        this.setState("listening");
        break;
      case "state":
        if (this.listeningTimer) {
          clearTimeout(this.listeningTimer);
          this.listeningTimer = null;
        }
        if (event.state === "speaking") {
          const video = event.video !== false;
          if (video !== this.video) {
            this.video = video;
            this.handlers.onStream?.(this.stream, video);
          }
          this.setState("speaking");
        } else {
          this.listeningTimer = setTimeout(() => {
            this.listeningTimer = null;
            if (this.state === "speaking") this.setState("listening");
          }, LISTENING_DELAY_MS);
        }
        break;
      case "transcript":
        this.handlers.onTranscript?.({ role: event.role, text: event.text });
        break;
      case "closed": {
        const failed = this.state === "error";
        void this.stop(failed);
        break;
      }
      case "error":
        this.fail(event.message);
        break;
      case "ended":
        void this.stop(this.state === "error");
        break;
    }
  }

  private setState(state: AgentState): void {
    this.state = state;
    this.handlers.onState?.(state);
  }

  private fail(message: string): void {
    this.handlers.onError?.(message);
    this.setState("error");
  }

  /** Ends the call. keepError leaves an "error" state on screen. */
  // Flow (74): close both peer connections, stop the mic and end the session stream.
  async stop(keepError = false): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    if (this.listeningTimer) {
      clearTimeout(this.listeningTimer);
      this.listeningTimer = null;
    }
    this.session?.abort();
    this.session = null;
    this.stopStats?.();
    this.stopStats = null;
    this.push?.close();
    this.pull?.close();
    this.push = this.pull = null;
    this.mic?.getTracks().forEach((track) => track.stop());
    this.mic = null;
    if (this.audio) {
      this.audio.pause();
      this.audio.srcObject = null;
      this.audio = null;
    }
    this.stream = null;
    this.handlers.onStream?.(null, false);
    if (keepError) this.setState("error");
    else if (this.state !== "error") this.setState("idle");
  }
}
