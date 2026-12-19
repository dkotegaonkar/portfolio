"use client";

import { useEffect, useState } from "react";
import { identity, nav } from "@/content/site";
import { ViewToggle } from "./ViewSwitch";

/** Opens the command palette; CommandPalette listens for it. */
export const OPEN_PALETTE_EVENT = "palette:open";

/**
 * Top bar for both views. Developer: an editor tab bar, one tab per section.
 * Professional: name, plain section links and a résumé button. The view
 * switch sits in the same place in both, so it is always one click away.
 */
export function Nav() {
  const [activeId, setActiveId] = useState<string>("top");

  useEffect(() => {
    const sections = nav
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    // A section counts as current once it crosses the upper third of the
    // viewport, so the tab changes as a heading reaches reading position.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        }
      },
      { rootMargin: "-30% 0px -65% 0px" },
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-bg/85 backdrop-blur-md">
      <nav
        aria-label="Primary"
        className="container-page flex h-12 items-center gap-3 pro:h-16"
      >
        {/* ── developer: editor tabs ───────────────────────────────────── */}
        <a
          href="#top"
          className="dev-only shrink-0 font-mono text-[13px] text-fg transition-colors hover:text-accent"
        >
          <span className="text-accent">~/</span>
          {identity.handle}
        </a>
        <span aria-hidden className="dev-only h-5 w-px shrink-0 bg-line" />
        <div className="dev-only no-scrollbar -mb-px flex h-12 min-w-0 flex-1 items-end overflow-x-auto">
          {nav.map((item) => {
            const active = item.id === activeId;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={active ? "location" : undefined}
                className={`flex h-10 shrink-0 items-center gap-2 border-x border-t px-3 font-mono text-[12px] transition-colors sm:px-4 ${
                  active
                    ? "rounded-t-md border-line bg-surface text-fg"
                    : "border-transparent text-faint hover:text-muted"
                }`}
              >
                <FileDot file={item.file} />
                {item.file}
              </a>
            );
          })}
        </div>

        {/* ── professional: name and section links ─────────────────────── */}
        <a
          href="#top"
          className="pro-only shrink-0 font-serif text-lg tracking-tight text-fg"
        >
          {identity.name}
        </a>
        <div className="pro-only no-scrollbar hidden min-w-0 flex-1 items-center justify-center gap-7 overflow-x-auto lg:flex">
          {nav.slice(1).map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={item.id === activeId ? "location" : undefined}
              className={`text-sm transition-colors ${
                item.id === activeId ? "text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {item.label}
            </a>
          ))}
        </div>
        <span className="pro-only flex-1 lg:hidden" />

        <ViewToggle />

        <a
          href={identity.resumeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pro-only hidden shrink-0 rounded-full bg-fg px-4 py-2 text-[13px] font-medium text-bg transition-opacity hover:opacity-85 sm:inline-flex"
        >
          Résumé
        </a>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
          className="dev-only hidden shrink-0 items-center gap-2 rounded-md border border-line px-2.5 py-1 font-mono text-[11px] text-faint transition-colors hover:border-line-strong hover:text-muted xl:flex"
        >
          search
          <kbd className="rounded border border-line bg-elev px-1.5 py-0.5 text-[10px]">
            ⌘K
          </kbd>
        </button>
      </nav>
    </header>
  );
}

/** A small coloured dot per file type, like an editor's file icons. */
function FileDot({ file }: { file: string }) {
  const color = file.endsWith(".md")
    ? "bg-accent-2"
    : file.endsWith(".log")
      ? "bg-syn-str"
      : file.endsWith(".json")
        ? "bg-syn-key"
        : file.endsWith(".sh")
          ? "bg-accent"
          : "bg-muted";
  return <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${color}`} />;
}
