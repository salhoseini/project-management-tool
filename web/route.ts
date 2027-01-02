import { useSyncExternalStore } from 'react';

// The open window is kept in the URL, so reloading stays on it and the browser's Back button works.
const projectUrl = (id: string) => `#/projects/${id}`;
const ticketUrl = (projectId: string, file: string) => `${projectUrl(projectId)}/tickets/${encodeURIComponent(file)}`;

const boardUrl = (projectId: string) => `${projectUrl(projectId)}/kanban`;

/** With a feature, the page as that feature's branch has it. */
export const documentationUrl = (projectId: string, page?: string, feature?: string | null) =>
  [`${projectUrl(projectId)}/documentation`, ...[page, feature].flatMap((part) => (part ? [encodeURIComponent(part)] : []))].join('/');

export interface DocumentationRoute {
  /** Null for the overview. */
  page: string | null;
  feature: string | null;
}

export interface Route {
  /** Null in the project list. */
  projectId: string | null;
  creatingTicket: boolean;
  /** The file name of the open ticket. */
  ticketFile: string | null;
  /** On the Kanban tab, or on one of its cards. */
  kanban: boolean;
  /** The name of the open card. */
  card: string | null;
  /** On the Documentation tab. */
  documentation: DocumentationRoute | null;
}

export function openProject(id: string): void {
  location.hash = projectUrl(id);
}

export function openNewTicket(projectId: string): void {
  location.hash = `${projectUrl(projectId)}/new-ticket`;
}

export function openTicket(projectId: string, file: string): void {
  location.hash = ticketUrl(projectId, file);
}

/** Follows a ticket whose file was renamed. The old address no longer works, so it is replaced. */
export function replaceTicket(projectId: string, file: string): void {
  location.replace(ticketUrl(projectId, file));
}

export function openCard(projectId: string, name: string): void {
  location.hash = `${boardUrl(projectId)}/${encodeURIComponent(name)}`;
}

/** These replace the history entry, so that Back doesn't return to a closed ticket or another tab. */
export function showBoard(projectId: string): void {
  location.replace(boardUrl(projectId));
}

export function showDocumentation(projectId: string): void {
  location.replace(documentationUrl(projectId));
}

export function showBacklog(projectId: string): void {
  location.replace(projectUrl(projectId));
}

export function showProjectList(): void {
  location.hash = '#/';
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const match = /^#\/projects\/([^/]+)(?:\/(?:(new-ticket)|tickets\/([^/]+)|(kanban)(?:\/([^/]+))?|(documentation)(?:\/([^/]+)(?:\/([^/]+))?)?))?$/.exec(hash);
  return {
    projectId: match?.[1] ?? null,
    creatingTicket: Boolean(match?.[2]),
    ticketFile: decode(match?.[3]),
    kanban: Boolean(match?.[4]),
    card: decode(match?.[5]),
    documentation: match?.[6] ? { page: decode(match[7]), feature: decode(match[8]) } : null,
  };
}

const decode = (part: string | undefined) => (part ? decodeURIComponent(part) : null);

function subscribe(onChange: () => void): () => void {
  addEventListener('hashchange', onChange);
  return () => removeEventListener('hashchange', onChange);
}
