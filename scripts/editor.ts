// Opens or closes the editor of the project in the current folder. Claude runs this during board runs.
// It takes no program or project as an argument, so that it can't be used to control anything else.
import { closeEditor, openEditor } from '../server/editor.ts';
import { readBaseline, readEditor } from '../server/workflow.ts';

const project = process.cwd();
const action = process.argv[2];
try {
  const command = await readEditor(project, await readBaseline(project));
  if (!command) throw new Error('No editor is set under "Build and test" in AGENTS.md on the baseline.');
  if (action !== 'open' && action !== 'close') throw new Error('Use open or close.');
  console.log(await (action === 'open' ? openEditor : closeEditor)(project, command));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
