import type { KeyboardEvent } from 'react';
import type { Project } from '../shared/types.ts';
import { Backlog } from './Backlog.tsx';
import { Documentation } from './Documentation.tsx';
import { OutdatedFiles } from './OutdatedFiles.tsx';
import { Kanban } from './Kanban.tsx';
import { type DocumentationRoute, showBacklog, showBoard, showDocumentation, showProjectList } from './route.ts';

const TABS = ['Backlog', 'Kanban', 'Documentation'] as const;

type Tab = (typeof TABS)[number];

const SHOW_TAB = { Backlog: showBacklog, Kanban: showBoard, Documentation: showDocumentation };

interface Props {
  project: Project;
  tab: Tab;
  /** The open page, on the Documentation tab. */
  documentation: DocumentationRoute | null;
}

export function ProjectWindow({ project, tab, documentation }: Props) {
  const setTab = (next: Tab) => SHOW_TAB[next](project.id);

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
        <OutdatedFiles project={project} />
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
          {tab === 'Backlog' && <Backlog projectId={project.id} />}
          {tab === 'Kanban' && <Kanban project={project} />}
          {tab === 'Documentation' && documentation && (
            <Documentation key={documentation.feature} project={project} page={documentation.page} feature={documentation.feature} />
          )}
        </div>
      </main>
    </div>
  );
}
