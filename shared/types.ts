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

/** The Features folders that make up the backlog. A draft has no task list yet. */
export type BacklogStage = 'Draft' | 'Open';

/** A feature file in one of the project's Features folders. */
export interface Ticket {
  file: string;
  stage: BacklogStage;
  title: string;
  /** 0 is the highest. Null when the file name doesn't contain a priority. */
  priority: number | null;
}

export interface NewTicket {
  title: string;
  description: string;
  priority: number;
  /** Not in the form: agents write these. Kept for the planned approval step, see CLAUDE.md. */
  tasks?: string[];
  expectedBehaviour?: string;
}
