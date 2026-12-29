import { useState } from 'react';
import type { Project } from '../shared/types.ts';
import { RemoveProjectDialog } from './RemoveProjectDialog.tsx';
import { openProject } from './route.ts';

interface Props {
  project: Project;
  onRemoved: () => void;
}

export function ProjectDetails({ project, onRemoved }: Props) {
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);

  return (
    <article className="stack">
      <div className="title">
        <h2>{project.name}</h2>
        <div className="actions">
          <button type="button" className="primary" onClick={() => openProject(project.id)}>Open</button>
          <button type="button" onClick={() => setConfirmingRemoval(true)}>Remove</button>
        </div>
      </div>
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
      {confirmingRemoval && (
        <RemoveProjectDialog project={project} onRemoved={onRemoved} onClose={() => setConfirmingRemoval(false)} />
      )}
    </article>
  );
}
