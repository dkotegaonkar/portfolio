import { SectionHead, Window } from "@/components/term/Window";
import { projects, type Project } from "@/content/site";
import { Reveal } from "./Reveal";

function Links({ project }: { project: Project }) {
  if (!project.href && !project.repo) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-4 font-mono text-[12px] pro:font-sans pro:text-sm pro:font-medium">
      {project.href && (
        <a
          href={project.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent hover:underline"
        >
          <span className="dev-only inline">open ↗</span>
          <span className="pro-only inline">Visit site ↗</span>
        </a>
      )}
      {project.repo && (
        <a
          href={project.repo}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted transition-colors hover:text-fg"
        >
          <span className="dev-only inline">source ↗</span>
          <span className="pro-only inline">View code ↗</span>
        </a>
      )}
    </div>
  );
}

function Stack({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 flex flex-wrap gap-1.5">
      {items.map((tech) => (
        <li
          key={tech}
          className="rounded border border-line bg-elev px-2 py-0.5 font-mono text-[11px] text-muted pro:rounded-full pro:px-2.5 pro:py-1 pro:font-sans pro:text-xs"
        >
          {tech}
        </li>
      ))}
    </ul>
  );
}

function Header({ project }: { project: Project }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-mono text-lg text-fg sm:text-xl pro:font-serif pro:text-2xl">
          <span className="dev-only inline">
            <span className="text-accent-2">./</span>
            {project.title}
          </span>
          <span className="pro-only inline">{project.name}</span>
        </h3>
        {project.live && (
          <span className="rounded border border-accent-dim bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-accent uppercase pro:rounded-full pro:px-2 pro:font-sans pro:tracking-wider">
            live
          </span>
        )}
      </div>
      <p className="mt-1 font-mono text-[12px] text-faint pro:font-sans pro:text-sm">
        {project.kind} · {project.period}
      </p>
      <p className="mt-3 leading-relaxed text-muted text-pretty">
        {project.blurb}
      </p>
    </>
  );
}

/** The main project: its features are listed as the directory's files. */
function FeaturedProject({ project }: { project: Project }) {
  return (
    <Window title={`~/projects/${project.slug}`} bodyClassName="p-5 sm:p-7">
      <Header project={project} />
      {project.features && (
        <div className="mt-6 grid gap-x-8 gap-y-5 md:grid-cols-2">
          {project.features.map((f) => (
            <div key={f.name}>
              <p className="font-mono text-[13px] text-accent pro:font-sans pro:text-[15px] pro:font-medium pro:text-fg">
                <span className="dev-only inline text-faint">├── </span>
                <span className="dev-only inline">{f.name}</span>
                <span className="pro-only inline">{f.title}</span>
              </p>
              <p className="mt-1.5 pl-[2.6em] text-sm leading-relaxed text-muted text-pretty pro:pl-0">
                {f.text}
              </p>
            </div>
          ))}
        </div>
      )}
      <Stack items={project.stack} />
      <Links project={project} />
    </Window>
  );
}

function ProjectCard({ project }: { project: Project }) {
  return (
    <Window
      title={`~/projects/${project.slug}`}
      className="h-full transition-colors hover:border-line-strong"
      bodyClassName="flex h-[calc(100%-2.25rem)] flex-col p-5 sm:p-6"
    >
      <Header project={project} />
      <div className="mt-auto">
        <Stack items={project.stack} />
        <Links project={project} />
      </div>
    </Window>
  );
}

export function Projects() {
  const [featured, ...rest] = projects;

  return (
    <section
      id="projects"
      className="border-y border-line bg-surface/30 py-24 sm:py-32"
    >
      <div className="container-page">
        <Reveal>
          <SectionHead
            command="ls -la ~/projects"
            eyebrow="Projects"
            title="Things I've built"
            sub="Production work at Mple.AI first, then the projects you can open and read the code for."
          />
        </Reveal>

        <div className="mt-12 space-y-5">
          <Reveal>
            <FeaturedProject project={featured} />
          </Reveal>
          <div className="grid gap-5 md:grid-cols-2">
            {rest.map((project, i) => (
              <Reveal key={project.slug} delay={i * 90} className="h-full">
                <ProjectCard project={project} />
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
