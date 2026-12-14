"use client";

import React, { useEffect, useRef } from "react";
import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, indentOnInput, syntaxHighlighting, defaultHighlightStyle, StreamLanguage } from "@codemirror/language";
import { closeBrackets, autocompletion } from "@codemirror/autocomplete";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { oneDark } from "@codemirror/theme-one-dark";
import { yCollab } from "y-codemirror.next";

interface EditorProps {
  ytext: Y.Text;
  awareness: Awareness;
  onCompile?: () => void;
  onCursorChange?: (line: number, col: number) => void;
  onContentChange?: (text: string) => void;
  editorViewRef?: React.MutableRefObject<EditorView | null>;
}

export default function Editor({
  ytext,
  awareness,
  onCompile,
  onCursorChange,
  onContentChange,
  editorViewRef,
}: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  // Keep latest callbacks in refs so the editor is never re-instantiated
  const onCompileRef = useRef(onCompile);
  const onCursorChangeRef = useRef(onCursorChange);
  const onContentChangeRef = useRef(onContentChange);

  useEffect(() => {
    onCompileRef.current = onCompile;
    onCursorChangeRef.current = onCursorChange;
    onContentChangeRef.current = onContentChange;
  });

  useEffect(() => {
    if (!containerRef.current) return;

    // Define LaTeX language support via legacy stex stream parser
    const latexLanguage = StreamLanguage.define(stex);

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.selectionSet || update.docChanged) {
        const state = update.state;
        const mainSel = state.selection.main;
        const line = state.doc.lineAt(mainSel.head);
        const col = mainSel.head - line.from + 1;
        onCursorChangeRef.current?.(line.number, col);
      }
      if (update.docChanged) {
        onContentChangeRef.current?.(update.state.doc.toString());
      }
    });

    const compileKeymap = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          onCompileRef.current?.();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: ytext.toString(),
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        latexLanguage,
        oneDark,
        updateListener,
        compileKeymap,
        keymap.of([...defaultKeymap, ...searchKeymap, indentWithTab]),
        yCollab(ytext, awareness),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;
    if (editorViewRef) {
      editorViewRef.current = view;
    }

    return () => {
      view.destroy();
      viewRef.current = null;
      if (editorViewRef) {
        editorViewRef.current = null;
      }
    };
  }, [ytext, awareness, editorViewRef]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0c0c0c]">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
