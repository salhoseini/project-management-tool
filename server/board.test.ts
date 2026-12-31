import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, test, vi } from 'vitest';
import type { Implementation } from './claudeCli.ts';
import { app, backlog, create, createTicket, git, inRepo, list, managed, mockImplementation, repo, restart, root, ticketRequest } from './testProject.ts';

const DASH = 'feature_Dash_1';
const JUMP = 'feature_Jump_2';
const PLAN = '---\ndescription: Move fast\n---\n\n## Tasks\n\n- One\n';

const card = async (method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object) => {
  const [{ id }] = await list();
  return app.inject({ method, url: `/api/projects/${id}/board${path}`, payload });
};
const move = (name: string, payload: object) => card('POST', `/${name}/move`, payload);
const start = (name = DASH) => move(name, { to: 'In_Progress' });
const stages = async () =>
  Object.fromEntries((await card('GET', '')).json().map((ticket: { name: string; stage: string }) => [ticket.name, ticket.stage]));
const approve = (name: string) => ticketRequest('POST', `${name}.md/approve`);
const waiting = (problem: string) =>
  vi.waitFor(async () => expect((await card('GET', `/${DASH}`)).json()).toMatchObject({ running: false, problem }), 5000);

/** Does with Git what the workflow has Claude do, up to the given folder. */
function work(name: string, folder: 'In_Progress' | 'Done', change = 'dash'): void {
  const branch = `feature/${name}/main`;
  if (git('branch', '--list', branch)) git('checkout', branch);
  else {
    git('checkout', '-b', branch, 'custom-baseline');
    git('add', `ProjectManagement/Features/Open/${name}.md`);
    git('commit', '-m', 'plan');
    mkdirSync(managed('Features', 'In_Progress', name), { recursive: true });
    renameSync(managed('Features', 'Open', `${name}.md`), managed('Features', 'In_Progress', name, `${name}.md`));
  }
  writeFileSync(inRepo('code.txt'), change);
  if (folder === 'Done') {
    mkdirSync(managed('Features', 'Done'), { recursive: true });
    const from = managed('Features', 'In_Progress', name);
    try {
      renameSync(from, managed('Features', 'Done', name));
    } catch {
      // Already in Done.
    }
  }
  git('add', '-A', '--', '.', ':!ProjectManagement/Features/Open');
  git('commit', '-m', `work ${change}`);
}

const finish = async () => {
  mockImplementation(async () => {
    work(DASH, 'Done');
    return 'done';
  });
  await start();
  await vi.waitFor(async () => expect((await stages())[DASH]).toBe('Testing'), 5000);
};

beforeEach(async () => {
  git('checkout', 'custom-baseline');
  await create();
  writeFileSync(inRepo('AGENTS.md'), '## Build and test\n\n- Build: none\n- Test: `npm test`\n- Other: `Unity.exe -quit *`, `npm ci`\n');
  git('add', '-A');
  git('commit', '-m', 'setup');
  for (const name of [DASH, JUMP]) writeFileSync(managed('Features', 'Open', `${name}.md`), PLAN);
  expect((await approve(DASH)).statusCode).toBe(204);
});

test('only prepared tickets with tasks can be added, and To Do cards can be taken off again', async () => {
  expect(await stages()).toEqual({ [DASH]: 'To_Do' });
  expect(readFileSync(managed('Features', 'Open', `${DASH}.md`), 'utf8')).toContain('description: Move fast\napproved: true\n---\n\n## Tasks');
  expect((await backlog()).json().map((ticket: { approved: boolean }) => ticket.approved)).toEqual([true, false]);
  await createTicket({ title: 'Draft' });
  writeFileSync(managed('Features', 'Open', 'feature_Empty_1.md'), '---\ndescription: x\n---\n\n## Tasks\n\n## Expected Behaviour\n\n- y\n');
  expect((await approve('feature_Draft_1')).statusCode).toBe(409);
  expect((await approve('feature_Empty_1')).statusCode).toBe(409);
  expect((await card('DELETE', `/${DASH}`)).statusCode).toBe(204);
  expect(await stages()).toEqual({});
  expect(readFileSync(managed('Features', 'Open', `${DASH}.md`), 'utf8')).toBe(PLAN);
});

test('starts Claude with the commands of the baseline, and moves the card to Testing when its branch says so', async () => {
  let request: Implementation | undefined;
  let end = () => {};
  mockImplementation(async (received) => {
    request = received;
    await new Promise<void>((resolve) => (end = resolve));
    work(DASH, 'Done');
    return 'done';
  });
  expect((await start()).statusCode).toBe(200);
  expect(request).toMatchObject({ projectPath: repo, prompt: `/new-feature ${DASH} --unattended`, resume: false });
  const { allow, deny } = request!.permissions;
  expect(allow).toContain(`Bash(git push origin feature/${DASH}/main)`);
  expect(allow.slice(-5)).toEqual(['Bash(npm test)', 'Bash(npm test *)', 'Bash(Unity.exe -quit *)', 'Bash(npm ci)', 'Bash(npm ci *)']);
  expect(deny).toContain('Edit(./ProjectManagement/claude-permissions.json)');
  expect(JSON.stringify([allow, deny])).not.toContain('{feature}');
  expect((await card('GET', '')).json()).toMatchObject([{ name: DASH, stage: 'In_Progress', running: true }]);
  await approve(JUMP);
  expect((await start(JUMP)).json().message).toContain('"Dash" is still in progress');
  const [{ id }] = await list();
  expect((await app.inject({ method: 'DELETE', url: `/api/projects/${id}` })).statusCode).toBe(409);
  end();
  await vi.waitFor(async () => expect((await stages())[DASH]).toBe('Testing'), 5000);
  expect((await card('GET', `/${DASH}`)).json()).toMatchObject({ description: 'Move fast', body: '## Tasks\n\n- One', running: false });
  expect((await start(JUMP)).json().message).toContain('tested and merged');
  // The board doesn't depend on the branch that is checked out.
  git('checkout', 'custom-baseline');
  expect(await stages()).toEqual({ [DASH]: 'Testing', [JUMP]: 'To_Do' });
  expect((await createTicket()).json().message).toContain('already exists');
});

test('keeps an unstarted card in To Do with the question, and continues the same session with the answer', async () => {
  const requests: Implementation[] = [];
  mockImplementation(async (request) => {
    requests.push(request);
    if (requests.length === 1) return 'Which button?';
    work(DASH, 'Done');
    return 'done';
  });
  await start();
  await waiting('Which button?');
  expect(await stages()).toEqual({ [DASH]: 'To_Do' });
  expect((await card('POST', `/${DASH}/reply`, { message: 'Shift' })).statusCode).toBe(202);
  await vi.waitFor(async () => expect((await stages())[DASH]).toBe('Testing'), 5000);
  expect(requests[1]).toMatchObject({ sessionId: requests[0].sessionId, resume: true, prompt: 'The user answers:\n\nShift' });
});

test('can stop a run', async () => {
  mockImplementation(({ signal }) => {
    work(DASH, 'In_Progress');
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('killed'))));
  });
  await start();
  expect((await card('POST', `/${DASH}/stop`)).statusCode).toBe(202);
  await waiting('You stopped this run.');
  expect(await stages()).toEqual({ [DASH]: 'In_Progress' });
});

test('can continue a run after a restart', async () => {
  mockImplementation(({ signal }) => {
    work(DASH, 'In_Progress');
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('killed'))));
  });
  await start();
  await restart();
  expect((await card('GET', `/${DASH}`)).json()).toMatchObject({ stage: 'In_Progress', running: false, problem: expect.stringContaining('restarted') });
  mockImplementation(async ({ resume }) => {
    expect(resume).toBe(true);
    work(DASH, 'Done');
    return 'done';
  });
  await card('POST', `/${DASH}/reply`, { message: '' });
  await vi.waitFor(async () => expect((await stages())[DASH]).toBe('Testing'), 5000);
});

test('sends a card back with feedback, and only accepts new work as finished', async () => {
  await finish();
  expect((await move(DASH, { to: 'In_Progress', feedback: ' ' })).statusCode).toBe(400);
  const prompts: string[] = [];
  mockImplementation(async ({ prompt }) => {
    prompts.push(prompt);
    if (prompts.length === 1) return 'Too slow how?';
    work(DASH, 'Done', 'faster');
    return 'done';
  });
  await move(DASH, { to: 'In_Progress', feedback: 'Too slow' });
  await waiting('Too slow how?');
  expect((await stages())[DASH]).toBe('In_Progress');
  expect(prompts[0]).toBe(`/rework-feature ${DASH} --unattended\n\nFeedback from the user:\n\nToo slow`);
  await card('POST', `/${DASH}/reply`, { message: 'Double it' });
  await vi.waitFor(async () => expect((await stages())[DASH]).toBe('Testing'), 5000);
});

test('merges a tested card into the baseline and pushes it', async () => {
  const origin = join(root, 'origin.git');
  execFileSync('git', ['init', '--bare', origin], { stdio: 'pipe' });
  git('remote', 'add', 'origin', origin);
  git('push', 'origin', 'custom-baseline');
  await finish();
  expect((await move(DASH, { to: 'Done' })).json()).toEqual({});
  expect(await stages()).toEqual({ [DASH]: 'Done' });
  expect(git('branch', '--show-current')).toBe('custom-baseline');
  expect(git('ls-remote', 'origin', 'refs/heads/custom-baseline')).toContain(git('rev-parse', 'custom-baseline'));
  expect((await approve(JUMP)).statusCode).toBe(204);
  expect((await start(JUMP)).statusCode).toBe(200);
});

test('merges without a remote, and says so when only the push failed', async () => {
  await finish();
  git('remote', 'add', 'origin', join(root, 'missing.git'));
  expect((await move(DASH, { to: 'Done' })).statusCode).toBe(400);
  expect((await stages())[DASH]).toBe('Testing');
  const origin = join(root, 'origin.git');
  execFileSync('git', ['init', '--bare', origin], { stdio: 'pipe' });
  git('remote', 'set-url', 'origin', origin);
  git('remote', 'set-url', '--push', 'origin', join(root, 'missing.git'));
  expect((await move(DASH, { to: 'Done' })).json().warning).toContain('pushing it failed');
  expect((await stages())[DASH]).toBe('Done');
});

test('cancels a merge with conflicts and changes nothing', async () => {
  await finish();
  git('checkout', 'custom-baseline');
  writeFileSync(inRepo('code.txt'), 'other');
  git('add', 'code.txt');
  git('commit', '-m', 'other');
  const before = git('rev-parse', 'custom-baseline');
  git('checkout', `feature/${DASH}/main`);
  const response = await move(DASH, { to: 'Done' });
  expect(response.statusCode).toBe(409);
  expect(response.json().message).toContain('code.txt');
  expect(git('rev-parse', 'custom-baseline')).toBe(before);
  expect(git('branch', '--show-current')).toBe(`feature/${DASH}/main`);
  expect(git('status', '--porcelain', '-uno')).toBe('');
  expect((await stages())[DASH]).toBe('Testing');
});

test('does not start without a clean project, set commands or up-to-date skills', async () => {
  const failsWith = async (text: string) => {
    const response = await start();
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toContain(text);
    expect(await stages()).toEqual({ [DASH]: 'To_Do' });
  };
  writeFileSync(inRepo('code.txt'), 'mine');
  await failsWith('code.txt');
  rmSync(inRepo('code.txt'));
  writeFileSync(inRepo('AGENTS.md'), '## Build and test\n\n- Build: none\n- Test: not set\n');
  git('commit', '-am', 'unset');
  await failsWith('Set the test command');
  const permissions = readFileSync(managed('claude-permissions.json'), 'utf8');
  writeFileSync(managed('claude-permissions.json'), '{ "implement": { "allow": "all" } }');
  git('commit', '-am', 'broken');
  await failsWith('is not valid');
  git('rm', '-f', 'ProjectManagement/claude-permissions.json');
  git('commit', '-m', 'removed');
  await failsWith('was not found on custom-baseline');
  writeFileSync(managed('claude-permissions.json'), permissions);
  git('add', '-A', '--', 'ProjectManagement/claude-permissions.json');
  git('commit', '-m', 'restored');
  writeFileSync(inRepo('.claude', 'skills', 'new-feature', 'SKILL.md'), 'old');
  await failsWith('too old');
});

test('uses the rules of the baseline, not those of the branch that is checked out', async () => {
  await finish();
  writeFileSync(managed('claude-permissions.json'), '{ "implement": { "allow": ["Bash(*)"], "deny": [] } }');
  git('commit', '-am', 'more access');
  let allow: string[] = [];
  mockImplementation(async ({ permissions }) => {
    allow = permissions.allow;
    return '';
  });
  expect((await move(DASH, { to: 'In_Progress', feedback: 'x' })).statusCode).toBe(200);
  expect(allow).toContain('Agent(reviewer)');
  expect(allow).not.toContain('Bash(*)');
});

test('lists workflow files that are missing or behind on the baseline', async () => {
  const [{ id }] = await list();
  const outdated = async () => (await app.inject(`/api/projects/${id}/outdated-files`)).json();
  expect(await outdated()).toEqual([]);
  const gate = '.claude/skills/gate/SKILL.md';
  writeFileSync(inRepo(gate), readFileSync(inRepo(gate), 'utf8').replace('# Gate', '# My gate'));
  writeFileSync(managed('Instruction.md'), 'from before there were versions');
  rmSync(inRepo('.claude', 'skills', 'project-apps'), { recursive: true });
  git('add', '-A', '--', '.', ':!ProjectManagement/Features');
  git('commit', '-m', 'old');
  expect(await outdated()).toMatchObject([
    { path: 'ProjectManagement/Instruction.md', missing: false },
    { path: '.claude/skills/project-apps/SKILL.md', missing: true },
    { path: '.claude/skills/project-apps/apps.ps1', missing: true },
  ]);
});

test('refuses moves that are not possible, and requests through another domain', async () => {
  expect((await move(DASH, { to: 'Done' })).statusCode).toBe(409);
  expect((await move(DASH, { to: 'In_Progress', feedback: 'x' })).statusCode).toBe(409);
  expect((await start('nope')).statusCode).toBe(404);
  expect((await card('POST', `/${DASH}/stop`)).statusCode).toBe(409);
  expect((await app.inject({ url: '/api/projects', headers: { host: 'evil.example:3001' } })).statusCode).toBe(403);
});
