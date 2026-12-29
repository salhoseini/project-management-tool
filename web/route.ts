import { useSyncExternalStore } from 'react';

// The open window is kept in the URL, so reloading stays on it and the browser's Back button works.
const projectUrl = (id: string) => `#/projects/${id}`;

export interface Route {
  /** Null in the project list. */
  projectId: string | null;
  creatingTicket: boolean;
}

export function openProject(id: string): void {
  location.hash = projectUrl(id);
}

export function openNewTicket(projectId: string): void {
  location.hash = `${projectUrl(projectId)}/new-ticket`;
}

/** Replaces the history entry, so that Back doesn't return to a finished or cancelled form. */
export function closeNewTicket(projectId: string): void {
  location.replace(projectUrl(projectId));
}

export function showProjectList(): void {
  location.hash = '#/';
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const match = /^#\/projects\/([^/]+)(\/new-ticket)?$/.exec(hash);
  return { projectId: match?.[1] ?? null, creatingTicket: Boolean(match?.[2]) };
}

function subscribe(onChange: () => void): () => void {
  addEventListener('hashchange', onChange);
  return () => removeEventListener('hashchange', onChange);
}
