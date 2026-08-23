"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** Stagger sibling reveals, in ms. */
  delay?: number;
  className?: string;
};

/**
 * Fades content up as it scrolls into view. One-shot — the observer
 * disconnects after the first intersection so scrolling back up doesn't
 * re-trigger it.
 *
 * Elements start at opacity 0, so layout.tsx ships a <noscript> override that
 * forces them visible when JS is unavailable.
 */
export function Reveal({ children, delay = 0, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        observer.disconnect();
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-shown={shown}
      style={{ animationDelay: `${delay}ms` }}
      className={`reveal ${shown ? "animate-rise" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
