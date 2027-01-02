import type { DocumentationPage } from '../shared/types.ts';
import { readStartedFeatures } from './branches.ts';
import { git, gitRaw } from './git.ts';
import { readBaseline } from './workflow.ts';

/**
 * Reads the pages in Docs/architecture from the baseline, whatever is checked out. With a feature, reads
 * them as they are on its branch, so that its changes can be seen before they are merged.
 */
export async function readDocumentation(projectPath: string, feature?: string): Promise<DocumentationPage[]> {
  const baseline = await readBaseline(projectPath);
  const card = feature ? (await readStartedFeatures(projectPath, baseline)).get(feature) : undefined;
  const revision = card?.tip ?? (await git(projectPath, 'rev-parse', '--verify', `refs/heads/${baseline}`));

  // Git keeps the case a folder was first added with, so on Windows it can be docs as well as Docs.
  const folders = (await list(projectPath, revision)).filter((name) => /^docs$/i.test(name));
  const files = folders.length ? await list(projectPath, '-r', revision, '--', ...folders) : [];
  const pages = await Promise.all(files.flatMap((path) => {
    const file = /^docs\/architecture\/(.+\.md)$/i.exec(path)?.[1];
    return file ? [readPage(projectPath, `${revision}:${path}`, file)] : [];
  }));
  return pages.sort((a, b) => Number(isOverview(b)) - Number(isOverview(a)) || a.title.localeCompare(b.title));
}

const isOverview = ({ file }: DocumentationPage) => /^readme\.md$/i.test(file);

async function list(projectPath: string, ...args: string[]): Promise<string[]> {
  return (await gitRaw(projectPath, 'ls-tree', '-z', '--name-only', ...args)).split('\0').filter(Boolean);
}

async function readPage(projectPath: string, object: string, file: string): Promise<DocumentationPage> {
  const content = (await gitRaw(projectPath, 'show', object)).replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  return { file, title: /^# +(.+?)[ \t]*$/m.exec(content)?.[1] ?? file.replace(/\.md$/i, ''), content };
}
