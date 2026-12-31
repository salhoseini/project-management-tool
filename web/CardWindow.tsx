import { type FormEvent, useCallback, useState } from 'react';
import type { BoardMove, BoardTicket, Project } from '../shared/types.ts';
import { ActionButton } from './ActionButton.tsx';
import { fetchCard, moveCard, removeFromBoard, replyToClaude, stopClaude } from './api.ts';
import { MoveDialog } from './MoveDialog.tsx';
import { showBoard } from './route.ts';
import { TicketWindow } from './TicketWindow.tsx';
import { usePolling } from './usePolling.ts';

const STAGE_NAMES = { To_Do: 'To Do', In_Progress: 'In Progress', Testing: 'Testing', Done: 'Done' };

const isInProgress = (ticket: BoardTicket) => ticket.stage === 'In_Progress';

/** A card of the Kanban board, with everything that dragging it can do as buttons. */
export function CardWindow({ project, name }: { project: Project; name: string }) {
  const load = useCallback(() => fetchCard(project.id, name), [project.id, name]);
  const { data: ticket, error, reload } = usePolling(load, isInProgress);
  const [moving, setMoving] = useState<BoardMove['to'] | null>(null);
  const [message, setMessage] = useState('');

  async function handleReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage('');
    try {
      await replyToClaude(project.id, name, String(new FormData(form).get('message') ?? ''));
      form.reset();
    } catch (reason) {
      setMessage((reason as Error).message);
    }
    await reload();
  }

  function renderTicket() {
    if (!ticket) return error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>;
    return (
      <article className="ticket">
        <div className="stack">
          <h2>{ticket.title}</h2>
          {(message || error) && <p className="error prewrap" role="alert">{message || error}</p>}
          {ticket.running && (
            <>
              <p className="notice" role="status">
                Claude is working on this feature. Don’t change files in the project until it is finished.
              </p>
              <ActionButton action={() => stopClaude(project.id, name)} onDone={() => void reload()}>Stop</ActionButton>
            </>
          )}
          {ticket.problem && (
            <form className="stack" onSubmit={handleReply}>
              <div className="notice" role="alert">
                <strong>This feature needs your attention</strong>
                <p>{ticket.problem}</p>
              </div>
              <label className="field">
                Your answer
                <textarea className="box" name="message" rows={4} placeholder="Leave empty to just continue" />
              </label>
              <div className="actions"><button type="submit" className="primary">Continue</button></div>
            </form>
          )}
          {ticket.stage === 'To_Do' && (
            <>
              <ActionButton
                className={ticket.problem ? undefined : 'primary'}
                action={() => moveCard(project.id, name, { to: 'In_Progress' })}
                onDone={() => void reload()}
              >
                {ticket.problem ? 'Start over' : 'Start'}
              </ActionButton>
              <ActionButton action={() => removeFromBoard(project.id, name)} onDone={() => showBoard(project.id)}>
                Remove from Kanban
              </ActionButton>
            </>
          )}
          {ticket.stage === 'Testing' && (
            <div className="actions">
              <button type="button" className="primary" onClick={() => setMoving('Done')}>Merge</button>
              <button type="button" onClick={() => setMoving('In_Progress')}>Send back</button>
            </div>
          )}
          <section className="field">
            <h3>Description</h3>
            <p className="box prewrap">{ticket.description}</p>
          </section>
          {ticket.body && <p className="box prewrap">{ticket.body}</p>}
        </div>
        <aside className="ticket-side">
          <div className="field">
            <h2>Status</h2>
            <p className="status">{STAGE_NAMES[ticket.stage]}</p>
          </div>
          <div className="field">
            <h2>Priority</h2>
            <p className="status">{ticket.priority ?? 'None'}</p>
          </div>
        </aside>
        {moving && (
          <MoveDialog
            project={project}
            ticket={ticket}
            to={moving}
            onClose={() => setMoving(null)}
            onMoved={(warning) => {
              setMoving(null);
              setMessage(warning ?? '');
              void reload();
            }}
          />
        )}
      </article>
    );
  }

  return <TicketWindow project={project} fromBoard>{renderTicket()}</TicketWindow>;
}
