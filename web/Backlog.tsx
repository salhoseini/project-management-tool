import { useEffect, useState } from 'react';
import type { Ticket } from '../shared/types.ts';
import { fetchBacklog } from './api.ts';
import { openNewTicket } from './route.ts';

export function Backlog({ projectId }: { projectId: string }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchBacklog(projectId).then(setTickets, (reason: Error) => setError(reason.message));
  }, [projectId]);

  function renderTickets() {
    if (error) return <p className="error" role="alert">{error}</p>;
    if (!tickets) return <p className="muted">Loading…</p>;
    if (tickets.length === 0) return <p className="muted">No tickets yet.</p>;
    return (
      <ol className="tickets">
        {tickets.map((ticket) => (
          <li key={`${ticket.stage}/${ticket.file}`}>
            <span className="ticket-title">{ticket.title}</span>
            {ticket.stage === 'Draft' && <span className="badge">Draft</span>}
            <span className="muted">{ticket.priority === null ? 'No priority' : `Priority ${ticket.priority}`}</span>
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
