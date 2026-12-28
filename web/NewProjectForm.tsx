import { type FormEvent, useState } from 'react';
import type { Project } from '../shared/types.ts';
import { createProject } from './api.ts';

interface Props {
  onCreated: (project: Project) => void;
  onCancel: () => void;
}

export function NewProjectForm({ onCreated, onCancel }: Props) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '');
    setSaving(true);
    setError('');
    try {
      onCreated(
        await createProject({
          name: value('name'),
          path: value('path'),
          baseline: value('baseline'),
          description: value('description'),
        }),
      );
    } catch (reason) {
      setError((reason as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <h2>New project</h2>
      <label className="field">
        Name
        <input className="box" name="name" required autoFocus autoComplete="off" />
      </label>
      <label className="field">
        Project path
        <input
          className="box mono"
          name="path"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Full path to the root of a Git repository"
        />
      </label>
      <label className="field">
        Baseline branch
        <input
          className="box mono"
          name="baseline"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Existing branch that future work merges into"
        />
      </label>
      <label className="field">
        Description
        <textarea className="box description" name="description" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Creating…' : 'Create project'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}
