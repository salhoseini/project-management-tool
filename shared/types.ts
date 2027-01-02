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

/** Draft: in Draft. Preparing: Claude is working out its tasks. Ready: in Open. */
export type TicketStatus = 'Draft' | 'Preparing' | 'Ready';

/** A feature file in one of the project's Features folders. */
export interface Ticket {
  file: string;
  stage: BacklogStage;
  status: TicketStatus;
  title: string;
  /** 0 is the highest. Null when the file name doesn't contain a priority. */
  priority: number | null;
  /** On the Kanban board. Only possible once prepared. */
  approved: boolean;
  /** Why the last attempt to prepare the ticket failed, or what Claude needs to know. */
  problem?: string;
}

export interface TicketDetails extends Ticket {
  description: string;
  /** Everything in the file below the description, such as the tasks. */
  body: string;
}

/** Testing: passed the gate, waiting for the user to test it. Done: merged into the baseline. */
export type BoardStage = 'To_Do' | 'In_Progress' | 'Testing' | 'Done';

export interface BoardTicket {
  /** The name of its feature file, without .md. */
  name: string;
  stage: BoardStage;
  title: string;
  /** 0 is the highest. Null when the name doesn't contain a priority. */
  priority: number | null;
  /** Claude is working on it now. */
  running: boolean;
  /** Why Claude stopped, or what it asks. The user can reply to continue. */
  problem?: string;
}

export interface BoardTicketDetails extends BoardTicket {
  description: string;
  /** Everything in the file below the description, such as the tasks. */
  body: string;
}

/** A workflow file of a project that is older than this tool's version of it. */
export interface OutdatedFile {
  /** Relative to the project. */
  path: string;
  missing: boolean;
  /** Full path of the current version. */
  template: string;
}

/** A page of the project's documentation in Docs/architecture. */
export interface DocumentationPage {
  /** Relative to that folder, with forward slashes. */
  file: string;
  title: string;
  /** Markdown. */
  content: string;
}

export interface BoardMove {
  to: 'In_Progress' | 'Done';
  /** What needs to change. Required when moving a card back from Testing. */
  feedback?: string;
}

export interface NewTicket {
  title: string;
  description: string;
  priority: number;
  /** Not in the form: agents write these. Kept for the planned approval step, see CLAUDE.md. */
  tasks?: string[];
  expectedBehaviour?: string;
}

export type TicketEdit = Pick<NewTicket, 'title' | 'description' | 'priority'>;
