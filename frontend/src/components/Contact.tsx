"use client";

import { useState } from "react";
import { Prompt, SectionHead, Window } from "@/components/term/Window";
import { identity } from "@/content/site";
import { Reveal } from "./Reveal";

const LINKS = [
  { cmd: "--email", label: identity.email, pro: "Email", href: `mailto:${identity.email}` },
  { cmd: "--linkedin", label: "LinkedIn profile", pro: "LinkedIn", href: identity.linkedin },
  { cmd: "--github", label: "github.com/dkotegaonkar", pro: "GitHub", href: identity.github },
  { cmd: "--resume", label: "Dhruv_Kotegaonkar_CV.pdf", pro: "Résumé (PDF)", href: identity.resumeUrl },
];

export function Contact() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(identity.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the mailto
      // link right beside it still works.
    }
  };

  return (
    <section id="contact" className="relative overflow-hidden border-t border-line py-24 sm:py-32">
      <div
        aria-hidden
        className="dev-only pointer-events-none absolute bottom-0 left-1/2 h-[26rem] w-[40rem] -translate-x-1/2 translate-y-1/3 rounded-full bg-accent/10 blur-[130px]"
      />
      <div className="container-page relative">
        <Reveal>
          <SectionHead
            command="./contact.sh"
            eyebrow="Contact"
            title="Let's talk"
            sub="Open to full-time roles and hard problems in real-time AI. Email is fastest, or talk to the avatar at the top of the page."
          />
        </Reveal>

        <Reveal delay={100}>
          <div className="pro-only mt-10 flex flex-wrap items-center gap-3">
            <a
              href={`mailto:${identity.email}`}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-on-accent transition-transform hover:-translate-y-0.5"
            >
              {identity.email} <span aria-hidden>→</span>
            </a>
            <button
              type="button"
              onClick={copy}
              className="rounded-full border border-line-strong bg-surface px-5 py-3 text-sm font-medium text-fg transition-colors hover:border-fg"
            >
              {copied ? "✓ Copied" : "Copy email"}
            </button>
            {LINKS.slice(1).map((l) => (
              <a
                key={l.cmd}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-line-strong bg-surface px-5 py-3 text-sm font-medium text-fg transition-colors hover:border-fg"
              >
                {l.pro}
              </a>
            ))}
          </div>
          <Window title="contact.sh" className="dev-only mt-10 max-w-3xl">
            <div className="space-y-3">
              {LINKS.map((l) => (
                <div key={l.cmd} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Prompt>./contact.sh {l.cmd}</Prompt>
                  <a
                    href={l.href}
                    target={l.href.startsWith("mailto:") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="font-mono text-[13px] text-accent underline-offset-4 hover:underline"
                  >
                    {l.label} ↗
                  </a>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={copy}
              className="mt-6 rounded-md border border-line-strong px-3.5 py-2 font-mono text-[12px] text-muted transition-colors hover:border-accent hover:text-accent"
            >
              {copied ? "✓ copied to clipboard" : "copy email"}
            </button>
          </Window>
        </Reveal>
      </div>
    </section>
  );
}
