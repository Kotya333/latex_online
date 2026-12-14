"use client";

import React from "react";
import { X, LayoutTemplate, Check, FileText } from "lucide-react";
import { TEMPLATES, LatexTemplate } from "@/lib/templates";

interface TemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (template: LatexTemplate) => void;
}

export default function TemplatesModal({
  isOpen,
  onClose,
  onSelectTemplate,
}: TemplatesModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-xl border border-neutral-800 bg-[#141414] p-5 shadow-2xl text-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
          <div className="flex items-center space-x-2">
            <LayoutTemplate className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">LaTeX Templates</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Templates Grid */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs max-h-[60vh] overflow-y-auto pr-1">
          {TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-lg border border-neutral-800 bg-neutral-900/50 p-3.5 hover:border-neutral-700 transition-colors"
            >
              <div>
                <div className="flex items-center space-x-1.5 font-semibold text-white">
                  <FileText className="h-3.5 w-3.5 text-neutral-400" />
                  <span>{tpl.name}</span>
                </div>
                <p className="mt-1 text-[11px] text-neutral-400 leading-normal">
                  {tpl.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      confirm(
                        "Replacing template will overwrite current document text. Proceed?"
                      )
                    ) {
                      onSelectTemplate(tpl);
                      onClose();
                    }
                  }}
                  className="rounded bg-neutral-800 px-3 py-1 text-[11px] font-medium text-neutral-200 hover:bg-neutral-700 hover:text-white transition-colors"
                >
                  Load Template
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-4 flex items-center justify-end border-t border-neutral-800/80 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-neutral-800 px-4 py-1.5 font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
