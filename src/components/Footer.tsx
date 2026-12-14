"use client";

import React from "react";
import { UserPresence } from "@/lib/types";
import { Users, CloudCheck, CloudOff, RefreshCw, Command } from "lucide-react";

interface FooterProps {
  peers: UserPresence[];
  currentUser: UserPresence;
  syncState: "synced" | "saving" | "offline";
  cursorPos: { line: number; col: number };
  wordCount: number;
}

export default function Footer({
  peers,
  currentUser,
  syncState,
  cursorPos,
  wordCount,
}: FooterProps) {
  const totalUsers = 1 + peers.length;

  return (
    <footer className="flex h-8 w-full items-center justify-between border-t border-neutral-800 bg-[#0d0d0d] px-3 text-[11px] text-neutral-400 select-none">
      {/* Left: Participants */}
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-1.5 text-neutral-300">
          <Users className="h-3.5 w-3.5 text-neutral-500" />
          <span className="font-medium">
            {totalUsers} {totalUsers === 1 ? "collaborator" : "collaborators"}
          </span>
        </div>

        <div className="hidden sm:flex items-center space-x-1.5">
          {/* Current user badge */}
          <span
            style={{ borderColor: currentUser.color }}
            className="flex items-center space-x-1 rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] text-neutral-200 border"
          >
            <span
              style={{ backgroundColor: currentUser.color }}
              className="h-1.5 w-1.5 rounded-full"
            />
            <span>{currentUser.name} (You)</span>
          </span>

          {/* Other peers badges */}
          {peers.slice(0, 4).map((peer) => (
            <span
              key={peer.id}
              style={{ borderColor: peer.color }}
              className="flex items-center space-x-1 rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] text-neutral-300 border"
            >
              <span
                style={{ backgroundColor: peer.color }}
                className="h-1.5 w-1.5 rounded-full"
              />
              <span>{peer.name}</span>
            </span>
          ))}

          {peers.length > 4 && (
            <span className="text-[10px] text-neutral-500 font-mono">
              +{peers.length - 4} more
            </span>
          )}
        </div>
      </div>

      {/* Middle: Cloud & CRDT status */}
      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-1.5">
          {syncState === "synced" && (
            <>
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-neutral-300">Cloud Saved (CRDT Active)</span>
            </>
          )}
          {syncState === "saving" && (
            <>
              <RefreshCw className="h-3 w-3 animate-spin text-amber-400" />
              <span className="text-amber-400">Saving changes...</span>
            </>
          )}
          {syncState === "offline" && (
            <>
              <CloudOff className="h-3 w-3 text-neutral-500" />
              <span className="text-neutral-500">Offline (local cache saved)</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Position & Word count */}
      <div className="flex items-center space-x-3 font-mono text-[10px] text-neutral-500">
        <span className="hidden sm:inline">{wordCount} words</span>
        <span>
          Ln {cursorPos.line}, Col {cursorPos.col}
        </span>
        <span className="hidden md:inline rounded bg-neutral-900 px-1.5 py-0.5 text-neutral-400 border border-neutral-800">
          UTF-8
        </span>
      </div>
    </footer>
  );
}
