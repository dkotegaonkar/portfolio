import { SectionHead, Window } from "@/components/term/Window";
import { awards, education, skills } from "@/content/site";
import { Reveal } from "./Reveal";

const Key = ({ children }: { children: string }) => (
  <span className="text-syn-key">&quot;{children}&quot;</span>
);
const Str = ({ children }: { children: string }) => (
  <span className="text-syn-str">&quot;{children}&quot;</span>
);
const P = ({ children }: { children: string }) => (
  <span className="text-faint">{children}</span>
);

/** The skills list, rendered as the JSON file it pretends to be. */
function SkillsJson() {
  const groups = Object.entries(skills);
  return (
    <pre className="overflow-x-auto font-mono text-[12.5px] leading-[1.75] whitespace-pre-wrap">
      <P>{"{"}</P>
      {groups.map(([group, items], gi) => (
        <div key={group} className="pl-4">
          <Key>{group}</Key>
          <P>{": ["}</P>
          <div className="pl-4">
            {items.map((item, i) => (
              <span key={item} className="inline">
                <Str>{item}</Str>
                {i < items.length - 1 && <P>{", "}</P>}
              </span>
            ))}
          </div>
          <P>{gi < groups.length - 1 ? "]," : "]"}</P>
        </div>
      ))}
      <P>{"}"}</P>
    </pre>
  );
}

function YamlLine({ k, v, indent = 0 }: { k: string; v?: string; indent?: number }) {
  return (
    <p style={{ paddingLeft: `${indent}ch` }}>
      <span className="text-syn-key">{k}</span>
      <span className="text-faint">:</span>
      {v && <span className="text-fg"> {v}</span>}
    </p>
  );
}

/** Readable names for the JSON keys, for the professional view. */
const GROUP_LABELS: Record<string, string> = {
  languages: "Languages",
  frontend: "Frontend",
  backend: "Backend",
  ai_ml: "AI & machine learning",
  messaging_telephony: "Messaging & telephony",
  cloud_devops: "Cloud & DevOps",
  databases: "Databases & caching",
  security: "Information security",
};

function SkillsList() {
  return (
    <dl className="pro-only space-y-6">
      {Object.entries(skills).map(([group, items]) => (
        <div key={group} className="border-t border-line pt-5 first:border-t-0 first:pt-0">
          <dt className="text-sm font-medium text-fg">
            {GROUP_LABELS[group] ?? group}
          </dt>
          <dd className="mt-2.5 flex flex-wrap gap-1.5">
            {items.map((item) => (
              <span
                key={item}
                className="rounded-full border border-line bg-elev px-2.5 py-1 text-[13px] text-muted"
              >
                {item}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function EducationCard() {
  return (
    <div className="pro-only">
      <p className="text-sm font-medium text-fg">Education</p>
      <p className="mt-3 font-serif text-xl text-fg">{education.degree}</p>
      <p className="mt-1 text-[15px] text-muted">{education.school}</p>
      <p className="mt-1 text-sm text-faint">
        {education.period} · GPA {education.gpa}
      </p>
      <p className="mt-7 border-t border-line pt-5 text-sm font-medium text-fg">
        Awards & honours
      </p>
      <ul className="mt-3 space-y-3">
        {awards.map((a) => (
          <li key={a} className="flex gap-3 text-[15px] leading-relaxed text-muted">
            <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            {a}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Skills() {
  return (
    <section id="skills" className="container-page py-24 sm:py-32">
      <Reveal>
        <SectionHead
          command="cat skills.json education.yml"
          eyebrow="Skills & education"
          title="Toolkit & background"
        />
      </Reveal>

      <div className="mt-12 grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Reveal>
          <Window title="skills.json" bodyClassName="p-5 sm:p-6 pro:p-6 pro:sm:p-8">
            <div className="dev-only">
              <SkillsJson />
            </div>
            <SkillsList />
          </Window>
        </Reveal>

        <Reveal delay={100}>
          <Window title="education.yml" bodyClassName="p-5 sm:p-6 pro:p-6 pro:sm:p-8">
            <EducationCard />
            <div className="dev-only space-y-1 font-mono text-[12.5px] leading-[1.75]">
              <YamlLine k="degree" v={education.degree} />
              <YamlLine k="school" v={education.school} />
              <YamlLine k="period" v={education.period} />
              <YamlLine k="gpa" v={education.gpa} />
              <div className="pt-3">
                <YamlLine k="awards" />
                {awards.map((a) => (
                  <p key={a} className="pl-[2ch] text-pretty">
                    <span className="text-faint">- </span>
                    <span className="text-fg">{a}</span>
                  </p>
                ))}
              </div>
            </div>
          </Window>
        </Reveal>
      </div>
    </section>
  );
}
