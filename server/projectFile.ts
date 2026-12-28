export interface ProjectFile {
  baseline: string | null;
  description: string;
}

/** Renders Project.md in the format of Docs/Examples/example-project.md, plus an optional description. */
export function renderProjectFile(baseline: string, description: string): string {
  const repository = `## Repository\n\n- Baseline: \`${baseline}\`\n`;
  return description ? `${repository}\n## Description\n\n${description}\n` : repository;
}

/** The description is always the last section, so it may contain headings of its own. */
export function parseProjectFile(content: string): ProjectFile {
  const text = content.replaceAll('\r\n', '\n');
  const heading = /^## Description[ \t]*$/m.exec(text);
  const repository = heading ? text.slice(0, heading.index) : text;
  return {
    baseline: /^- Baseline: `(.+)`[ \t]*$/m.exec(repository)?.[1] ?? null,
    description: heading ? text.slice(heading.index + heading[0].length).trim() : '',
  };
}
