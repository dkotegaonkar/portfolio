import { projects, type Project } from "@/content/site";
import { Reveal } from "./Reveal";

function ProjectCard({ project }: { project: Project }) {
  return (
    <article className="group relative flex h-full flex-col rounded-card border border-line bg-surface p-6 transition-colors duration-300 hover:border-line-strong sm:p-7">
      {/* Accent hairline that wipes in on hover. */}
      <span
        aria-hidden
        className="absolute inset-x-6 top-0 h-px scale-x-0 bg-gradient-to-r from-accent to-accent-2 transition-transform duration-500 group-hover:scale-x-100"
      />

      <div className="flex items-start justify-between gap-4">
        <h3 className="text-xl font-medium tracking-tight text-fg">
          {project.title}
        </h3>
        {project.featured && (
          <span className="shrink-0 rounded-full border border-accent-dim bg-accent/10 px-2.5 py-1 font-mono text-[10px] tracking-widest text-accent uppercase">
            Live
          </span>
        )}
      </div>

      <p className="mt-3 text-sm leading-relaxed text-muted text-pretty">
        {project.blurb}
      </p>

      <p className="mt-4 border-l-2 border-accent-dim pl-3 text-sm leading-relaxed text-fg/80">
        {project.impact}
      </p>

      <ul className="mt-6 flex flex-wrap gap-1.5">
        {project.stack.map((tech) => (
          <li
            key={tech}
            className="rounded-md border border-line bg-elev px-2 py-1 font-mono text-[11px] text-faint"
          >
            {tech}
          </li>
        ))}
      </ul>

      {(project.href || project.repo) && (
        <div className="mt-6 flex gap-5 pt-1">
          {project.href && (
            <a
              href={project.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-accent hover:underline"
            >
              Live site ↗
            </a>
          )}
          {project.repo && (
            <a
              href={project.repo}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted transition-colors hover:text-fg"
            >
              Source ↗
            </a>
          )}
        </div>
      )}
    </article>
  );
}

export function Work() {
  // Featured first, original order otherwise.
  const ordered = [...projects].sort(
    (a, b) => Number(b.featured ?? false) - Number(a.featured ?? false),
  );

  return (
    <section id="work" className="container-page py-28 sm:py-36">
      <Reveal>
        <p className="label-mono">Selected work</p>
        <h2 className="mt-4 max-w-2xl text-h1 leading-tight font-semibold tracking-[-0.02em] text-balance">
          Things I&apos;ve built and shipped
        </h2>
      </Reveal>

      <div className="mt-14 grid gap-5 sm:grid-cols-2">
        {ordered.map((project, i) => (
          <Reveal
            key={project.slug}
            delay={i * 90}
            className={`h-full ${project.featured ? "sm:col-span-2" : ""}`}
          >
            <ProjectCard project={project} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
