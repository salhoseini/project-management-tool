import { parse } from 'yaml';
import type { NewTicket } from '../shared/types.ts';

const FRONTMATTER = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
/** The description key with its value, which continues over any indented or blank lines below it. */
const DESCRIPTION = /^description:.*(?:\n(?:[ \t].*|(?=\n|$)))*/m;

/**
 * Renders a feature file in the format of Docs/Examples/example-feature.md. Tasks and expected
 * behaviour are left out when empty: the agent in the user's project adds them later.
 */
export function renderFeatureFile(ticket: Pick<NewTicket, 'description' | 'tasks' | 'expectedBehaviour'>): string {
  const sections = [`---\n${descriptionYaml(ticket.description)}\n---\n`];
  if (ticket.tasks?.length) sections.push(`## Tasks\n\n${ticket.tasks.map((task) => `- ${task}\n`).join('')}`);
  if (ticket.expectedBehaviour) sections.push(`## Expected Behaviour\n\n${ticket.expectedBehaviour}\n`);
  return sections.join('\n');
}

/** Splits a feature file into its description and everything below the frontmatter. */
export function parseFeatureFile(content: string): { description: string; body: string } {
  const text = content.replaceAll('\r\n', '\n');
  const frontmatter = FRONTMATTER.exec(text);
  if (!frontmatter) return { description: '', body: text.trim() };
  return {
    description: readDescription(DESCRIPTION.exec(frontmatter[1])?.[0] ?? ''),
    body: text.slice(frontmatter[0].length).trim(),
  };
}

/** Replaces the description and keeps the rest of the file as it is. */
export function replaceDescription(content: string, description: string): string {
  const text = content.replaceAll('\r\n', '\n');
  const yaml = descriptionYaml(description);
  const frontmatter = FRONTMATTER.exec(text);
  if (!frontmatter) return `---\n${yaml}\n---\n${text.trim() ? `\n${text}` : ''}`;
  const fields = DESCRIPTION.test(frontmatter[1])
    ? frontmatter[1].replace(DESCRIPTION, () => yaml)
    : `${yaml}\n${frontmatter[1]}`;
  return `---\n${fields}\n---\n${text.slice(frontmatter[0].length)}`;
}

function readDescription(yaml: string): string {
  try {
    const value: unknown = parse(yaml)?.description;
    if (value !== undefined) return String(value ?? '').trim();
  } catch {
    // Written by hand and not valid YAML, for example because the text contains ": ".
  }
  return yaml.replace(/^description:/, '').trim();
}

/** Plain text where YAML allows it, as in the example. Otherwise an indented block, which can hold any text. */
function descriptionYaml(text: string): string {
  const isPlain = /^\p{L}/u.test(text) && !/\n|:(\s|$)|\s#/.test(text) && !/^(true|false|yes|no|on|off|null)$/i.test(text);
  return `description: ${isPlain ? text : `|-\n${text.replace(/^(?=.)/gm, '  ')}`}`;
}
