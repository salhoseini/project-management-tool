import { useEffect, useRef, useState } from 'react';
import type { Project } from '../shared/types.ts';
import { removeProject } from './api.ts';

interface Props {
  project: Project;
  onRemoved: () => void;
  onClose: () => void;
}

export function RemoveProjectDialog({ project, onRemoved, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function handleRemove() {
    setRemoving(true);
    setError('');
    try {
      await removeProject(project.id);
      onRemoved();
    } catch (reason) {
      setError((reason as Error).message);
      setRemoving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="remove-title"
      aria-describedby="remove-text"
      onCancel={(event) => {
        // Escape: let React close the dialog by unmounting it.
        event.preventDefault();
        if (!removing) onClose();
      }}
    >
      <div className="stack">
        <h2 id="remove-title">Remove “{project.name}”?</h2>
        <p id="remove-text">
          This only removes the project from this list. No files are deleted from <strong>{project.path}</strong>.
          To add it again later, you would first have to move or delete the files this tool created there.
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions end">
          <button type="button" autoFocus onClick={onClose} disabled={removing}>Cancel</button>
          <button type="button" className="danger" onClick={handleRemove} disabled={removing}>
            {removing ? 'Removing…' : 'Remove from list'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
