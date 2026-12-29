import type { Project } from '../shared/types.ts';
import { NewTicketForm } from './NewTicketForm.tsx';
import { closeNewTicket } from './route.ts';

export function NewTicketWindow({ project }: { project: Project }) {
  return (
    <div className="project-window">
      <header>
        <button type="button" onClick={() => closeNewTicket(project.id)}>← Backlog</button>
        <h1>{project.name}: new ticket</h1>
      </header>
      <main>
        <NewTicketForm projectId={project.id} />
      </main>
    </div>
  );
}
