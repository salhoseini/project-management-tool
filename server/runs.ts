import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Claude's work on one feature. Removed once the feature is ready for testing. */
export interface Run {
  projectPath: string;
  name: string;
  kind: 'new' | 'rework';
  /** Lets Claude continue the same conversation later. */
  sessionId: string;
  /** The feature branch's latest commit when the run started. Null if there was no branch yet. */
  startTip: string | null;
  state: 'running' | 'waiting';
  /** Why Claude stopped, or what it asks. */
  message: string;
  /** Used to end Claude if the tool itself was stopped during the run. */
  pid?: number;
}

/** The runs, kept in a JSON file so that they can be continued after a restart. */
export class RunStore {
  readonly #dir: string;
  readonly #file: string;
  readonly #runs: Run[];

  constructor(dataDir: string) {
    this.#dir = dataDir;
    this.#file = join(dataDir, 'runs.json');
    this.#runs = existsSync(this.#file) ? JSON.parse(readFileSync(this.#file, 'utf8')) : [];
  }

  list(): readonly Run[] {
    return this.#runs;
  }

  find(projectPath: string, name: string): Run | undefined {
    return this.#runs.find((run) => run.projectPath === projectPath && run.name === name);
  }

  /** Adds the run, or saves the changes made to it. */
  save(run: Run): void {
    const index = this.#runs.findIndex((other) => other.projectPath === run.projectPath && other.name === run.name);
    if (index === -1) this.#runs.push(run);
    else this.#runs[index] = run;
    this.#write();
  }

  remove(projectPath: string, name: string): void {
    const index = this.#runs.findIndex((run) => run.projectPath === projectPath && run.name === name);
    if (index === -1) return;
    this.#runs.splice(index, 1);
    this.#write();
  }

  #write(): void {
    mkdirSync(this.#dir, { recursive: true });
    const temporary = `${this.#file}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(this.#runs, null, 2)}\n`);
    renameSync(temporary, this.#file);
  }
}
