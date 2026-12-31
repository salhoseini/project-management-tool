---
name: project-apps
description: Close or open the applications that have this project open, such as Unity, Unreal, Visual Studio or Rider. Use it when an open editor blocks a build, a branch switch or other work, and to open the project again afterwards.
---

# Project apps

Run one of these from the project root, exactly as written:

- Close: `powershell -NoProfile -ExecutionPolicy Bypass -File .claude/skills/project-apps/apps.ps1 close`
- Open: `powershell -NoProfile -ExecutionPolicy Bypass -File .claude/skills/project-apps/apps.ps1 open`

`apps.ps1`, next to this file, finds the applications itself. It works on Windows only.

- **Close** only closes the applications listed at the top of the script that have this project open. It works like clicking the X and never forces anything, because there can be unsaved work. If it reports that an application is still running, stop and ask the user to save and close it.
- **Open** opens what was closed before. If nothing was, it opens a Unity or Unreal project in its own editor.
- If it reports an application that may or may not have this project open, continue. Ask the user to close it only if the work fails because of it.

Don't close or open applications in any other way.

<!-- workflow version: 1 -->
