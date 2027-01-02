import { useEffect, useState } from 'react';

let count = 0;

/** Draws a Mermaid diagram. If it contains a mistake, shows its text instead. */
export function Diagram({ source }: { source: string }) {
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    draw(source).then(
      (result) => {
        if (!current) return;
        setSvg(result);
        setError('');
      },
      (reason: Error) => current && setError(reason.message),
    );
    return () => {
      current = false;
    };
  }, [source]);

  if (error) {
    return (
      <>
        <p className="error">This diagram can’t be drawn, because its text contains a mistake.</p>
        <pre>{source}</pre>
        <details><summary>Details</summary><pre>{error}</pre></details>
      </>
    );
  }
  // Mermaid removes scripts and other active content from what it returns.
  return <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />;
}

async function draw(source: string): Promise<string> {
  // Large, so it is only loaded once there is a diagram to draw.
  const { default: mermaid } = await import('mermaid');
  const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
  mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: isDark ? 'dark' : 'default',
  });
  return (await mermaid.render(`diagram-${++count}`, source)).svg;
}
