/** Whether the text below a feature's description has a Tasks section with at least one task in it. */
export function hasTasks(body: string): boolean {
  const tasks = body.split(/^## Tasks[ \t]*$/m)[1]?.split(/^## /m)[0] ?? '';
  return /^\s*(?:[-*]|\d+\.)\s+\S/m.test(tasks);
}
