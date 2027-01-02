import Fastify, { type FastifyInstance } from 'fastify';
import type { BoardMove, NewProject, NewTicket, TicketEdit } from '../shared/types.ts';
import { Board } from './board.ts';
import { type ImplementFeature, implementWithClaude, type PrepareFeature, prepareWithClaude } from './claudeCli.ts';
import { readDocumentation } from './documentation.ts';
import { UserError } from './errors.ts';
import { Preparations } from './preparations.ts';
import { createProject, listProjects } from './projects.ts';
import { type RegisteredProject, Registry } from './registry.ts';
import { listOutdatedFiles } from './workflowFiles.ts';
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

const moveSchema = {
  type: 'object',
  required: ['to'],
  properties: { to: { enum: ['In_Progress', 'Done'] }, feedback: { type: 'string' } },
};

const replySchema = { type: 'object', required: ['message'], properties: { message: { type: 'string' } } };

const projectNotFound = () => new UserError('This project is no longer in the list.', 404);

interface Options {
  logger?: boolean;
  /** Tests replace these, so that they don't run Claude. */
  prepareFeature?: PrepareFeature;
  implementFeature?: ImplementFeature;
}

interface TicketParams {
  id: string;
  file: string;
}

interface CardParams {
  id: string;
  name: string;
}

export function buildApp(dataDir: string, options: Options = {}): FastifyInstance {
  const { logger = false, prepareFeature = prepareWithClaude, implementFeature = implementWithClaude } = options;
  const app = Fastify({ logger });
  const registry = new Registry(dataDir);
  const preparations = new Preparations(prepareFeature);
  const board = new Board(dataDir, implementFeature);
  // The port is taken by now, so no other copy of this tool can still be using these runs.
  app.addHook('onListen', () => board.endLeftoverRuns());
  app.addHook('onClose', async () => {
    preparations.stop();
    board.close();
  });

  // There is no login, so make sure that a website can't reach this server through a domain of its own.
  app.addHook('onRequest', async (request) => {
    if (!['localhost', '127.0.0.1'].includes(request.hostname)) throw new UserError('Open this tool through localhost.', 403);
  });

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
    board.assertIdle(findProject(request.params.id).path);
    registry.remove(request.params.id);
    return reply.code(204).send();
  });

  app.get<{ Params: { id: string } }>('/api/projects/:id/outdated-files', (request) =>
    listOutdatedFiles(findProject(request.params.id).path));

  app.get<{ Params: { id: string }; Querystring: { feature?: string } }>(
    '/api/projects/:id/documentation',
    { schema: { querystring: { type: 'object', properties: { feature: { type: 'string' } } } } },
    (request) => readDocumentation(findProject(request.params.id).path, request.query.feature),
  );

  app.get<{ Params: { id: string } }>('/api/projects/:id/board', (request) => board.list(findProject(request.params.id).path));

  app.get<{ Params: CardParams }>('/api/projects/:id/board/:name', (request) =>
    board.find(findProject(request.params.id).path, request.params.name));

  app.delete<{ Params: CardParams }>('/api/projects/:id/board/:name', async (request, reply) => {
    await board.removeFromToDo(findProject(request.params.id).path, request.params.name);
    return reply.code(204).send();
  });

  // Starting Claude answers right away. Clients follow the card instead.
  app.post<{ Params: CardParams; Body: BoardMove }>(
    '/api/projects/:id/board/:name/move',
    { schema: { body: moveSchema } },
    async (request) => {
      const { path } = findProject(request.params.id);
      const { name } = request.params;
      const { to, feedback } = request.body;
      if (to === 'Done') return { warning: await board.merge(path, name) };
      if (feedback === undefined) await board.start(path, name);
      else await board.rework(path, name, feedback);
      return {};
    },
  );

  app.post<{ Params: CardParams; Body: { message: string } }>(
    '/api/projects/:id/board/:name/reply',
    { schema: { body: replySchema } },
    async (request, reply) => {
      await board.reply(findProject(request.params.id).path, request.params.name, request.body.message);
      return reply.code(202).send();
    },
  );

  app.post<{ Params: CardParams }>('/api/projects/:id/board/:name/stop', async (request, reply) => {
    board.stopRun(findProject(request.params.id).path, request.params.name);
    return reply.code(202).send();
  });

  app.post<{ Params: TicketParams }>('/api/projects/:id/backlog/:file/approve', async (request, reply) => {
    const { path } = findProject(request.params.id);
    const ticket = preparations.describe(path, await findTicket(path, request.params.file));
    if (ticket.status !== 'Ready') throw new UserError('Prepare this ticket before adding it to the Kanban board.', 409);
    await board.add(path, ticket.file);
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
