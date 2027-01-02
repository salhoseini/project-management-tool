import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { findLinkedPage } from '../shared/documentation.ts';
import { Diagram } from './Diagram.tsx';

interface Props {
  content: string;
  /** The folder of the file it comes from, relative to the project and ending in a slash. */
  folder: string;
  pageUrl: (page: string) => string;
}

/** Shows Markdown from the project, with its Mermaid diagrams drawn. HTML in it is shown as text. */
export function Markdown({ content, folder, pageUrl }: Props) {
  const components: Components = {
    a({ href = '', children }) {
      const page = findLinkedPage(folder, href);
      if (page) return <a href={pageUrl(page)}>{children}</a>;
      if (/^https?:/i.test(href)) return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
      // Another file in the project, which this tool doesn't show.
      return <span title={href}>{children}</span>;
    },
    // Pages are text and diagrams. Loading pictures could send requests to other websites.
    img: ({ alt }) => <span className="muted">[Picture: {alt || 'no description'}]</span>,
    pre({ children }) {
      const source = readMermaid(children);
      return source === null ? <pre>{children}</pre> : <Diagram source={source} />;
    },
    table: ({ children }) => <div className="table"><table>{children}</table></div>,
  };
  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{content}</ReactMarkdown>
    </div>
  );
}

function readMermaid(block: ReactNode): string | null {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(block)) return null;
  return /\blanguage-mermaid\b/.test(block.props.className ?? '') ? String(block.props.children) : null;
}
