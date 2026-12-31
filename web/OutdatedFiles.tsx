import { useEffect, useState } from 'react';
import type { OutdatedFile, Project } from '../shared/types.ts';
import { fetchOutdatedFiles } from './api.ts';

/** Warns when the project's copies of the workflow files are behind. The user updates them by hand. */
export function OutdatedFiles({ project }: { project: Project }) {
  const [files, setFiles] = useState<OutdatedFile[]>([]);

  useEffect(() => {
    // Problems with reading the project are already shown by the tabs.
    fetchOutdatedFiles(project.id).then(setFiles, () => {});
  }, [project.id]);

  if (files.length === 0) return null;
  return (
    <div className="notice" role="status">
      <strong>Some workflow files in this project are out of date</strong>
      <p>Copy the current versions into the project and commit them to {project.baseline}. If you changed a file yourself, carry your changes over.</p>
      <details>
        <summary>{files.length === 1 ? '1 file' : `${files.length} files`}</summary>
        <ul>
          {files.map((file) => (
            <li key={file.path}>
              <strong>{file.path}</strong> ({file.missing ? 'missing' : 'older version'}), from <span className="mono">{file.template}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
