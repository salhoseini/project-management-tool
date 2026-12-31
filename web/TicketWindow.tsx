import type { ReactNode } from 'react';
import type { Project } from '../shared/types.ts';
import { showBacklog, showBoard } from './route.ts';

interface Props {
  project: Project;
  /** Opened from the Kanban board instead of the backlog. */
  fromBoard?: boolean;
  children: ReactNode;
}

export function TicketWindow({ project, fromBoard, children }: Props) {
  const close = fromBoard ? showBoard : showBacklog;

  return (
    <div className="project-window">
      <header>
        <button type="button" onClick={() => close(project.id)}>← {fromBoard ? 'Kanban' : 'Backlog'}</button>
        <h1>{project.name}</h1>
      </header>
      <main>{children}</main>
    </div>
  );
}
