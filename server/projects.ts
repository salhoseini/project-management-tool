import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import type { NewProject, Project } from '../shared/types.ts';
import { addClaudeSetup, assertNoClaudeConflicts } from './claude.ts';
import { UserError } from './errors.ts';
import { assertBranchExists, assertRepositoryRoot } from './git.ts';
import { parseProjectFile, renderProjectFile } from './projectFile.ts';
import type { RegisteredProject, Registry } from './registry.ts';
import { Scaffold } from './scaffold.ts';

const FOLDER = 'ProjectManagement';
/** Subfolders of Features, one per stage. Instruction.md refers to them by name. */
const FEATURE_STAGES = ['Open', 'In_Progress', 'Done'];

export function listProjects(registry: Registry): Promise<Project[]> {
  return Promise.all(registry.list().map(readProject));
}

async function readProject(registered: RegisteredProject): Promise<Project> {
  const file = join(registered.path, FOLDER, 'Project.md');
  try {
    const contents = parseProjectFile(await readFile(file, 'utf8'));
    return contents.baseline
      ? { ...registered, ...contents }
      : { ...registered, ...contents, problem: `No baseline branch was found in ${file}.` };
  } catch {
    return { ...registered, baseline: null, description: '', problem: `Could not read ${file}.` };
  }
}

export async function createProject(registry: Registry, input: NewProject): Promise<Project> {
  const name = input.name.trim();
  const baseline = input.baseline.trim();
  const description = input.description.replaceAll('\r\n', '\n').trim();
  if (!name) throw new UserError('Enter a project name.');
  if (!baseline) throw new UserError('Enter a baseline branch.');

  const path = await resolveProjectPath(input.path);
  const existing = registry.list().find((project) => samePath(project.path, path));
  if (existing) throw new UserError(`This path is already used by the project "${existing.name}".`, 409);
  await assertRepositoryRoot(path);
  await assertBranchExists(path, baseline);

  const folder = join(path, FOLDER);
  if (existsSync(folder)) throw new UserError(`${folder} already exists. Nothing was changed.`, 409);
  assertNoClaudeConflicts(path);

  const registered = { id: randomUUID(), name, path };
  const scaffold = new Scaffold();
  try {
    await scaffold.folder(folder);
    await scaffold.folder(join(folder, 'Features'));
    for (const stage of FEATURE_STAGES) await scaffold.folder(join(folder, 'Features', stage));
    await scaffold.template('Instruction.md', join(folder, 'Instruction.md'));
    await scaffold.file(join(folder, 'Project.md'), renderProjectFile(baseline, description));
    await addClaudeSetup(scaffold, path, name);
    registry.add(registered);
  } catch (error) {
    await scaffold.undo();
    throw error;
  }
  return { ...registered, baseline, description };
}

async function resolveProjectPath(input: string): Promise<string> {
  // Windows Explorer's "Copy as path" wraps the path in quotes.
  const path = input.trim().replace(/^"(.*)"$/, '$1');
  if (!isAbsolute(path)) throw new UserError('Enter the full path to the project folder.');
  const isDirectory = await stat(path).then((stats) => stats.isDirectory(), () => false);
  if (!isDirectory) throw new UserError(`There is no folder at ${path}.`);
  return resolve(path);
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}
