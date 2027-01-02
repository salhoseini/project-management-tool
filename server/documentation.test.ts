import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { findLinkedPage, splitReport } from '../shared/documentation.ts';
import { app, create, git, inRepo, list, managed } from './testProject.ts';

const read = async (query = '') => {
  const [{ id }] = await list();
  return app.inject(`/api/projects/${id}/documentation${query}`);
};

function commit(files: Record<string, string>): void {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(inRepo(file), '..'), { recursive: true });
    writeFileSync(inRepo(file), content);
  }
  git('add', '-A');
  git('commit', '-m', 'docs');
}

beforeEach(async () => {
  git('checkout', 'custom-baseline');
  await create();
  commit({ 'AGENTS.md': 'x' });
});

test('a project without documentation has no pages', async () => {
  expect((await read()).json()).toEqual([]);
});

test.each(['Docs', 'docs'])('reads the pages in %s from the baseline, the overview first', async (folder) => {
  commit({
    [`${folder}/architecture/movement.md`]: '\uFEFF# Movement\r\n\r\nMoves.\r\n',
    [`${folder}/architecture/ai/attack.md`]: 'No heading',
    [`${folder}/architecture/README.md`]: '# Zebra game\n',
    [`${folder}/architecture/picture.png`]: 'x',
    [`${folder}/other.md`]: '# Other\n',
  });
  git('checkout', '-b', 'without-pages');
  git('rm', '-r', folder);
  git('commit', '-m', 'remove');
  expect((await read()).json()).toEqual([
    { file: 'README.md', title: 'Zebra game', content: '# Zebra game\n' },
    { file: 'ai/attack.md', title: 'ai/attack', content: 'No heading' },
    { file: 'movement.md', title: 'Movement', content: '# Movement\n\nMoves.\n' },
  ]);
});

test('shows the changes of a feature only when asked, until it is merged', async () => {
  commit({ 'Docs/architecture/movement.md': '# Movement\n\nold\n' });
  git('checkout', '-b', 'feature/feature_Dash_1/main');
  mkdirSync(managed('Features', 'Done'), { recursive: true });
  commit({
    'Docs/architecture/movement.md': '# Movement\n\nnew\n',
    'ProjectManagement/Features/Done/feature_Dash_1/feature_Dash_1.md': '---\ndescription: x\n---\n',
  });
  const content = async (query?: string) => (await read(query)).json()[0].content;
  expect(await content()).toContain('old');
  expect(await content('?feature=feature_Dash_1')).toContain('new');
  expect(await content('?feature=feature_Nope_1')).toContain('old');
  git('checkout', 'custom-baseline');
  git('merge', '--no-ff', '--no-edit', 'feature/feature_Dash_1/main');
  expect(await content()).toContain('new');
  expect(await content('?feature=feature_Dash_1')).toContain('new');
});

test.each([
  ['Docs/architecture/', 'movement.md', 'movement.md'],
  ['Docs/architecture/ai/', '../movement.md#how-it-works', 'movement.md'],
  ['ProjectManagement/Features/Done/feature_Dash_1/', '../../../../Docs/architecture/enemy%20ai.md', 'enemy ai.md'],
  ['ProjectManagement/Features/Done/feature_Dash_1/', '../../../../docs/architecture/movement.md', 'movement.md'],
  ['Docs/architecture/', '../../src/Player.js', null],
  ['Docs/architecture/', 'https://example.com/Docs/architecture/a.md', null],
  ['Docs/architecture/', '//example.com/Docs/architecture/a.md', null],
  ['Docs/architecture/', '#history', null],
  ['Docs/architecture/', '%E0%A4%A.md', null],
])('from %s, the link %s leads to the page %s', (folder, href, page) => {
  expect(findLinkedPage(folder, href)).toBe(page);
});

test('splits the report from the plan', () => {
  expect(splitReport('## Tasks\n\n- One\n\n## Report\n\nDone.\n\n## How to Test\n\n1. Run')).toEqual({
    plan: '## Tasks\n\n- One', report: '## Report\n\nDone.\n\n## How to Test\n\n1. Run',
  });
  expect(splitReport('## Tasks\n\n- Write a ## Report')).toEqual({ plan: '## Tasks\n\n- Write a ## Report', report: '' });
});
