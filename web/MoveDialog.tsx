import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { BoardMove, BoardTicket, Project } from '../shared/types.ts';
import { moveCard } from './api.ts';

interface Props {
  project: Project;
  ticket: BoardTicket;
  to: BoardMove['to'];
  onMoved: (warning?: string) => void;
  onClose: () => void;
}

/** Moves a card out of Testing: back to In Progress with feedback, or on to Done by merging it. */
export function MoveDialog({ project, ticket, to, onMoved, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const merging = to === 'Done';

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const feedback = String(new FormData(event.currentTarget).get('feedback') ?? '');
    setBusy(true);
    setError('');
    try {
      const { warning } = await moveCard(project.id, ticket.name, merging ? { to } : { to, feedback });
      onMoved(warning);
    } catch (reason) {
      setError((reason as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="move-title"
      onCancel={(event) => {
        // Escape: let React close the dialog by unmounting it.
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form className="stack" onSubmit={handleSubmit}>
        <h2 id="move-title">{merging ? `Merge “${ticket.title}”?` : `Send “${ticket.title}” back?`}</h2>
        {merging ? (
          <p>
            This merges the feature into <strong>{project.baseline}</strong> and pushes <strong>{project.baseline}</strong> to
            origin, if the project has one. Afterwards the project has {project.baseline} checked out.
          </p>
        ) : (
          <label className="field">
            What needs to change?
            <textarea className="box" name="feedback" rows={6} required autoFocus />
            <span className="muted hint">Claude fixes this on the same branch, then runs the gate again.</span>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions end">
          <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="primary" disabled={busy}>
            {merging ? (busy ? 'Merging…' : 'Merge and push') : 'Send back'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
