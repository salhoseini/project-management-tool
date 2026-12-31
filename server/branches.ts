import { UserError } from './errors.ts';
import { git, gitRaw } from './git.ts';

const FEATURES = 'ProjectManagement/Features';

/** Where Git says a feature is. */
export interface GitCard {
  name: string;
  stage: 'In_Progress' | 'Testing' | 'Done';
  /** The branch that holds its files, and that branch's latest commit. */
  branch: string;
  tip: string;
  /** Path of the feature file on that branch, if it was found. */
  file?: string;
}

export const featureBranch = (name: string) => `feature/${name}/main`;

/**
 * Finds the features that were started, without depending on which branch is checked out. The agent
 * moves a feature to Done on its own branch once the gate has passed, so there it means Testing.
 * Only on the baseline does it mean that the feature was merged.
 */
export async function readStartedFeatures(projectPath: string, baseline: string): Promise<Map<string, GitCard>> {
  const cards = new Map<string, GitCard>();
  const baselineTip = await git(projectPath, 'rev-parse', '--verify', `refs/heads/${baseline}`);
  const merged = await listFiles(projectPath, baseline);
  for (const stage of ['In_Progress', 'Done'] as const) {
    for (const name of new Set(merged.filter((file) => file.stage === stage).map((file) => file.name))) {
      cards.set(name, { name, stage, branch: baseline, tip: baselineTip, file: featureFile(merged, stage, name) });
    }
  }

  const refs = await git(
    projectPath, 'for-each-ref', `--no-merged=refs/heads/${baseline}`, '--format=%(objectname) %(refname)', 'refs/heads/feature',
  );
  await Promise.all(refs.split('\n').map(async (line) => {
    const [, tip, name] = /^(\S+) refs\/heads\/feature\/([^/]+)\/main$/.exec(line.trim()) ?? [];
    if (!name || cards.get(name)?.stage === 'Done') return;
    const files = (await listFiles(projectPath, tip)).filter((file) => file.name === name);
    const folder = ['Done', 'In_Progress', 'Open'].find((stage) => files.some((file) => file.stage === stage));
    if (!folder) return;
    const stage = folder === 'Done' ? 'Testing' : 'In_Progress';
    cards.set(name, { name, stage, branch: featureBranch(name), tip, file: featureFile(files, folder, name) });
  }));
  return cards;
}

interface FeaturePath {
  stage: string;
  name: string;
  path: string;
}

/** A feature is a single file at first, and a folder of the same name once it was started. */
async function listFiles(projectPath: string, revision: string): Promise<FeaturePath[]> {
  const output = await gitRaw(projectPath, 'ls-tree', '-r', '-z', '--name-only', revision, '--', FEATURES);
  return output.split('\0').flatMap((path) => {
    const [stage, name, ...rest] = path.slice(FEATURES.length + 1).split('/');
    if (!name || (rest.length === 0 && !/\.md$/i.test(name))) return [];
    return [{ stage, name: rest.length ? name : name.replace(/\.md$/i, ''), path }];
  });
}

function featureFile(files: FeaturePath[], stage: string, name: string): string | undefined {
  const paths = files.filter((file) => file.stage === stage && file.name === name).map((file) => file.path);
  return paths.find((path) => path.endsWith(`/${name}.md`));
}

/** Throws unless the only uncommitted changes are plans, which the workflow leaves uncommitted. */
export async function assertCleanWorkingTree(projectPath: string): Promise<void> {
  const output = await gitRaw(projectPath, 'status', '--porcelain', '-uall', '--no-renames', '-z');
  const changed = output.split('\0').filter(Boolean).map((entry) => entry.slice(3))
    .filter((path) => !/^ProjectManagement\/Features\/(Draft|Open)\//.test(path));
  if (changed.length === 0) return;
  const more = changed.length > 5 ? ` and ${changed.length - 5} more` : '';
  throw new UserError(`The project has uncommitted changes: ${changed.slice(0, 5).join(', ')}${more}. Commit or discard them first.`, 409);
}

/**
 * Merges a tested feature into the baseline and pushes it. Leaves the baseline checked out. Returns a
 * warning if the merge succeeded but pushing it didn't.
 */
export async function mergeFeature(projectPath: string, baseline: string, name: string): Promise<string | undefined> {
  const hasOrigin = (await git(projectPath, 'remote')).split(/\s+/).includes('origin');
  if (hasOrigin) await git(projectPath, 'fetch', 'origin');
  const remote = `refs/remotes/origin/${baseline}`;
  const remoteExists = hasOrigin && Boolean(await git(projectPath, 'for-each-ref', '--format=%(refname)', remote));
  const previous = (await git(projectPath, 'branch', '--show-current')) || (await git(projectPath, 'rev-parse', 'HEAD'));

  await git(projectPath, 'checkout', baseline, '--');
  try {
    if (remoteExists) await git(projectPath, 'merge', '--ff-only', remote);
    await git(projectPath, 'merge', '--no-ff', '--no-edit', featureBranch(name));
  } catch (error) {
    const conflicts = await git(projectPath, 'diff', '--name-only', '--diff-filter=U');
    // Fails when the merge never started, in which case there is nothing to cancel.
    await git(projectPath, 'merge', '--abort').catch(() => {});
    await git(projectPath, 'checkout', previous, '--');
    if (!conflicts) throw error;
    throw new UserError(`Merging into ${baseline} was cancelled because of conflicts in: ${conflicts.split('\n').join(', ')}.`, 409);
  }

  if (!hasOrigin) return undefined;
  try {
    await git(projectPath, 'push', 'origin', `refs/heads/${baseline}:refs/heads/${baseline}`);
    return undefined;
  } catch (error) {
    return `The feature was merged into ${baseline}, but pushing it failed. Push ${baseline} yourself. ${(error as Error).message}`;
  }
}
