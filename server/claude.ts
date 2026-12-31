import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { UserError } from './errors.ts';
import type { Scaffold } from './scaffold.ts';

const REVIEWER = join('.claude', 'agents', 'reviewer.md');
const SKILLS = ['prepare-feature', 'new-feature', 'rework-feature', 'gate'];
/**
 * The gate skill looks these commands up by heading, and fills them in if they are not set. Claude may
 * only run what is listed here when it is started from the Kanban board, see workflow.ts.
 */
const BUILD_AND_TEST = `## Build and test

- Build: not set
- Test: not set
- Other: none
- Editor: none
`;
const skillFile = (skill: string) => join('.claude', 'skills', skill, 'SKILL.md');

/** Throws a UserError if the project has its own version of a file that addClaudeSetup creates. */
export function assertNoClaudeConflicts(projectPath: string): void {
  const conflicts = [REVIEWER, ...SKILLS.map(skillFile)].filter((file) => existsSync(join(projectPath, file)));
  if (conflicts.length === 0) return;
  throw new UserError(
    `The project already has ${conflicts.join(', ')}. Rename or remove what is listed, then try again. Nothing was changed.`,
    409,
  );
}

/** Initializes Claude Code if the project doesn't use it yet, then adds the workflow's agent and skills. */
export async function addClaudeSetup(scaffold: Scaffold, projectPath: string, projectName: string): Promise<void> {
  const inProject = (...parts: string[]) => join(projectPath, ...parts);
  // Claude Code reads its project instructions from either location.
  const hasClaudeFile = existsSync(inProject('CLAUDE.md')) || existsSync(inProject('.claude', 'CLAUDE.md'));

  if (!existsSync(inProject('AGENTS.md'))) {
    // An existing CLAUDE.md already introduces the project, so only add what the gate skill needs.
    await scaffold.file(inProject('AGENTS.md'), hasClaudeFile ? BUILD_AND_TEST : renderAgentsFile(projectName));
  }
  if (!hasClaudeFile) await scaffold.file(inProject('CLAUDE.md'), '@AGENTS.md\n');

  await scaffold.folder(inProject('.claude'));
  await scaffold.folder(inProject('.claude', 'agents'));
  await scaffold.template('reviewer.md', inProject(REVIEWER));
  await scaffold.folder(inProject('.claude', 'skills'));
  for (const skill of SKILLS) {
    await scaffold.folder(inProject('.claude', 'skills', skill));
    await scaffold.template(`${skill}-skill.md`, inProject(skillFile(skill)));
  }
}

function renderAgentsFile(projectName: string): string {
  return `# ${projectName}

- \`ProjectManagement/Project.md\` records the baseline branch and describes the project.
- \`ProjectManagement/Instruction.md\` defines how features are picked, implemented, reviewed and branched. Follow it for all feature work.

${BUILD_AND_TEST}`;
}
