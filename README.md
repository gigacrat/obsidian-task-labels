# Task Labels

An Obsidian plugin that lets themes and CSS snippets style tasks by status in
source mode, and adds commands to change that status.

## Labels

In Live Preview and reading view, Obsidian labels each task with the character
in its brackets, so CSS can tell `- [x]` from `- [-]` or `- [>]`. Source mode
has no such label. This plugin adds the same one there: `data-task="-"` on the
line. The space after the brackets gets the class `task-label-gap`, so that a
strikethrough can skip it. Labels only change the display, never the note.

It has no styles of its own. For example:

```css
.cm-line[data-task="-"] {
  color: var(--text-faint);
}
```

Themes written for Live Preview may already style these lines, and will then do
so in source mode too.

## Commands

| Command          | Does                                                              |
| ---------------- | ----------------------------------------------------------------- |
| Cycle status     | Open `[ ]` → done `[x]` → deferred `[>]` → cancelled `[-]` → open |
| Toggle done      | Sets `[x]`, or `[ ]` if already done                              |
| Toggle deferred  | Sets `[>]`, or `[ ]` if already deferred                          |
| Toggle cancelled | Sets `[-]`, or `[ ]` if already cancelled                         |

They have no hotkeys until you set them under Settings → Hotkeys.

With several lines selected, all their tasks get the same status: cycling goes
by the first task, and a toggle reopens tasks only if all of them already have
its status. Anything that isn't a task, including plain list items, is left
alone.

## Install

Copy `main.js` and `manifest.json` into `.obsidian/plugins/task-labels/` in your
vault, restart Obsidian, and enable Task Labels under Settings → Community
plugins.

Tasks inside quotes are only labeled where Obsidian itself treats them as tasks.
