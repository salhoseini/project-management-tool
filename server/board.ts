import { randomUUID } from 'node:crypto';
import type { BoardTicket, BoardTicketDetails } from '../shared/types.ts';
import { assertCleanWorkingTree, type GitCard, mergeFeature, readStartedFeatures } from './branches.ts';
import { type ImplementFeature, killLeftoverClaude } from './claudeCli.ts';
import { UserError } from './errors.ts';
import { parseFeatureFile } from './featureFile.ts';
import { git } from './git.ts';
import { type Run, RunStore } from './runs.ts';
import { byPriority, findTicket, listBacklog, parseName, setApproval } from './tickets.ts';
import { assertSkill, readBaseline, readCommands, readEditor } from './workflow.ts';

const RESTARTED = 'The tool was restarted during this run. Choose Continue to let Claude pick up where it left off.';

/** The Kanban board: which features are on it, and Claude's work on them. */
export class Board {
  readonly #implement: ImplementFeature;
  readonly #runs: RunStore;
  readonly #active = new Map<Run, AbortController>();
  /** Projects with a change being made, so that two requests can't both start one. */
  readonly #locked = new Set<string>();
  #closing = false;

  constructor(dataDir: string, implement: ImplementFeature) {
    this.#runs = new RunStore(dataDir);
    this.#implement = implement;
  }

  async list(projectPath: string): Promise<BoardTicket[]> {
    const { tickets } = await this.#read(projectPath);
    return tickets.sort(byPriority);
  }

  async find(projectPath: string, name: string): Promise<BoardTicketDetails> {
    const { ticket, card } = await this.#readOne(projectPath, name);
    if (card?.file) {
      const { description, body } = parseFeatureFile(await git(projectPath, 'show', `${card.tip}:${card.file}`));
      return { ...ticket, description, body };
    }
    // Not on a branch yet. The file can be gone for a moment while Claude moves it.
    const file = await findTicket(projectPath, `${name}.md`).catch(() => null);
    return { ...ticket, description: file?.description ?? '', body: file?.body ?? '' };
  }

  /** Puts a prepared ticket in To Do. */
  add(projectPath: string, file: string): Promise<void> {
    return setApproval(projectPath, file, true);
  }

  removeFromToDo(projectPath: string, name: string): Promise<void> {
    return this.#exclusively(projectPath, async () => {
      const { ticket } = await this.#readOne(projectPath, name);
      if (ticket.stage !== 'To_Do') throw new UserError('Only cards in To Do can be taken off the board.', 409);
      await setApproval(projectPath, `${name}.md`, false);
      this.#runs.remove(projectPath, name);
    });
  }

  /** To Do to In Progress: has Claude implement the feature in the background. */
  start(projectPath: string, name: string): Promise<void> {
    return this.#exclusively(projectPath, async () => {
      const { ticket, tickets } = await this.#readOne(projectPath, name);
      if (ticket.stage !== 'To_Do') throw new UserError('Only cards in To Do can be started.', 409);
      const other = tickets.find(({ stage }) => stage === 'In_Progress' || stage === 'Testing');
      if (other) {
        const reason = other.stage === 'Testing' ? 'still has to be tested and merged' : 'is still in progress';
        throw new UserError(`Only one feature can be worked on at a time, and "${other.title}" ${reason}.`, 409);
      }
      await assertSkill(projectPath, 'new-feature');
      await assertCleanWorkingTree(projectPath);
      await this.#launch(
        { projectPath, name, kind: 'new', sessionId: randomUUID(), startTip: null, state: 'running', message: '' },
        `/new-feature ${name} --unattended`,
      );
    });
  }

  /** Testing back to In Progress: has Claude fix what the user found. */
  rework(projectPath: string, name: string, feedback: string): Promise<void> {
    return this.#exclusively(projectPath, async () => {
      if (!feedback.trim()) throw new UserError('Describe what needs to change.');
      const { ticket, card, tickets } = await this.#readOne(projectPath, name);
      if (ticket.stage !== 'Testing' || !card) throw new UserError('Only cards in Testing can be sent back.', 409);
      const other = tickets.find(({ stage }) => stage === 'In_Progress');
      if (other) throw new UserError(`"${other.title}" is still in progress.`, 409);
      await assertSkill(projectPath, 'rework-feature');
      await assertCleanWorkingTree(projectPath);
      await this.#launch(
        { projectPath, name, kind: 'rework', sessionId: randomUUID(), startTip: card.tip, state: 'running', message: '' },
        `/rework-feature ${name} --unattended\n\nFeedback from the user:\n\n${feedback.trim()}`,
      );
    });
  }

  /** Continues a run that stopped, with the user's answer if there is one. */
  reply(projectPath: string, name: string, message: string): Promise<void> {
    return this.#exclusively(projectPath, async () => {
      const { ticket } = await this.#readOne(projectPath, name);
      const run = this.#runs.find(projectPath, name);
      if (!run || !ticket.problem) throw new UserError('Claude is not waiting for an answer on this card.', 409);
      this.assertIdle(projectPath);
      const prompt = message.trim() ? `The user answers:\n\n${message.trim()}` : 'Continue where you left off.';
      await this.#launch({ ...run, state: 'running', message: '' }, prompt, true);
    });
  }

  stopRun(projectPath: string, name: string): void {
    const active = [...this.#active].find(([run]) => run.projectPath === projectPath && run.name === name);
    if (!active) throw new UserError('Claude is not working on this card.', 409);
    active[1].abort();
  }

  /** Testing to Done: merges the feature into the baseline and pushes it. Returns a warning if pushing failed. */
  merge(projectPath: string, name: string): Promise<string | undefined> {
    return this.#exclusively(projectPath, async () => {
      const { ticket } = await this.#readOne(projectPath, name);
      if (ticket.stage !== 'Testing') throw new UserError('Only cards in Testing can be merged.', 409);
      await assertCleanWorkingTree(projectPath);
      const warning = await mergeFeature(projectPath, await readBaseline(projectPath), name);
      this.#runs.remove(projectPath, name);
      return warning;
    });
  }

  assertIdle(projectPath: string): void {
    if ([...this.#active.keys()].some((run) => run.projectPath === projectPath)) {
      throw new UserError('Claude is working on a feature in this project. Stop it on the Kanban board first.', 409);
    }
  }

  /** Ends Claude processes that outlived the tool. Call this only once no other copy of the tool can be running. */
  async endLeftoverRuns(): Promise<void> {
    for (const run of this.#runs.list()) {
      if (run.state === 'running' && run.pid && !this.#active.has(run)) await killLeftoverClaude(run.pid);
    }
  }

  /** Stops all runs. They stay in the list, to be continued after a restart. */
  close(): void {
    this.#closing = true;
    for (const controller of this.#active.values()) controller.abort();
  }

  async #read(projectPath: string) {
    const baseline = await readBaseline(projectPath);
    const [cards, backlog] = await Promise.all([readStartedFeatures(projectPath, baseline), listBacklog(projectPath)]);
    const tickets = new Map<string, BoardTicket>();
    const add = (name: string, stage: BoardTicket['stage']) =>
      tickets.set(name, { name, stage, running: false, ...parseName(name) });
    for (const { file, approved } of backlog) if (approved) add(file.replace(/\.md$/i, ''), 'To_Do');
    for (const { name, stage } of cards.values()) add(name, stage);

    for (const run of this.#runs.list()) {
      if (run.projectPath !== projectPath) continue;
      const running = this.#active.has(run);
      const card = cards.get(run.name);
      if (!running && isFinished(run, card)) continue;
      // Without a branch nothing has been done yet, so the card stays in To Do with the reason.
      if (running || card) add(run.name, 'In_Progress');
      const ticket = tickets.get(run.name);
      if (!ticket) continue;
      ticket.running = running;
      if (!running) ticket.problem = run.state === 'running' ? RESTARTED : run.message;
    }
    return { tickets: [...tickets.values()], cards };
  }

  async #readOne(projectPath: string, name: string) {
    const { tickets, cards } = await this.#read(projectPath);
    const ticket = tickets.find((candidate) => candidate.name === name);
    if (!ticket) throw new UserError('This card is no longer on the board.', 404);
    return { ticket, tickets, card: cards.get(name) };
  }

  async #exclusively<T>(projectPath: string, action: () => Promise<T>): Promise<T> {
    if (this.#locked.has(projectPath)) throw new UserError('Another change to this board is still being made. Try again in a moment.', 409);
    this.#locked.add(projectPath);
    try {
      return await action();
    } finally {
      this.#locked.delete(projectPath);
    }
  }

  async #launch(run: Run, prompt: string, resume = false): Promise<void> {
    const { projectPath, name, sessionId } = run;
    // Names are also used in branch names and in the commands Claude is allowed to run.
    if (!/^[\p{L}\p{M}\p{N}_-]+$/u.test(name)) throw new UserError('Rename the feature file so that it only has letters, numbers, _ and -.', 409);
    const baseline = await readBaseline(projectPath);
    const commands = await readCommands(projectPath, baseline);
    const hasEditor = Boolean(await readEditor(projectPath, baseline));
    const controller = new AbortController();
    this.#runs.save(run);
    this.#active.set(run, controller);
    const onStart = (pid: number) => {
      run.pid = pid;
      this.#runs.save(run);
    };
    void this.#implement({ projectPath, name, sessionId, resume, prompt, commands, hasEditor, signal: controller.signal, onStart })
      .catch((error: Error) => error.message)
      .then((message) => this.#settle(run, controller.signal.aborted ? 'You stopped this run.' : message))
      .catch((error: Error) => {
        run.state = 'waiting';
        run.message = error.message;
      })
      .finally(() => this.#active.delete(run));
  }

  /** Goes by the feature branch rather than by what Claude says. */
  async #settle(run: Run, message: string): Promise<void> {
    if (this.#closing) return;
    const cards = await readStartedFeatures(run.projectPath, await readBaseline(run.projectPath));
    if (isFinished(run, cards.get(run.name))) {
      this.#runs.remove(run.projectPath, run.name);
      return;
    }
    run.state = 'waiting';
    run.message = message || 'Claude stopped before the feature was finished and gave no reason.';
    delete run.pid;
    this.#runs.save(run);
  }
}

/** A reworked feature starts out in Testing, so it is only finished once its branch has new commits too. */
function isFinished(run: Run, card: GitCard | undefined): boolean {
  return card?.stage === 'Done' || (card?.stage === 'Testing' && card.tip !== run.startTip);
}
