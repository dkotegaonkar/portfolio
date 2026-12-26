/**
 * Browser client for the voice agent over WebRTC (Daily).
 *
 * Same job and same events as AgentClient (lib/agentClient.ts), different
 * transport:
 *
 *   1. POST {agent}/session. The response is a server-sent event stream that
 *      stays open for the whole conversation: its first event is the private
 *      Daily room and this visitor's token; closing it ends the agent.
 *   2. Join the room with the microphone on. The agent is the other
 *      participant: its voice arrives as an audio track and its face as a
 *      video track, already in sync, so there is nothing to schedule here.
 *   3. The agent's events (preparing, ready, state, transcript, error,
 *      closed) arrive as Daily app messages, in the same JSON as before.
 *
 * The agent mutes the microphone itself while it speaks (agent/bot.py
 * MicGate), so the mic simply stays on.
 */
import Daily, {
  type DailyCall,
  type DailyEventObjectAppMessage,
  type DailyEventObjectTrack,
} from "@daily-co/daily-js";
import type { AgentHandlers, AgentState } from "./agentClient";

/**
 * Keep showing the live face a moment after "listening": the event arrives on
 * the data channel, a little ahead of the last of the voice, which sits in the
 * browser's audio buffer.
 */
const LISTENING_DELAY_MS = 300;

type ServerEvent =
  | { type: "preparing" }
  | { type: "ready" }
  | { type: "state"; state: "listening" | "speaking"; turn: number; video?: boolean }
  | { type: "transcript"; role: "user" | "agent"; text: string }
  | { type: "closed"; reason: string }
  | { type: "error"; message: string };

/** The agent's HTTP base URL, derived from the WebSocket URL the site already has. */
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

/** Whether this page should use WebRTC: ?rtc=daily, or the site-wide setting. */
export function wantsDaily(): boolean {
  if (process.env.NEXT_PUBLIC_AGENT_TRANSPORT === "daily") return true;
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("rtc") === "daily";
}

export type DailyHandlers = AgentHandlers & {
  /** The agent's face as a playable stream; null when the call ends. */
  onStream?: (stream: MediaStream | null, video: boolean) => void;
};

export class DailyClient {
  private call: DailyCall | null = null;
  private session: AbortController | null = null;
  private audio: HTMLAudioElement | null = null;
  private stream: MediaStream | null = null;
  private video = true;
  private state: AgentState = "idle";
  private listeningTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(private handlers: DailyHandlers = {}) {}

  async start(): Promise<void> {
    this.stopped = false;
    this.setState("connecting");
    try {
      const room = await this.openSession();
      await this.join(room.url, room.token);
    } catch (error) {
      if (!this.stopped) {
        this.fail(error instanceof Error ? error.message : "Could not start the agent");
      }
      throw error;
    }
  }

  /** Opens the session stream and resolves with the room from its first event. */
  private openSession(): Promise<{ url: string; token: string }> {
    const controller = new AbortController();
    this.session = controller;
    return new Promise((resolve, reject) => {
      let settled = false;
      const run = async () => {
        const response = await fetch(`${agentHttpUrl()}/session`, {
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
            const event = JSON.parse(data) as { type: string; url?: string; token?: string };
            if (event.type === "room" && !settled) {
              settled = true;
              resolve({ url: event.url!, token: event.token! });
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

  private async join(url: string, token: string): Promise<void> {
    const call = Daily.createCallObject({
      audioSource: true,
      videoSource: false,
      startVideoOff: true,
    });
    this.call = call;

    call.on("track-started", (event: DailyEventObjectTrack) => {
      if (!event.participant || event.participant.local) return;
      if (event.type === "audio") {
        const audio = new Audio();
        audio.autoplay = true;
        audio.srcObject = new MediaStream([event.track]);
        void audio.play().catch(() => undefined);
        this.audio = audio;
      } else if (event.type === "video") {
        this.stream = new MediaStream([event.track]);
        this.handlers.onStream?.(this.stream, this.video);
      }
    });
    call.on("app-message", (event: DailyEventObjectAppMessage<ServerEvent>) => {
      if (event.data && typeof event.data === "object") this.handleEvent(event.data);
    });
    call.on("left-meeting", () => {
      if (!this.stopped) void this.stop();
    });
    call.on("error", (event) => {
      if (!this.stopped) this.fail(event?.errorMsg ?? "Connection lost");
    });

    await call.join({ url, token });
  }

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

  private setState(state: AgentState): void {
    this.state = state;
    this.handlers.onState?.(state);
  }

  private fail(message: string): void {
    this.handlers.onError?.(message);
    this.setState("error");
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    if (this.listeningTimer) {
      clearTimeout(this.listeningTimer);
      this.listeningTimer = null;
    }
    this.session?.abort();
    this.session = null;
    const call = this.call;
    this.call = null;
    if (call) {
      await call.leave().catch(() => undefined);
      await call.destroy().catch(() => undefined);
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.srcObject = null;
      this.audio = null;
    }
    this.stream = null;
    this.handlers.onStream?.(null, false);
    if (this.state !== "error") this.setState("idle");
  }
}
