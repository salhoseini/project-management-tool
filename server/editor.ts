import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { UserError } from './errors.ts';

const CLOSE_TIMEOUT_MS = 90_000;

interface EditorProcess {
  ProcessId: number;
  ExecutablePath: string | null;
  CommandLine: string | null;
}

/** Splits a command into its program and arguments, which may be quoted. */
export function splitCommand(command: string): string[] {
  return [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((match) => match[1] ?? match[2]);
}

const normalize = (path: string) => path.replaceAll('\\', '/').replace(/\/+/g, '/').toLowerCase();

/** Whether a command line names the project folder or something in it. */
export function mentionsProject(commandLine: string, projectPath: string): boolean {
  const text = normalize(commandLine);
  const folder = normalize(projectPath).replace(/\/$/, '');
  for (let at = text.indexOf(folder); at !== -1; at = text.indexOf(folder, at + 1)) {
    if (/^($|[/"'\s])/.test(text.slice(at + folder.length))) return true;
  }
  return false;
}

/** Opens the project's editor, unless it is open already. */
export async function openEditor(projectPath: string, command: string): Promise<string> {
  const [program, ...args] = splitCommand(command);
  if ((await findEditor(projectPath, program)).ours.length) return 'The editor is already open.';
  // Full paths make it possible to recognize this project's editor later.
  const fullArgs = args.map((arg) => (existsSync(resolve(projectPath, arg)) ? resolve(projectPath, arg) : arg));
  await new Promise<void>((done, reject) => {
    const child = spawn(program, fullArgs, { cwd: projectPath, detached: true, stdio: 'ignore' });
    child.on('error', (error) => reject(new UserError(`The editor could not be opened: ${error.message}`)));
    child.on('spawn', () => {
      child.unref();
      done();
    });
  });
  return 'The editor is starting.';
}

/** Closes the project's editor the way the user would. Never forces it, because it can have unsaved work. */
export async function closeEditor(projectPath: string, command: string, timeoutMs = CLOSE_TIMEOUT_MS): Promise<string> {
  const [program] = splitCommand(command);
  const { ours, unknown } = await findEditor(projectPath, program);
  if (ours.length === 0) {
    if (unknown === 0) return 'The editor is not open.';
    throw new UserError(`${basename(program)} is open, but it isn't clear with which project, so it was left open. Ask the user to close it if it has this project open.`);
  }
  const ids = ours.map((process) => process.ProcessId).join(',');
  // CloseMainWindow does the same as clicking the X. Helper processes have no window and end by themselves.
  await powershell(`Get-Process -Id ${ids} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }`);
  for (const end = Date.now() + timeoutMs; Date.now() < end;) {
    await new Promise((done) => setTimeout(done, 1000));
    if ((await findEditor(projectPath, program)).ours.length === 0) return 'The editor was closed.';
  }
  throw new UserError('The editor was asked to close but is still open, probably because it has unsaved changes. Ask the user to save and close it.');
}

async function findEditor(projectPath: string, program: string): Promise<{ ours: EditorProcess[]; unknown: number }> {
  if (process.platform !== 'win32') throw new UserError('Opening and closing the editor only works on Windows. Ask the user to do it.');
  const name = basename(program).replaceAll("'", "''");
  const output = await powershell(
    `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ConvertTo-Json -Compress @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq '${name}' } | Select-Object ProcessId, ExecutablePath, CommandLine)`,
  );
  const found: EditorProcess[] = JSON.parse(output || '[]');
  // Another program can have the same file name. Unity Hub's is unity.exe too.
  const editors = found.filter(({ ExecutablePath }) => ExecutablePath && normalize(ExecutablePath) === normalize(program));
  const ours = editors.filter(({ CommandLine }) => mentionsProject(CommandLine ?? '', projectPath));
  // An editor that was opened without a project on its command line could have any project open.
  const unknown = editors.filter(({ CommandLine }) => splitCommand(CommandLine ?? '').length < 2).length;
  return { ours, unknown };
}

function powershell(script: string): Promise<string> {
  return new Promise((done, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, maxBuffer: 10 * 1024 * 1024 }, (error, stdout) => {
      if (error) reject(new UserError('Windows could not list or close the editor.'));
      else done(stdout.trim());
    });
  });
}
