import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { CLAUDE_FILES, MANAGEMENT_FILES, readVersion } from './workflowFiles.ts';
import { template } from './testProject.ts';

const SCRIPT = join(import.meta.dirname, 'templates', 'project-apps.ps1');

/** Loads the functions of the script, without closing or opening anything. */
function evaluate(expressions: string[]): unknown[] {
  const script = `. '${SCRIPT}'; ConvertTo-Json -Compress -Depth 4 @(${expressions.map((expression) => `@{ v = $(${expression}) }`).join(', ')})`;
  const output = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8' });
  return JSON.parse(output.trim()).map(({ v }: { v: unknown }) => v);
}

test('every workflow file has a version', () => {
  for (const file of [...MANAGEMENT_FILES, ...CLAUDE_FILES]) expect(readVersion(template(file.template)), file.path).toBeGreaterThan(0);
});

test.runIf(process.platform === 'win32')('the apps script recognizes projects and how to open them', () => {
  const root = mkdtempSync(join(tmpdir(), 'pmt-apps-'));
  try {
    const game = join(root, 'repo', 'My Game');
    mkdirSync(join(game, 'ProjectSettings'), { recursive: true });
    writeFileSync(join(game, 'ProjectSettings', 'ProjectVersion.txt'), 'm_EditorVersion: 6000.0.1f1\r\n');
    const unity = join(root, '6000.0.1f1', 'Editor', 'Unity.exe');
    mkdirSync(join(unity, '..'), { recursive: true });
    writeFileSync(unity, '');
    expect(evaluate([
      "Test-InProject 'Unity.exe -projectpath K:\\Games\\Enemy\\Project -useHub' 'K:\\Games\\Enemy'",
      "Test-InProject 'UE.exe \"k:/games/enemy/Enemy.uproject\"' 'K:\\Games\\Enemy'",
      "Test-InProject 'Unity.exe -projectpath K:\\Games\\Enemy' 'K:\\Games\\Enemy\\'",
      "Test-InProject 'Unity.exe -projectpath K:\\Games\\Enemy-2' 'K:\\Games\\Enemy'",
      "Test-InProject 'Unity.exe' 'K:\\Games\\Enemy'",
      "(Get-Launch 'C:\\U\\Unity.exe' '\"C:\\U\\Unity.exe\" -projectpath \"K:\\My Game\\App\" -accessToken secret' 'K:\\My Game').Arguments",
      "(Get-Launch 'C:\\VS\\devenv.exe' 'devenv.exe \"K:\\My Game\\App.sln\"' 'K:\\My Game').Arguments",
      `(Find-Editor '${join(root, 'repo')}' @('${root}')).Arguments`,
      `(Find-Editor '${join(root, '6000.0.1f1')}' @('${root}')).Arguments`,
    ])).toEqual([
      true, true, true, false, false,
      '-projectPath "K:\\My Game\\App"', '"K:\\My Game\\App.sln"', `-projectPath "${game}"`, null,
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
