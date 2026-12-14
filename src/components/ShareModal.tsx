"use client";

import React, { useState } from "react";
import { X, Copy, Check, Link2, Users, Plus, ShieldCheck } from "lucide-react";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  onCreateNewRoom: () => void;
  peersCount: number;
}

export default function ShareModal({
  isOpen,
  onClose,
  roomId,
  onCreateNewRoom,
  peersCount,
}: ShareModalProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  if (!isOpen) return null;

  const roomUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?room=${roomId}`
      : `https://site.github.io/?room=${roomId}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl border border-neutral-800 bg-[#141414] p-5 shadow-2xl text-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
          <div className="flex items-center space-x-2">
            <Link2 className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">Share TeXSpace Room</h3>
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
        <div className="mt-4 space-y-4 text-xs">
          <p className="text-neutral-400 leading-relaxed">
            Collaborators can view and edit this LaTeX document in real time without registration.
            Changes synchronize automatically via Yjs CRDTs.
          </p>

          {/* Shareable Link Box */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-neutral-300">
              Direct Collaborative Link
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="text"
                readOnly
                value={roomUrl}
                className="h-8 flex-1 rounded bg-[#0a0a0a] px-2.5 font-mono text-[11px] text-neutral-300 border border-neutral-800 select-all outline-none"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex h-8 items-center space-x-1.5 rounded bg-white px-3 font-medium text-black hover:bg-neutral-200 active:scale-95 transition-all"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedUrl ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Room UUID Box */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-neutral-400">
              Room Identifier (UUID)
            </label>
            <div className="flex items-center space-x-2">
              <span className="flex-1 rounded bg-[#0a0a0a] px-2.5 py-1.5 font-mono text-[11px] text-neutral-400 border border-neutral-800 truncate">
                {roomId}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="rounded bg-neutral-800 px-2.5 py-1.5 font-medium text-neutral-200 hover:bg-neutral-700 transition-colors"
              >
                {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Security & Presence badge */}
          <div className="flex items-center justify-between rounded-lg bg-neutral-900/60 p-2.5 border border-neutral-800/80 text-neutral-400 text-[11px]">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Isolated document scope</span>
            </div>
            <div className="flex items-center space-x-1 text-neutral-300 font-mono">
              <Users className="h-3.5 w-3.5 text-neutral-500" />
              <span>{1 + peersCount} in room</span>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-between border-t border-neutral-800/80 pt-3">
            <button
              type="button"
              onClick={onCreateNewRoom}
              className="flex items-center space-x-1.5 rounded bg-neutral-800 px-3 py-1.5 font-medium text-neutral-200 hover:bg-neutral-700 hover:text-white transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create New Room</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded bg-neutral-800/60 px-4 py-1.5 font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
