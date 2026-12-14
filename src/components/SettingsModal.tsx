"use client";

import React, { useState } from "react";
import { AuthUser } from "@/lib/types";
import { CURSOR_COLORS } from "@/lib/colors";
import { X, Settings, User, Archive, Check, Shield } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: AuthUser;
  onUpdateUser: (color: string) => void | Promise<void>;
  roomId: string;
}

export default function SettingsModal({
  isOpen,
  onClose,
  user,
  onUpdateUser,
  roomId,
}: SettingsModalProps) {
  const [selectedColor, setSelectedColor] = useState(user.color);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (selectedColor !== user.color) {
        await onUpdateUser(selectedColor);
      }
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 600);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadZip = () => {
    const a = document.createElement("a");
    a.href = `/api/export-zip?room=${encodeURIComponent(roomId)}`;
    a.download = "texspace-project.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-neutral-800 bg-[#141414] p-5 text-neutral-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
          <div className="flex items-center space-x-2">
            <Settings className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {/* Profile */}
          <div className="space-y-3 rounded-lg border border-neutral-800/80 bg-neutral-900/40 p-3.5">
            <div className="flex items-center space-x-1.5 font-semibold text-neutral-200">
              <User className="h-3.5 w-3.5 text-neutral-400" />
              <span>Your identity in this room</span>
            </div>

            <div className="flex items-center space-x-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-neutral-800"
                style={{ backgroundColor: selectedColor }}
              >
                {user.username.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-sm font-medium text-white">{user.username}</div>
                <div className="text-[11px] text-neutral-500">
                  Colleagues see this name next to your cursor
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] text-neutral-400">
                Cursor color
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CURSOR_COLORS.map((c) => (
                  <button
                    key={c.color}
                    type="button"
                    onClick={() => setSelectedColor(c.color)}
                    style={{ backgroundColor: c.color }}
                    className={`h-6 w-6 rounded-full transition-transform ${
                      selectedColor === c.color
                        ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-neutral-900"
                        : "opacity-70 hover:opacity-100"
                    }`}
                    title={c.label}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Export */}
          <div className="flex items-center justify-between rounded-lg border border-neutral-800/80 bg-neutral-900/40 p-3">
            <div>
              <div className="font-semibold text-neutral-200">Export project</div>
              <p className="text-[11px] text-neutral-400">
                Download the .tex source as a ZIP archive.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadZip}
              className="flex items-center space-x-1.5 rounded border border-neutral-700 bg-neutral-800 px-3 py-1.5 font-medium text-neutral-200 transition-colors hover:bg-neutral-700 hover:text-white"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>ZIP</span>
            </button>
          </div>

          {/* Info */}
          <div className="flex items-start space-x-2 rounded-lg border border-neutral-800/80 bg-neutral-900/40 p-3 text-[11px] leading-relaxed text-neutral-400">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              PDF compilation runs only for the person who presses{" "}
              <span className="font-semibold text-neutral-200">Compile</span>.
              PDFs are never shared with other room members — only you see the
              result of your build.
            </span>
          </div>

          {/* Save */}
          <div className="flex items-center justify-end space-x-2 border-t border-neutral-800/80 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-neutral-800/60 px-4 py-1.5 font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center space-x-1.5 rounded bg-white px-4 py-1.5 font-medium text-black transition-all hover:bg-neutral-200 active:scale-95 disabled:opacity-50"
            >
              {savedSuccess ? <Check className="h-3.5 w-3.5" /> : null}
              <span>{savedSuccess ? "Saved!" : "Save changes"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
