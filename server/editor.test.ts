import { expect, test } from 'vitest';
import { mentionsProject, splitCommand } from './editor.ts';

test('splits a command with quoted parts', () => {
  expect(splitCommand('"C:/Program Files/Unity.exe" -projectPath "My Game" -x')).toEqual(['C:/Program Files/Unity.exe', '-projectPath', 'My Game', '-x']);
});

test.each([
  ['Unity.exe -projectpath K:\\Games\\Enemy\\Project -useHub', true],
  ['UE.exe "k:/games/enemy/Enemy.uproject"', true],
  ['Unity.exe -projectpath K:\\Games\\Enemy', true],
  ['Unity.exe -projectpath K:\\Games\\Enemy-2', false],
  ['Unity.exe', false],
])('recognizes the project in %s', (commandLine, expected) => {
  expect(mentionsProject(commandLine, 'K:\\Games\\Enemy')).toBe(expected);
});
