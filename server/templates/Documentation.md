# Documentation

How to document this project. `ProjectManagement/Instruction.md` says when to do it; this file says what to write. The user may change this file to change what the documentation looks like.

## Who it is for
The user, who wants to understand how the project is designed without reading the code. So:
- Write in plain language and explain a technical term the first time a page needs it.
- Write only what you have checked in the code. If you don't know the reason for a design, leave it out; never guess one.

## Level of detail
Document the design of a system: its parts, what each is responsible for, and how they work together. Leave what happens inside a part to the code.

| Belongs on a page | Doesn't belong on a page |
|---|---|
| The player has an inventory, which holds items. What an item is comes from item data, and equipping one goes through the equipment component. | How the inventory finds a free slot |
| An enemy's abilities are run by a state machine, with these states, and the AI decides which ability to request. | How the length of a cooldown is calculated |
| Movement is made of separate moves that can be added and removed, and one of them runs at a time. | How a jump works, its formula, edge cases, and the value of each setting |

As a test: if someone could rewrite the inside of one class or function and a sentence would have to change, that sentence is too detailed.

## Two kinds
- **System pages** describe how the project works now. They are in `Docs/architecture/`, with one page per system and an overview. A feature that changes the design of a system updates its page.
- **Feature reports** describe what one feature changed. They are in the feature file.

## Systems
A system is several parts, such as classes, components, data objects and assets, that work together to do something the user would name as one thing: how the player's inventory is managed, or how enemy abilities work. A single class or a small helper is not a system. Mention it on the page of the system that uses it, if it matters there at all.

### When to update a page
- **Update it** when the design changes: a part is added, removed or gets another responsibility, parts are connected differently, data is kept somewhere else, or the states or the main flow change. Rewrite the text that is no longer true, instead of adding a note below it.
- **Leave it alone** when only the inside of a part changes: a fix, a formula, a rule of one part, a new or changed setting. Many features need no change to any page.
- **Create a page** when a feature builds a system, or changes the design of one that has no page yet. Then document the whole system as it is now, not only your change.
- If a system is removed, remove its page and its line in the overview.

If `Docs/architecture/` already has documents in another form, extend those instead of replacing them.

### The overview: `Docs/architecture/README.md`

```
# <Project name>

<What the project is, in a few sentences.>

## How it fits together

<A diagram of the systems and how they are connected, and a sentence or two about it. Leave out the diagram while there is only one system.>

## Systems

- [<System>](<system>.md): <what it does, in one line>

## Not documented yet

- <System>: <what it does, in one line, and its folder>
```

List under "Not documented yet" the systems you come across that have no page, by the definition above. Don't search the whole project for them. Leave the section out if there are none.

### A system page: `Docs/architecture/<system>.md`

Use a kebab-case file name. Leave out a section that has nothing useful to say.

```
# <System>

<What it does for the project, in a few sentences.>

## How it works

<The main idea and how the parts work together, with the diagrams that help. Describe the flow through the system, not the steps inside a part.>

## Parts

| Part | Responsible for |
|---|---|
| <Class, component, data object or asset, or a group of similar ones> | <its role, in one line> |

## Data

<Which data the system uses, where it is kept, and who reads and changes it. Say where settings are adjusted, without listing them.>

## Extending it

<How something new is added to the system, such as another item or ability, if it is made for that.>

## Design decisions

- <A choice that shapes the system, and why.>

## History

- `<feature file name>`: <how it changed the design, in one line>
```

A page should take about two minutes to read. If it gets longer, it is too detailed or covers more than one system.

- **Design decisions:** take the reasons from the feature file, or from the choices you made while implementing. Only choices about the system as a whole, not about the inside of a part.
- **History:** one line per feature that changed the design, newest last. When a feature is reworked, update its line.

## Diagrams
Add a diagram only if it is easier to understand than a sentence. Most pages need one or two.

| To show | Use |
|---|---|
| How parts are connected | `flowchart` |
| The main classes and data objects, and how they relate. Leave out members unless they explain the design. | `classDiagram` |
| States, and what switches between them | `stateDiagram-v2` |
| What happens in which order, between parts | `sequenceDiagram` |

- Write them in Mermaid, in a code block marked `mermaid`, with a sentence above that says what the diagram shows.
- Show only what exists in the code, with the names used there.
- Keep a diagram to about 10 boxes and 12 arrows. Leave out details, group similar parts, or split it.
- Check the syntax, because a mistake hides the whole diagram. In a flowchart, put labels in double quotes (`a["Move (ground)"]`) and don't use `end` as an id. Don't use semicolons in labels or messages.

## The feature report
The `## Report` section of the feature file. It describes the finished feature, so after a rework rewrite it to match, instead of adding to it.

```
## Report

<What the user has now that they didn't have before, in a few sentences.>

### What changed

- <One line per change that the user would notice or that changes the design. Not every file, test or setting.>

### Good to know

- <Choices you made that the feature file didn't settle, limits, and anything that behaves differently from before. Only what the user would run into.>

### Documentation

- [<System>](<link, relative to the feature file>): <what changed on the page, or "new">
```

- The feature file ends up in `ProjectManagement/Features/Done/<feature file name>/`, so links to the system pages start with `../../../../Docs/architecture/`.
- Add a diagram only if it explains the change itself. How the system works belongs on its page.
- Leave out "Good to know" if there is nothing to say. If no page changed, say so under "Documentation" in one line.

<!-- workflow version: 1 -->
