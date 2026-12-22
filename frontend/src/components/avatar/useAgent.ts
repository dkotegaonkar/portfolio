"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AgentClient,
  type AgentState,
  type AgentTranscript,
} from "@/lib/agentClient";
import type { AvatarFrameBuffer, PlaybackClock } from "@/lib/avatarSync";

/** Keeps the transcript panel bounded; older turns scroll out of relevance. */
const MAX_TRANSCRIPT_ENTRIES = 20;

export function useAgent() {
  const [state, setState] = useState<AgentState>("idle");
  const [transcript, setTranscript] = useState<AgentTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const clientRef = useRef<AgentClient | null>(null);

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
  }, []);

  const start = useCallback(async () => {
    if (clientRef.current) return;
    setError(null);
    setTranscript([]);

    const client = new AgentClient({
      onState: (next) => {
        setState(next);
        // A conversation the server ended (idle, error, time limit) must
        // release the client, or the next Start is ignored by the guard above
        // and only a page refresh brings the agent back.
        if ((next === "idle" || next === "error") && clientRef.current === client) {
          clientRef.current = null;
          setVideo(null);
        }
      },
      onTranscript: (entry) =>
        setTranscript((prev) => [...prev, entry].slice(-MAX_TRANSCRIPT_ENTRIES)),
      onError: setError,
    });
    clientRef.current = client;

    try {
      await client.start();
      const clock = client.playbackClock;
      if (clock) setVideo({ frameBuffer: client.frameBuffer, clock });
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

  return { state, transcript, error, active, video, start, stop };
}
