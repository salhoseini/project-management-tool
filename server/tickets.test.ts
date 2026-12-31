import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { app, backlog, create, createTicket, draftFile, editTicket, example, getTicket, inRepo, list, managed, mockClaude, read, repo, ticketRequest } from './testProject.ts';

test('lists draft and open feature files by priority', async () => {
  await create();
  expect((await backlog()).json()).toEqual([]);
  for (const file of ['feature_ledge_climb_10.md', 'feature_jump_2.md', 'notes.md', 'image.png']) {
    writeFileSync(managed('Features', 'Open', file), '');
  }
  writeFileSync(managed('Features', 'Draft', 'feature_dash_2.md'), '');
  writeFileSync(managed('Features', 'Done', 'feature_old_0.md'), '');
  expect((await backlog()).json()).toEqual([
    { file: 'feature_dash_2.md', stage: 'Draft', status: 'Draft', title: 'dash', priority: 2, approved: false },
    { file: 'feature_jump_2.md', stage: 'Open', status: 'Ready', title: 'jump', priority: 2, approved: false },
    { file: 'feature_ledge_climb_10.md', stage: 'Open', status: 'Ready', title: 'ledge climb', priority: 10, approved: false },
    { file: 'notes.md', stage: 'Open', status: 'Ready', title: 'notes', priority: null, approved: false },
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
  const ticket = { file: 'feature_The_players_Movement_System_v1_2_0.md', stage: 'Draft', status: 'Draft', title: 'The players Movement System v1 2', priority: 0, approved: false };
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

const DASH = 'feature_Dash_1.md';

test.each([
  ['plain text', 'Move fast'],
  ['several lines', 'Goal: dash\n\n  - indented # not a comment\n---\nEnd'],
  ['text YAML would read as something else', '"quoted" [list]'],
])('reads back a description with %s', async (_case, description) => {
  await create();
  await createTicket({ description });
  expect(await getTicket(DASH)).toMatchObject({ title: 'Dash', status: 'Draft', description, body: '' });
  await editTicket(DASH, { description: `${description}!` });
  expect(await getTicket(DASH)).toMatchObject({ description: `${description}!` });
});

test('editing a draft replaces the description and keeps the rest of the file', async () => {
  await create();
  const file = managed('Features', 'Draft', DASH);
  writeFileSync(file, '---\r\nowner: me\r\ndescription: Note: not valid YAML\r\nsize: small\r\n---\r\n\r\n## Tasks\r\n\r\n- One\r\n');
  expect(await getTicket(DASH)).toMatchObject({ description: 'Note: not valid YAML', body: '## Tasks\n\n- One' });
  await editTicket(DASH, { description: 'New $& text' });
  expect(draftFile(DASH)).toBe('---\nowner: me\ndescription: New $& text\nsize: small\n---\n\n## Tasks\n\n- One\n');
});

test('editing keeps the text of a draft without frontmatter', async () => {
  await create();
  writeFileSync(managed('Features', 'Draft', 'notes.md'), 'My notes\n');
  expect((await editTicket('notes.md')).json().file).toBe(DASH);
  expect(draftFile(DASH)).toBe('---\ndescription: Move fast\n---\n\nMy notes\n');
});

test('changing the title or priority renames the file', async () => {
  await create();
  await createTicket();
  expect((await editTicket(DASH, { title: 'dash' })).json().file).toBe('feature_dash_1.md');
  expect((await editTicket('feature_dash_1.md', { title: 'Air dash', priority: 3 })).json().file).toBe('feature_Air_dash_3.md');
  expect(readdirSync(managed('Features', 'Draft'))).toEqual(['feature_Air_dash_3.md']);
});

test('refuses an edit that would replace another ticket', async () => {
  await create();
  await createTicket();
  await createTicket({ title: 'Jump', description: 'Up' });
  expect((await editTicket(DASH, { title: 'Jump', description: 'changed' })).statusCode).toBe(409);
  expect(draftFile(DASH)).toContain('Move fast');
  expect(draftFile('feature_Jump_1.md')).toContain('Up');
});

test('only drafts can be edited or prepared', async () => {
  await create();
  writeFileSync(managed('Features', 'Open', DASH), '---\ndescription: Done planning\n---\n');
  expect((await editTicket(DASH)).statusCode).toBe(409);
  expect((await ticketRequest('POST', `${DASH}/prepare`)).statusCode).toBe(409);
  expect(read('ProjectManagement', 'Features', 'Open', DASH)).toContain('Done planning');
});

test('cannot reach files outside the backlog', async () => {
  await create();
  const outside = encodeURIComponent('../../Project.md');
  expect((await ticketRequest('GET', outside)).statusCode).toBe(404);
  expect((await editTicket(outside)).statusCode).toBe(404);
});

test('locks a ticket while it is prepared, and marks it ready afterwards', async () => {
  await create();
  await createTicket();
  let finish = () => {};
  mockClaude(async ({ projectPath, name, permissions }) => {
    const file = `${name}.md`;
    expect([projectPath, file]).toEqual([repo, DASH]);
    expect(permissions.allow).toEqual([
      'Edit(./ProjectManagement/Features/Draft/**)',
      'Edit(./ProjectManagement/Features/Open/**)',
      `Bash(mv "ProjectManagement/Features/Draft/${DASH}" "ProjectManagement/Features/Open/${DASH}")`,
    ]);
    await new Promise<void>((resolve) => (finish = resolve));
    writeFileSync(managed('Features', 'Draft', file), '---\ndescription: Move fast\n---\n\n## Tasks\n\n- One\n');
    renameSync(managed('Features', 'Draft', file), managed('Features', 'Open', file));
    return 'done';
  });
  rmSync(managed('Features', 'Open'), { recursive: true });
  expect((await ticketRequest('POST', `${DASH}/prepare`)).statusCode).toBe(202);
  expect((await getTicket(DASH)).status).toBe('Preparing');
  expect((await backlog()).json()[0].status).toBe('Preparing');
  expect((await editTicket(DASH)).statusCode).toBe(409);
  expect((await ticketRequest('POST', `${DASH}/prepare`)).statusCode).toBe(409);
  await vi.waitFor(() => finish());
  await vi.waitFor(async () => expect((await getTicket(DASH)).status).toBe('Ready'));
  expect(await getTicket(DASH)).not.toHaveProperty('problem');
});

test.each([
  ['asks a question', async () => 'Which button dashes?', 'Which button dashes?'],
  ['fails', async () => Promise.reject(new Error('Not logged in')), 'Not logged in'],
])('returns the ticket to draft with the reason if Claude %s', async (_case, run, problem) => {
  await create();
  await createTicket();
  mockClaude(run);
  await ticketRequest('POST', `${DASH}/prepare`);
  await vi.waitFor(async () => expect(await getTicket(DASH)).toMatchObject({ status: 'Draft', problem }));
  await editTicket(DASH, { description: 'Shift dashes' });
  expect(await getTicket(DASH)).not.toHaveProperty('problem');
});

test('does not start Claude in a project without the skill', async () => {
  await create();
  await createTicket();
  rmSync(inRepo('.claude', 'skills', 'prepare-feature'), { recursive: true });
  const response = await ticketRequest('POST', `${DASH}/prepare`);
  expect(response.statusCode).toBe(409);
  expect((await getTicket(DASH)).status).toBe('Draft');
});
