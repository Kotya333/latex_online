"use client";

import React, { useState } from "react";
import { UserPresence } from "@/lib/types";
import {
  Share2,
  Download,
  Settings,
  FileCode2,
  FileText,
  Play,
  LayoutTemplate,
  Check,
  Circle,
} from "lucide-react";

interface HeaderProps {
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
}

export default function Header({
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
}: HeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(roomName);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim() && tempTitle !== roomName) {
      onRoomNameChange(tempTitle.trim());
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
      : "Local / Offline";

  return (
    <header className="flex h-13 w-full items-center justify-between border-b border-neutral-800 bg-[#0e0e0e] px-4 select-none">
      {/* Left: Brand & Document Name */}
      <div className="flex items-center space-x-3">
        {/* Logo */}
        <div className="flex items-center space-x-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-100 text-neutral-950 font-bold font-mono text-sm tracking-tighter shadow-sm">
            T<span className="text-neutral-500">X</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="text-sm font-semibold tracking-tight text-white">TeXSpace</span>
            <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-mono text-neutral-400 border border-neutral-700">
              v1.0
            </span>
          </div>
        </div>

        <div className="h-4 w-[1px] bg-neutral-800" />

        {/* Document Title (Editable) */}
        <div className="flex items-center space-x-2">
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
              className="h-6 rounded bg-neutral-900 px-2 text-xs font-medium text-white outline-none ring-1 ring-neutral-700 focus:ring-neutral-400"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTempTitle(roomName);
                setIsEditingTitle(true);
              }}
              className="flex items-center space-x-1.5 rounded px-2 py-1 text-xs font-medium text-neutral-300 hover:bg-neutral-800/80 hover:text-white transition-colors"
              title="Click to rename document"
            >
              <span>{roomName || "Untitled Document"}</span>
              <span className="text-[10px] font-mono text-neutral-500">.tex</span>
            </button>
          )}
        </div>

        {/* Connection Status indicator */}
        <div
          className="flex items-center space-x-1.5 rounded-full bg-neutral-900/80 px-2 py-0.5 text-[11px] text-neutral-400 border border-neutral-800"
          title={statusText}
        >
          <span className={`h-2 w-2 rounded-full ${statusColor}`} />
          <span className="text-[10px] font-medium hidden sm:inline">{statusText}</span>
        </div>
      </div>

      {/* Right: Actions and Peers */}
      <div className="flex items-center space-x-2">
        {/* Peer Avatars */}
        <div className="hidden md:flex items-center space-x-1 border-r border-neutral-800 pr-3">
          {/* Current User */}
                    <div
            suppressHydrationWarning
            style={{ backgroundColor: currentUser.color }}
            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ring-2 ring-neutral-900"
            title={`You: ${currentUser.name}`}
          >
            <span suppressHydrationWarning>
              {currentUser.name.slice(0, 2).toUpperCase()}
            </span>
          </div>


          {/* Other Peers */}
          {peers.map((peer) => (
            <div
              key={peer.id}
              style={{ backgroundColor: peer.color }}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ring-2 ring-neutral-900 transition-transform hover:scale-110"
              title={`${peer.name} (online)`}
            >
              {peer.name.slice(0, 2).toUpperCase()}
            </div>
          ))}

          {peers.length > 0 && (
            <span className="ml-1 text-[10px] font-mono text-neutral-400">
              +{peers.length}
            </span>
          )}
        </div>

        {/* Templates */}
        <button
          type="button"
          onClick={onOpenTemplates}
          title="LaTeX Templates"
          className="flex items-center space-x-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors"
        >
          <LayoutTemplate className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden lg:inline">Templates</span>
        </button>

        {/* Share Room */}
        <button
          type="button"
          onClick={onOpenShare}
          className="flex items-center space-x-1.5 rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white transition-colors border border-neutral-800"
        >
          <Share2 className="h-3.5 w-3.5 text-neutral-400" />
          <span>Share</span>
        </button>

        {/* Download .tex */}
        <button
          type="button"
          onClick={onDownloadTex}
          title="Download .tex source code"
          className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors"
        >
          <FileCode2 className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden xl:inline">.tex</span>
        </button>

        {/* Download PDF */}
        <button
          type="button"
          onClick={onDownloadPdf}
          disabled={!hasPdf}
          title={hasPdf ? "Download compiled PDF" : "Compile first to download PDF"}
          className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
        >
          <FileText className="h-3.5 w-3.5 text-neutral-400" />
          <span className="hidden xl:inline">PDF</span>
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings & Supabase Config"
          className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Compile Button (Main Action) */}
        <button
          type="button"
          onClick={onCompile}
          disabled={isCompiling}
          className="flex items-center space-x-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 active:scale-95 disabled:opacity-50 transition-all shadow-sm"
        >
          <Play className={`h-3 w-3 fill-current ${isCompiling ? "animate-spin" : ""}`} />
          <span>{isCompiling ? "Compiling..." : "Compile"}</span>
          <kbd className="hidden sm:inline rounded bg-neutral-200 px-1 py-0.2 text-[9px] font-mono text-neutral-800 font-normal">
            Ctrl+↵
          </kbd>
        </button>
      </div>
    </header>
  );
}
