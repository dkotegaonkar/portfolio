"use client";

import { setView, type View } from "@/lib/view";

/**
 * Segmented switch in the top bar: both options are always written out, so a
 * visitor sees there are two views without having to discover an icon. The
 * active segment is styled by the `dev:`/`pro:` variants, not React state, so
 * it is right on first paint.
 */
export function ViewToggle({ className = "" }: { className?: string }) {
  return (
    <div
      role="group"
      aria-label="Choose how to view this portfolio"
      className={`flex shrink-0 items-center rounded-full border border-line bg-surface p-0.5 text-[11.5px] ${className}`}
    >
      <Segment view="dev" label="Developer" short="Dev" icon="</>" />
      <Segment view="pro" label="Professional" short="Pro" icon="◐" />
    </div>
  );
}

function Segment({
  view,
  label,
  short,
  icon,
}: {
  view: View;
  label: string;
  short: string;
  icon: string;
}) {
  const active =
    view === "dev"
      ? "dev:bg-elev dev:text-fg dev:shadow-sm"
      : "pro:bg-fg pro:text-bg pro:shadow-sm";
  return (
    <button
      type="button"
      onClick={() => setView(view)}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-faint transition-colors hover:text-fg sm:px-3 ${active}`}
    >
      <span aria-hidden className="font-mono text-[10px]">
        {icon}
      </span>
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{short}</span>
    </button>
  );
}

/**
 * First-visit chooser at the top of the hero.
 *
 * Inline rather than a modal or a bottom banner: it is the first thing on the
 * page, so every visitor sees both options, yet nothing blocks reading, and it
 * does not look like a cookie banner people dismiss on reflex. It disappears
 * once a view is picked (CSS on [data-chosen]); the top-bar switch stays.
 */
export function ViewChooser() {
  return (
    <div className="view-chooser mb-6 rounded-card border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-fg">
            Two ways to read this portfolio
          </p>
          <p className="mt-0.5 text-[13px] text-muted">
            Same content, your choice of style. You can switch any time from the
            top bar.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:w-[26rem]">
          <ChoiceCard
            view="dev"
            title="Developer"
            who="Code-editor style, for engineers"
            preview={
              <div className="h-full rounded-md bg-[#0e1013] p-2 font-mono text-[7px] leading-[1.6]">
                <p>
                  <span className="text-[#4fe3c1]">dhruv</span>
                  <span className="text-[#5b626c]"> ~ $ whoami</span>
                </p>
                <p className="text-[10px] font-semibold text-[#e9ebee]">
                  Dhruv K.
                </p>
                <p className="text-[#e6c07b]">&quot;skills&quot;: [&quot;TS&quot;…]</p>
                <p className="text-[#6aa8ff]">commit edcc819</p>
              </div>
            }
          />
          <ChoiceCard
            view="pro"
            title="Professional"
            who="Clean résumé layout, for recruiters"
            preview={
              <div className="h-full rounded-md bg-[#f8f6f1] p-2">
                <p className="font-serif text-[11px] leading-tight text-[#16181d]">
                  Dhruv Kotegaonkar
                </p>
                <p className="mt-0.5 text-[7px] text-[#4f5561]">
                  Software Engineer · Mple.AI
                </p>
                <div className="mt-1.5 flex gap-1">
                  <span className="h-1.5 w-8 rounded-full bg-[#0f766e]" />
                  <span className="h-1.5 w-6 rounded-full bg-[#d3ccbd]" />
                </div>
                <div className="mt-1.5 space-y-0.5">
                  <span className="block h-1 w-full rounded bg-[#e6e1d6]" />
                  <span className="block h-1 w-4/5 rounded bg-[#e6e1d6]" />
                </div>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}

function ChoiceCard({
  view,
  title,
  who,
  preview,
}: {
  view: View;
  title: string;
  who: string;
  preview: React.ReactNode;
}) {
  const current =
    view === "dev"
      ? "dev:border-accent dev:ring-2 dev:ring-accent/25"
      : "pro:border-accent pro:ring-2 pro:ring-accent/25";
  return (
    <button
      type="button"
      onClick={() => setView(view)}
      className={`group rounded-lg border border-line bg-elev/50 p-2 text-left transition-colors hover:border-accent ${current}`}
    >
      <div className="h-16 overflow-hidden" aria-hidden>
        {preview}
      </div>
      <p className="mt-2 flex items-center justify-between text-[13px] font-medium text-fg">
        {title}
        <span className="text-faint transition-transform group-hover:translate-x-0.5">
          →
        </span>
      </p>
      <p className="text-[11px] leading-snug text-muted">{who}</p>
    </button>
  );
}
