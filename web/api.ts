import type { NewProject, NewTicket, Project, Ticket, TicketDetails, TicketEdit } from '../shared/types.ts';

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

export const createTicket = (projectId: string, ticket: NewTicket) =>
  send<Ticket>('POST', `/api/projects/${projectId}/backlog`, ticket);

const ticketUrl = (projectId: string, file: string) => `/api/projects/${projectId}/backlog/${encodeURIComponent(file)}`;

export const fetchTicket = (projectId: string, file: string) => request<TicketDetails>(ticketUrl(projectId, file));

export const updateTicket = (projectId: string, file: string, ticket: TicketEdit) =>
  send<Ticket>('PUT', ticketUrl(projectId, file), ticket);

export const prepareTicket = (projectId: string, file: string) =>
  request<null>(`${ticketUrl(projectId, file)}/prepare`, { method: 'POST' });
