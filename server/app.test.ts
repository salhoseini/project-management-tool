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
  expect(readdirSync(managed('Features')).sort()).toEqual(['Done', 'Draft', 'In_Progress', 'Open']);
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
  expect(read('.claude/skills/prepare-feature/SKILL.md')).toBe(template('prepare-feature-skill.md'));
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

test.each(['agents/reviewer.md', 'skills/prepare-feature/SKILL.md', 'skills/new-feature/SKILL.md', 'skills/gate/SKILL.md'])(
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

const backlog = async () => {
  const [{ id }] = await list();
  return app.inject(`/api/projects/${id}/backlog`);
};

test('lists draft and open feature files by priority', async () => {
  await create();
  expect((await backlog()).json()).toEqual([]);
  for (const file of ['feature_ledge_climb_10.md', 'feature_jump_2.md', 'notes.md', 'image.png']) {
    writeFileSync(managed('Features', 'Open', file), '');
  }
  writeFileSync(managed('Features', 'Draft', 'feature_dash_2.md'), '');
  writeFileSync(managed('Features', 'Done', 'feature_old_0.md'), '');
  expect((await backlog()).json()).toEqual([
    { file: 'feature_dash_2.md', stage: 'Draft', title: 'dash', priority: 2 },
    { file: 'feature_jump_2.md', stage: 'Open', title: 'jump', priority: 2 },
    { file: 'feature_ledge_climb_10.md', stage: 'Open', title: 'ledge climb', priority: 10 },
    { file: 'notes.md', stage: 'Open', title: 'notes', priority: null },
  ]);
});

test('has an empty backlog without a Features folder, but reports a missing project', async () => {
  await create();
  rmSync(managed('Features'), { recursive: true });
  expect((await backlog()).json()).toEqual([]);
  rmSync(managed(), { recursive: true });
  expect((await backlog()).statusCode).toBe(404);
  expect((await app.inject('/api/projects/nope/backlog')).statusCode).toBe(404);
});

const example = (name: string) =>
  readFileSync(join(import.meta.dirname, '../Docs/Examples', name), 'utf8').replaceAll('\r\n', '\n').trim();
const createTicket = async (overrides = {}) => {
  const [{ id }] = await list();
  const payload = { title: 'Dash', description: 'Move fast', priority: 1, ...overrides };
  return app.inject({ method: 'POST', url: `/api/projects/${id}/backlog`, payload });
};
const draftFile = (file: string) => read('ProjectManagement', 'Features', 'Draft', file);

test('creates a draft with only a description', async () => {
  await create();
  expect((await createTicket()).statusCode).toBe(201);
  expect(draftFile('feature_Dash_1.md')).toBe('---\ndescription: Move fast\n---\n');
  expect(readdirSync(managed('Features', 'Open'))).toEqual([]);
});

test('creates a feature file with tasks, matching the example, and lists it', async () => {
  await create();
  const text = example('example-feature.md');
  const response = await createTicket({
    title: "The player's Movement System: v1.2!",
    description: /^description: (.+)$/m.exec(text)![1],
    tasks: text.split('## Tasks\n\n')[1].split('\n'),
    priority: 0,
  });
  const ticket = { file: 'feature_The_players_Movement_System_v1_2_0.md', stage: 'Draft', title: 'The players Movement System v1 2', priority: 0 };
  expect(response.statusCode).toBe(201);
  expect(response.json()).toEqual(ticket);
  expect(draftFile(ticket.file).trim()).toBe(text);
  expect((await backlog()).json()).toEqual([ticket]);
});

test('writes the expected behaviour, and descriptions that plain YAML cannot hold', async () => {
  await create();
  await createTicket({ description: 'Goal: dash\r\n\r\n---\nMore', tasks: ['- One', '', '  * Two '], expectedBehaviour: 'It dashes.\n' });
  expect(draftFile('feature_Dash_1.md')).toBe(
    '---\ndescription: |-\n  Goal: dash\n\n  ---\n  More\n---\n\n## Tasks\n\n- One\n- Two\n\n## Expected Behaviour\n\nIt dashes.\n',
  );
});

test('creates a ticket when a fresh clone lacks the Features folder', async () => {
  await create();
  rmSync(managed('Features'), { recursive: true });
  expect((await createTicket()).statusCode).toBe(201);
});

test.each([
  ['a title without letters or numbers', { title: '../..' }, 'title'],
  ['a title that is too long', { title: 'x'.repeat(81) }, 'Shorten'],
  ['a blank description', { description: ' ' }, 'description'],
  ['a negative priority', { priority: -1 }, 'priority'],
])('rejects a ticket with %s', async (_case, overrides, message) => {
  await create();
  const response = await createTicket(overrides);
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toContain(message);
  expect(readdirSync(managed('Features', 'Draft'))).toEqual([]);
});

test('rejects a ticket whose name is used in any stage', async () => {
  await create();
  await createTicket({ description: 'first' });
  expect((await createTicket({ title: 'dash' })).statusCode).toBe(409);
  expect(draftFile('feature_Dash_1.md')).toContain('first');
  mkdirSync(managed('Features', 'Done', 'feature_Jump_1'));
  expect((await createTicket({ title: 'Jump' })).statusCode).toBe(409);
  expect((await createTicket({ title: 'Jump', priority: 2 })).statusCode).toBe(201);
});
