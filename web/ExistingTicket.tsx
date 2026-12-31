import { useCallback } from 'react';
import type { Project, TicketDetails, TicketEdit } from '../shared/types.ts';
import { hasTasks } from '../shared/tasks.ts';
import { ActionButton } from './ActionButton.tsx';
import { addToBoard, fetchTicket, prepareTicket, updateTicket } from './api.ts';
import { openCard, replaceTicket, showBacklog, showBoard } from './route.ts';
import { TicketForm } from './TicketForm.tsx';
import { TicketWindow } from './TicketWindow.tsx';
import { usePolling } from './usePolling.ts';

const isPreparing = (ticket: TicketDetails) => ticket.status === 'Preparing';

export function ExistingTicket({ project, file }: { project: Project; file: string }) {
  const load = useCallback(() => fetchTicket(project.id, file), [project.id, file]);
  const { data: ticket, error, reload } = usePolling(load, isPreparing);
  const close = () => showBacklog(project.id);

  async function save(edit: TicketEdit) {
    await updateTicket(project.id, file, edit);
    close();
  }

  async function saveAndPrepare(edit: TicketEdit) {
    const saved = await updateTicket(project.id, file, edit);
    try {
      await prepareTicket(project.id, saved.file);
    } finally {
      // The file may have been renamed, even if preparing it couldn't start.
      if (saved.file === file) await reload();
      else replaceTicket(project.id, saved.file);
    }
  }

  function renderTicket() {
    if (error) return <p className="error" role="alert">{error}</p>;
    if (!ticket) return <p className="muted">Loading…</p>;
    const problem = ticket.problem && (
      <div className="notice" role="alert">
        <strong>This ticket needs your attention</strong>
        <p>{ticket.problem}</p>
      </div>
    );
    const body = ticket.body && <p className="box prewrap">{ticket.body}</p>;

    if (ticket.status === 'Draft') {
      return (
        <>
          {problem}
          <TicketForm initial={ticket} saveLabel="Save" onSave={save} onPrepare={saveAndPrepare} onCancel={close}>
            {body}
          </TicketForm>
        </>
      );
    }
    return (
      <>
        {problem}
        <article className="ticket">
          <div className="stack">
            <h2>{ticket.title}</h2>
            {isPreparing(ticket) && (
              <p className="notice" role="status">Claude is working out the tasks and expected behaviour. This can take a few minutes.</p>
            )}
            <section className="field">
              <h3>Description</h3>
              <p className="box prewrap">{ticket.description}</p>
            </section>
            {body}
            {ticket.status === 'Ready' && (ticket.approved ? (
              <div className="actions">
                <button type="button" onClick={() => openCard(project.id, file.replace(/\.md$/i, ''))}>Show on Kanban</button>
              </div>
            ) : (
              <>
                <ActionButton
                  className="primary"
                  disabled={!hasTasks(ticket.body)}
                  action={() => addToBoard(project.id, file)}
                  onDone={() => showBoard(project.id)}
                >
                  Add to Kanban
                </ActionButton>
                {!hasTasks(ticket.body) && <p className="muted hint">This ticket has no tasks yet.</p>}
              </>
            ))}
          </div>
          <aside className="ticket-side">
            <div className="field">
              <h2>Status</h2>
              <p className="status">{ticket.status}</p>
            </div>
            <div className="field">
              <h2>Priority</h2>
              <p className="status">{ticket.priority ?? 'None'}</p>
            </div>
          </aside>
        </article>
      </>
    );
  }

  return <TicketWindow project={project}>{renderTicket()}</TicketWindow>;
}
