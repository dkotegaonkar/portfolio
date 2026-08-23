import { contact, identity } from "@/content/site";
import { Reveal } from "./Reveal";

export function Contact() {
  return (
    <section id="contact" className="relative overflow-hidden py-28 sm:py-40">
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 translate-y-1/3 rounded-full bg-accent-2/10 blur-[130px]"
      />

      <div className="container-page relative text-center">
        <Reveal>
          <h2 className="text-gradient mx-auto max-w-3xl text-display leading-[1.05] font-semibold tracking-[-0.03em] text-balance">
            {contact.heading}
          </h2>
        </Reveal>

        <Reveal delay={100}>
          <p className="mx-auto mt-7 max-w-xl leading-relaxed text-muted text-pretty">
            {contact.body}
          </p>
        </Reveal>

        <Reveal delay={180}>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <a
              href={`mailto:${identity.email}`}
              className="group inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-[#04120f] transition-transform hover:-translate-y-0.5"
            >
              {identity.email}
              <span
                aria-hidden
                className="transition-transform group-hover:translate-x-0.5"
              >
                →
              </span>
            </a>
            <a
              href={identity.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-full border border-line-strong px-6 py-3 text-sm font-medium text-fg transition-colors hover:border-accent hover:text-accent"
            >
              GitHub ↗
            </a>
            {identity.linkedin && (
              <a
                href={identity.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-full border border-line-strong px-6 py-3 text-sm font-medium text-fg transition-colors hover:border-accent hover:text-accent"
              >
                LinkedIn ↗
              </a>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line py-8">
      <div className="container-page flex flex-col items-center justify-between gap-3 sm:flex-row">
        <p className="font-mono text-xs text-faint">
          © {new Date().getFullYear()} {identity.name}
        </p>
        <p className="font-mono text-xs text-faint">
          Built with Next.js — talk to it soon
        </p>
      </div>
    </footer>
  );
}
