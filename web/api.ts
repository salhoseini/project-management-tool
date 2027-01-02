import type { BoardMove, BoardTicket, BoardTicketDetails, DocumentationPage, NewProject, NewTicket, OutdatedFile, Project, Ticket, TicketDetails, TicketEdit } from '../shared/types.ts';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? 'The server is not responding. Is it running?');
  return body;
}

export const fetchProjects = () => request<Project[]>('/api/projects');

const send = <T>(method: 'POST' | 'PUT', url: string, body: unknown) =>
  request<T>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const createProject = (project: NewProject) => send<Project>('POST', '/api/projects', project);

export const removeProject = (id: string) => request<null>(`/api/projects/${id}`, { method: 'DELETE' });

export const fetchBacklog = (projectId: string) => request<Ticket[]>(`/api/projects/${projectId}/backlog`);

export const fetchBoard = (projectId: string) => request<BoardTicket[]>(`/api/projects/${projectId}/board`);

const cardUrl = (projectId: string, name: string) => `/api/projects/${projectId}/board/${encodeURIComponent(name)}`;

export const fetchCard = (projectId: string, name: string) => request<BoardTicketDetails>(cardUrl(projectId, name));

export const removeFromBoard = (projectId: string, name: string) =>
  request<null>(cardUrl(projectId, name), { method: 'DELETE' });

/** The warning says what the user still has to do, although the move succeeded. */
export const moveCard = (projectId: string, name: string, move: BoardMove) =>
  send<{ warning?: string }>('POST', `${cardUrl(projectId, name)}/move`, move);

export const replyToClaude = (projectId: string, name: string, message: string) =>
  send<null>('POST', `${cardUrl(projectId, name)}/reply`, { message });

export const stopClaude = (projectId: string, name: string) =>
  request<null>(`${cardUrl(projectId, name)}/stop`, { method: 'POST' });

export const fetchOutdatedFiles = (projectId: string) =>
  request<OutdatedFile[]>(`/api/projects/${projectId}/outdated-files`);

/** With a feature, as its branch has it. Otherwise from the baseline. */
export const fetchDocumentation = (projectId: string, feature: string | null) =>
  request<DocumentationPage[]>(
    `/api/projects/${projectId}/documentation${feature ? `?feature=${encodeURIComponent(feature)}` : ''}`,
  );

export const createTicket = (projectId: string, ticket: NewTicket) =>
  send<Ticket>('POST', `/api/projects/${projectId}/backlog`, ticket);

const ticketUrl = (projectId: string, file: string) => `/api/projects/${projectId}/backlog/${encodeURIComponent(file)}`;

export const fetchTicket = (projectId: string, file: string) => request<TicketDetails>(ticketUrl(projectId, file));

export const updateTicket = (projectId: string, file: string, ticket: TicketEdit) =>
  send<Ticket>('PUT', ticketUrl(projectId, file), ticket);

export const addToBoard = (projectId: string, file: string) =>
  request<null>(`${ticketUrl(projectId, file)}/approve`, { method: 'POST' });

export const prepareTicket = (projectId: string, file: string) =>
  request<null>(`${ticketUrl(projectId, file)}/prepare`, { method: 'POST' });
