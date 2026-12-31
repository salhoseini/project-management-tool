import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { UserError } from './errors.ts';

const EXECUTABLE = process.platform === 'win32' ? 'claude.exe' : 'claude';
const PREPARE_MINUTES = 20;
const IMPLEMENT_MINUTES = 12 * 60;
/** A build or test run can take much longer than Claude allows a command by default. */
const COMMAND_TIMEOUT_MS = String(2 * 60 * 60_000);

const editorCommand = (action: 'open' | 'close') =>
  `node "${join(import.meta.dirname, '..', 'scripts', 'editor.ts').replaceAll('\\', '/')}" ${action}`;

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
    // Planning needs very little access, so refuse everything that isn't listed here. Reading inside the
    // project needs no rule, and a rule for Read would allow it everywhere.
    '--permission-mode', 'dontAsk',
    '--tools', 'Read,Grep,Glob,Edit,Write,Bash',
    '--allowedTools',
    'Edit(ProjectManagement/Features/Draft/**)', 'Edit(ProjectManagement/Features/Open/**)',
    `Bash(${move})`,
    // Leave out the user's personal settings and MCP servers, which could allow more.
    '--setting-sources', 'project',
    '--strict-mcp-config',
  ];
  return runClaude(args, { cwd: projectPath, signal, timeoutMinutes: PREPARE_MINUTES });
};

export interface Implementation {
  projectPath: string;
  /** The feature file's name without .md. */
  name: string;
  sessionId: string;
  /** Continue the session instead of starting it. */
  resume: boolean;
  prompt: string;
  /** Commands from AGENTS.md that Claude may run besides Git. */
  commands: string[];
  /** Whether AGENTS.md names an editor, which Claude may then open and close. */
  hasEditor: boolean;
  signal: AbortSignal;
  onStart: (pid: number) => void;
}

/** Works on a feature in the project and returns Claude's closing message. */
export type ImplementFeature = (request: Implementation) => Promise<string>;

export const implementWithClaude: ImplementFeature = (request) => {
  const { projectPath, sessionId, resume, prompt, commands, hasEditor, signal, onStart } = request;
  const editor = hasEditor
    ? ` You may close and open this project's editor yourself, as "Switching branches" in Instruction.md describes. Use exactly ${editorCommand('close')} and ${editorCommand('open')} for that. Close it before a build, a branch switch or anything else that fails while it is open. If you closed it, open it again at the very end, once the feature is finished, so that the user can test. If closing fails, stop and pass on the reason.`
    : '';
  const args = [
    '-p',
    '--output-format', 'json',
    resume ? '--resume' : '--session-id', sessionId,
    '--append-system-prompt',
    `You were started by the user's project management tool and run unattended. Follow "Unattended runs" in ProjectManagement/Instruction.md. Every command that isn't allowed is refused. Allowed are the git commands the workflow describes${commands.length ? ` and these: ${commands.join(' ; ')}` : ''}. Write commands exactly as the workflow does: one per call, run from the project root, without cd, command substitution or redirects. Pass commit messages with -m. Use "git mv" and "git rm" to move and delete files, and the Write tool to create files and folders.${editor}`,
    '--permission-mode', 'dontAsk',
    '--tools', 'Read,Grep,Glob,Edit,Write,Bash,Agent,Skill',
    '--settings', JSON.stringify({ permissions: implementationPermissions(request) }),
    '--setting-sources', 'project',
    '--strict-mcp-config',
  ];
  return runClaude(args, { cwd: projectPath, signal, timeoutMinutes: IMPLEMENT_MINUTES, input: prompt, onStart });
};

/**
 * What the workflow needs and nothing else. Reading is limited to the project without a rule. Builds
 * and tests run the project's own code, so this is not a sandbox.
 */
export function implementationPermissions({ name, commands, hasEditor }: Pick<Implementation, 'name' | 'commands' | 'hasEditor'>) {
  const branch = `feature/${name}/main`;
  const features = 'ProjectManagement/Features';
  const bash = [
    ...['status', 'diff', 'log', 'show', 'ls-files', 'rev-parse', 'add', 'commit', 'checkout', 'switch', 'mv', 'rm'].flatMap(
      (command) => [`git ${command}`, `git ${command} *`],
    ),
    'git remote', 'git remote -v', 'git branch', 'git branch *',
    `git merge --no-ff feature/${name}/Tasks/*`,
    `git push origin ${branch}`, `git push -u origin ${branch}`,
    ...[`${features}/In_Progress/${name}`, `${features}/In_Progress`, `${features}/Done`].flatMap(
      (folder) => [`mkdir -p ${folder}`, `mkdir -p "${folder}"`],
    ),
    ...(hasEditor ? [editorCommand('open'), editorCommand('close')] : []),
    // A command that already ends in * says itself which arguments are allowed.
    ...commands.flatMap((command) => (command.endsWith('*') ? [command] : [command, `${command} *`])),
  ];
  return {
    allow: ['Edit(./**)', 'Agent(reviewer)', 'Skill(gate)', ...bash.map((command) => `Bash(${command})`)],
    deny: [
      // Claude's own rules and Git's internals, which could be used to get more access.
      'Edit(./.claude/**)', 'Edit(./.git/**)',
      // Names the baseline, which the allowed commands are read from.
      'Edit(./ProjectManagement/Project.md)',
      // These lose work, or write outside the project.
      'Bash(git branch -D *)', 'Bash(git branch * -D *)', 'Bash(git branch -f *)', 'Bash(git branch --force *)',
      'Bash(git * --output*)', 'Bash(git push * --force*)',
    ],
  };
}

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
  /** Used as the prompt when the arguments don't contain one. */
  input?: string;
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
