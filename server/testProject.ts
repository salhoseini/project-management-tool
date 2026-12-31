// Gives each test a throwaway Git repository and an app that uses it. Import it from a test file.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach } from 'vitest';
import { buildApp } from './app.ts';
import type { ImplementFeature, PrepareFeature } from './claudeCli.ts';

export let root: string;
export let repo: string;
export let dataDir: string;
export let app: FastifyInstance;
let prepareFeature: PrepareFeature;
let implementFeature: ImplementFeature;

/** Decides what happens when the app asks Claude to prepare a feature. */
export function mockClaude(prepare: PrepareFeature): void {
  prepareFeature = prepare;
}

/** Decides what happens when the app asks Claude to work on a feature. */
export function mockImplementation(implement: ImplementFeature): void {
  implementFeature = implement;
}

export const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe', encoding: 'utf8' }).trim();

/** Starts the app again with the same data, as after a restart. */
export async function restart(): Promise<void> {
  await app.close();
  startApp();
}

function startApp(): void {
  app = buildApp(dataDir, {
    prepareFeature: (...args) => prepareFeature(...args),
    implementFeature: (request) => implementFeature(request),
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pmt-'));
  repo = join(root, 'my repo');
  dataDir = join(root, 'data');
  mkdirSync(repo);
  git('init', '-b', 'main');
  git('config', 'user.name', 't');
  git('config', 'user.email', 't@example.com');
  git('commit', '--allow-empty', '-m', 'first');
  git('branch', 'custom-baseline');
  prepareFeature = async () => '';
  implementFeature = async () => '';
  startApp();
});

afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

export const create = (overrides = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { name: 'Mine', path: repo, baseline: 'custom-baseline', description: '', ...overrides },
  });
export const list = async () => (await app.inject('/api/projects')).json();
export const inRepo = (...parts: string[]) => join(repo, ...parts);
export const read = (...parts: string[]) => readFileSync(inRepo(...parts), 'utf8');
export const template = (name: string) => readFileSync(join(import.meta.dirname, 'templates', name), 'utf8');
export const managed = (...parts: string[]) => join(repo, 'ProjectManagement', ...parts);

export const backlog = async () => {
  const [{ id }] = await list();
  return app.inject(`/api/projects/${id}/backlog`);
};

export const example = (name: string) =>
  readFileSync(join(import.meta.dirname, '../Docs/Examples', name), 'utf8').replaceAll('\r\n', '\n').trim();

export const createTicket = async (overrides = {}) => {
  const [{ id }] = await list();
  const payload = { title: 'Dash', description: 'Move fast', priority: 1, ...overrides };
  return app.inject({ method: 'POST', url: `/api/projects/${id}/backlog`, payload });
};

export const draftFile = (file: string) => read('ProjectManagement', 'Features', 'Draft', file);

export const ticketRequest = async (method: 'GET' | 'PUT' | 'POST', path: string, payload?: object) => {
  const [{ id }] = await list();
  return app.inject({ method, url: `/api/projects/${id}/backlog/${path}`, payload });
};

export const editTicket = (file: string, overrides = {}) =>
  ticketRequest('PUT', file, { title: 'Dash', description: 'Move fast', priority: 1, ...overrides });

export const getTicket = async (file: string) => (await ticketRequest('GET', file)).json();
