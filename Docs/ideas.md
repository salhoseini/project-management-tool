# Ideas for later

Ideas worth keeping that are not agreed work yet. Discuss one with the user before building it, and remove it from this list once it is built or dropped.

## Dependencies between features

While preparing a feature, the agent could note which other features it needs first. That would help order a sprint, and `/new-feature` could warn when a dependency isn't done.

## Size estimate

The agent could estimate each prepared feature as small, medium or large, and this tool could show it on the ticket. That would help decide how much fits in a sprint.

## Approval before To Do

The host project's agent sends the tasks and expected behaviour it worked out to this tool, and the feature only moves to `Open` ("To Do") once the user approves them. The user already plans to build this; see "Planned" in `CLAUDE.md`.

## Backing up plans

Drafts and prepared features are not committed until their implementation starts, so a whole sprint plan can exist only on one machine and be lost. Decide whether to commit plans earlier, and to which branch, given that agents must never merge into the baseline.
