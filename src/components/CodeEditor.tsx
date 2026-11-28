"use client";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { Decoration, EditorView, keymap, type DecorationSet } from "@codemirror/view";
import { Prec, StateEffect, StateField } from "@codemirror/state";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";

// A line highlight driven from outside: the line that is running, or the line
// an error happened on.
const setMark = StateEffect.define<{ line: number | null; kind: "run" | "error" }>();
const markField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (!e.is(setMark)) continue;
      const { line, kind } = e.value;
      if (line == null || line < 1 || line > tr.state.doc.lines) return Decoration.none;
      const from = tr.state.doc.line(line).from;
      return Decoration.set([Decoration.line({ class: kind === "run" ? "cm-run-line" : "cm-error-line" }).range(from)]);
    }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

export const SYMBOLS = ["(", ")", '"', "+", "-", "*", "/", "=", ";", ","];

export interface CodeEditorHandle {
  insert: (text: string) => void;
}

export const CodeEditor = forwardRef<
  CodeEditorHandle,
  {
    value: string;
    onChange?: (v: string) => void;
    readOnly?: boolean;
    runLine?: number | null;
    errorLine?: number | null;
    onRunShortcut?: () => void;
  }
>(function CodeEditor({ value, onChange, readOnly = false, runLine = null, errorLine = null, onRunShortcut }, handle) {
  const ref = useRef<ReactCodeMirrorRef>(null);
  const runRef = useRef(onRunShortcut);
  runRef.current = onRunShortcut;

  useImperativeHandle(handle, () => ({
    insert(text: string) {
      const view = ref.current?.view;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
      view.focus();
    },
  }));

  const extensions = useMemo(
    () => [
      javascript(),
      markField,
      EditorView.lineWrapping,
      // Ctrl/Cmd+Enter runs the code. Highest precedence, so it wins over
      // basicSetup's own Mod-Enter (which would insert a blank line).
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              runRef.current?.();
              return true;
            },
          },
        ]),
      ),
    ],
    [],
  );

  useEffect(() => {
    const view = ref.current?.view;
    if (!view) return;
    const line = runLine ?? errorLine;
    view.dispatch({ effects: setMark.of({ line, kind: runLine != null ? "run" : "error" }) });
  }, [runLine, errorLine, value]);

  return (
    <div className="overflow-hidden rounded-xl border-2 border-ink bg-white" data-testid="code-editor">
      <CodeMirror
        ref={ref}
        value={value}
        onChange={(v) => onChange?.(v)}
        readOnly={readOnly}
        editable={!readOnly}
        extensions={extensions}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: !readOnly, autocompletion: false, closeBrackets: false }}
        minHeight="64px"
        maxHeight="160px"
        aria-label="Code"
      />
    </div>
  );
});
