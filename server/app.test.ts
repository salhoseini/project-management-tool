import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { buildApp } from './app.ts';

let root: string;
let repo: string;
let dataDir: string;
let app: FastifyInstance;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pmt-'));
  repo = join(root, 'my repo');
  dataDir = join(root, 'data');
  mkdirSync(repo);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  git('init', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '--allow-empty', '-m', 'first');
  git('branch', 'custom-baseline');
  app = buildApp(dataDir);
});

afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

const create = (overrides = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { name: 'Mine', path: repo, baseline: 'custom-baseline', description: '', ...overrides },
  });
const list = async () => (await app.inject('/api/projects')).json();
const inRepo = (...parts: string[]) => join(repo, ...parts);
const read = (...parts: string[]) => readFileSync(inRepo(...parts), 'utf8');
const template = (name: string) => readFileSync(join(import.meta.dirname, 'templates', name), 'utf8');
const managed = (...parts: string[]) => join(repo, 'ProjectManagement', ...parts);

test('creates the folder structure, with Project.md matching the example', async () => {
  const response = await create();
  expect(response.statusCode).toBe(201);
  expect(readdirSync(managed()).sort()).toEqual(['Features', 'Instruction.md', 'Project.md']);
  expect(readdirSync(managed('Features')).sort()).toEqual(['Done', 'In_Progress', 'Open']);
  expect(template('Instruction.md')).toContain('# Features');
  expect(read('ProjectManagement', 'Instruction.md')).toBe(template('Instruction.md'));
  const example = readFileSync(join(import.meta.dirname, '../Docs/Examples/example-project.md'), 'utf8');
  expect(readFileSync(managed('Project.md'), 'utf8').trim()).toBe(example.replaceAll('\r\n', '\n').trim());
});

test('stores the description in Project.md and reads it back, headings included', async () => {
  const description = 'Intro\n\n## Description\n\n## Repository\n\n- Baseline: `other`';
  await create({ description });
  expect(readFileSync(managed('Project.md'), 'utf8')).toContain(`\n## Description\n\n${description}\n`);
  expect(await list()).toMatchObject([{ name: 'Mine', path: repo, baseline: 'custom-baseline', description }]);
});

test('lists edits made to Project.md outside the tool', async () => {
  await create();
  writeFileSync(managed('Project.md'), '## Repository\r\n\r\n- Baseline: `main`\r\n\r\n## Description\r\n\r\nEdited\r\n');
  expect(await list()).toMatchObject([{ baseline: 'main', description: 'Edited' }]);
});

test('reports a project whose Project.md is missing', async () => {
  await create();
  rmSync(managed('Project.md'));
  expect(await list()).toMatchObject([{ name: 'Mine', baseline: null, problem: expect.stringContaining('Could not read') }]);
});

test('accepts a quoted path', async () => {
  expect((await create({ path: `"${repo}"` })).json().path).toBe(repo);
});

test.each([
  ['a missing branch', () => ({ baseline: 'nope' }), 'Local branches: custom-baseline, main'],
  ['a missing folder', () => ({ path: join(root, 'nope') }), 'There is no folder'],
  ['a relative path', () => ({ path: 'my repo' }), 'full path'],
  ['a folder outside Git', () => ({ path: root }), 'not a Git repository'],
  ['a blank name', () => ({ name: ' ' }), 'project name'],
])('rejects %s and changes nothing', async (_case, overrides, message) => {
  const response = await create(overrides());
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toContain(message);
  expect(existsSync(managed())).toBe(false);
  expect(await list()).toEqual([]);
});

test('rejects a folder below the repository root', async () => {
  mkdirSync(join(repo, 'sub'));
  const response = await create({ path: join(repo, 'sub') });
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toContain('not its root');
});

test('never overwrites an existing ProjectManagement folder', async () => {
  mkdirSync(managed());
  writeFileSync(managed('Project.md'), 'keep me');
  expect((await create()).statusCode).toBe(409);
  expect(readFileSync(managed('Project.md'), 'utf8')).toBe('keep me');
  expect(await list()).toEqual([]);
});

test('rejects a path that is already a project', async () => {
  await create();
  const response = await create({ name: 'Again' });
  expect(response.statusCode).toBe(409);
  expect(response.json().message).toContain('"Mine"');
});

test('removes only what it created if the project list cannot be saved', async () => {
  writeFileSync(dataDir, 'a file where the data folder should be');
  mkdirSync(inRepo('.claude', 'skills'), { recursive: true });
  writeFileSync(inRepo('.claude', 'settings.json'), '{}');
  expect((await create()).statusCode).toBe(500);
  expect(readdirSync(repo).sort()).toEqual(['.claude', '.git']);
  expect(readdirSync(inRepo('.claude')).sort()).toEqual(['settings.json', 'skills']);
  expect(readdirSync(inRepo('.claude', 'skills'))).toEqual([]);
});

test('adds the reviewer agent and the skills', async () => {
  await create();
  expect(read('.claude/agents/reviewer.md')).toBe(template('reviewer.md'));
  expect(read('.claude/skills/new-feature/SKILL.md')).toBe(template('new-feature-skill.md'));
  expect(read('.claude/skills/gate/SKILL.md')).toBe(template('gate-skill.md'));
});

test('initializes Claude in a project that does not use it', async () => {
  await create();
  expect(read('CLAUDE.md')).toBe('@AGENTS.md\n');
  expect(read('AGENTS.md')).toContain('# Mine\n');
  expect(read('AGENTS.md')).toContain('\n\n## Build and test\n\n- Build: not set\n- Test: not set\n');
  expect(read('AGENTS.md')).toContain('ProjectManagement/Instruction.md');
});

test.each(['CLAUDE.md', '.claude/CLAUDE.md'])('leaves an existing %s alone and adds an AGENTS.md with only the build commands', async (file) => {
  mkdirSync(inRepo('.claude'));
  writeFileSync(inRepo(file), 'my rules');
  await create();
  expect(read(file)).toBe('my rules');
  expect(read('AGENTS.md')).toBe('## Build and test\n\n- Build: not set\n- Test: not set\n');
  expect(existsSync(inRepo('CLAUDE.md'))).toBe(file === 'CLAUDE.md');
});

test('imports an existing AGENTS.md without changing it', async () => {
  writeFileSync(inRepo('AGENTS.md'), 'my rules');
  await create();
  expect(read('AGENTS.md')).toBe('my rules');
  expect(read('CLAUDE.md')).toBe('@AGENTS.md\n');
});

test('keeps other agents and skills', async () => {
  mkdirSync(inRepo('.claude', 'agents'), { recursive: true });
  writeFileSync(inRepo('.claude', 'agents', 'other.md'), 'other');
  expect((await create()).statusCode).toBe(201);
  expect(readdirSync(inRepo('.claude', 'agents')).sort()).toEqual(['other.md', 'reviewer.md']);
});

test.each(['agents/reviewer.md', 'skills/new-feature/SKILL.md', 'skills/gate/SKILL.md'])(
  'stops without changes if .claude/%s exists',
  async (file) => {
    const existing = inRepo('.claude', file);
    mkdirSync(join(existing, '..'), { recursive: true });
    writeFileSync(existing, 'mine');
    const response = await create();
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toContain(join('.claude', file));
    expect(readFileSync(existing, 'utf8')).toBe('mine');
    expect(readdirSync(repo).sort()).toEqual(['.claude', '.git']);
    expect(await list()).toEqual([]);
  },
);

test('removes a project from the list without touching its files', async () => {
  const { id } = (await create()).json();
  const files = readdirSync(repo, { recursive: true });
  expect((await app.inject({ method: 'DELETE', url: `/api/projects/${id}` })).statusCode).toBe(204);
  expect(await list()).toEqual([]);
  expect(readdirSync(repo, { recursive: true })).toEqual(files);
});

test('reports removing a project that is not in the list', async () => {
  await create();
  expect((await app.inject({ method: 'DELETE', url: '/api/projects/nope' })).statusCode).toBe(404);
  expect(await list()).toHaveLength(1);
});
