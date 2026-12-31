import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { UserError } from './errors.ts';
import type { Scaffold } from './scaffold.ts';
import { CLAUDE_FILES } from './workflowFiles.ts';

/**
 * The gate skill looks these commands up by heading, and fills them in if they are not set. Claude may
 * only run what is listed here when it is started from the Kanban board, see workflow.ts.
 */
const BUILD_AND_TEST = `## Build and test

- Build: not set
- Test: not set
- Other: none
`;

/** Throws a UserError if the project has its own version of a file that addClaudeSetup creates. */
export function assertNoClaudeConflicts(projectPath: string): void {
  const conflicts = CLAUDE_FILES.map(({ path }) => path).filter((file) => existsSync(join(projectPath, file)));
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

  for (const { template, path } of CLAUDE_FILES) {
    const folders = path.split('/').slice(0, -1);
    for (let depth = 1; depth <= folders.length; depth++) await scaffold.folder(inProject(...folders.slice(0, depth)));
    await scaffold.template(template, inProject(path));
  }
}

function renderAgentsFile(projectName: string): string {
  return `# ${projectName}

- \`ProjectManagement/Project.md\` records the baseline branch and describes the project.
- \`ProjectManagement/Instruction.md\` defines how features are picked, implemented, reviewed and branched. Follow it for all feature work.

${BUILD_AND_TEST}`;
}
