"use client";

import { useEffect, useState } from "react";
import { useAgentContext } from "@/components/agent/AgentProvider";
import { identity } from "@/content/site";
import type { AgentState } from "@/lib/agentClient";

const AGENT_LABEL: Record<AgentState, string> = {
  idle: "agent: ready",
  connecting: "agent: connecting",
  preparing: "agent: waking up",
  listening: "agent: listening",
  thinking: "agent: thinking",
  speaking: "agent: speaking",
  error: "agent: error",
};

/** The editor's status bar, pinned to the bottom of the window. */
export function StatusBar() {
  const { state } = useAgentContext();
  const [time, setTime] = useState<string | null>(null);

  // Local time in Mumbai, so a visitor abroad knows whether a reply today is
  // likely. Rendered only on the client: the server's clock and zone would
  // otherwise disagree with the browser's on hydration.
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: identity.timeZone,
    });
    const tick = () => setTime(fmt.format(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const live = state !== "idle" && state !== "error";

  return (
    <footer className="dev-only fixed inset-x-0 bottom-0 z-40 border-t border-line bg-elev/95 backdrop-blur">
      <div className="flex h-8 items-center gap-4 px-3 font-mono text-[11px] text-faint sm:px-4">
        <span className="flex items-center gap-1.5 text-muted">
          <span aria-hidden className="text-accent">⎇</span> main
        </span>
        <span className="flex items-center gap-1.5" aria-live="polite">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              state === "error"
                ? "bg-syn-err"
                : live
                  ? "bg-accent"
                  : "bg-line-strong"
            }`}
          />
          {AGENT_LABEL[state]}
        </span>
        <span className="ml-auto hidden sm:inline">
          © {new Date().getFullYear()} {identity.name}
        </span>
        <span className="hidden md:inline">{identity.location}</span>
        {time && <span className="text-muted">{time} IST</span>}
      </div>
    </footer>
  );
}

/** The professional view's footer: a plain sign-off instead of a status bar. */
export function ProFooter() {
  return (
    <footer className="pro-only border-t border-line py-8">
      <div className="container-page flex flex-col items-center justify-between gap-2 text-sm text-faint sm:flex-row">
        <p>
          © {new Date().getFullYear()} {identity.name}
        </p>
        <p>{identity.location}</p>
      </div>
    </footer>
  );
}
