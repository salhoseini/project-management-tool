import type { NewProject, Project } from '../shared/types.ts';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? 'The server is not responding. Is it running?');
  return body;
}

export const fetchProjects = () => request<Project[]>('/api/projects');

export const createProject = (project: NewProject) =>
  request<Project>('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project),
  });

export const removeProject = (id: string) => request<null>(`/api/projects/${id}`, { method: 'DELETE' });
