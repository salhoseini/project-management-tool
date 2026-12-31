---
name: prepare-feature
description: Plan one or more draft features in `ProjectManagement/Features/Draft` by writing their tasks and expected behaviour, without implementing anything.
---

# Prepare feature

Arguments: one or more feature file names (e.g. `feature_ledge_climb_1`), or `all` for every draft, and optionally `--unattended`. Without an argument, pick the highest-priority feature in `ProjectManagement/Features/Draft`.

Follow "Preparing a draft" in `ProjectManagement/Instruction.md` for each feature, highest priority first.

With `--unattended`, follow "Unattended runs" in the same file throughout.

This skill only plans. Change nothing except the feature files: no code, no branches, no commits. Don't start implementing afterwards; the user does that with `/new-feature` when they are ready.

<!-- workflow version: 1 -->
