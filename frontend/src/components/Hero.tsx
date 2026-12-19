"use client";

import { AgentPanel } from "@/components/agent/AgentPanel";
import { useAgentContext } from "@/components/agent/AgentProvider";
import { Prompt, Window } from "@/components/term/Window";
import { identity, metrics } from "@/content/site";
import { Reveal } from "./Reveal";
import { ViewChooser } from "./ViewSwitch";

export function Hero() {
  const { start, active } = useAgentContext();

  const talk = () => {
    document
      .getElementById("talk")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (!active) void start();
  };

  return (
    <section
      id="top"
      className="relative overflow-hidden pt-20 pb-20 sm:pt-24 pro:pt-28 pro:sm:pt-32"
    >
      <div
        aria-hidden
        className="dev-only bg-dotgrid pointer-events-none absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_70%_55%_at_40%_30%,black,transparent)]"
      />

      <div className="container-page relative">
        <ViewChooser />
      </div>

      <div className="container-page relative grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10 pro:lg:gap-16">
        <Reveal>
          <DevIntro talk={talk} />
          <ProIntro talk={talk} />
        </Reveal>

        {/* Not wrapped in <Reveal>: its transform animation would become the
            containing block for the docked player's position: fixed. */}
        <div className="lg:sticky lg:top-24">
          <AgentPanel />
        </div>
      </div>

      <div className="container-page relative mt-10 pro:mt-16">
        <Reveal delay={200}>
          <p className="dev-only font-mono text-[12px] text-faint">
            <span className="text-accent-2"># </span>benchmarks from production
            work at Mple.AI
          </p>
          <p className="pro-only text-[12px] font-semibold tracking-[0.16em] text-accent uppercase">
            Impact at Mple.AI
          </p>
          <dl className="mt-3 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-4 pro:mt-4 pro:rounded-2xl">
            {metrics.map((m) => (
              <div key={m.label} className="bg-surface p-5 pro:p-6">
                <dt className="font-mono text-[11px] tracking-wider text-faint uppercase pro:font-sans pro:text-[12px] pro:tracking-normal pro:normal-case pro:text-muted pro:first-letter:uppercase">
                  {m.label}
                </dt>
                <dd className="mt-2 font-mono text-2xl font-medium tracking-tight text-fg pro:font-serif pro:text-3xl pro:font-normal">
                  {m.value}
                </dd>
                <dd className="mt-1.5 text-[13px] leading-snug text-muted">
                  {m.note}
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}

const devButton =
  "inline-flex items-center rounded-md border border-line-strong px-4 py-2.5 font-mono text-[13px] transition-colors hover:border-accent hover:text-accent";

function DevIntro({ talk }: { talk: () => void }) {
  return (
    <div className="dev-only">
      <Window title="zsh — dhruv@portfolio: ~" bodyClassName="p-5 sm:p-7">
        <Prompt>whoami</Prompt>
        <h1 className="mt-3 text-display leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
          {identity.name}
        </h1>
        <p className="mt-3 font-mono text-[15px] text-accent sm:text-base">
          {identity.role}
          <span className="text-faint"> · </span>
          <span className="text-accent-2">{identity.focus}</span>
        </p>

        <div className="mt-7">
          <Prompt>cat summary.txt</Prompt>
          <p className="mt-2.5 max-w-2xl leading-relaxed text-muted text-pretty">
            {identity.summary}
          </p>
        </div>

        <div className="mt-7">
          <Prompt>status</Prompt>
          <ul className="mt-2.5 space-y-1 font-mono text-[13px]">
            <li>
              <span className="text-faint">role ····· </span>
              <span className="text-fg">Software Engineer @ Mple.AI</span>
            </li>
            <li>
              <span className="text-faint">based ···· </span>
              <span className="text-fg">{identity.location}</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="text-faint">open to · </span>
              <OpenDot />
              <span className="text-accent">new opportunities</span>
            </li>
          </ul>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={talk}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2.5 font-mono text-[13px] text-on-accent transition-transform hover:-translate-y-0.5"
          >
            ./talk-to-me
            <span aria-hidden>↗</span>
          </button>
          <a
            href={identity.resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${devButton} text-fg`}
          >
            resume.pdf
          </a>
          <a
            href={identity.github}
            target="_blank"
            rel="noopener noreferrer"
            className={`${devButton} text-muted`}
          >
            github
          </a>
          <a
            href={identity.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className={`${devButton} text-muted`}
          >
            linkedin
          </a>
        </div>

        <p className="mt-7 font-mono text-[13px]">
          <span className="text-accent">dhruv</span>
          <span className="text-faint">@portfolio ~ $ </span>
          <span className="animate-caret inline-block h-4 w-2 translate-y-0.5 bg-accent" />
        </p>
      </Window>
    </div>
  );
}

const proButton =
  "inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2.5 text-sm font-medium text-fg transition-colors hover:border-fg sm:px-5";

function ProIntro({ talk }: { talk: () => void }) {
  return (
    <div className="pro-only pt-2 lg:pt-6">
      <p className="flex items-center gap-2 text-sm text-muted">
        <OpenDot />
        Software Engineer at Mple.AI · {identity.location}
      </p>
      <h1 className="mt-5 font-serif text-display leading-[1.02] tracking-[-0.02em] text-balance">
        {identity.name}
      </h1>
      <p className="mt-4 text-xl text-fg sm:text-2xl">
        {identity.role},{" "}
        <span className="font-serif text-accent italic">{identity.focus}</span>
      </p>
      <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-muted text-pretty">
        {identity.summary}
      </p>

      <div className="mt-9 flex flex-wrap items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={talk}
          className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-on-accent transition-transform hover:-translate-y-0.5 sm:px-5"
        >
          Talk to my AI avatar
          <span aria-hidden>→</span>
        </button>
        <a
          href={identity.resumeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={proButton}
        >
          Download résumé
        </a>
        <a
          href={identity.linkedin}
          target="_blank"
          rel="noopener noreferrer"
          className={proButton}
        >
          LinkedIn
        </a>
        <a
          href={identity.github}
          target="_blank"
          rel="noopener noreferrer"
          className={proButton}
        >
          GitHub
        </a>
      </div>
    </div>
  );
}

function OpenDot() {
  return (
    <span className="relative flex h-2 w-2">
      <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
    </span>
  );
}
