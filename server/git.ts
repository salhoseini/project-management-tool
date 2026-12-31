import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { UserError } from './errors.ts';

const run = promisify(execFile);

export async function git(cwd: string, ...args: string[]): Promise<string> {
  return (await gitRaw(cwd, ...args)).trim();
}

/** Keeps leading and trailing whitespace, which matters in some of Git's formats. */
export async function gitRaw(cwd: string, ...args: string[]): Promise<string> {
  try {
    const { stdout } = await run('git', args, {
      cwd,
      windowsHide: true,
      maxBuffer: 20 * 1024 * 1024,
      // Fail instead of waiting for a password that nobody can type.
      env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0' },
    });
    return stdout;
  } catch (error) {
    const { code, stderr } = error as { code?: unknown; stderr?: string };
    if (code === 'ENOENT') throw new UserError('Git was not found. Install it and make sure it is on your PATH.');
    if (stderr?.includes('not a git repository')) throw new UserError(`${cwd} is not a Git repository.`);
    throw new UserError(`Git failed in ${cwd}: ${stderr?.trim() || String(error)}`);
  }
}

/** Throws a UserError unless `path` is the root of a Git working tree. */
export async function assertRepositoryRoot(path: string): Promise<void> {
  if ((await git(path, 'rev-parse', '--is-inside-work-tree')) !== 'true') {
    throw new UserError(`${path} is not a Git working folder.`);
  }
  // The prefix is the path from the repository root to cwd, so it is empty at the root.
  if (await git(path, 'rev-parse', '--show-prefix')) {
    const root = await git(path, 'rev-parse', '--show-toplevel');
    throw new UserError(`${path} is inside a Git repository but is not its root. The root is ${root}.`);
  }
}

/** Throws a UserError unless `branch` exists locally. */
export async function assertBranchExists(path: string, branch: string): Promise<void> {
  const output = await git(path, 'for-each-ref', '--format=%(refname)', 'refs/heads');
  const branches = output.split('\n').filter(Boolean).map((ref) => ref.trim().slice('refs/heads/'.length));
  if (branches.includes(branch)) return;
  throw new UserError(
    branches.length
      ? `There is no local branch named "${branch}". Local branches: ${branches.join(', ')}.`
      : 'This repository has no branches yet. Make a first commit, then try again.',
  );
}
