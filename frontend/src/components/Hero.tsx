import { identity } from "@/content/site";
import { Reveal } from "./Reveal";

export function Hero() {
  return (
    <section
      id="top"
      className="relative flex min-h-[92svh] items-center overflow-hidden pt-24"
    >
      {/* Dot grid, masked to fade out before it reaches the content edges so it
          reads as texture rather than a pattern swatch. */}
      <div
        aria-hidden
        className="bg-dotgrid pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_35%,black,transparent)]"
      />
      {/* Accent bloom behind the headline. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-accent/10 blur-[120px]"
      />

      <div className="container-page relative">
        <Reveal>
          <p className="label-mono flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            Available for work
          </p>
        </Reveal>

        <Reveal delay={80}>
          <h1 className="text-gradient mt-6 max-w-4xl text-display leading-[1.02] font-semibold tracking-[-0.03em] text-balance">
            {identity.tagline}
          </h1>
        </Reveal>

        <Reveal delay={160}>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted text-pretty">
            {identity.name} — {identity.role}. Currently in {identity.location}.
          </p>
        </Reveal>

        <Reveal delay={240}>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            {/* TODO(phase 2): this becomes the voice-agent trigger. It scrolls
                to the contact section until the agent ships. */}
            <a
              href="#contact"
              className="group inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-[#04120f] transition-transform hover:-translate-y-0.5"
            >
              Get in touch
              <span
                aria-hidden
                className="transition-transform group-hover:translate-x-0.5"
              >
                →
              </span>
            </a>
            <a
              href="#work"
              className="inline-flex items-center rounded-full border border-line-strong px-6 py-3 text-sm font-medium text-fg transition-colors hover:border-accent hover:text-accent"
            >
              See the work
            </a>
          </div>
        </Reveal>

        <Reveal delay={320}>
          <p className="label-mono mt-14 flex items-center gap-2">
            <span className="inline-block h-px w-8 bg-line-strong" />
            Voice agent shipping soon — you&apos;ll be able to talk to this page
          </p>
        </Reveal>
      </div>
    </section>
  );
}
