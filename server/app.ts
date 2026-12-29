import Fastify, { type FastifyInstance } from 'fastify';
import type { NewProject, NewTicket } from '../shared/types.ts';
import { UserError } from './errors.ts';
import { createProject, listProjects } from './projects.ts';
import { type RegisteredProject, Registry } from './registry.ts';
import { createTicket, listBacklog } from './tickets.ts';

const newProjectSchema = {
  type: 'object',
  required: ['name', 'path', 'baseline', 'description'],
  properties: {
    name: { type: 'string' },
    path: { type: 'string' },
    baseline: { type: 'string' },
    description: { type: 'string' },
  },
};

const newTicketSchema = {
  type: 'object',
  required: ['title', 'description', 'priority'],
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    tasks: { type: 'array', items: { type: 'string' } },
    expectedBehaviour: { type: 'string' },
    priority: { type: 'integer', minimum: 0, maximum: 9999 },
  },
};

const projectNotFound = () => new UserError('This project is no longer in the list.', 404);

export function buildApp(dataDir: string, logger = false): FastifyInstance {
  const app = Fastify({ logger });
  const registry = new Registry(dataDir);

  function findProject(id: string): RegisteredProject {
    const project = registry.list().find((candidate) => candidate.id === id);
    if (!project) throw projectNotFound();
    return project;
  }

  app.get('/api/projects', () => listProjects(registry));

  app.post<{ Body: NewProject }>('/api/projects', { schema: { body: newProjectSchema } }, async (request, reply) => {
    const project = await createProject(registry, request.body);
    return reply.code(201).send(project);
  });

  // Only takes the project off the list. Its files are the user's and stay where they are.
  app.delete<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    if (!registry.remove(request.params.id)) throw projectNotFound();
    return reply.code(204).send();
  });

  app.get<{ Params: { id: string } }>('/api/projects/:id/backlog', (request) =>
    listBacklog(findProject(request.params.id).path),
  );

  app.post<{ Params: { id: string }; Body: NewTicket }>(
    '/api/projects/:id/backlog',
    { schema: { body: newTicketSchema } },
    async (request, reply) => {
      const ticket = await createTicket(findProject(request.params.id).path, request.body);
      return reply.code(201).send(ticket);
    },
  );

  return app;
}
