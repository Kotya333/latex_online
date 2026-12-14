"use client";

import React from "react";
import { EditorView } from "@codemirror/view";

interface EditorToolbarProps {
  editorView: EditorView | null;
}

export default function EditorToolbar({ editorView }: EditorToolbarProps) {
  const insertSnippet = (snippet: string, cursorOffset: number) => {
    if (!editorView) return;

    const state = editorView.state;
    const selection = state.selection.main;
    const from = selection.from;
    const to = selection.to;

    editorView.dispatch({
      changes: { from, to, insert: snippet },
      selection: { anchor: from + cursorOffset },
      scrollIntoView: true,
    });
    editorView.focus();
  };

  const SNIPPETS = [
    { label: "\\section", snippet: "\\section{Title}\n", offset: 9 },
    { label: "\\subsection", snippet: "\\subsection{Title}\n", offset: 12 },
    { label: "$...$", snippet: "$x$", offset: 2 },
    { label: "$$...$$", snippet: "\\[\n  f(x) = y\n\\]\n", offset: 12 },
    { label: "\\begin{eq}", snippet: "\\begin{equation}\n  E = mc^2\n\\end{equation}\n", offset: 21 },
    { label: "\\frac{a}{b}", snippet: "\\frac{a}{b}", offset: 6 },
    { label: "\\int", snippet: "\\int_{0}^{\\infty} f(x) \\, dx", offset: 19 },
    { label: "\\sum", snippet: "\\sum_{i=1}^{n} x_i", offset: 15 },
    { label: "\\textbf", snippet: "\\textbf{text}", offset: 8 },
    { label: "\\textit", snippet: "\\textit{text}", offset: 8 },
    { label: "itemize", snippet: "\\begin{itemize}\n  \\item First item\n\\end{itemize}\n", offset: 26 },
  ];

  return (
    <div className="flex h-8 items-center space-x-1 border-b border-neutral-800 bg-[#121212] px-2 overflow-x-auto select-none">
      <span className="text-[10px] uppercase font-mono tracking-wider text-neutral-500 mr-1.5 hidden sm:inline">
        Snippets:
      </span>
      {SNIPPETS.map((snip, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => insertSnippet(snip.snippet, snip.offset)}
          className="rounded bg-neutral-900 px-2 py-0.5 text-[10px] font-mono text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-800 transition-colors whitespace-nowrap"
        >
          {snip.label}
        </button>
      ))}
    </div>
  );
}
