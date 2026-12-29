import Fastify, { type FastifyInstance } from 'fastify';
import type { NewProject, NewTicket, TicketEdit } from '../shared/types.ts';
import { type PrepareFeature, prepareWithClaude } from './claudeCli.ts';
import { UserError } from './errors.ts';
import { Preparations } from './preparations.ts';
import { createProject, listProjects } from './projects.ts';
import { type RegisteredProject, Registry } from './registry.ts';
import { createTicket, findTicket, listBacklog, updateDraft } from './tickets.ts';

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

interface Options {
  logger?: boolean;
  /** Tests replace this, so that they don't run Claude. */
  prepareFeature?: PrepareFeature;
}

interface TicketParams {
  id: string;
  file: string;
}

export function buildApp(dataDir: string, { logger = false, prepareFeature = prepareWithClaude }: Options = {}): FastifyInstance {
  const app = Fastify({ logger });
  const registry = new Registry(dataDir);
  const preparations = new Preparations(prepareFeature);
  app.addHook('onClose', async () => preparations.stop());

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

  app.get<{ Params: { id: string } }>('/api/projects/:id/backlog', async (request) => {
    const { path } = findProject(request.params.id);
    return (await listBacklog(path)).map((ticket) => preparations.describe(path, ticket));
  });

  app.post<{ Params: { id: string }; Body: NewTicket }>(
    '/api/projects/:id/backlog',
    { schema: { body: newTicketSchema } },
    async (request, reply) => {
      const ticket = await createTicket(findProject(request.params.id).path, request.body);
      return reply.code(201).send(ticket);
    },
  );

  app.get<{ Params: TicketParams }>('/api/projects/:id/backlog/:file', async (request) => {
    const { path } = findProject(request.params.id);
    return preparations.describe(path, await findTicket(path, request.params.file));
  });

  app.put<{ Params: TicketParams; Body: TicketEdit }>(
    '/api/projects/:id/backlog/:file',
    { schema: { body: newTicketSchema } },
    async (request) => {
      const { path } = findProject(request.params.id);
      const ticket = await findTicket(path, request.params.file);
      preparations.assertEditable(path, ticket);
      const updated = await updateDraft(path, ticket.file, request.body);
      preparations.clearProblem(path, ticket.file);
      return updated;
    },
  );

  // Answers right away. Preparing takes minutes, so clients follow the ticket's status instead.
  app.post<{ Params: TicketParams }>('/api/projects/:id/backlog/:file/prepare', async (request, reply) => {
    const { path } = findProject(request.params.id);
    await preparations.start(path, await findTicket(path, request.params.file));
    return reply.code(202).send();
  });

  return app;
}
