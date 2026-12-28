import type { Project } from '../shared/types.ts';

export function ProjectDetails({ project }: { project: Project }) {
  return (
    <article className="stack">
      <h2>{project.name}</h2>
      {project.problem && <p className="error" role="alert">{project.problem}</p>}
      <section className="field">
        <h3>Project path</h3>
        <p className="box mono">{project.path}</p>
      </section>
      <section className="field">
        <h3>Baseline branch</h3>
        <p className="box mono">{project.baseline ?? 'Unknown'}</p>
      </section>
      <section className="field">
        <h3>Description</h3>
        <p className="box description">
          {project.description || <span className="muted">No description</span>}
        </p>
      </section>
    </article>
  );
}
