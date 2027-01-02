"use client";

import { useEffect, useRef, useState } from "react";
import { AvatarStage, type AvatarState } from "@/components/avatar/AvatarStage";
import { Window } from "@/components/term/Window";
import type { AgentState } from "@/lib/agentClient";
import { avatarAsset, useAvatarName } from "@/lib/avatar";
import { useAgentContext } from "./AgentProvider";

/**
 * The live avatar, as a pane in the hero.
 *
 * Scrolled out of view mid-conversation, the same element turns into a docked
 * mini player in the corner rather than a second copy: the canvas draw loop
 * and the idle video keep running untouched, and the visitor can keep talking
 * while they read the rest of the page. Out of view with no conversation, a
 * small launcher takes its place.
 */
// Flow (3b): the panel's "start conversation" button calls start() / stop() on the same shared agent.
export function AgentPanel() {
  const { state, transcript, error, active, video, stream, start, stop } =
    useAgentContext();
  const avatar = useAvatarName();
  const anchorRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [height, setHeight] = useState<number>();
  const [dockOpen, setDockOpen] = useState(false);

  useEffect(() => {
    const el = anchorRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Remember the pane's height before it leaves, so the hero keeps its
        // size while the pane is docked; otherwise the page above the viewport
        // shrinks and the visitor's scroll position jumps.
        if (entry.isIntersecting) setHeight(undefined);
        else setHeight(el.offsetHeight);
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setDockOpen(false);
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [transcript]);

  const docked = !inView && (active || dockOpen);
  const showLauncher = !inView && !docked;
  const busy = state === "connecting" || state === "preparing";

  const close = () => {
    if (active) void stop();
    setDockOpen(false);
  };

  return (
    <>
      <div
        ref={anchorRef}
        id="talk"
        style={{ height: docked ? height : undefined }}
      >
        <div
          className={
            docked
              ? "animate-rise fixed right-3 bottom-11 z-50 w-[min(17rem,calc(100vw-1.5rem))] sm:right-5"
              : "relative"
          }
        >
          <Window
            title={docked ? "dhruv.live" : "dhruv.live — talk to me"}
            proTitle={docked ? "Dhruv · AI avatar" : "Talk to my AI avatar"}
            bodyClassName={docked ? "p-3" : "p-4 sm:p-5"}
            meta={
              docked ? (
                <button
                  type="button"
                  onClick={close}
                  aria-label={active ? "End conversation" : "Close"}
                  className="font-mono text-xs text-faint hover:text-fg"
                >
                  ✕
                </button>
              ) : (
                <LiveDot state={state} />
              )
            }
          >
            <AvatarStage
              state={toAvatarState(state)}
              idleSrc={avatarAsset("idle.mp4", avatar)}
              posterSrc={avatarAsset("poster.png", avatar)}
              frameBuffer={video?.frameBuffer}
              clock={video?.clock}
              liveStream={stream?.video ? stream.media : null}
            />

            {transcript.length > 0 ? (
              <div
                ref={logRef}
                aria-live="polite"
                className={`mt-3 space-y-1.5 overflow-y-auto pr-1 font-mono text-[12.5px] leading-relaxed pro:font-sans pro:text-[13.5px] ${
                  docked ? "max-h-20" : "max-h-36"
                }`}
              >
                {transcript.map((entry, i) => (
                  <p key={i} className="text-pretty">
                    <span
                      className={
                        entry.role === "agent" ? "text-accent" : "text-accent-2"
                      }
                    >
                      <span className="dev-only">
                        {entry.role === "agent" ? "dhruv>" : "you>"}
                      </span>
                      <span className="pro-only font-medium">
                        {entry.role === "agent" ? "Dhruv:" : "You:"}
                      </span>
                    </span>{" "}
                    <span
                      className={entry.role === "agent" ? "text-fg" : "text-muted"}
                    >
                      {entry.text}
                    </span>
                  </p>
                ))}
              </div>
            ) : (
              !docked && (
                <p className="mt-4 text-sm leading-relaxed text-muted text-pretty">
                  An AI version of me, with my face. Ask about my work at
                  Mple.AI, the stack behind this site, or what I&apos;m looking
                  for next. You can interrupt it any time.
                </p>
              )
            )}

            {error && (
              <p className="mt-3 rounded-md border border-line bg-elev px-3 py-2 font-mono text-[11px] text-muted">
                <span className="text-syn-err">error:</span> {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => (active ? void stop() : void start())}
              disabled={busy}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 font-mono text-[13px] transition-colors disabled:opacity-60 pro:rounded-full pro:font-sans pro:text-sm pro:font-medium ${
                active
                  ? "border border-line-strong text-fg hover:border-syn-err hover:text-syn-err"
                  : "bg-accent text-on-accent hover:bg-accent/90"
              }`}
            >
              <span className="dev-only">{BUTTON_COPY[state]}</span>
              <span className="pro-only">{PRO_BUTTON_COPY[state]}</span>
            </button>

            {!docked && (
              <p className="mt-2.5 text-center font-mono text-[10.5px] text-faint pro:font-sans pro:text-xs pro:first-letter:uppercase">
                {busy
                  ? "first start can take ~10s while the GPU wakes up"
                  : active
                    ? "speak naturally · interrupt any time"
                    : "uses your microphone"}
              </p>
            )}
          </Window>
        </div>
      </div>

      {showLauncher && (
        <button
          type="button"
          onClick={() => setDockOpen(true)}
          className="animate-rise fixed right-3 bottom-11 z-50 flex items-center gap-2.5 rounded-full border border-line-strong bg-surface/95 py-1.5 pr-4 pl-1.5 shadow-2xl shadow-black/50 backdrop-blur transition-transform hover:-translate-y-0.5 sm:right-5"
        >
          <span className="relative">
            <span className="animate-pulse-ring absolute inset-0 rounded-full bg-accent/40" />
            <img
              src={avatarAsset("poster.png", avatar)}
              alt=""
              className="relative h-9 w-9 rounded-full object-cover"
            />
          </span>
          <span className="font-mono text-[12px] text-fg pro:font-sans pro:text-[13px] pro:font-medium">
            <span className="dev-only">talk to me</span>
            <span className="pro-only">Talk to my AI avatar</span>
          </span>
        </button>
      )}
    </>
  );
}

const PRO_BUTTON_COPY: Record<AgentState, string> = {
  idle: "Start conversation",
  connecting: "Connecting…",
  preparing: "Waking the avatar…",
  listening: "End conversation",
  speaking: "End conversation",
  thinking: "End conversation",
  error: "Try again",
};

function LiveDot({ state }: { state: AgentState }) {
  const on = state !== "idle" && state !== "error";
  return (
    <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-faint uppercase pro:font-sans pro:text-[11px] pro:tracking-normal pro:normal-case">
      <span
        className={`h-1.5 w-1.5 rounded-full ${on ? "bg-accent" : "bg-line-strong"}`}
      />
      {on ? "Live" : "Ready"}
    </span>
  );
}

const BUTTON_COPY: Record<AgentState, string> = {
  idle: "▶ start conversation",
  connecting: "connecting…",
  preparing: "waking the avatar…",
  listening: "■ end conversation",
  speaking: "■ end conversation",
  thinking: "■ end conversation",
  error: "↻ try again",
};

function toAvatarState(state: AgentState): AvatarState {
  return state === "error" ? "idle" : state;
}
