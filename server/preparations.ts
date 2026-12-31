import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { hasTasks } from '../shared/tasks.ts';
import type { Ticket } from '../shared/types.ts';
import type { PrepareFeature } from './claudeCli.ts';
import { UserError } from './errors.ts';
import { findTicket } from './tickets.ts';
import { assertSkill, type Permissions, readPreparePermissions } from './workflow.ts';

/**
 * Tracks which drafts Claude is preparing, and why the last attempt failed. Only kept in memory:
 * after a restart, a ticket's status follows from the folder its file is in.
 */
export class Preparations {
  readonly #prepare: PrepareFeature;
  readonly #running = new Set<string>();
  readonly #problems = new Map<string, string>();
  readonly #abort = new AbortController();

  constructor(prepare: PrepareFeature) {
    this.#prepare = prepare;
  }

  /** Adds what is known about preparing the ticket to the status that follows from its folder. */
  describe<T extends Ticket>(projectPath: string, ticket: T): T {
    const key = join(projectPath, ticket.file);
    if (this.#running.has(key)) return { ...ticket, status: 'Preparing' };
    const problem = this.#problems.get(key);
    return problem ? { ...ticket, problem } : ticket;
  }

  /** Throws a UserError if the ticket isn't a draft that is free to be changed. */
  assertEditable(projectPath: string, ticket: Ticket): void {
    const { status } = this.describe(projectPath, ticket);
    if (status !== 'Draft') throw new UserError(`Only drafts can be changed. This ticket is now "${status}".`, 409);
  }

  /** Forgets the last failure, once the user has changed the draft. */
  clearProblem(projectPath: string, file: string): void {
    this.#problems.delete(join(projectPath, file));
  }

  /** Starts preparing a draft in the background. */
  async start(projectPath: string, ticket: Ticket): Promise<void> {
    this.assertEditable(projectPath, ticket);
    const name = ticket.file.replace(/\.md$/i, '');
    await assertSkill(projectPath, 'prepare-feature');
    const permissions = await readPreparePermissions(projectPath, name);
    // Another request can have started it in the meantime.
    this.assertEditable(projectPath, ticket);
    const key = join(projectPath, ticket.file);
    this.#running.add(key);
    this.#problems.delete(key);
    void this.#run(projectPath, ticket.file, name, permissions)
      .catch((error: Error) => error.message)
      .then((problem) => {
        if (problem) this.#problems.set(key, problem);
        this.#running.delete(key);
      });
  }

  /** Stops any running preparations. */
  stop(): void {
    this.#abort.abort();
  }

  /** Returns why the feature isn't ready, or undefined if it is. */
  async #run(projectPath: string, file: string, name: string, permissions: Permissions): Promise<string | undefined> {
    // Git doesn't track empty folders, so a fresh clone can lack Open.
    await mkdir(join(projectPath, 'ProjectManagement', 'Features', 'Open'), { recursive: true });
    const message = await this.#prepare({ projectPath, name, permissions, signal: this.#abort.signal });
    // Go by the file rather than by what Claude says.
    const ticket = await findTicket(projectPath, file);
    if (ticket.stage === 'Draft') return message || 'Claude did not finish preparing this ticket and gave no reason.';
    if (!hasTasks(ticket.body)) return 'Claude moved this ticket to Open without adding any tasks.';
    return undefined;
  }
}
