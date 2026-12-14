"use client";

import React, { useState } from "react";
import { X, Copy, Check, Link2, Users, ShieldCheck, Crown } from "lucide-react";
import { RoomMember } from "@/lib/types";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  roomName: string;
  members: RoomMember[];
  onExit: () => void;
}

export default function ShareModal({
  isOpen,
  onClose,
  roomId,
  roomName,
  members,
}: ShareModalProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  if (!isOpen) return null;

  const roomUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?room=${roomId}`
      : `/?room=${roomId}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-neutral-800 bg-[#141414] p-5 text-neutral-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
          <div className="flex items-center space-x-2">
            <Link2 className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">Share this room</h3>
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
          <p className="leading-relaxed text-neutral-400">
            Send this link to a colleague. They will sign in with their own
            account and join{" "}
            <span className="rounded bg-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-neutral-200">
              {roomName || "Untitled Document"}
            </span>{" "}
            with live cursors, shared text, and per-user PDF compilation.
          </p>

          {/* Shareable Link Box */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-neutral-300">
              Direct link
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="text"
                readOnly
                value={roomUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-8 flex-1 select-all rounded border border-neutral-800 bg-[#0a0a0a] px-2.5 font-mono text-[11px] text-neutral-300 outline-none"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex h-8 items-center space-x-1.5 rounded bg-white px-3 font-medium text-black transition-all hover:bg-neutral-200 active:scale-95"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedUrl ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Room code Box */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-neutral-300">
              Room code — colleagues can enter it on the dashboard
            </label>
            <div className="flex items-center space-x-2">
              <span className="flex-1 truncate rounded border border-neutral-800 bg-[#0a0a0a] px-2.5 py-1.5 font-mono text-sm tracking-widest text-neutral-200">
                {roomId}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="rounded bg-neutral-800 px-2.5 py-1.5 font-medium text-neutral-200 transition-colors hover:bg-neutral-700"
              >
                {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Members */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-neutral-300">
              Members with access ({members.length})
            </label>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-neutral-800 bg-[#0a0a0a] p-2">
              {members.length === 0 ? (
                <div className="px-1 py-1.5 text-[11px] text-neutral-500">
                  Loading members...
                </div>
              ) : (
                members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded px-1.5 py-1 hover:bg-neutral-900"
                  >
                    <div className="flex items-center space-x-2">
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.username.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="text-[12px] text-neutral-200">{m.username}</span>
                    </div>
                    {m.role === "owner" ? (
                      <span className="flex items-center space-x-1 rounded bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-800/40">
                        <Crown className="h-2.5 w-2.5" />
                        Owner
                      </span>
                    ) : (
                      <span className="text-[10px] text-neutral-500">Editor</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Security badge */}
          <div className="flex items-center justify-between rounded-lg border border-neutral-800/80 bg-neutral-900/60 p-2.5 text-[11px] text-neutral-400">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Only signed-in members with the link or code can open</span>
            </div>
            <div className="flex items-center space-x-1 font-mono text-neutral-300">
              <Users className="h-3.5 w-3.5 text-neutral-500" />
              <span>{members.length}</span>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end border-t border-neutral-800/80 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-neutral-800/60 px-4 py-1.5 font-medium text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
