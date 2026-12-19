import type { ReactNode } from "react";

type Props = {
  /** Shown centred in the title bar, like a terminal or editor window. */
  title: string;
  /** Optional right-aligned slot in the title bar. */
  meta?: ReactNode;
  /**
   * Heading for the professional view. Without one, the professional view
   * shows a plain card with no title bar.
   */
  proTitle?: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

/**
 * A "file" on the page. Developer view: window chrome with traffic lights.
 * Professional view: a plain card, optionally with a simple header row.
 */
export function Window({
  title,
  meta,
  proTitle,
  children,
  className = "",
  bodyClassName = "p-5 sm:p-6",
}: Props) {
  return (
    <div
      className={`overflow-hidden rounded-card border border-line bg-surface shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)] pro:rounded-2xl pro:shadow-[0_1px_2px_rgba(22,24,29,0.04),0_12px_32px_-16px_rgba(22,24,29,0.12)] ${className}`}
    >
      <div className="dev-only relative flex h-9 items-center border-b border-line bg-elev/60 px-3.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/80" />
        </span>
        <span className="pointer-events-none absolute inset-x-16 truncate text-center font-mono text-[11px] text-faint">
          {title}
        </span>
        {meta && <span className="ml-auto">{meta}</span>}
      </div>
      {proTitle && (
        <div className="pro-only flex h-11 items-center justify-between border-b border-line px-4">
          <span className="text-[13px] font-medium text-fg">{proTitle}</span>
          {meta}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}

/** A shell prompt line: `~/dhruv $ command`. Developer view only. */
export function Prompt({
  children,
  path = "~",
  className = "",
}: {
  children: ReactNode;
  path?: string;
  className?: string;
}) {
  return (
    <p className={`dev-only font-mono text-[13px] leading-6 ${className}`}>
      <span className="text-accent">dhruv</span>
      <span className="text-faint">@portfolio</span>{" "}
      <span className="text-accent-2">{path}</span>{" "}
      <span className="text-faint">$</span>{" "}
      <span className="text-fg">{children}</span>
    </p>
  );
}

/**
 * Section header. Developer view: the shell command that "opens" the section,
 * e.g. `$ cat experience.log`. Professional view: a small eyebrow label. The
 * title itself is shared, set in sans for developers and serif for the
 * professional view.
 */
export function SectionHead({
  command,
  eyebrow,
  title,
  sub,
}: {
  command: string;
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div>
      <Prompt>{command}</Prompt>
      <p className="pro-only text-[12px] font-semibold tracking-[0.16em] text-accent uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-4 text-h1 leading-tight font-semibold tracking-[-0.02em] text-balance pro:mt-3 pro:font-serif pro:font-normal pro:tracking-[-0.01em]">
        {title}
      </h2>
      {sub && (
        <p className="mt-3 max-w-2xl leading-relaxed text-muted text-pretty">
          {sub}
        </p>
      )}
    </div>
  );
}
