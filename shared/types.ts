export interface NewProject {
  name: string;
  path: string;
  baseline: string;
  description: string;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  /** Read from Project.md; null when the file or its baseline can't be read. */
  baseline: string | null;
  description: string;
  /** Why Project.md couldn't be read, if it couldn't. */
  problem?: string;
}
