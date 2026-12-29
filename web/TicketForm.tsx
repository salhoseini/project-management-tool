import { type FormEvent, type ReactNode, useState } from 'react';
import type { TicketEdit } from '../shared/types.ts';

interface Props {
  initial?: { title: string; description: string; priority: number | null };
  saveLabel: string;
  onSave: (ticket: TicketEdit) => Promise<void>;
  /** Adds a Prepare button, which should save the ticket first. */
  onPrepare?: (ticket: TicketEdit) => Promise<void>;
  onCancel: () => void;
  /** Shown above the buttons. */
  children?: ReactNode;
}

export function TicketForm({ initial, saveLabel, onSave, onPrepare, onCancel, children }: Props) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const submit = onPrepare && submitter?.getAttribute('value') === 'prepare' ? onPrepare : onSave;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '');
    setBusy(true);
    setError('');
    try {
      await submit({ title: value('title'), description: value('description'), priority: Number(value('priority')) });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ticket" onSubmit={handleSubmit}>
      <div className="stack">
        <label className="field">
          Title
          <input className="box" name="title" defaultValue={initial?.title} required autoFocus={!initial} autoComplete="off" />
        </label>
        <label className="field">
          Description
          <textarea className="box" name="description" defaultValue={initial?.description} rows={12} required />
        </label>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className={onPrepare ? undefined : 'primary'} disabled={busy}>{saveLabel}</button>
          {onPrepare && (
            <button type="submit" className="primary" value="prepare" disabled={busy}>Save and prepare</button>
          )}
          <button type="button" onClick={onCancel} disabled={busy}>Cancel</button>
        </div>
        {onPrepare && (
          <p className="muted hint">
            Preparing starts Claude in the project to work out the tasks and expected behaviour. It uses your Claude
            account, and the ticket can’t be changed here afterwards.
          </p>
        )}
      </div>
      <aside className="ticket-side">
        <div className="field">
          <h2>Status</h2>
          <p className="status">Draft</p>
        </div>
        <label className="field">
          Priority
          <input
            className="box"
            name="priority"
            type="number"
            min={0}
            max={9999}
            step={1}
            defaultValue={initial?.priority ?? undefined}
            required
            aria-describedby="priority-hint"
          />
        </label>
        <p id="priority-hint" className="muted hint">0 is the highest.</p>
      </aside>
    </form>
  );
}
