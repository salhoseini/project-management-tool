import { constants } from 'node:fs';
import { copyFile, mkdir, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const TEMPLATES = join(import.meta.dirname, 'templates');

/**
 * Adds files and folders to a user's repository, and can remove them again if a later step fails.
 * It never overwrites a file, and undo only touches what this instance created.
 */
export class Scaffold {
  readonly #undo: (() => Promise<void>)[] = [];

  /** Creates a folder unless it exists. Its parent must exist. */
  async folder(path: string): Promise<void> {
    try {
      await mkdir(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST' && (await stat(path)).isDirectory()) return;
      throw error;
    }
    // rmdir only removes empty folders, so files added by anyone else survive.
    this.#undo.push(() => rmdir(path));
  }

  async file(path: string, content: string): Promise<void> {
    await writeFile(path, content, { flag: 'wx' });
    this.#undo.push(() => rm(path));
  }

  /** Copies a file from server/templates. */
  async template(name: string, path: string): Promise<void> {
    await copyFile(join(TEMPLATES, name), path, constants.COPYFILE_EXCL);
    this.#undo.push(() => rm(path));
  }

  async undo(): Promise<void> {
    // Newest first, so folders are empty by the time they are removed. Carry on past failures.
    for (const step of this.#undo.reverse()) await step().catch(() => {});
  }
}
