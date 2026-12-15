"use client";

import React, { useState } from "react";
import { CompileResult, CompilerEngine } from "@/lib/types";
import {
  FileText,
  AlertTriangle,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Code2,
} from "lucide-react";

interface PdfViewerProps {
  compileResult: CompileResult | null;
  isCompiling: boolean;
  onCompile: () => void;
  onJumpToLine?: (line: number) => void;
  compiler: CompilerEngine;
  onCompilerChange: (compiler: CompilerEngine) => void;
}

const ENGINE_OPTIONS: { value: CompilerEngine; label: string; hint: string }[] = [
  { value: "xelatex", label: "XeLaTeX", hint: "Best for Unicode, Cyrillic and system fonts" },
  { value: "pdflatex", label: "pdfLaTeX", hint: "Classic engine (fastest, ASCII-oriented)" },
  { value: "lualatex", label: "LuaLaTeX", hint: "Unicode + Lua scripting support" },
];

export default function PdfViewer({
  compileResult,
  isCompiling,
  onCompile,
  onJumpToLine,
  compiler,
  onCompilerChange,
}: PdfViewerProps) {
  const [activeTab, setActiveTab] = useState<"preview" | "log">("preview");
  const [zoom, setZoom] = useState<number>(100);

  const hasErrors = compileResult && !compileResult.success;
  const issues = compileResult?.issues || [];

  // Automatically switch tabs when a new compile result arrives
  // (React-endorsed "adjust state when a prop changes" pattern)
  const [lastResult, setLastResult] = useState(compileResult);
  if (compileResult !== lastResult) {
    setLastResult(compileResult);
    if (hasErrors) {
      setActiveTab("log");
    } else if (compileResult?.pdfUrl) {
      setActiveTab("preview");
    }
  }

  const handleZoomIn = () => setZoom((z) => Math.min(z + 15, 200));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 15, 50));
  const handleResetZoom = () => setZoom(100);

  return (
    <div className="flex h-full w-full flex-col bg-[#111111] text-neutral-200">
      {/* Top Toolbar */}
      <div className="flex h-10 items-center justify-between border-b border-neutral-800 bg-[#141414] px-3">
        {/* Tabs */}
        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`flex items-center space-x-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "preview"
                ? "bg-neutral-800 text-white shadow-sm"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>PDF Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("log")}
            className={`flex items-center space-x-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "log"
                ? "bg-neutral-800 text-white shadow-sm"
                : "text-neutral-400 hover:text-neutral-200"
            } ${hasErrors ? "text-red-400" : ""}`}
          >
            {hasErrors ? (
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
            ) : (
              <Code2 className="h-3.5 w-3.5" />
            )}
            <span>Compile Log</span>
            {issues.length > 0 && (
              <span className="ml-1 rounded-full bg-red-950 px-1.5 py-0.2 text-[10px] font-semibold text-red-400 border border-red-800/60">
                {issues.length}
              </span>
            )}
          </button>
        </div>

        {/* Action controls */}
        <div className="flex items-center space-x-2 text-xs">
          {activeTab === "preview" && compileResult?.pdfUrl && (
            <>
              <div className="flex items-center space-x-1 border-r border-neutral-800 pr-2">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out"
                  className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-center text-[11px] font-mono text-neutral-400">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In"
                  className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset Zoom"
                  className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <a
                href={compileResult.pdfUrl}
                download="document.pdf"
                title="Download PDF"
                className="flex items-center space-x-1 rounded bg-neutral-800 px-2 py-1 text-[11px] font-medium text-neutral-200 hover:bg-neutral-700 transition-colors"
              >
                <Download className="h-3 w-3" />
                <span>PDF</span>
              </a>

              <a
                href={compileResult.pdfUrl}
                target="_blank"
                rel="noreferrer"
                title="Open PDF in new tab"
                className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </>
          )}

          <label
            className="flex items-center space-x-1"
            title={ENGINE_OPTIONS.find((e) => e.value === compiler)?.hint || "LaTeX engine"}
          >
            <select
              value={compiler}
              onChange={(e) => onCompilerChange(e.target.value as CompilerEngine)}
              disabled={isCompiling}
              aria-label="LaTeX engine"
              className="h-6 cursor-pointer rounded border border-neutral-800 bg-[#0a0a0a] px-1.5 text-[11px] font-mono text-neutral-300 outline-none hover:border-neutral-700 disabled:opacity-50"
            >
              {ENGINE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onCompile}
            disabled={isCompiling}
            className="flex items-center space-x-1 rounded bg-neutral-800 px-2.5 py-1 text-[11px] font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3 w-3 ${isCompiling ? "animate-spin" : ""}`} />
            <span>Recompile</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative flex-1 overflow-auto bg-[#0a0a0a]">
        {activeTab === "preview" ? (
          compileResult?.pdfUrl ? (
            <div className="flex min-h-full items-start justify-center p-4">
              <div
                style={{
                  width: `${zoom}%`,
                  maxWidth: "1200px",
                  transition: "width 0.15s ease-out",
                }}
                className="h-[820px] rounded border border-neutral-800 bg-[#161616] shadow-2xl overflow-hidden"
              >
                                <object
                  key={compileResult.pdfUrl}
                  data={`${compileResult.pdfUrl}#toolbar=0&navpanes=0`}
                  type="application/pdf"
                  className="h-full w-full border-0 bg-white"
                >
                  <embed
                    src={`${compileResult.pdfUrl}#toolbar=0&navpanes=0`}
                    type="application/pdf"
                    className="h-full w-full"
                  />
                </object>

              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center text-neutral-400">
              <div className="mb-4 rounded-full bg-neutral-900 p-4 border border-neutral-800">
                <FileText className="h-8 w-8 text-neutral-500" />
              </div>
              <h3 className="mb-1 text-sm font-semibold text-neutral-200">
                {isCompiling ? "Compiling LaTeX Document..." : "No PDF generated yet"}
              </h3>
              <p className="max-w-xs text-xs text-neutral-500">
                {isCompiling
                  ? "Typesetting mathematical formulas and building pages..."
                  : "Click the Compile button in the top bar or press Ctrl+Enter to build your PDF."}
              </p>
              {!isCompiling && (
                <button
                  type="button"
                  onClick={onCompile}
                  className="mt-4 flex items-center space-x-2 rounded-md bg-neutral-800 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-700 transition-colors border border-neutral-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Compile Now (Ctrl+Enter)</span>
                </button>
              )}
            </div>
          )
        ) : (
          /* Compile Log Tab */
          <div className="flex flex-col p-4 text-xs font-mono">
            {issues.length > 0 && (
              <div className="mb-4 space-y-2">
                <div className="flex items-center space-x-2 text-xs font-semibold text-red-400">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Detected Issues ({issues.length})</span>
                </div>
                <div className="divide-y divide-neutral-800 rounded-md border border-red-900/40 bg-red-950/20">
                  {issues.map((issue, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between p-2.5 hover:bg-red-950/30 transition-colors"
                    >
                      <div className="flex-1 pr-3">
                        {issue.line && (
                          <span className="mr-2 inline-block rounded bg-red-900/60 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                            Line {issue.line}
                          </span>
                        )}
                        <span className="text-neutral-200">{issue.message}</span>
                      </div>
                      {issue.line && onJumpToLine && (
                        <button
                          type="button"
                          onClick={() => onJumpToLine(issue.line!)}
                          className="flex items-center space-x-1 rounded bg-neutral-800 px-2 py-1 text-[11px] text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors"
                        >
                          <span>Jump</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-md border border-neutral-800 bg-[#0d0d0d] p-3 text-neutral-400 overflow-x-auto">
              <div className="mb-2 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                Full Compilation Output
              </div>
              <pre className="text-[11px] leading-relaxed whitespace-pre-wrap font-mono select-text">
                {compileResult?.log || "No compilation logs available. Press Compile to run."}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
