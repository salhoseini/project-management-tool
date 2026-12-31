import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UserError } from './errors.ts';
import { git } from './git.ts';
import { parseProjectFile } from './projectFile.ts';

/** Reads the project's baseline branch from Project.md. */
export async function readBaseline(projectPath: string): Promise<string> {
  const file = join(projectPath, 'ProjectManagement', 'Project.md');
  if (!existsSync(file)) throw new UserError(`Could not find ${file}.`, 404);
  const { baseline } = parseProjectFile(await readFile(file, 'utf8'));
  if (!baseline) throw new UserError(`No baseline branch was found in ${file}.`, 409);
  return baseline;
}

/**
 * The commands Claude may run besides Git, from "Build and test" in AGENTS.md. They are read from the
 * baseline, so that a run can't give itself more access by editing the file on its own branch.
 */
async function readCommands(projectPath: string, baseline: string): Promise<string[]> {
  const agents = await git(projectPath, 'show', `${baseline}:AGENTS.md`).catch(() => '');
  const section = agents.replaceAll('\r\n', '\n').split(/^## Build and test[ \t]*$/m)[1]?.split(/^## /m)[0] ?? '';
  const read = (label: string) => new RegExp(`^- ${label}:[ \\t]*(.*)$`, 'm').exec(section)?.[1].trim() ?? '';
  for (const label of ['Build', 'Test']) {
    if (/^(not set)?$/i.test(read(label).replaceAll('`', ''))) {
      throw new UserError(
        `Set the ${label.toLowerCase()} command under "Build and test" in AGENTS.md first, or set it to none, and commit that to ${baseline}. Claude may only run the commands listed there.`,
        409,
      );
    }
  }
  return ['Build', 'Test', 'Other'].flatMap((label) => {
    const value = read(label);
    const quoted = [...value.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim());
    return (quoted.length ? quoted : [value]).filter((command) => command && !/^none\b/i.test(command));
  });
}

export interface Permissions {
  allow: string[];
  deny: string[];
}

const PERMISSIONS_FILE = 'ProjectManagement/claude-permissions.json';

/** What Claude may do while it prepares a feature. */
export async function readPreparePermissions(projectPath: string, name: string): Promise<Permissions> {
  const baseline = await readBaseline(projectPath);
  // A new project can prepare features before its setup is committed.
  const content = await git(projectPath, 'show', `${baseline}:${PERMISSIONS_FILE}`)
    .catch(() => readFile(join(projectPath, PERMISSIONS_FILE), 'utf8').catch(() => ''));
  return parsePermissions(content, 'prepare', name, 'this project');
}

/** What Claude may do while it implements a feature: the project's rules, plus its build and test commands. */
export async function readImplementPermissions(projectPath: string, name: string): Promise<Permissions> {
  const baseline = await readBaseline(projectPath);
  const content = await git(projectPath, 'show', `${baseline}:${PERMISSIONS_FILE}`).catch(() => '');
  const { allow, deny } = parsePermissions(content, 'implement', name, baseline);
  const commands = await readCommands(projectPath, baseline);
  // A command that already ends in * says itself which arguments are allowed.
  const patterns = commands.flatMap((command) => (command.endsWith('*') ? [command] : [command, `${command} *`]));
  return { allow: [...allow, ...patterns.map((pattern) => `Bash(${pattern})`)], deny };
}

function parsePermissions(content: string, kind: 'prepare' | 'implement', name: string, where: string): Permissions {
  if (!content) throw new UserError(`${PERMISSIONS_FILE} was not found on ${where}. Add it from this tool's templates and commit it.`, 409);
  try {
    const rules = JSON.parse(content.replace(/^\uFEFF/, ''))[kind];
    const read = (list: unknown[]) => list.map((rule) => {
      if (typeof rule !== 'string') throw new Error('not text');
      return rule.replaceAll('{feature}', name);
    });
    return { allow: read(rules.allow), deny: read(rules.deny) };
  } catch {
    throw new UserError(`${PERMISSIONS_FILE} on ${where} is not valid. It needs a list of rules under allow and deny in "${kind}".`, 409);
  }
}

/** Existing projects keep their own copy of the skills, which may be too old to run from the board. */
export async function assertSkill(projectPath: string, skill: string): Promise<void> {
  const file = join('.claude', 'skills', skill, 'SKILL.md');
  const content = await readFile(join(projectPath, file), 'utf8').catch(() => '');
  if (!content.includes('--unattended')) {
    throw new UserError(`${file} in this project is missing or too old to be started from this tool. Update the project's workflow files.`, 409);
  }
}
