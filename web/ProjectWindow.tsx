import { type KeyboardEvent, useState } from 'react';
import type { Project } from '../shared/types.ts';
import { Backlog } from './Backlog.tsx';
import { showProjectList } from './route.ts';

const TABS = ['Backlog', 'Kanban'] as const;

export function ProjectWindow({ project }: { project: Project }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Backlog');

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <div className="project-window">
      <header>
        <button type="button" onClick={showProjectList}>← Projects</button>
        <h1>{project.name}</h1>
      </header>
      <main>
        <div className="tabs" role="tablist" aria-label="Project views" onKeyDown={handleKeyDown}>
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`tab-${name}`}
              aria-selected={name === tab}
              aria-controls="tab-panel"
              tabIndex={name === tab ? 0 : -1}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="tab-panel" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'Backlog' ? <Backlog projectId={project.id} /> : <p className="muted">The Kanban board isn’t built yet.</p>}
        </div>
      </main>
    </div>
  );
}
