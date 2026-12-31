# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A local web app for managing the user's personal projects, geared for AI-assisted work. The central idea is that AI coding agents such as Claude Code work on tasks alongside the user: they can read, claim and update them.

**Status:** Window 1 (list, view, create, remove and open projects) is built. Window 2 has the Backlog tab and the Kanban tab (Window 3), where cards are dragged to start, rework and merge features. Window 4 (issue details) creates tickets, shows them, edits drafts and starts their preparation. The mockups are in `Docs/`; build only the window the user asks for.

## Commands

- `npm run dev`: start the app at http://localhost:5173, with the API on port 3001
- `npm test`: run all tests. For one test: `npm test -- -t "part of its name"`
- `npm run typecheck`

## Structure

- `server/`: Fastify API. All local file and Git access happens here.
- `web/`: React frontend, built with Vite. It reaches the server through `/api`.
- `shared/`: types used by both sides.

Node runs the server's TypeScript directly, without a build step. Imports therefore need their `.ts` extension, and syntax that needs compiling, such as enums and constructor parameter properties, is not allowed.

## How projects are stored

Creating a project adds this to the root of the user's repository (`server/projects.ts` and `server/claude.ts`):

```
ProjectManagement/
  Features/
    Draft/
    Open/
    In_Progress/
    Done/
  Instruction.md    copy of server/templates/Instruction.md
  Project.md        baseline branch and optional description
.claude/
  agents/reviewer.md
  skills/prepare-feature/SKILL.md
  skills/new-feature/SKILL.md
  skills/rework-feature/SKILL.md
  skills/gate/SKILL.md
AGENTS.md           only if missing; holds the commands the gate skill runs
CLAUDE.md           only if missing here and in .claude/; imports AGENTS.md
```

- `Project.md` is the source of truth for the baseline and description. Its format follows `Docs/Examples/example-project.md`, with an optional `## Description` section that must stay last.
- The agent, skills and `Instruction.md` are copied from `server/templates/`. Edit the templates to change what new projects get. `Docs/Examples/example-instruction.md` is only the example it came from, and existing projects keep their copy.
- `data/projects.json` (gitignored) only lists each project's id, name and path. `data/runs.json` keeps Claude's unfinished work on cards, so that it can be continued after a restart. Set `PMT_DATA_DIR` to use another folder, for example when trying the app out without touching the user's list.

## Decisions

- **Users:** a single user, with no login. The server must only listen on 127.0.0.1.
- **Storage:** files, no database. If one becomes necessary, use SQLite.
- **Git checks:** a project can only be created at the root of a Git repository, with a baseline branch that exists locally.
- **Existing files:** never overwrite a file in the user's repository. Creation stops with an error, changing nothing, if `ProjectManagement`, the reviewer agent or any of the skills already exists. If a later step fails, `Scaffold` removes only what it created.
- **Tickets:** what the mockups call issues. Each is one feature file, named as described in `Instruction.md`. This tool creates it in `Features/Draft` with only a description. `/prepare-feature`, started from the ticket or by the user in their own project, has the agent add `## Tasks` and `## Expected Behaviour` (format: `Docs/Examples/example-feature.md`) and move the file to `Open`. Planning is deliberately separate from `/new-feature`, which implements only features in `Open`, so that the user can plan a sprint first. The backlog lists both folders by priority.
- **Ticket status:** Draft (file in `Draft`), Preparing (Claude is running) or Ready (file in `Open`). Only drafts can be edited, and an edit replaces only the description, keeping the rest of the file. A failed preparation leaves the ticket a draft and shows the reason. Running and failed preparations are only kept in memory.
- **Kanban columns** (`server/board.ts`, `server/branches.ts`): To Do is a prepared ticket the user added with "Add to Kanban", which writes `approved: true` in its file in `Open`. The rest is read from Git, so it doesn't depend on the branch that is checked out: In Progress has an unmerged `feature/<name>/main`, Testing has the feature in `Done` on that branch (it passed `/gate`), and Done has it in `Done` on the baseline (it is merged).
- **Kanban moves:** To Do to In Progress runs `/new-feature`. Testing to In Progress asks for feedback and runs `/rework-feature`. Testing to Done merges into the baseline and pushes it. The tool does that merge itself, after the user confirms it; agents never merge into the baseline. Only one feature per project can be in progress or in testing.
- **Runs from the board:** started with `--unattended`. When Claude needs something it stops, the card shows "Needs attention", and the user's answer resumes the same session. Whether a run succeeded is judged by the feature branch, not by what Claude says. "Should fix" items are logged in the feature file.
- **Running Claude:** `server/claudeCli.ts` runs Claude Code in the background with the user's own login. Preparing must stay limited to reading the project, editing `Features/Draft` and `Features/Open`, and the one command that moves the draft. Implementing may edit the project except `.claude` and `.git`, and run the Git commands of the workflow plus the commands under "Build and test" in `AGENTS.md` on the baseline; it can only push its own feature branch. If the `Editor` line there is set, it can also open and close that editor through `scripts/editor.ts`, which only touches the editor that has this project open and never forces it to close. Never allow `Read` without a path, because that allows reading outside the project. Builds and tests run the project's own code, so this is not a sandbox. It finds Claude on the PATH or in the VS Code extension; `PMT_CLAUDE_PATH` overrides that. Tests replace it, so they never run Claude.
- **Removing a project:** only takes it off the tool's list. Never delete files from the user's repository.
- **Coding assistants:** Claude Code only for now.
- **AI scope for the first version:** agents working on tasks. Built-in AI planning and tracking of agent sessions or cost are not in scope.

## Planned

Agreed with the user, but not to be built until they ask:

- **A separate user for the tool:** run Claude as its own operating system user with only the access it needs, so that builds and tests are contained too.
- **Tickets from "should fix" items:** create tickets from the items logged in a feature file, so that they can be prepared and added to the board.
- **Approving the task list by callback:** the agent sends the tasks and expected behaviour of a draft to this tool for approval. "Add to Kanban" now covers the approval, so ask the user whether this is still wanted. `NewTicket`, the ticket API and `renderFeatureFile` support optional `tasks` and `expectedBehaviour` for it. Nothing in the UI sends them, so don't remove them as unused.

Other ideas that are not agreed yet are in `Docs/ideas.md`. Add new ones there.

## Open questions

Ask the user before settling these:

- How agents call this tool: HTTP API, MCP server or both. Nothing needs this yet, because the tool starts Claude itself and reads the result from Git.

## Working notes

- The main development machine runs Windows, so npm scripts and tooling must work there without a POSIX shell.
- The user and agents may update the same task at the same time. Consider conflicting writes when designing task storage.
