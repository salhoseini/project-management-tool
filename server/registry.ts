import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface RegisteredProject {
  id: string;
  name: string;
  path: string;
}

/**
 * The list of known projects, kept in a JSON file. Everything else about a project lives in its
 * own ProjectManagement folder. File access is synchronous so that concurrent requests can't
 * interleave between reading and writing the list.
 */
export class Registry {
  readonly #dir: string;
  readonly #file: string;

  constructor(dataDir: string) {
    this.#dir = dataDir;
    this.#file = join(dataDir, 'projects.json');
  }

  list(): RegisteredProject[] {
    return existsSync(this.#file) ? JSON.parse(readFileSync(this.#file, 'utf8')) : [];
  }

  add(project: RegisteredProject): void {
    const projects = [...this.list(), project];
    mkdirSync(this.#dir, { recursive: true });
    // Write then rename, so a crash can't leave a half-written list.
    const temporary = `${this.#file}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(projects, null, 2)}\n`);
    renameSync(temporary, this.#file);
  }
}
