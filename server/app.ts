import Fastify, { type FastifyInstance } from 'fastify';
import type { NewProject } from '../shared/types.ts';
import { UserError } from './errors.ts';
import { createProject, listProjects } from './projects.ts';
import { Registry } from './registry.ts';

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

export function buildApp(dataDir: string, logger = false): FastifyInstance {
  const app = Fastify({ logger });
  const registry = new Registry(dataDir);

  app.get('/api/projects', () => listProjects(registry));

  app.post<{ Body: NewProject }>('/api/projects', { schema: { body: newProjectSchema } }, async (request, reply) => {
    const project = await createProject(registry, request.body);
    return reply.code(201).send(project);
  });

  // Only takes the project off the list. Its files are the user's and stay where they are.
  app.delete<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    if (!registry.remove(request.params.id)) throw new UserError('This project is no longer in the list.', 404);
    return reply.code(204).send();
  });

  return app;
}
