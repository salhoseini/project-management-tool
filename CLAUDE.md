# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A local web app for managing the user's personal projects, geared for AI-assisted work. The central idea is that AI coding agents such as Claude Code work on tasks alongside the user: they can read, claim and update them.

**Status:** Window 1 (list, view, create, remove and open projects) is built. Window 2 has the Backlog tab. The Kanban tab (Window 3) is a placeholder. Window 4 (issue details) creates tickets, shows them, edits drafts and starts their preparation. The mockups are in `Docs/`; build only the window the user asks for.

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
  skills/gate/SKILL.md
AGENTS.md           only if missing; holds the build and test commands the gate skill runs
CLAUDE.md           only if missing here and in .claude/; imports AGENTS.md
```

- `Project.md` is the source of truth for the baseline and description. Its format follows `Docs/Examples/example-project.md`, with an optional `## Description` section that must stay last.
- The agent, skills and `Instruction.md` are copied from `server/templates/`. Edit the templates to change what new projects get. `Docs/Examples/example-instruction.md` is only the example it came from, and existing projects keep their copy.
- `data/projects.json` (gitignored) only lists each project's id, name and path. Set `PMT_DATA_DIR` to use another folder, for example when trying the app out without touching the user's list.

## Decisions

- **Users:** a single user, with no login. The server must only listen on 127.0.0.1.
- **Storage:** files, no database. If one becomes necessary, use SQLite.
- **Git checks:** a project can only be created at the root of a Git repository, with a baseline branch that exists locally.
- **Existing files:** never overwrite a file in the user's repository. Creation stops with an error, changing nothing, if `ProjectManagement`, the reviewer agent or any of the skills already exists. If a later step fails, `Scaffold` removes only what it created.
- **Tickets:** what the mockups call issues. Each is one feature file, named as described in `Instruction.md`. This tool creates it in `Features/Draft` with only a description. `/prepare-feature`, started from the ticket or by the user in their own project, has the agent add `## Tasks` and `## Expected Behaviour` (format: `Docs/Examples/example-feature.md`) and move the file to `Open`. Planning is deliberately separate from `/new-feature`, which implements only features in `Open`, so that the user can plan a sprint first. The backlog lists both folders by priority.
- **Ticket status:** Draft (file in `Draft`), Preparing (Claude is running) or Ready (file in `Open`). Only drafts can be edited, and an edit replaces only the description, keeping the rest of the file. A failed preparation leaves the ticket a draft and shows the reason. Running and failed preparations are only kept in memory.
- **Running Claude:** `server/claudeCli.ts` runs Claude Code in the background with the user's own login. It must stay limited to reading the project, editing `Features/Draft` and `Features/Open`, and the one command that moves the draft. It finds Claude on the PATH or in the VS Code extension; `PMT_CLAUDE_PATH` overrides that. Tests replace it, so they never run Claude.
- **Removing a project:** only takes it off the tool's list. Never delete files from the user's repository.
- **Coding assistants:** Claude Code only for now.
- **AI scope for the first version:** agents working on tasks. Built-in AI planning and tracking of agent sessions or cost are not in scope.

## Planned: approving the agent's task list

Agreed with the user, but not to be built until they ask. After an agent has worked out the tasks and expected behaviour of a draft, it calls this tool back with them, so the user can review and approve them here. Until then, `/prepare-feature` moves drafts to `Open` without approval, and the user reviews them there.

`NewTicket`, the ticket API and `renderFeatureFile` already support optional `tasks` and `expectedBehaviour` for this. Nothing in the UI sends them, so don't remove them as unused.

Other ideas that are not agreed yet are in `Docs/ideas.md`. Add new ones there.

## Open questions

Ask the user before settling these:

- How agents call this tool: HTTP API, MCP server or both. The planned approval step above depends on this.

## Working notes

- The main development machine runs Windows, so npm scripts and tooling must work there without a POSIX shell.
- The user and agents may update the same task at the same time. Consider conflicting writes when designing task storage.
