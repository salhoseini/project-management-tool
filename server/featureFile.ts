import type { NewTicket } from '../shared/types.ts';

/**
 * Renders a feature file in the format of Docs/Examples/example-feature.md. Tasks and expected
 * behaviour are left out when empty: the agent in the user's project adds them later.
 */
export function renderFeatureFile(ticket: Pick<NewTicket, 'description' | 'tasks' | 'expectedBehaviour'>): string {
  const sections = [`---\ndescription: ${yamlText(ticket.description)}\n---\n`];
  if (ticket.tasks?.length) sections.push(`## Tasks\n\n${ticket.tasks.map((task) => `- ${task}\n`).join('')}`);
  if (ticket.expectedBehaviour) sections.push(`## Expected Behaviour\n\n${ticket.expectedBehaviour}\n`);
  return sections.join('\n');
}

/** Plain text where YAML allows it, as in the example. Otherwise an indented block, which can hold any text. */
function yamlText(text: string): string {
  const isPlain = /^\p{L}/u.test(text) && !/\n|:(\s|$)|\s#/.test(text) && !/^(true|false|yes|no|on|off|null)$/i.test(text);
  return isPlain ? text : `|-\n${text.replace(/^(?=.)/gm, '  ')}`;
}
