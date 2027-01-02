---
name: gate
description: Run this project's quality gate on a finished feature branch — build, all automation tests (including earlier features), feature-level reviewer subagent.
---

# Gate

Run on `feature/<feature file name>/main` once every task branch is merged into it.

In a run that was started with `--unattended`, follow "Unattended runs" in `ProjectManagement/Instruction.md`: where this skill says to ask or tell me, stop with a message, and collect the "should fix" items instead of letting me choose. If the build or test command is `not set` or missing, stop and say so instead of working it out.

1. **Build.** Run the build command from "Build and test" in `AGENTS.md`.
   - If it is `not set` or missing, work it out from the project's own files (CI config, README, build scripts, project files). Run it, and once it works, record it in `AGENTS.md`. If you can't find one or there are several plausible choices, stop and ask me.
   - If it is `none`, skip this step and say so in the summary.
   - The build passes only if the command finishes successfully and its output or log shows no errors. Fix any errors caused by this feature and build again. If the cause is something else, such as a missing tool or license, stop and tell me.
   - Never report a build as passed if you didn't run it.
2. **Tests.** Run the test command from "Build and test" in `AGENTS.md`. It must run all automation tests, including those of every earlier feature.
   - If it is `not set`, missing or `none`, follow the same rules as for the build.
   - The tests pass only if the command finishes successfully, its output or log shows that tests ran, and none failed. Fix failures caused by this feature and run all tests again. Never delete, skip or weaken a test to make it pass. If the cause is something else, stop and tell me.
   - Never report tests as passed if you didn't run them.
3. **Review.** Launch the `reviewer` subagent with: the path of the feature file in `ProjectManagement/Features/In_Progress/<feature file name>/`, its `Expectations.md`, and `git diff <baseline>...HEAD` (baseline from `ProjectManagement/Project.md`). Address every "must fix", then launch a new `reviewer` the same way. Repeat until it reports no "must fix". Then list "should fix" items for me to choose from.
4. **Repeat after changes.** Commit every change made during the gate to the feature branch without asking, before launching a `reviewer`, because it only sees committed work. If the review led to any changes, including "should fix" items I chose, run the build and tests again, unless the changes are only in `Docs/architecture/`. If that leads to more changes, review again too. Continue only when the build, the tests and the review have all passed on the same final code.
5. **Green.** Continue with step 8 ("Done") of the loop in `ProjectManagement/Instruction.md`.

<!-- workflow version: 2 -->
