# Features

This file is the single source of truth for how a feature is prepared, picked, implemented, reviewed and branched.

## Terms
- **Feature:** one md file, named `feature_<title>_<priority>`. It starts as a draft in `ProjectManagement/Features/Draft`, with only a description, and moves to `ProjectManagement/Features/Open` once it has been prepared (see "Preparing a draft"). A prepared feature holds one or many tasks. Every task must be completed for the feature to be done.
- **Priority:** the number after the last `_` in the file name. 0 is the highest priority, N the lowest. On a tie, ask the user which one to pick.
- **Task:** one item in the feature file. Tasks can be of any nature: system development, bug fixes, editor tools, asset creation, data tweaking, etc.
- **Expectations:** the desired outcomes of the feature, written in `Expectations.md` next to the feature file, with one section per task. It is what the `reviewer` checks the work against.
- **Baseline:** the branch named in `ProjectManagement/Project.md`.
- **Documentation:** the pages in `Docs/architecture/` that explain to the user how the project's systems are designed, and the report in each feature file. `ProjectManagement/Documentation.md` says what goes in them.
- **Approved:** the feature file has `approved: true` in the block at its top. The user's project management tool adds it when they put the feature on their Kanban board. Never add or remove it yourself.
- **Done:** in `ProjectManagement/Features/Done` on the feature branch, the feature has passed the gate and waits for the user to test it. Once it is there on the baseline too, it is merged and finished.

## Picking a feature
- A feature can be started only if its file is in `ProjectManagement/Features/Open`. If that folder is empty or missing, there is nothing to work on; if there are drafts, tell the user they can prepare them with `/prepare-feature`.
- The user starts a feature with `/new-feature <feature file name>`. Without an argument, pick the highest-priority approved file in `Open`; if none is approved, tell the user and stop. Naming a feature counts as approval. If the named file is not in `Open`, tell the user and stop. If it is still in `Draft`, say that it must be prepared first with `/prepare-feature <feature file name>`; don't prepare it yourself.

## Preparing a draft
The user starts this with `/prepare-feature`, often for several features and long before any of them is implemented. It only plans: change nothing except the feature files, and don't create branches, commit or start implementing.

1. **Analyze.** Read the description in the feature file, then `Docs/architecture/README.md` and the pages of the systems it affects, if they exist, and the parts of the project it affects. Where a page and the code differ, the code is right. Plan against the baseline: if another branch is checked out, don't switch, but read the baseline's version of the files (`git show <baseline>:<path>`). If the description is too vague to turn into concrete tasks, leave the file in `Draft`, continue with the other features, and ask the user what is missing at the end.
2. **Tasks.** Add a `## Tasks` section to the feature file, with one `- ` item per task, in the order they should be implemented. A simple feature can have a single task; split a complex one into tasks that can each be implemented and reviewed on their own. Cover everything in the description and add nothing beyond it. Don't add tasks for documentation; it is part of every task.
3. **Expected behaviour.** Add a `## Expected Behaviour` section after the tasks, describing what the user should be able to see or do when the feature is done.
4. **Keep the user's text.** Don't change the description or the file name. If the file already has tasks or expected behaviour, keep them and add only what is missing.
5. **Open.** Move the file from `Draft` to `ProjectManagement/Features/Open` (create the folder if it is missing). If a file with that name is already there, leave the draft where it is and tell the user. Don't commit; the loop does that when the feature is started.
6. **Report.** Once every requested feature is handled, list the tasks of each one in chat, so the user can review and edit them in `Open` before starting a feature.

## Unattended runs
A skill started with `--unattended` was started by the user's project management tool. Nobody is watching, so:
- **Questions:** wherever this file or a skill says to ask, tell or wait for the user, stop instead. Leave the work, the files and the current branch as they are, and end with one short message that says what you need. The user's answer continues the same session; carry on from where you stopped.
- **"Should fix" items:** don't stop for them and don't fix them. Collect them for the feature file (step 8 of the loop).
- **Preparing:** prepare only the feature you were given. If its description is too vague, leave it in `Draft` and end with what the user should add to it. Move it with exactly `mv "ProjectManagement/Features/Draft/<feature file name>.md" "ProjectManagement/Features/Open/<feature file name>.md"`; the `Open` folder exists.

### What is allowed
Everything that isn't allowed is refused without asking.
- **The rules** are in `ProjectManagement/claude-permissions.json`: `prepare` for `/prepare-feature`, `implement` for `/new-feature` and `/rework-feature`. The tool replaces `{feature}` with the feature file name. Reading files in the project is always allowed.
- **Build and test commands:** `implement` also allows the commands under "Build and test" in `AGENTS.md`: Build, Test and Other. A command that ends in `*` may be followed by anything.
- Both files are read from the baseline, so changing them on a feature branch has no effect. (Preparing also works before the rules are committed there for the first time.) Don't try to change what you are allowed to do.
- **Write commands plainly:** one per call, from the project root, as written in this file, without `cd`, command substitution or redirects. Pass commit messages with `-m`. Move and delete files with `git mv` and `git rm`, and create files with the Write tool.
- **Applications:** close and open the ones that have the project open with the `project-apps` skill.
- **If a command you need is refused,** don't look for a way around it. Stop and name the exact command, so the user can add it to Other in `AGENTS.md` and commit that to the baseline.

### How the tool starts you
The tool adds no instructions of its own. It runs Claude Code in the project root with a prompt and these options:
- **Prompt:** `/prepare-feature <name> --unattended`, `/new-feature <name> --unattended`, or `/rework-feature <name> --unattended` followed by the user's feedback. To continue a run: "The user answers:" followed by the answer, or "Continue where you left off."
- **Options:** `--permission-mode dontAsk --settings <the rules above> --setting-sources project --strict-mcp-config --output-format json`, `--tools` with Read, Grep, Glob, Edit, Write and Bash, plus Agent and Skill when implementing, and `--session-id` or `--resume` when implementing.
- This uses the project's own Claude setup, but not the user's personal settings or any MCP servers.
- A single command may take up to 2 hours, preparing up to 20 minutes and implementing up to 12 hours.

## Switching branches
- Close any application that is causing tasks like (`git checkout`, `git switch`, and the checkouts inside the loop) to not be completed. Examples could be `.uasset`/`.umap` unreal engine project files that are open, so a switch can fail halfway and leave a mixed working tree.
- While working on a feature, open and close the applications and tools mentioned above yourself, with the `project-apps` skill, whenever the work needs it (builds, branch switches, asset work); don't ask the user. Close it with a normal window close, never a forced kill. If you closed one that the user had open, open it again once the feature is finished. If it doesn't close (e.g. an unsaved-changes prompt), stop and tell the user instead of forcing it.

## The loop
1. **Base check.** The only uncommitted changes (`git status --porcelain -uall`) are files under `ProjectManagement/Features/Draft/` and `ProjectManagement/Features/Open/`, and no earlier feature is still waiting for the user's merge: `git branch --no-merged <baseline> --list "feature/*/main"` returns nothing. Otherwise stop and ask.
   **Plan check.** The feature may have been prepared long ago. Check out the baseline and compare the feature's tasks and expected behaviour with the current code: what they rely on still exists, no task is already done, and nothing merged since conflicts with them. If the plan no longer fits, or the file has no tasks, stop before creating a branch and tell the user what is wrong and what you would change. Update the feature file only once the user agrees.
2. **Feature branch.** Create `feature/<feature file name>/main` from the baseline. The uncommitted files in `Draft/` and `Open/` carry over. Right away, without asking, commit only this feature's file (still in `Open/`), plus its removal from `Draft/` if git tracked it there, to the feature branch and push it: `git push -u origin feature/<feature file name>/main`. The other files in `Draft/` and `Open/` stay uncommitted.
3. **Feature folder.** Create `ProjectManagement/Features/In_Progress/<feature file name>/` and move the feature file into it.
4. **Expectations.** Add `Expectations.md` next to the feature file and fill it from the task list and, if the feature file has one, its Expected Behaviour section: one section per task, each a list of concrete, checkable outcomes. No approval needed. If the tasks don't give enough information for a concrete list, stop and tell the user what is missing.
5. **Commit.** Without asking, commit the move and `Expectations.md` to `feature/<feature file name>/main`. Then move on to the tasks.
6. **Per task**, in the order of the feature file:
   1. Create `feature/<feature file name>/Tasks/<short-task-name>` (kebab-case) from `feature/<feature file name>/main`.
   2. Implement the task. In the same task, if it changes the design of a system, bring that system's page and the overview in `Docs/architecture/` up to date, as described in `ProjectManagement/Documentation.md`. A change inside one part of a system needs no documentation.
   3. Review: stage the task's work with `git add -A -- . ":!ProjectManagement/Features/Draft" ":!ProjectManagement/Features/Open"` (staging, not committing; other features' files stay out), then launch the `reviewer` subagent with the feature file path, the task's section of `Expectations.md`, and the diff command `git diff --cached feature/<feature file name>/main`. Fix every "must fix", then launch a new `reviewer` the same way. Repeat until it reports no "must fix". Then list the "should fix" items for the user to choose from, and keep the ones they don't choose for step 8.
   4. Without asking, commit the task on its branch, then merge it into the feature branch: `git checkout feature/<feature file name>/main` and `git merge --no-ff feature/<feature file name>/Tasks/<short-task-name>`. Then push the feature branch: `git push origin feature/<feature file name>/main`.
   5. Delete the local task branch: `git branch -d feature/<feature file name>/Tasks/<short-task-name>`. Task branches stay local; they are never pushed. The `--no-ff` merge keeps the task's commits in the feature branch history. Use `-d`, never `-D`: if git refuses because the branch isn't fully merged, stop and tell the user.
7. **Gate.** When all tasks are merged, run `/gate` on the feature branch. Its review is the feature-level review.
8. **Done.** When the gate is green:
   1. Add these sections to the end of the feature file, or update them if they exist. `## Report`: what the feature changed, as described in `ProjectManagement/Documentation.md`. `## How to Test`: the steps the user should follow to try the feature, and what they should see. `## Should Fix`: one `- ` item for each "should fix" item from the task and gate reviews that is still open, with its file and line; leave the section out if there are none.
   2. Move the feature folder (feature file and `Expectations.md`) from `In_Progress` to `ProjectManagement/Features/Done`.
   3. Without asking, commit both to `feature/<feature file name>/main` and push the feature branch: `git push origin feature/<feature file name>/main`. Everything the feature produced must now be on the remote.
   4. Give the user a clear, detailed summary in chat of what was done.

Leave the feature branch checked out, so the user can test it. The user merges it into the baseline, from their project management tool or by hand. Never merge into the baseline yourself.

If the repository has no remote named `origin`, skip every push in this file.

## Reworking a feature
The user starts this with `/rework-feature` when a feature in `Done` that is not merged yet didn't pass their testing.

1. **Check.** `feature/<feature file name>/main` exists, is not merged into the baseline, and has the feature in `ProjectManagement/Features/Done`. The only uncommitted changes are files under `Draft/` and `Open/`. Otherwise stop and ask. If the feedback is too vague to act on, also stop and ask, before changing anything.
2. **Reopen.** Check out the feature branch and move the feature folder from `Done` back to `In_Progress`.
3. **Plan.** Add the feedback to the end of the `## Tasks` section of the feature file as one or more new `- ` tasks, and add a section for each of them to `Expectations.md`. Keep the existing tasks and expectations, unless the feedback contradicts them; then update them.
4. **Commit.** Without asking, commit this to the feature branch and push it.
5. **Implement.** Continue with steps 6 to 8 of the loop, for the new tasks only. The gate covers the whole feature again. Remove "should fix" items that are now solved.

## The gate: when a feature is ready for the user's merge
1. **Build:** If build pipeline is setup, build must pass with no errors.
2. **Tests:** all automation tests pass, **including every earlier feature's tests** (regression).
3. **Review:** the `reviewer` subagent (fresh context) approves the whole feature against `Expectations.md`, and finds the documentation up to date.

<!-- workflow version: 2 -->
