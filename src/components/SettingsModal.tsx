"use client";

import React, { useState } from "react";
import { UserPresence, SupabaseConfig } from "@/lib/types";
import {
  X,
  Settings,
  Database,
  User,
  Download,
  Check,
  FileCode,
  Archive,
  ExternalLink,
  Shield,
} from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserPresence;
  onUpdateUser: (user: UserPresence) => void;
  supabaseConfig: SupabaseConfig;
  onUpdateSupabaseConfig: (config: SupabaseConfig) => void;
}

const COLOR_OPTIONS = [
  { color: "#3b82f6", colorLight: "rgba(59, 130, 246, 0.2)", label: "Blue" },
  { color: "#10b981", colorLight: "rgba(16, 185, 129, 0.2)", label: "Emerald" },
  { color: "#8b5cf6", colorLight: "rgba(139, 92, 246, 0.2)", label: "Purple" },
  { color: "#f59e0b", colorLight: "rgba(245, 158, 11, 0.2)", label: "Amber" },
  { color: "#ec4899", colorLight: "rgba(236, 72, 153, 0.2)", label: "Pink" },
  { color: "#06b6d4", colorLight: "rgba(6, 182, 212, 0.2)", label: "Cyan" },
  { color: "#ef4444", colorLight: "rgba(239, 68, 68, 0.2)", label: "Red" },
  { color: "#14b8a6", colorLight: "rgba(20, 184, 166, 0.2)", label: "Teal" },
];

export default function SettingsModal({
  isOpen,
  onClose,
  currentUser,
  onUpdateUser,
  supabaseConfig,
  onUpdateSupabaseConfig,
}: SettingsModalProps) {
  const [name, setName] = useState(currentUser.name);
  const [selectedColor, setSelectedColor] = useState(currentUser.color);
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url);
  const [sbAnonKey, setSbAnonKey] = useState(supabaseConfig.anonKey);
  const [sbEnabled, setSbEnabled] = useState(supabaseConfig.enabled);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    const colorObj =
      COLOR_OPTIONS.find((c) => c.color === selectedColor) || COLOR_OPTIONS[0];

    onUpdateUser({
      ...currentUser,
      name: name.trim() || currentUser.name,
      color: colorObj.color,
      colorLight: colorObj.colorLight,
    });

    onUpdateSupabaseConfig({
      url: sbUrl.trim(),
      anonKey: sbAnonKey.trim(),
      enabled: sbEnabled && Boolean(sbUrl.trim() && sbAnonKey.trim()),
    });

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 600);
  };

  const handleDownloadSql = () => {
    window.open("/supabase.sql", "_blank");
  };

  const handleDownloadZip = () => {
    window.location.href = "/api/export-zip";
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl border border-neutral-800 bg-[#141414] p-5 shadow-2xl text-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
          <div className="flex items-center space-x-2">
            <Settings className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">TeXSpace Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="mt-4 space-y-5 text-xs">
          {/* Section 1: User Profile */}
          <div className="space-y-3 rounded-lg bg-neutral-900/40 p-3.5 border border-neutral-800/80">
            <div className="flex items-center space-x-1.5 font-semibold text-neutral-200">
              <User className="h-3.5 w-3.5 text-neutral-400" />
              <span>Collaborator Identity & Cursor</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-neutral-400">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-8 w-full rounded bg-[#0a0a0a] px-2.5 text-xs text-white border border-neutral-800 outline-none focus:border-neutral-600"
                  placeholder="Your Name"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-neutral-400">Cursor Color</label>
                <div className="flex items-center space-x-1.5 pt-1">
                  {COLOR_OPTIONS.map((c) => (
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
          </div>

          {/* Section 2: Supabase Cloud Storage */}
          <div className="space-y-3 rounded-lg bg-neutral-900/40 p-3.5 border border-neutral-800/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5 font-semibold text-neutral-200">
                <Database className="h-3.5 w-3.5 text-neutral-400" />
                <span>Supabase Cloud Integration</span>
              </div>
              <label className="flex items-center space-x-2 cursor-pointer">
                <span className="text-[11px] text-neutral-400">Enable</span>
                <input
                  type="checkbox"
                  checked={sbEnabled}
                  onChange={(e) => setSbEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-700 bg-neutral-900 text-white accent-neutral-300"
                />
              </label>
            </div>

            <p className="text-[11px] text-neutral-400 leading-normal">
              By default, TeXSpace uses the built-in PostgreSQL database and WebRTC/SSE sync.
              You can optionally connect your own Supabase project using its Publishable Key.
            </p>

            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-[11px] text-neutral-400">Supabase Project URL</label>
                <input
                  type="text"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="h-8 w-full rounded bg-[#0a0a0a] px-2.5 font-mono text-[11px] text-white border border-neutral-800 outline-none focus:border-neutral-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-neutral-400">
                  Publishable Key (sb_publishable_... / anon key)
                </label>
                <input
                  type="password"
                  value={sbAnonKey}
                  onChange={(e) => setSbAnonKey(e.target.value)}
                  placeholder="sb_publishable_..."
                  className="h-8 w-full rounded bg-[#0a0a0a] px-2.5 font-mono text-[11px] text-white border border-neutral-800 outline-none focus:border-neutral-600"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadSql}
                className="flex items-center space-x-1 rounded bg-neutral-800 px-2.5 py-1 text-[11px] text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors border border-neutral-700"
              >
                <FileCode className="h-3 w-3" />
                <span>View / Download supabase.sql</span>
              </button>
            </div>
          </div>

          {/* Section 3: Project Export */}
          <div className="flex items-center justify-between rounded-lg bg-neutral-900/40 p-3 border border-neutral-800/80">
            <div>
              <div className="font-semibold text-neutral-200">Export Complete Project</div>
              <p className="text-[11px] text-neutral-400">
                Download the complete source code as a ZIP archive.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadZip}
              className="flex items-center space-x-1.5 rounded bg-neutral-800 px-3 py-1.5 font-medium text-neutral-200 hover:bg-neutral-700 hover:text-white transition-colors border border-neutral-700"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Download ZIP</span>
            </button>
          </div>

          {/* Save Button */}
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
              className="flex items-center space-x-1.5 rounded bg-white px-4 py-1.5 font-medium text-black hover:bg-neutral-200 active:scale-95 transition-all"
            >
              {savedSuccess ? <Check className="h-3.5 w-3.5" /> : null}
              <span>{savedSuccess ? "Saved!" : "Save Changes"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
