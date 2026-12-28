# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A local web app for managing the user's personal projects, geared for AI-assisted work. The central idea is that AI coding agents such as Claude Code work on tasks alongside the user: they can read, claim and update them.

**Status:** Window 1 (list, view, create and remove projects) is built. Windows 2 to 4 (backlog, Kanban, issue details) are not started. The mockups are in `Docs/`; build only the window the user asks for.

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
    Open/
    In_Progress/
    Done/
  Instruction.md    copy of server/templates/Instruction.md
  Project.md        baseline branch and optional description
.claude/
  agents/reviewer.md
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
- **Existing files:** never overwrite a file in the user's repository. Creation stops with an error, changing nothing, if `ProjectManagement`, the reviewer agent or either skill already exists. If a later step fails, `Scaffold` removes only what it created.
- **Removing a project:** only takes it off the tool's list. Never delete files from the user's repository.
- **Coding assistants:** Claude Code only for now.
- **AI scope for the first version:** agents working on tasks. Built-in AI planning and tracking of agent sessions or cost are not in scope.

## Open questions

Ask the user before settling these:

- How agents connect: HTTP API, MCP server or both
- How features and issues are stored under `Features/`

## Working notes

- The main development machine runs Windows, so npm scripts and tooling must work there without a POSIX shell.
- The user and agents may update the same task at the same time. Consider conflicting writes when designing task storage.
