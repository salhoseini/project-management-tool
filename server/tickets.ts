import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BacklogStage, NewTicket, Ticket } from '../shared/types.ts';
import { UserError } from './errors.ts';
import { renderFeatureFile } from './featureFile.ts';

/** Subfolders of Features, one per stage. Instruction.md refers to them by name. */
export const FEATURE_STAGES = ['Draft', 'Open', 'In_Progress', 'Done'];
const BACKLOG_STAGES: BacklogStage[] = ['Draft', 'Open'];
const MAX_TITLE_LENGTH = 80;

/** Lists the feature files in Draft and Open, highest priority (lowest number) first. */
export async function listBacklog(projectPath: string): Promise<Ticket[]> {
  const features = featuresFolder(projectPath);
  const tickets = await Promise.all(BACKLOG_STAGES.map((stage) => listStage(features, stage)));
  return tickets
    .flat()
    .sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.title.localeCompare(b.title));
}

async function listStage(features: string, stage: BacklogStage): Promise<Ticket[]> {
  const folder = join(features, stage);
  // Git doesn't track empty folders, so a fresh clone can lack some of them.
  if (!existsSync(folder)) return [];
  const entries = await readdir(folder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /\.md$/i.test(entry.name))
    .map((entry) => parseTicket(entry.name, stage));
}

/** Instruction.md names feature files feature_<title>_<priority>.md. Other names are listed as they are. */
function parseTicket(file: string, stage: BacklogStage): Ticket {
  const match = /^feature_(.+)_(\d+)\.md$/i.exec(file);
  return match
    ? { file, stage, title: match[1].replaceAll('_', ' '), priority: Number(match[2]) }
    : { file, stage, title: file.replace(/\.md$/i, ''), priority: null };
}

/** Creates a feature file in Features/Draft, where the agent in the user's project picks it up. */
export async function createTicket(projectPath: string, input: NewTicket): Promise<Ticket> {
  const title = fileNameTitle(input.title);
  const description = cleanText(input.description);
  const tasks = input.tasks?.map((task) => task.trim().replace(/^[-*](\s+|$)/, '')).filter(Boolean);
  if (!title) throw new UserError('Enter a title that contains letters or numbers.');
  if (title.length > MAX_TITLE_LENGTH) throw new UserError(`Shorten the title to ${MAX_TITLE_LENGTH} characters or fewer.`);
  if (!description) throw new UserError('Enter a description.');

  const features = featuresFolder(projectPath);
  const name = `feature_${title}_${input.priority}`;
  await assertNameUnused(features, name);

  const drafts = join(features, 'Draft');
  await mkdir(drafts, { recursive: true });
  const content = renderFeatureFile({ description, tasks, expectedBehaviour: cleanText(input.expectedBehaviour ?? '') });
  // wx: never overwrite, even if the file appeared since the check above.
  await writeFile(join(drafts, `${name}.md`), content, { flag: 'wx' });
  return parseTicket(`${name}.md`, 'Draft');
}

/** The feature's branch is named after its file, so a name can't be reused even once the feature has moved on. */
async function assertNameUnused(features: string, name: string): Promise<void> {
  for (const stage of FEATURE_STAGES) {
    const folder = join(features, stage);
    if (!existsSync(folder)) continue;
    // Draft and open features are files; later stages keep it in a folder of the same name.
    const names = (await readdir(folder)).map((entry) => entry.replace(/\.md$/i, '').toLowerCase());
    if (names.includes(name.toLowerCase())) {
      throw new UserError(`${name} already exists in Features/${stage}. Choose another title or priority.`, 409);
    }
  }
}

/** Keeps only what is safe in both file names and Git branch names. */
function fileNameTitle(title: string): string {
  return title
    .normalize('NFC')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}-]+/gu, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
}

function cleanText(text: string): string {
  return text.replaceAll('\r\n', '\n').trim();
}

function featuresFolder(projectPath: string): string {
  const folder = join(projectPath, 'ProjectManagement');
  if (!existsSync(folder)) throw new UserError(`Could not find ${folder}.`, 404);
  return join(folder, 'Features');
}
