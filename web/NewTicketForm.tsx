import { type FormEvent, useState } from 'react';
import { createTicket } from './api.ts';
import { closeNewTicket } from './route.ts';

export function NewTicketForm({ projectId }: { projectId: string }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '');
    setSaving(true);
    setError('');
    try {
      await createTicket(projectId, {
        title: value('title'),
        description: value('description'),
        priority: Number(value('priority')),
      });
      closeNewTicket(projectId);
    } catch (reason) {
      setError((reason as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="ticket-form" onSubmit={handleSubmit}>
      <div className="stack">
        <label className="field">
          Title
          <input className="box" name="title" required autoFocus autoComplete="off" />
        </label>
        <label className="field">
          Description
          <textarea className="box" name="description" rows={12} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className="primary" disabled={saving}>{saving ? 'Creating…' : 'Create ticket'}</button>
          <button type="button" onClick={() => closeNewTicket(projectId)} disabled={saving}>Cancel</button>
        </div>
      </div>
      <aside className="ticket-side">
        <div className="field">
          <h2>Status</h2>
          <p className="status">Draft</p>
        </div>
        <label className="field">
          Priority
          <input className="box" name="priority" type="number" min={0} max={9999} step={1} required aria-describedby="priority-hint" />
        </label>
        <p id="priority-hint" className="muted hint">0 is the highest.</p>
      </aside>
    </form>
  );
}
