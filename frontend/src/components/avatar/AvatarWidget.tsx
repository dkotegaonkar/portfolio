"use client";

import { useEffect, useRef, useState } from "react";
import { identity } from "@/content/site";
import { AvatarStage, type AvatarState } from "./AvatarStage";
import { useAgent } from "./useAgent";
import type { AgentState } from "@/lib/agentClient";

/**
 * Floating avatar bubble — the shape the embeddable widget will eventually
 * take, so one component can serve both this site and the `<script>` embed.
 */
export function AvatarWidget() {
  const [open, setOpen] = useState(false);
  const { state, transcript, error, active, video, start, stop } = useAgent();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  // Escape closes the panel and returns focus to the button that opened it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Closing the panel must end the call — otherwise the mic stays live and the
  // session keeps billing while the visitor thinks they hung up.
  useEffect(() => {
    if (!open && active) void stop();
  }, [open, active, stop]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [transcript]);

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open && (
        <div
          role="dialog"
          aria-label={`Talk to ${identity.name}`}
          className="animate-rise w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-4 shadow-2xl shadow-black/50"
        >
          <AvatarStage
            state={toAvatarState(state)}
            idleSrc="/avatar/idle.mp4"
            frameBuffer={video?.frameBuffer}
            clock={video?.clock}
          />

          {transcript.length > 0 ? (
            <div
              ref={logRef}
              className="mt-4 max-h-32 space-y-2 overflow-y-auto pr-1"
              aria-live="polite"
            >
              {transcript.map((entry, i) => (
                <p
                  key={i}
                  className={`text-sm leading-relaxed text-pretty ${
                    entry.role === "agent" ? "text-fg" : "text-muted"
                  }`}
                >
                  {entry.role === "user" && (
                    <span className="label-mono mr-1.5 text-[10px]">you</span>
                  )}
                  {entry.text}
                </p>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-muted text-pretty">
              Ask me about my work, my stack, or what I&apos;m looking for next.
            </p>
          )}

          {error && (
            <p className="mt-3 rounded-lg border border-line bg-elev px-3 py-2 text-xs text-muted">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => (active ? void stop() : void start())}
            disabled={state === "connecting" || state === "preparing"}
            className={`mt-4 w-full rounded-full px-4 py-2.5 text-sm font-medium transition-opacity disabled:opacity-50 ${
              active
                ? "border border-line-strong text-fg"
                : "bg-accent text-[#04120f]"
            }`}
          >
            {BUTTON_COPY[state]}
          </button>

          <p className="label-mono mt-3 text-center text-[10px]">
            {state === "preparing"
              ? "First start takes a few seconds"
              : active
                ? "Interrupt me any time"
                : "Uses your microphone"}
          </p>
        </div>
      )}

      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close chat" : `Talk to ${identity.name}`}
        className="group relative grid h-14 w-14 place-items-center rounded-full border border-line-strong bg-surface transition-transform hover:-translate-y-0.5"
      >
        {!open && (
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-accent/30" />
        )}
        {open ? (
          <span className="relative font-mono text-sm text-accent">✕</span>
        ) : (
          // The same still the stage warms up behind, so the launcher and the
          // avatar it opens are recognisably one person rather than a monogram
          // that turns into a face.
          <img
            src="/avatar/poster.png"
            alt=""
            className="relative h-12 w-12 rounded-full object-cover"
          />
        )}
      </button>
    </div>
  );
}

const BUTTON_COPY: Record<AgentState, string> = {
  idle: "Start talking",
  connecting: "Connecting…",
  preparing: "Warming up the avatar…",
  listening: "End conversation",
  speaking: "End conversation",
  thinking: "End conversation",
  error: "Try again",
};

function toAvatarState(state: AgentState): AvatarState {
  return state === "error" ? "idle" : state;
}
