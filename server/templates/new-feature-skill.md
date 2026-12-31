---
name: new-feature
description: Start a new pipeline task for this project based on a prepared feature in the `ProjectManagement/Features/Open` folder.
---

# New feature

Arguments: the feature file name (e.g. `feature_ledge_climb_1`), and optionally `--unattended`. Without a name, pick the highest-priority approved feature in `ProjectManagement/Features/Open`.

Only prepared features can be started. If the feature is still in `ProjectManagement/Features/Draft`, stop and tell the user to run `/prepare-feature <feature file name>` first. Don't prepare it yourself.

With `--unattended`, follow "Unattended runs" in `ProjectManagement/Instruction.md` throughout, also in the `gate` skill.

Follow "The loop" in `ProjectManagement/Instruction.md`, from step 1 to step 8. Step 1 includes checking that the plan still fits the current code. It defines the priority rule, the branch names, when to wait for approval and when to ask before committing.

<!-- workflow version: 1 -->
