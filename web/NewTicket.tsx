import type { Project } from '../shared/types.ts';
import { createTicket } from './api.ts';
import { showBacklog } from './route.ts';
import { TicketForm } from './TicketForm.tsx';
import { TicketWindow } from './TicketWindow.tsx';

export function NewTicket({ project }: { project: Project }) {
  const close = () => showBacklog(project.id);
  return (
    <TicketWindow project={project}>
      <TicketForm
        saveLabel="Create ticket"
        onSave={async (ticket) => {
          await createTicket(project.id, ticket);
          close();
        }}
        onCancel={close}
      />
    </TicketWindow>
  );
}
