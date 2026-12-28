import { useEffect, useState } from 'react';
import type { Project } from '../shared/types.ts';
import { fetchProjects } from './api.ts';
import { NewProjectForm } from './NewProjectForm.tsx';
import { ProjectDetails } from './ProjectDetails.tsx';

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchProjects().then(
      (loaded) => {
        setProjects(loaded);
        setSelectedId(loaded[0]?.id ?? null);
      },
      (reason: Error) => setError(reason.message),
    );
  }, []);

  const selected = projects?.find((project) => project.id === selectedId);

  function select(id: string) {
    setSelectedId(id);
    setCreating(false);
  }

  function handleCreated(project: Project) {
    setProjects((current) => [...(current ?? []), project]);
    select(project.id);
  }

  function handleRemoved(id: string) {
    const remaining = (projects ?? []).filter((project) => project.id !== id);
    setProjects(remaining);
    setSelectedId(remaining[0]?.id ?? null);
  }

  function renderMain() {
    if (error) return <p className="error" role="alert">{error}</p>;
    if (!projects) return null;
    if (creating) return <NewProjectForm onCreated={handleCreated} onCancel={() => setCreating(false)} />;
    if (selected) {
      return <ProjectDetails key={selected.id} project={selected} onRemoved={() => handleRemoved(selected.id)} />;
    }
    return <p className="muted">No projects yet. Use the + button to add your first one.</p>;
  }

  return (
    <div className="window">
      <nav className="sidebar" aria-labelledby="projects-heading">
        <h1 id="projects-heading">Projects</h1>
        <ul>
          {projects?.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                aria-current={!creating && project.id === selectedId ? 'true' : undefined}
                onClick={() => select(project.id)}
              >
                {project.name}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <header className="toolbar">
        <button
          type="button"
          className="add"
          aria-label="New project"
          title="New project"
          disabled={!projects}
          onClick={() => setCreating(true)}
        >
          +
        </button>
      </header>
      <main>{renderMain()}</main>
    </div>
  );
}
