const { Plugin, editorLivePreviewField } = require("obsidian");
const { syntaxTree } = require("@codemirror/language");
const { RangeSetBuilder } = require("@codemirror/state");
const { Decoration, ViewPlugin } = require("@codemirror/view");

const gap = Decoration.mark({ class: "task-label-gap" });

/**
 * Puts data-task="<character>" on every visible task line, the attribute
 * Obsidian itself sets in Live Preview, and task-label-gap on the space after
 * the brackets, which is otherwise part of the text.
 * @param {import("@codemirror/view").EditorView} view
 * @returns {import("@codemirror/view").DecorationSet}
 */
function labelTasks(view) {
  const { state } = view;
  if (state.field(editorLivePreviewField, false)) return Decoration.none;

  // Mutable because CodeMirror builds range sets incrementally. A long line can
  // span two visible ranges, and a line may only be added once.
  const builder = new RangeSetBuilder();
  let lastLine = -1;
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (!node.name.includes("formatting-task")) return;
        const line = state.doc.lineAt(node.from);
        if (line.from <= lastLine) return;
        lastLine = line.from;
        const status = state.sliceDoc(node.from, node.to).match(/\[(.)\]/u)?.[1];
        if (status === undefined) return;
        builder.add(
          line.from,
          line.from,
          Decoration.line({ attributes: { "data-task": status } }),
        );
        if (node.to < line.to) builder.add(node.to, node.to + 1, gap);
      },
    });
  }
  return builder.finish();
}

const taskLabels = ViewPlugin.fromClass(
  class {
    /** @param {import("@codemirror/view").EditorView} view */
    constructor(view) {
      this.decorations = labelTasks(view);
    }

    /**
     * Reassigns the decorations, which is how CodeMirror view plugins report
     * changes.
     * @param {import("@codemirror/view").ViewUpdate} update
     * @returns {void}
     */
    update(update) {
      const { startState, state } = update;
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(startState) !== syntaxTree(state) ||
        startState.field(editorLivePreviewField, false) !==
          state.field(editorLivePreviewField, false)
      ) {
        this.decorations = labelTasks(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const OPEN = " ";
const DONE = "x";
const DEFERRED = ">";
const CANCELLED = "-";
const CYCLE = [OPEN, DONE, DEFERRED, CANCELLED];

// Also matches tasks inside quotes and callouts.
const TASK = /^([\s>]*(?:[-*+]|\d+[.)])\s+\[)(.)\](?=\s|$)/u;

/**
 * The numbers of the lines touched by any cursor or selection. A selection that
 * ends at the start of a line does not touch that line.
 * @param {import("obsidian").Editor} editor
 * @returns {number[]}
 */
function selectedLines(editor) {
  const lines = editor.listSelections().flatMap(({ anchor, head }) => {
    const [from, to] =
      anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch)
        ? [anchor, head]
        : [head, anchor];
    const last = to.line > from.line && to.ch === 0 ? to.line - 1 : to.line;
    return Array.from({ length: last - from.line + 1 }, (_, i) => from.line + i);
  });
  return [...new Set(lines)];
}

/**
 * Gives every selected task the status that `next` picks from their current
 * ones.
 * @param {import("obsidian").Editor} editor
 * @param {(statuses: string[]) => string} next
 * @returns {void}
 */
function setStatus(editor, next) {
  const tasks = selectedLines(editor).flatMap((line) => {
    const match = editor.getLine(line).match(TASK);
    return match ? [{ line, ch: match[1].length, status: match[2] }] : [];
  });
  if (tasks.length === 0) return;
  // Obsidian also reads [X] as done.
  const text = next(tasks.map((task) => (task.status === "X" ? DONE : task.status)));
  editor.transaction({
    changes: tasks.map(({ line, ch, status }) => ({
      from: { line, ch },
      to: { line, ch: ch + status.length },
      text,
    })),
  });
}

/**
 * The status after that of the first task. An unknown status counts as open.
 * @param {string[]} statuses
 * @returns {string}
 */
function cycled(statuses) {
  return CYCLE[(Math.max(CYCLE.indexOf(statuses[0]), 0) + 1) % CYCLE.length];
}

/**
 * @param {string} status
 * @returns {(statuses: string[]) => string}
 */
function toggled(status) {
  return (statuses) => (statuses.every((current) => current === status) ? OPEN : status);
}

const COMMANDS = [
  { id: "cycle-status", name: "Cycle status", next: cycled },
  { id: "toggle-done", name: "Toggle done", next: toggled(DONE) },
  { id: "toggle-deferred", name: "Toggle deferred", next: toggled(DEFERRED) },
  { id: "toggle-cancelled", name: "Toggle cancelled", next: toggled(CANCELLED) },
];

module.exports = class TaskLabelsPlugin extends Plugin {
  /** @returns {void} */
  onload() {
    this.registerEditorExtension(taskLabels);
    for (const { id, name, next } of COMMANDS) {
      this.addCommand({ id, name, editorCallback: (editor) => setStatus(editor, next) });
    }
  }
};
