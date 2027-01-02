import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { OutdatedFile } from '../shared/types.ts';
import { git } from './git.ts';
import { readBaseline } from './workflow.ts';

export const TEMPLATES = join(import.meta.dirname, 'templates');

interface WorkflowFile {
  template: string;
  /** Relative to the project, with forward slashes. */
  path: string;
}

const skill = (name: string): WorkflowFile => ({ template: `${name}-skill.md`, path: `.claude/skills/${name}/SKILL.md` });

/** The files that tell Claude in the user's project what to do and what it may do. */
export const MANAGEMENT_FILES: WorkflowFile[] = ['Instruction.md', 'Documentation.md', 'claude-permissions.json'].map(
  (name) => ({ template: name, path: `ProjectManagement/${name}` }),
);
export const CLAUDE_FILES: WorkflowFile[] = [
  { template: 'reviewer.md', path: '.claude/agents/reviewer.md' },
  skill('prepare-feature'),
  skill('new-feature'),
  skill('rework-feature'),
  skill('gate'),
  skill('project-apps'),
  { template: 'project-apps.ps1', path: '.claude/skills/project-apps/apps.ps1' },
];

/** Each file has a version of its own, which goes up when its template changes. */
export function readVersion(content: string): number {
  return Number(/workflow version"?: *(\d+)/.exec(content)?.[1] ?? 0);
}

/** Lists the project's files that are missing or behind. Goes by the version, so the user's own changes are fine. */
export async function listOutdatedFiles(projectPath: string): Promise<OutdatedFile[]> {
  const baseline = await readBaseline(projectPath);
  const checked = await Promise.all([...MANAGEMENT_FILES, ...CLAUDE_FILES].map(async ({ template, path }) => {
    const current = await readFile(join(TEMPLATES, template), 'utf8');
    // The baseline counts. A new project isn't committed yet, so then look at the file itself.
    const content = await git(projectPath, 'show', `${baseline}:${path}`)
      .catch(() => readFile(join(projectPath, path), 'utf8').catch(() => null));
    if (content !== null && readVersion(content) >= readVersion(current)) return [];
    return [{ path, missing: content === null, template: join(TEMPLATES, template) }];
  }));
  return checked.flat();
}
