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
export async function readCommands(projectPath: string, baseline: string): Promise<string[]> {
  const read = await readSettings(projectPath, baseline);
  for (const label of ['Build', 'Test']) {
    if (/^(not set)?$/i.test(read(label).replaceAll('`', ''))) {
      throw new UserError(
        `Set the ${label.toLowerCase()} command under "Build and test" in AGENTS.md first, or set it to none, and commit that to ${baseline}. Claude may only run the commands listed there.`,
        409,
      );
    }
  }
  return ['Build', 'Test', 'Other'].flatMap((label) => commandsIn(read(label)));
}

/** The command that opens the project in its editor, such as Unity. Read from the baseline as well. */
export async function readEditor(projectPath: string, baseline: string): Promise<string | undefined> {
  return commandsIn((await readSettings(projectPath, baseline))('Editor'))[0];
}

/** Returns a function that reads one line of "Build and test". */
async function readSettings(projectPath: string, baseline: string): Promise<(label: string) => string> {
  const agents = await git(projectPath, 'show', `${baseline}:AGENTS.md`).catch(() => '');
  const section = agents.replaceAll('\r\n', '\n').split(/^## Build and test[ \t]*$/m)[1]?.split(/^## /m)[0] ?? '';
  return (label) => new RegExp(`^- ${label}:[ \\t]*(.*)$`, 'm').exec(section)?.[1].trim() ?? '';
}

function commandsIn(value: string): string[] {
  const quoted = [...value.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim());
  return (quoted.length ? quoted : [value]).filter((command) => command && !/^(none|not set)\b/i.test(command));
}

/** Existing projects keep their own copy of the skills, which may be too old to run from the board. */
export async function assertSkill(projectPath: string, skill: string): Promise<void> {
  const file = join('.claude', 'skills', skill, 'SKILL.md');
  const content = await readFile(join(projectPath, file), 'utf8').catch(() => '');
  if (!content.includes('--unattended')) {
    throw new UserError(`${file} in this project is missing or too old to be started from the board. Update the project's workflow files.`, 409);
  }
}
