"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AgentClient,
  type AgentState,
  type AgentTranscript,
} from "@/lib/agentClient";
import type { AvatarFrameBuffer, PlaybackClock } from "@/lib/avatarSync";
import { DailyClient, wantsDaily } from "@/lib/dailyClient";

/** Keeps the transcript panel bounded; older turns scroll out of relevance. */
const MAX_TRANSCRIPT_ENTRIES = 20;

export function useAgent() {
  const [state, setState] = useState<AgentState>("idle");
  const [transcript, setTranscript] = useState<AgentTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const clientRef = useRef<AgentClient | DailyClient | null>(null);
  /** WebRTC only: the agent's face as a video stream, and whether to show it. */
  const [stream, setStream] = useState<{ media: MediaStream; video: boolean } | null>(null);

  // Held in state rather than read off the ref so the renderer re-mounts its
  // draw loop when a conversation starts, and unmounts it when one ends.
  const [video, setVideo] = useState<{
    frameBuffer: AvatarFrameBuffer;
    clock: PlaybackClock;
  } | null>(null);

  const stop = useCallback(async () => {
    await clientRef.current?.stop();
    clientRef.current = null;
    setVideo(null);
    setStream(null);
  }, []);

  const start = useCallback(async () => {
    if (clientRef.current) return;
    setError(null);
    setTranscript([]);

    const handlers = {
      onState: (next: AgentState) => {
        setState(next);
        // A conversation the server ended (idle, error, time limit) must
        // release the client, or the next Start is ignored by the guard above
        // and only a page refresh brings the agent back.
        if ((next === "idle" || next === "error") && clientRef.current === client) {
          clientRef.current = null;
          setVideo(null);
          setStream(null);
        }
      },
      onTranscript: (entry: AgentTranscript) =>
        setTranscript((prev) => [...prev, entry].slice(-MAX_TRANSCRIPT_ENTRIES)),
      onError: setError,
      onStream: (media: MediaStream | null, video: boolean) =>
        setStream(media ? { media, video } : null),
    };
    const client: AgentClient | DailyClient = wantsDaily()
      ? new DailyClient(handlers)
      : new AgentClient(handlers);
    clientRef.current = client;

    try {
      await client.start();
      if (client instanceof AgentClient) {
        const clock = client.playbackClock;
        if (clock) setVideo({ frameBuffer: client.frameBuffer, clock });
      }
    } catch {
      // The client already reported the reason through onError.
      clientRef.current = null;
    }
  }, []);

  // Release the microphone if the widget unmounts mid-conversation.
  useEffect(() => {
    return () => {
      void clientRef.current?.stop();
      clientRef.current = null;
    };
  }, []);

  const active = state !== "idle" && state !== "error";

  return { state, transcript, error, active, video, stream, start, stop };
}
