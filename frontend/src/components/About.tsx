import { about, skills } from "@/content/site";
import { Reveal } from "./Reveal";

export function About() {
  return (
    <section
      id="about"
      className="border-y border-line bg-surface/40 py-28 sm:py-36"
    >
      <div className="container-page">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
          <Reveal>
            <p className="label-mono">{about.heading}</p>
            <div className="mt-6 space-y-5">
              {about.paragraphs.map((paragraph, i) => (
                <p
                  key={i}
                  className={`leading-relaxed text-pretty ${
                    i === 0 ? "text-xl text-fg" : "text-muted"
                  }`}
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </Reveal>

          <Reveal delay={120}>
            <p className="label-mono">Toolkit</p>
            <dl className="mt-6 space-y-7">
              {skills.map((group) => (
                <div
                  key={group.label}
                  className="border-t border-line pt-5 first:border-t-0 first:pt-0"
                >
                  <dt className="font-mono text-xs tracking-wider text-accent uppercase">
                    {group.label}
                  </dt>
                  <dd className="mt-3">
                    <ul className="flex flex-wrap gap-x-2 gap-y-2">
                      {group.items.map((item) => (
                        <li
                          key={item}
                          className="rounded-md border border-line bg-elev px-2.5 py-1 text-[13px] text-muted"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
