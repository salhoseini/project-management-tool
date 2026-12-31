import { type DragEvent, useCallback, useState } from 'react';
import type { BoardMove, BoardStage, BoardTicket, Project } from '../shared/types.ts';
import { fetchBoard, moveCard } from './api.ts';
import { MoveDialog } from './MoveDialog.tsx';
import { openCard } from './route.ts';
import { usePolling } from './usePolling.ts';

const COLUMNS: { name: string; stage: BoardStage }[] = [
  { name: 'To Do', stage: 'To_Do' },
  { name: 'In Progress', stage: 'In_Progress' },
  { name: 'Testing', stage: 'Testing' },
  { name: 'Done', stage: 'Done' },
];

/** The moves the user can make. Claude moves cards from In Progress to Testing. */
function canMove(from: BoardStage, to: BoardStage): to is BoardMove['to'] {
  return (from === 'To_Do' && to === 'In_Progress') || (from === 'Testing' && (to === 'In_Progress' || to === 'Done'));
}

/** The user can also start features from a terminal, so follow anything that is in progress. */
const anyInProgress = (tickets: BoardTicket[]) => tickets.some((ticket) => ticket.stage === 'In_Progress');

export function Kanban({ project }: { project: Project }) {
  const load = useCallback(() => fetchBoard(project.id), [project.id]);
  const { data: tickets, error, reload } = usePolling(load, anyInProgress);
  const [dragged, setDragged] = useState<BoardTicket | null>(null);
  const [confirming, setConfirming] = useState<{ ticket: BoardTicket; to: BoardMove['to'] } | null>(null);
  const [message, setMessage] = useState('');

  async function handleDrop(event: DragEvent, to: BoardStage) {
    event.preventDefault();
    const ticket = dragged;
    setDragged(null);
    if (!ticket || !canMove(ticket.stage, to)) return;
    setMessage('');
    if (ticket.stage === 'Testing') {
      setConfirming({ ticket, to });
      return;
    }
    try {
      await moveCard(project.id, ticket.name, { to });
    } catch (reason) {
      setMessage((reason as Error).message);
    }
    await reload();
  }

  if (!tickets) return error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>;
  return (
    <>
      {(message || error) && <p className="error board-message" role="alert">{message || error}</p>}
      <div className="board">
        {COLUMNS.map(({ name, stage }) => {
          const accepts = dragged !== null && canMove(dragged.stage, stage);
          return (
            <section
              key={stage}
              aria-label={name}
              className={accepts ? 'can-drop' : undefined}
              onDragOver={(event) => accepts && event.preventDefault()}
              onDrop={(event) => void handleDrop(event, stage)}
            >
              <h2>{name}</h2>
              <ul>
                {tickets.filter((ticket) => ticket.stage === stage).map((ticket) => (
                  <li key={ticket.name}>
                    <button
                      type="button"
                      draggable={stage === 'To_Do' || stage === 'Testing'}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', ticket.title);
                        setDragged(ticket);
                      }}
                      onDragEnd={() => setDragged(null)}
                      onClick={() => openCard(project.id, ticket.name)}
                    >
                      <span>{ticket.title}</span>
                      <span className="muted">{ticket.priority === null ? 'No priority' : `Priority ${ticket.priority}`}</span>
                      {ticket.running && <span className="working">Claude is working…</span>}
                      {ticket.problem && <span className="error">Needs attention</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {confirming && (
        <MoveDialog
          project={project}
          ticket={confirming.ticket}
          to={confirming.to}
          onClose={() => setConfirming(null)}
          onMoved={(warning) => {
            setConfirming(null);
            setMessage(warning ?? '');
            void reload();
          }}
        />
      )}
    </>
  );
}
