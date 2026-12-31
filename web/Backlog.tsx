import { useCallback } from 'react';
import type { Ticket } from '../shared/types.ts';
import { fetchBacklog } from './api.ts';
import { openNewTicket, openTicket } from './route.ts';
import { usePolling } from './usePolling.ts';

const anyPreparing = (tickets: Ticket[]) => tickets.some((ticket) => ticket.status === 'Preparing');

export function Backlog({ projectId }: { projectId: string }) {
  const load = useCallback(() => fetchBacklog(projectId), [projectId]);
  const { data: tickets, error } = usePolling(load, anyPreparing);

  function renderTickets() {
    if (error) return <p className="error" role="alert">{error}</p>;
    if (!tickets) return <p className="muted">Loading…</p>;
    if (tickets.length === 0) return <p className="muted">No tickets yet.</p>;
    return (
      <ol className="tickets">
        {tickets.map((ticket) => (
          <li key={`${ticket.stage}/${ticket.file}`}>
            <button type="button" onClick={() => openTicket(projectId, ticket.file)}>
              <span className="ticket-title">{ticket.title}</span>
              {ticket.problem && <span className="error">Needs attention</span>}
              {ticket.approved && <span className="badge">On Kanban</span>}
              <span className="badge">{ticket.status}</span>
              <span className="muted">{ticket.priority === null ? 'No priority' : `Priority ${ticket.priority}`}</span>
            </button>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="backlog">
      {renderTickets()}
      <button
        type="button"
        className="add"
        aria-label="New ticket"
        title="New ticket"
        onClick={() => openNewTicket(projectId)}
      >
        +
      </button>
    </div>
  );
}
