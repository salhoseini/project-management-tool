# Features

This file is the single source of truth for how a feature is prepared, picked, implemented, reviewed and branched.

## Terms
- **Feature:** one md file, named `feature_<title>_<priority>`. It starts as a draft in `ProjectManagement/Features/Draft`, with only a description, and moves to `ProjectManagement/Features/Open` once it has been prepared (see "Preparing a draft"). A prepared feature holds one or many tasks. Every task must be completed for the feature to be done.
- **Priority:** the number after the last `_` in the file name. 0 is the highest priority, N the lowest. On a tie, ask the user which one to pick.
- **Task:** one item in the feature file. Tasks can be of any nature: system development, bug fixes, editor tools, asset creation, data tweaking, etc.
- **Expectations:** the desired outcomes of the feature, written in `Expectations.md` next to the feature file, with one section per task. It is what the `reviewer` checks the work against.
- **Baseline:** the branch named in `ProjectManagement/Project.md`.

## Picking a feature
- A feature can be started only if its file is in `ProjectManagement/Features/Open`. If that folder is empty or missing, there is nothing to work on; if there are drafts, tell the user they can prepare them with `/prepare-feature`.
- The user starts a feature with `/new-feature <feature file name>`. Without an argument, pick the highest-priority file in `Open`. If the named file is not in `Open`, tell the user and stop. If it is still in `Draft`, say that it must be prepared first with `/prepare-feature <feature file name>`; don't prepare it yourself.

## Preparing a draft
The user starts this with `/prepare-feature`, often for several features and long before any of them is implemented. It only plans: change nothing except the feature files, and don't create branches, commit or start implementing.

1. **Analyze.** Read the description in the feature file and the parts of the project it affects. Plan against the baseline: if another branch is checked out, don't switch, but read the baseline's version of the files (`git show <baseline>:<path>`). If the description is too vague to turn into concrete tasks, leave the file in `Draft`, continue with the other features, and ask the user what is missing at the end.
2. **Tasks.** Add a `## Tasks` section to the feature file, with one `- ` item per task, in the order they should be implemented. A simple feature can have a single task; split a complex one into tasks that can each be implemented and reviewed on their own. Cover everything in the description and add nothing beyond it.
3. **Expected behaviour.** Add a `## Expected Behaviour` section after the tasks, describing what the user should be able to see or do when the feature is done.
4. **Keep the user's text.** Don't change the description or the file name. If the file already has tasks or expected behaviour, keep them and add only what is missing.
5. **Open.** Move the file from `Draft` to `ProjectManagement/Features/Open` (create the folder if it is missing). If a file with that name is already there, leave the draft where it is and tell the user. Don't commit; the loop does that when the feature is started.
6. **Report.** Once every requested feature is handled, list the tasks of each one in chat, so the user can review and edit them in `Open` before starting a feature.

## Switching branches
- Close any application that is causing tasks like (`git checkout`, `git switch`, and the checkouts inside the loop) to not be completed. Examples could be `.uasset`/`.umap` unreal engine project files that are open, so a switch can fail halfway and leave a mixed working tree.
- While working on a feature, open and close the applications and tools mentioned above yourself whenever the work needs it (builds, branch switches, asset work); don't ask the user. Close it with a normal window close, never a forced kill. If it doesn't close (e.g. an unsaved-changes prompt), stop and tell the user instead of forcing it.

## The loop
1. **Base check.** The only uncommitted changes (`git status --porcelain -uall`) are files under `ProjectManagement/Features/Draft/` and `ProjectManagement/Features/Open/`, and no earlier feature is still waiting for the user's merge: `git branch --no-merged <baseline> --list "feature/*/main"` returns nothing. Otherwise stop and ask.
   **Plan check.** The feature may have been prepared long ago. Check out the baseline and compare the feature's tasks and expected behaviour with the current code: what they rely on still exists, no task is already done, and nothing merged since conflicts with them. If the plan no longer fits, or the file has no tasks, stop before creating a branch and tell the user what is wrong and what you would change. Update the feature file only once the user agrees.
2. **Feature branch.** Create `feature/<feature file name>/main` from the baseline. The uncommitted files in `Draft/` and `Open/` carry over. Right away, without asking, commit only this feature's file (still in `Open/`), plus its removal from `Draft/` if git tracked it there, to the feature branch and push it: `git push -u origin feature/<feature file name>/main`. The other files in `Draft/` and `Open/` stay uncommitted.
3. **Feature folder.** Create `ProjectManagement/Features/In_Progress/<feature file name>/` and move the feature file into it.
4. **Expectations.** Add `Expectations.md` next to the feature file and fill it from the task list and, if the feature file has one, its Expected Behaviour section: one section per task, each a list of concrete, checkable outcomes. No approval needed. If the tasks don't give enough information for a concrete list, stop and tell the user what is missing.
5. **Commit.** Without asking, commit the move and `Expectations.md` to `feature/<feature file name>/main`. Then move on to the tasks.
6. **Per task**, in the order of the feature file:
   1. Create `feature/<feature file name>/Tasks/<short-task-name>` (kebab-case) from `feature/<feature file name>/main`.
   2. Implement the task. If it adds, removes or renames a module or a public class, or changes how modules or classes connect, update `Docs/architecture/` in the same task: the module's page (create one for a new module) and the overview in `Docs/architecture/README.md`. The diagrams show only what exists in code.
   3. Review: stage the task's work with `git add -A -- . ":!ProjectManagement/Features/Draft" ":!ProjectManagement/Features/Open"` (staging, not committing; other features' files stay out), then launch the `reviewer` subagent with the feature file path, the task's section of `Expectations.md`, and the diff command `git diff --cached feature/<feature file name>/main`. Fix every "must fix", then launch a new `reviewer` the same way. Repeat until it reports no "must fix". Then list the "should fix" items for the user to choose from.
   4. Without asking, commit the task on its branch, then merge it into the feature branch: `git checkout feature/<feature file name>/main` and `git merge --no-ff feature/<feature file name>/Tasks/<short-task-name>`. Then push the feature branch: `git push origin feature/<feature file name>/main`.
   5. Delete the local task branch: `git branch -d feature/<feature file name>/Tasks/<short-task-name>`. Task branches stay local; they are never pushed. The `--no-ff` merge keeps the task's commits in the feature branch history. Use `-d`, never `-D`: if git refuses because the branch isn't fully merged, stop and tell the user.
7. **Gate.** When all tasks are merged, run `/gate` on the feature branch. Its review is the feature-level review.
8. **Done.** When the gate is green:
   1. Move the feature folder (feature file and `Expectations.md`) from `In_Progress` to `ProjectManagement/Features/Done`.
   2. Without asking, commit the move to `feature/<feature file name>/main` and push the feature branch: `git push origin feature/<feature file name>/main`. Everything the feature produced must now be on the remote.
   3. Give the user a clear, detailed summary in chat of what was done.

The user playtests the feature and merges the feature branch into the baseline. Never merge into the baseline yourself.

## The gate: when a feature is ready for the user's merge
1. **Build:** If build pipeline is setup, build must pass with no errors.
2. **Tests:** all automation tests pass, **including every earlier feature's tests** (regression).
3. **Review:** the `reviewer` subagent (fresh context) approves the whole feature against `Expectations.md`.
