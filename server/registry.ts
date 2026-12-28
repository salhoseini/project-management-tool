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
    this.#save([...this.list(), project]);
  }

  /** Returns whether the project was in the list. */
  remove(id: string): boolean {
    const projects = this.list();
    const remaining = projects.filter((project) => project.id !== id);
    if (remaining.length === projects.length) return false;
    this.#save(remaining);
    return true;
  }

  #save(projects: RegisteredProject[]): void {
    mkdirSync(this.#dir, { recursive: true });
    // Write then rename, so a crash can't leave a half-written list.
    const temporary = `${this.#file}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(projects, null, 2)}\n`);
    renameSync(temporary, this.#file);
  }
}
