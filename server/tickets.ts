import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BacklogStage, NewTicket, Ticket, TicketDetails, TicketEdit } from '../shared/types.ts';
import { UserError } from './errors.ts';
import { parseFeatureFile, renderFeatureFile, replaceDescription } from './featureFile.ts';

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
  const status = stage === 'Draft' ? 'Draft' : 'Ready';
  const match = /^feature_(.+)_(\d+)\.md$/i.exec(file);
  return match
    ? { file, stage, status, title: match[1].replaceAll('_', ' '), priority: Number(match[2]) }
    : { file, stage, status, title: file.replace(/\.md$/i, ''), priority: null };
}

/** Creates a feature file in Features/Draft, where the agent in the user's project picks it up. */
export async function createTicket(projectPath: string, input: NewTicket): Promise<Ticket> {
  const { name, description } = checkInput(input);
  const tasks = input.tasks?.map((task) => task.trim().replace(/^[-*](\s+|$)/, '')).filter(Boolean);

  const features = featuresFolder(projectPath);
  await assertNameUnused(features, name);

  const drafts = join(features, 'Draft');
  await mkdir(drafts, { recursive: true });
  const content = renderFeatureFile({ description, tasks, expectedBehaviour: cleanText(input.expectedBehaviour ?? '') });
  // wx: never overwrite, even if the file appeared since the check above.
  await writeFile(join(drafts, `${name}.md`), content, { flag: 'wx' });
  return parseTicket(`${name}.md`, 'Draft');
}

/** Reads a ticket in Draft or Open. */
export async function findTicket(projectPath: string, file: string): Promise<TicketDetails> {
  const features = featuresFolder(projectPath);
  for (const stage of BACKLOG_STAGES) {
    // Only accept names that are in the folder, so that a request can't reach files elsewhere.
    const ticket = (await listStage(features, stage)).find((candidate) => candidate.file === file);
    if (ticket) return { ...ticket, ...parseFeatureFile(await readFile(join(features, stage, file), 'utf8')) };
  }
  throw new UserError('This ticket is no longer in the backlog.', 404);
}

/** Saves changes to a draft, renaming its file if the title or priority changed. */
export async function updateDraft(projectPath: string, file: string, input: TicketEdit): Promise<Ticket> {
  const { name, description } = checkInput(input);
  const features = featuresFolder(projectPath);
  const drafts = join(features, 'Draft');
  await assertNameUnused(features, name, file);

  const path = join(drafts, file);
  await writeFile(path, replaceDescription(await readFile(path, 'utf8'), description));
  if (file !== `${name}.md`) await rename(path, join(drafts, `${name}.md`));
  return parseTicket(`${name}.md`, 'Draft');
}

function checkInput(input: TicketEdit): { name: string; description: string } {
  const title = fileNameTitle(input.title);
  const description = cleanText(input.description);
  if (!title) throw new UserError('Enter a title that contains letters or numbers.');
  if (title.length > MAX_TITLE_LENGTH) throw new UserError(`Shorten the title to ${MAX_TITLE_LENGTH} characters or fewer.`);
  if (!description) throw new UserError('Enter a description.');
  return { name: `feature_${title}_${input.priority}`, description };
}

/**
 * The feature's branch is named after its file, so a name can't be reused even once the feature has
 * moved on. `ownDraft` is the file being renamed, which may keep its name.
 */
async function assertNameUnused(features: string, name: string, ownDraft?: string): Promise<void> {
  for (const stage of FEATURE_STAGES) {
    const folder = join(features, stage);
    if (!existsSync(folder)) continue;
    // Draft and open features are files; later stages keep it in a folder of the same name.
    const entries = (await readdir(folder)).filter((entry) => stage !== 'Draft' || entry !== ownDraft);
    const names = entries.map((entry) => entry.replace(/\.md$/i, '').toLowerCase());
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
