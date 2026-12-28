import Fastify, { type FastifyInstance } from 'fastify';
import type { NewProject } from '../shared/types.ts';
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

  return app;
}
