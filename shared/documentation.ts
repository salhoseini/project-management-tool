const PAGES = 'Docs/architecture/';

/**
 * The documentation page that a link points to, or null if it points to something else.
 * `folder` is where the file with the link is, relative to the project and ending in a slash.
 */
export function findLinkedPage(folder: string, href: string): string | null {
  if (!href || /^([a-z][a-z\d+.-]*:|[/\\#])/i.test(href)) return null;
  let path: string;
  try {
    path = decodeURIComponent(new URL(href, `http://project/${folder}`).pathname).slice(1);
  } catch {
    return null;
  }
  // Windows repositories can hold the folder as docs/architecture.
  return path.toLowerCase().startsWith(PAGES.toLowerCase()) && /\.md$/i.test(path) ? path.slice(PAGES.length) : null;
}

/** Splits what Claude adds when a feature is finished, which starts with its report, from the plan above it. */
export function splitReport(body: string): { plan: string; report: string } {
  const start = body.search(/^## Report[ \t]*$/m);
  return start < 0 ? { plan: body, report: '' } : { plan: body.slice(0, start).trim(), report: body.slice(start) };
}
