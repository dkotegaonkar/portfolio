import { SectionHead } from "@/components/term/Window";
import { experience } from "@/content/site";
import { Reveal } from "./Reveal";

/** Short stable "commit hash" per role, so the log reads like git output. */
function hash(text: string): string {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export function Experience() {
  return (
    <section id="experience" className="container-page py-24 sm:py-32">
      <Reveal>
        <SectionHead
          command="git log --graph experience.log"
          eyebrow="Experience"
          title="Where I've worked"
          sub="Most recent first. Each entry is a role; the bullets are what shipped."
        />
      </Reveal>

      <ol className="mt-12">
        {experience.map((role, i) => {
          const last = i === experience.length - 1;
          return (
            <li key={role.company} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 sm:gap-x-6">
              {/* The graph: a node per role, joined by the branch line. */}
              <div aria-hidden className="relative flex justify-center">
                <span
                  className={`relative z-10 mt-1.5 h-3 w-3 rounded-full border-2 ${
                    role.current
                      ? "border-accent bg-accent shadow-[0_0_0_4px_rgba(79,227,193,0.15)]"
                      : "border-line-strong bg-bg"
                  }`}
                />
                {!last && (
                  <span className="absolute top-3 bottom-0 w-px bg-line-strong" />
                )}
              </div>

              <Reveal delay={i * 80} className={last ? "" : "pb-12"}>
                <p className="pro-only text-sm text-muted">
                  {role.start} – {role.end}
                  {role.current && (
                    <span className="ml-2 rounded-full bg-accent-dim px-2 py-0.5 text-[11px] font-medium text-accent">
                      Current
                    </span>
                  )}
                </p>
                <p className="dev-only font-mono text-[12px] text-faint">
                  <span className="text-syn-str">commit {hash(role.company)}</span>
                  {role.current && (
                    <span>
                      {" "}
                      (<span className="text-accent">HEAD → main</span>)
                    </span>
                  )}
                  <span className="ml-2">
                    {role.start} – {role.end}
                  </span>
                </p>
                <h3 className="mt-2 text-xl font-medium tracking-tight text-fg sm:text-2xl pro:font-serif pro:font-normal">
                  {role.title}{" "}
                  <span className="text-muted">@ {role.company}</span>
                </h3>
                <p className="mt-1 font-mono text-[12px] text-faint pro:font-sans pro:text-sm">
                  {role.place}
                </p>
                <ul className="mt-4 max-w-3xl space-y-2.5">
                  {role.points.map((point) => (
                    <li
                      key={point}
                      className="relative pl-5 text-[15px] leading-relaxed text-muted text-pretty"
                    >
                      <span
                        aria-hidden
                        className="absolute left-0 font-mono text-accent pro:top-[0.62em] pro:h-1.5 pro:w-1.5 pro:rounded-full pro:bg-accent"
                      >
                        <span className="dev-only">+</span>
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
