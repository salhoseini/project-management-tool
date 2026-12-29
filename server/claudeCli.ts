import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { UserError } from './errors.ts';

const EXECUTABLE = process.platform === 'win32' ? 'claude.exe' : 'claude';
const TIMEOUT_MINUTES = 20;

/** Runs /prepare-feature for one draft and returns Claude's closing message. */
export type PrepareFeature = (projectPath: string, file: string, signal: AbortSignal) => Promise<string>;

export const prepareWithClaude: PrepareFeature = async (projectPath, file, signal) => {
  const move = `mv "ProjectManagement/Features/Draft/${file}" "ProjectManagement/Features/Open/${file}"`;
  const args = [
    '-p',
    `/prepare-feature ${file.replace(/\.md$/i, '')}`,
    '--output-format', 'json',
    '--append-system-prompt',
    `You were started by the user's project management tool and run unattended, so nobody can answer questions or approve actions. If something is missing, leave the file in Draft and end with a short message that says what the user should add to the description. You can read the project and edit files in ProjectManagement/Features/Draft and ProjectManagement/Features/Open. The Open folder exists. To move the file, run exactly this command from the project root: ${move}`,
    // Planning needs very little access, so refuse everything that isn't listed here.
    '--permission-mode', 'dontAsk',
    '--tools', 'Read,Grep,Glob,Edit,Write,Bash',
    '--allowedTools',
    'Read', 'Grep', 'Glob',
    'Edit(ProjectManagement/Features/Draft/**)', 'Edit(ProjectManagement/Features/Open/**)',
    `Bash(${move})`,
    // Leave out the user's personal settings and MCP servers, which could allow more.
    '--setting-sources', 'project',
    '--strict-mcp-config',
  ];
  const { stdout, stderr } = await run(findClaude(), args, projectPath, signal);

  let output: { is_error?: boolean; result?: string };
  try {
    output = JSON.parse(stdout);
  } catch {
    throw new UserError(`Claude Code failed: ${(stderr || stdout).trim().slice(-500) || 'it gave no output.'}`);
  }
  if (output.is_error) throw new UserError(`Claude Code failed: ${output.result || 'no reason given.'}`);
  return output.result?.trim() ?? '';
};

function run(executable: string, args: string[], cwd: string, signal: AbortSignal) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const options = { cwd, signal, windowsHide: true, timeout: TIMEOUT_MINUTES * 60_000, maxBuffer: 20 * 1024 * 1024 };
    const child = execFile(executable, args, options, (error, stdout, stderr) => {
      if (error?.killed) reject(new UserError(`Claude Code was stopped after ${TIMEOUT_MINUTES} minutes.`));
      // A failed run also exits with an error code. Its output says more, so let the caller read that.
      else if (error && !stdout && !stderr) reject(new UserError(`Claude Code could not run: ${error.message}`));
      else resolve({ stdout, stderr });
    });
    // Claude waits for piped input unless it is closed.
    child.stdin?.end();
  });
}

function findClaude(): string {
  const fromSettings = process.env.PMT_CLAUDE_PATH;
  if (fromSettings) return fromSettings;
  const folders = [...(process.env.PATH ?? '').split(delimiter).filter(Boolean), join(homedir(), '.local', 'bin')];
  const found = [...folders.map((folder) => join(folder, EXECUTABLE)), ...vsCodeCopies()].find((path) => existsSync(path));
  if (!found) throw new UserError('Claude Code was not found. Install it, or set PMT_CLAUDE_PATH to its executable.');
  return found;
}

/** The copies bundled with the Claude Code extension for VS Code, newest first. */
function vsCodeCopies(): string[] {
  const extensions = join(homedir(), '.vscode', 'extensions');
  if (!existsSync(extensions)) return [];
  return readdirSync(extensions)
    .filter((name) => name.startsWith('anthropic.claude-code-'))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    .map((name) => join(extensions, name, 'resources', 'native-binary', EXECUTABLE));
}
