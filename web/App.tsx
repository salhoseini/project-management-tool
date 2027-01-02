import { useEffect, useState } from 'react';
import type { Project } from '../shared/types.ts';
import { fetchProjects } from './api.ts';
import { CardWindow } from './CardWindow.tsx';
import { ExistingTicket } from './ExistingTicket.tsx';
import { NewProjectForm } from './NewProjectForm.tsx';
import { NewTicket } from './NewTicket.tsx';
import { ProjectDetails } from './ProjectDetails.tsx';
import { ProjectWindow } from './ProjectWindow.tsx';
import { useRoute } from './route.ts';

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { projectId: openId, creatingTicket, ticketFile, kanban, card, documentation } = useRoute();

  useEffect(() => {
    fetchProjects().then(setProjects, (reason: Error) => setError(reason.message));
  }, []);

  // Keep the open project selected for when the user returns to the list.
  useEffect(() => {
    if (openId) setSelectedId(openId);
  }, [openId]);

  const selected = projects?.find((project) => project.id === selectedId) ?? projects?.[0];
  const opened = projects?.find((project) => project.id === openId);

  function select(id: string) {
    setSelectedId(id);
    setCreating(false);
  }

  function handleCreated(project: Project) {
    setProjects((current) => [...(current ?? []), project]);
    select(project.id);
  }

  function handleRemoved(id: string) {
    setProjects((current) => (current ?? []).filter((project) => project.id !== id));
    setSelectedId(null);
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

  if (opened && creatingTicket) return <NewTicket project={opened} />;
  if (opened && ticketFile) return <ExistingTicket key={ticketFile} project={opened} file={ticketFile} />;
  if (opened && card) return <CardWindow key={card} project={opened} name={card} />;
  if (opened) {
    const tab = documentation ? 'Documentation' : kanban ? 'Kanban' : 'Backlog';
    return <ProjectWindow key={opened.id} project={opened} tab={tab} documentation={documentation} />;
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
                aria-current={!creating && project.id === selected?.id ? 'true' : undefined}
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
