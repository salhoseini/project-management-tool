import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { UserError } from './errors.ts';
import type { Permissions } from './workflow.ts';

const EXECUTABLE = process.platform === 'win32' ? 'claude.exe' : 'claude';
const PREPARE_MINUTES = 20;
const IMPLEMENT_MINUTES = 12 * 60;
/** A build or test run can take much longer than Claude allows a command by default. */
const COMMAND_TIMEOUT_MS = String(2 * 60 * 60_000);

/**
 * Everything that shapes what Claude does is in the project's own files, so that the user can read it:
 * don't add instructions or rules here. Instruction.md in server/templates describes these options.
 */
const options = (tools: string, permissions: Permissions) => [
  '-p',
  '--output-format', 'json',
  '--permission-mode', 'dontAsk',
  '--tools', tools,
  '--settings', JSON.stringify({ permissions }),
  '--setting-sources', 'project',
  '--strict-mcp-config',
];

export interface Preparation {
  projectPath: string;
  /** The feature file's name without .md. */
  name: string;
  permissions: Permissions;
  signal: AbortSignal;
}

/** Runs /prepare-feature for one draft and returns Claude's closing message. */
export type PrepareFeature = (request: Preparation) => Promise<string>;

export const prepareWithClaude: PrepareFeature = ({ projectPath, name, permissions, signal }) =>
  runClaude(options('Read,Grep,Glob,Edit,Write,Bash', permissions), {
    cwd: projectPath,
    signal,
    timeoutMinutes: PREPARE_MINUTES,
    input: `/prepare-feature ${name} --unattended`,
  });

export interface Implementation {
  projectPath: string;
  sessionId: string;
  /** Continue the session instead of starting it. */
  resume: boolean;
  prompt: string;
  permissions: Permissions;
  signal: AbortSignal;
  onStart: (pid: number) => void;
}

/** Works on a feature in the project and returns Claude's closing message. */
export type ImplementFeature = (request: Implementation) => Promise<string>;

export const implementWithClaude: ImplementFeature = ({ projectPath, sessionId, resume, prompt, permissions, signal, onStart }) =>
  runClaude(
    [...options('Read,Grep,Glob,Edit,Write,Bash,Agent,Skill', permissions), resume ? '--resume' : '--session-id', sessionId],
    { cwd: projectPath, signal, timeoutMinutes: IMPLEMENT_MINUTES, input: prompt, onStart },
  );

async function runClaude(args: string[], options: RunOptions): Promise<string> {
  const { stdout, stderr } = await run(findClaude(), args, options);

  let output: { is_error?: boolean; result?: string };
  try {
    output = JSON.parse(stdout);
  } catch {
    throw new UserError(`Claude Code failed: ${(stderr || stdout).trim().slice(-500) || 'it gave no output.'}`);
  }
  if (output.is_error) throw new UserError(`Claude Code failed: ${output.result || 'no reason given.'}`);
  return output.result?.trim() ?? '';
}

interface RunOptions {
  cwd: string;
  signal: AbortSignal;
  timeoutMinutes: number;
  /** The prompt. */
  input: string;
  onStart?: (pid: number) => void;
}

function run(executable: string, args: string[], { cwd, signal, timeoutMinutes, input, onStart }: RunOptions) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const env = { ...process.env, BASH_DEFAULT_TIMEOUT_MS: COMMAND_TIMEOUT_MS, BASH_MAX_TIMEOUT_MS: COMMAND_TIMEOUT_MS };
    let stopReason = '';
    const child = execFile(executable, args, { cwd, env, windowsHide: true, maxBuffer: 20 * 1024 * 1024 }, (error, stdout, stderr) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (stopReason) reject(new UserError(stopReason));
      // A failed run also exits with an error code. Its output says more, so let the caller read that.
      else if (error && !stdout && !stderr) reject(new UserError(`Claude Code could not run: ${error.message}`));
      else resolve({ stdout, stderr });
    });
    const stop = (reason: string) => {
      stopReason ||= reason;
      if (child.pid) void killTree(child.pid);
    };
    const onAbort = () => stop('Claude Code was stopped.');
    const timer = setTimeout(() => stop(`Claude Code was stopped after ${timeoutMinutes} minutes.`), timeoutMinutes * 60_000);
    signal.addEventListener('abort', onAbort);
    if (signal.aborted) onAbort();
    if (child.pid) onStart?.(child.pid);
    // Claude waits for piped input unless it is closed.
    child.stdin?.on('error', () => {});
    child.stdin?.end(input);
  });
}

/** Also ends what Claude started, such as a build. */
function killTree(pid: number): Promise<void> {
  if (process.platform !== 'win32') {
    try {
      process.kill(pid);
    } catch {
      // Already gone.
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve()));
}

/** Ends a Claude process from before a restart. Its number may belong to another program by now, so check that first. */
export async function killLeftoverClaude(pid: number): Promise<void> {
  const [command, args] = process.platform === 'win32'
    ? ['tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']] as const
    : ['ps', ['-p', String(pid), '-o', 'comm=']] as const;
  const output = await new Promise<string>((resolve) => execFile(command, args, { windowsHide: true }, (_error, stdout) => resolve(stdout)));
  if (/\bclaude(\.exe)?\b/i.test(output)) await killTree(pid);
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
