import { useCallback, useEffect, useRef } from 'react';
import type { Project } from '../shared/types.ts';
import { fetchDocumentation } from './api.ts';
import { Markdown } from './Markdown.tsx';
import { documentationUrl, openCard } from './route.ts';
import { usePolling } from './usePolling.ts';

interface Props {
  project: Project;
  /** Null for the first page, which is the overview. */
  page: string | null;
  /** Shows the pages as this feature's branch has them, instead of the baseline. */
  feature: string | null;
}

/** The project's own documentation, which Claude writes while it implements features. Read-only. */
export function Documentation({ project, page, feature }: Props) {
  const load = useCallback(() => fetchDocumentation(project.id, feature), [project.id, feature]);
  const { data: pages, error } = usePolling(load, () => false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    top.current?.closest('main')?.scrollTo(0, 0);
  }, [page]);

  const isSame = (file: string) => file.toLowerCase() === page?.toLowerCase();
  const shown = page ? pages?.find(({ file }) => isSame(file)) : pages?.[0];

  function renderPages() {
    if (error) return <p className="error" role="alert">{error}</p>;
    if (!pages) return <p className="muted">Loading…</p>;
    if (pages.length === 0) {
      return (
        <p className="muted">
          There is no documentation on {project.baseline} yet. Claude adds it when a feature builds a system or changes its design.
        </p>
      );
    }
    return (
      <div className="documentation">
        <nav aria-label="Pages">
          <ul>
            {pages.map(({ file, title }) => (
              <li key={file}>
                <a href={documentationUrl(project.id, file, feature)} aria-current={file === shown?.file ? 'page' : undefined}>
                  {/^readme\.md$/i.test(file) ? 'Overview' : title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article>
          {shown ? (
            <Markdown
              content={shown.content}
              folder={`Docs/architecture/${shown.file.replace(/[^/]*$/, '')}`}
              pageUrl={(file) => documentationUrl(project.id, file, feature)}
            />
          ) : (
            <p className="muted">There is no page {page}.</p>
          )}
        </article>
      </div>
    );
  }

  return (
    <div ref={top}>
      {feature && (
        <div className="notice" role="status">
          <p>These pages include the changes of {feature}, which may not be merged yet.</p>
          <div className="actions">
            <button type="button" onClick={() => openCard(project.id, feature)}>Show the card</button>
            <a className="button" href={documentationUrl(project.id)}>Show {project.baseline}</a>
          </div>
        </div>
      )}
      {renderPages()}
    </div>
  );
}
