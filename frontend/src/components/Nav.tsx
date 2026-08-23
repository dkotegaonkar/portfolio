"use client";

import { useEffect, useState } from "react";
import { identity, nav } from "@/content/site";

export function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled
          ? "border-b border-line bg-bg/80 backdrop-blur-md"
          : "border-b border-transparent"
      }`}
    >
      <nav
        aria-label="Primary"
        className="container-page flex h-16 items-center justify-between gap-4"
      >
        <a
          href="#top"
          className="font-mono text-sm tracking-tight text-fg transition-colors hover:text-accent"
        >
          {/* Initials as a mark — cheaper and sharper than a logo image. */}
          <span className="text-accent">/</span>
          {identity.name
            .split(" ")
            .map((part) => part[0])
            .join("")
            .toLowerCase()}
        </a>

        <div className="flex items-center gap-6 sm:gap-8">
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm text-muted transition-colors hover:text-fg"
            >
              {item.label}
            </a>
          ))}
        </div>
      </nav>
    </header>
  );
}
