import type { ReactNode } from 'react';
import type { Project } from '../shared/types.ts';
import { closeTicketWindow } from './route.ts';

export function TicketWindow({ project, children }: { project: Project; children: ReactNode }) {
  return (
    <div className="project-window">
      <header>
        <button type="button" onClick={() => closeTicketWindow(project.id)}>← Backlog</button>
        <h1>{project.name}</h1>
      </header>
      <main>{children}</main>
    </div>
  );
}
