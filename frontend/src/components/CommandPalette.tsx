"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAgentContext } from "@/components/agent/AgentProvider";
import { identity, nav } from "@/content/site";
import { OPEN_PALETTE_EVENT } from "./Nav";

type Command = {
  id: string;
  label: string;
  hint: string;
  run: () => void;
};

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

/** ⌘K / Ctrl+K: jump to a section, start the agent, or open a link. */
export function CommandPalette() {
  const { start, active } = useAgentContext();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const commands = useMemo<Command[]>(
    () => [
      {
        id: "talk",
        label: "Talk to Dhruv's avatar",
        hint: "agent",
        run: () => {
          if (!active) void start();
        },
      },
      ...nav.map((item) => ({
        id: `go-${item.id}`,
        label: `Go to ${item.label}`,
        hint: item.file,
        run: () => scrollTo(item.id),
      })),
      {
        id: "resume",
        label: "Open resume (PDF)",
        hint: "resume.pdf",
        run: () => window.open(identity.resumeUrl, "_blank", "noopener"),
      },
      {
        id: "email",
        label: "Copy email address",
        hint: identity.email,
        run: () => void navigator.clipboard?.writeText(identity.email),
      },
      {
        id: "github",
        label: "Open GitHub",
        hint: "github.com",
        run: () => window.open(identity.github, "_blank", "noopener"),
      },
      {
        id: "linkedin",
        label: "Open LinkedIn",
        hint: "linkedin",
        run: () => window.open(identity.linkedin, "_blank", "noopener"),
      },
    ],
    [active, start],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) =>
      `${c.label} ${c.hint}`.toLowerCase().includes(q),
    );
  }, [commands, query]);

  const show = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setIndex(0);
    setOpen(true);
  }, []);

  const hide = useCallback(() => {
    setOpen(false);
    returnFocus.current?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) hide();
        else show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, show);
    };
  }, [open, show, hide]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const runAt = (i: number) => {
    const cmd = results[i];
    if (!cmd) return;
    hide();
    cmd.run();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-4 pt-[15vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) hide();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="animate-rise w-full max-w-lg overflow-hidden rounded-card border border-line-strong bg-surface shadow-2xl shadow-black/60"
      >
        <div className="flex items-center gap-2 border-b border-line px-4">
          <span className="font-mono text-accent">›</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") hide();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                runAt(index);
              }
            }}
            placeholder="Type a command…"
            aria-label="Command"
            className="h-12 flex-1 bg-transparent font-mono text-sm text-fg outline-none placeholder:text-faint"
          />
          <kbd className="rounded border border-line bg-elev px-1.5 py-0.5 font-mono text-[10px] text-faint">
            esc
          </kbd>
        </div>
        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 && (
            <li className="px-3 py-3 font-mono text-[12px] text-faint">
              command not found: {query}
            </li>
          )}
          {results.map((cmd, i) => (
            <li
              key={cmd.id}
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onClick={() => runAt(i)}
              className={`flex cursor-pointer items-center justify-between gap-4 rounded-md px-3 py-2.5 text-sm ${
                i === index ? "bg-elev text-fg" : "text-muted"
              }`}
            >
              <span>{cmd.label}</span>
              <span className="truncate font-mono text-[11px] text-faint">
                {cmd.hint}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
