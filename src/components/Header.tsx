"use client";

import React, { useState } from "react";
import { UserPresence } from "@/lib/types";
import {
  Share2,
  Settings,
  FileCode2,
  FileText,
  Play,
  LayoutTemplate,
  Hash,
  LogOut,
  Loader2,
  Paperclip,
} from "lucide-react";

interface HeaderProps {
  roomId: string;
  roomName: string;
  onRoomNameChange: (name: string) => void;
  peers: UserPresence[];
  currentUser: UserPresence;
  connectionStatus: "connected" | "connecting" | "offline";
  isCompiling: boolean;
  onCompile: () => void;
  onDownloadTex: () => void;
  onDownloadPdf: () => void;
  hasPdf: boolean;
  onOpenShare: () => void;
  onOpenSettings: () => void;
  onOpenTemplates: () => void;
  onOpenFiles: () => void;
  fileCount: number;
  onExit: () => void;
}

export default function Header({
  roomId,
  roomName,
  onRoomNameChange,
  peers,
  currentUser,
  connectionStatus,
  isCompiling,
  onCompile,
  onDownloadTex,
  onDownloadPdf,
  hasPdf,
  onOpenShare,
  onOpenSettings,
  onOpenTemplates,
  onOpenFiles,
  fileCount,
  onExit,
}: HeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(roomName);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim() && tempTitle !== roomName) {
      onRoomNameChange(tempTitle.trim());
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const statusColor =
    connectionStatus === "connected"
      ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
      : connectionStatus === "connecting"
      ? "bg-amber-500 animate-pulse"
      : "bg-neutral-500";

  const statusText =
    connectionStatus === "connected"
      ? "Realtime Synced"
      : connectionStatus === "connecting"
      ? "Connecting..."
      : "Offline";

  const allPeers = [currentUser, ...peers];

  return (
    <header className="flex h-13 w-full select-none items-center justify-between border-b border-neutral-800 bg-[#0e0e0e] px-3 md:px-4">
      {/* Left: Brand & Document Name */}
      <div className="flex min-w-0 items-center space-x-2.5">
        {/* Back to projects */}
        <button
          type="button"
          onClick={onExit}
          title="Back to projects"
          className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4 rotate-180" />
        </button>

        {/* Logo */}
        <div className="hidden items-center space-x-2 sm:flex">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-100 font-mono text-sm font-bold tracking-tighter text-neutral-950 shadow-sm">
            T<span className="text-neutral-500">X</span>
          </div>
        </div>

        <div className="hidden h-4 w-px bg-neutral-800 sm:block" />

        {/* Document Title (Editable) */}
        <div className="flex min-w-0 items-center space-x-2">
          {isEditingTitle ? (
            <input
              type="text"
              value={tempTitle}
              autoFocus
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleTitleSubmit();
                if (e.key === "Escape") {
                  setTempTitle(roomName);
                  setIsEditingTitle(false);
                }
              }}
              className="h-6 w-44 rounded bg-neutral-900 px-2 text-xs font-medium text-white outline-none ring-1 ring-neutral-700 focus:ring-neutral-400"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTempTitle(roomName);
                setIsEditingTitle(true);
              }}
              className="flex min-w-0 items-center space-x-1.5 rounded px-2 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-800/80 hover:text-white"
              title="Click to rename document"
            >
              <span className="truncate max-w-[32vw] sm:max-w-[180px]">
                {roomName || "Untitled Document"}
              </span>
              <span className="hidden text-[10px] font-mono text-neutral-500 sm:inline">.tex</span>
            </button>
          )}
        </div>

        {/* Room code chip */}
        <button
          type="button"
          onClick={copyCode}
          title="Copy room code to share"
          className="hidden items-center space-x-1 rounded-md border border-neutral-800 bg-neutral-900/70 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400 transition-colors hover:border-neutral-700 hover:text-neutral-200 md:flex"
        >
          <Hash className="h-2.5 w-2.5" />
          <span>{copiedCode ? "copied!" : roomId}</span>
        </button>

        {/* Connection Status indicator */}
        <div
          className="hidden items-center space-x-1.5 rounded-full border border-neutral-800 bg-neutral-900/80 px-2 py-0.5 text-[11px] text-neutral-400 lg:flex"
          title={statusText}
        >
          <span className={`h-2 w-2 rounded-full ${statusColor}`} />
          <span className="text-[10px] font-medium">{statusText}</span>
        </div>
      </div>

      {/* Right: Actions and Peers */}
      <div className="flex shrink-0 items-center space-x-1.5 md:space-x-2">
        {/* Peer avatars: current user + online collaborators */}
        <div className="hidden items-center space-x-1 border-r border-neutral-800 pr-3 md:flex">
          {allPeers.slice(0, 6).map((peer, idx) => (
            <div
              key={`${peer.id}-${idx}`}
              style={{ backgroundColor: peer.color }}
              className="relative flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ring-2 ring-neutral-900 transition-transform hover:scale-110 hover:z-10"
              title={
                idx === 0
                  ? `${peer.name} (you)`
                  : peer.compiling
                  ? `${peer.name} — compiling PDF`
                  : `${peer.name} (online)`
              }
            >
              {peer.name.slice(0, 2).toUpperCase()}
              {peer.compiling && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-neutral-950">
                  <Loader2 className="h-2.5 w-2.5 animate-spin text-amber-400" />
                </span>
              )}
            </div>
          ))}
          {allPeers.length > 6 && (
            <span className="ml-0.5 text-[10px] font-mono text-neutral-400">
              +{allPeers.length - 6}
            </span>
          )}
        </div>

        {/* Templates */}
        <button
          type="button"
          onClick={onOpenTemplates}
          title="LaTeX Templates"
          className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white md:px-2.5"
        >
          <LayoutTemplate className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden lg:inline">Templates</span>
        </button>

        {/* Files */}
        <button
          type="button"
          onClick={onOpenFiles}
          title="Project files (images, .bib, ...)"
          className="relative flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white md:px-2.5"
        >
          <Paperclip className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden lg:inline">Files</span>
          {fileCount > 0 && (
            <span className="ml-0.5 rounded-full bg-neutral-800 px-1.5 py-0.5 text-[10px] font-mono leading-none text-neutral-300">
              {fileCount}
            </span>
          )}
        </button>

        {/* Share Room */}
        <button
          type="button"
          onClick={onOpenShare}
          className="flex items-center space-x-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-2 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white md:px-2.5"
        >
          <Share2 className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden sm:inline">Share</span>
        </button>

        {/* Download .tex */}
        <button
          type="button"
          onClick={onDownloadTex}
          title="Download .tex source code"
          className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          <FileCode2 className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden xl:inline">.tex</span>
        </button>

        {/* Download PDF (only after YOU compiled) */}
        <button
          type="button"
          onClick={onDownloadPdf}
          disabled={!hasPdf}
          title={hasPdf ? "Download your compiled PDF" : "Press Compile to build your PDF first"}
          className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <FileText className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden xl:inline">PDF</span>
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          className="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Compile Button (Main Action, local to this user) */}
        <button
          type="button"
          onClick={onCompile}
          disabled={isCompiling}
          title="Compiles the PDF only for you (Ctrl+Enter)"
          className="flex items-center space-x-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-black shadow-sm transition-all hover:bg-neutral-200 active:scale-95 disabled:opacity-50 md:px-3"
        >
          <Play className={`h-3 w-3 fill-current ${isCompiling ? "animate-spin" : ""}`} />
          <span>{isCompiling ? "Compiling..." : "Compile"}</span>
          <kbd className="hidden rounded bg-neutral-200 px-1 text-[9px] font-normal font-mono text-neutral-800 sm:inline">
            Ctrl+↵
          </kbd>
        </button>
      </div>
    </header>
  );
}
