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

module.exports = class TaskLabelsPlugin extends Plugin {
  /** @returns {void} */
  onload() {
    this.registerEditorExtension(taskLabels);
  }
};
