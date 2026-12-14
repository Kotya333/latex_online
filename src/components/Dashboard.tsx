"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  FolderOpen,
  Clock,
  Users,
  LogOut,
  DoorOpen,
  Crown,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Search,
  Hash,
} from "lucide-react";
import { AuthUser, ProjectSummary } from "@/lib/types";

interface DashboardProps {
  user: AuthUser;
  /** Room code from ?room= URL param — pre-fills the "join" flow */
  initialRoomCode?: string;
  onOpenProject: (roomId: string) => void;
  onLogout: () => void;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} d ago`;
  return date.toLocaleDateString();
}

export default function Dashboard({
  user,
  initialRoomCode,
  onOpenProject,
  onLogout,
}: DashboardProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState(initialRoomCode || "");
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/rooms");
      if (res.status === 401) {
        onLogout();
        return;
      }
      if (!res.ok) {
        throw new Error("Failed to load projects");
      }
      const data = await res.json();
      setProjects(data.projects || []);
      setError(null);
    } catch {
      setError("Could not load your projects. Check your connection.");
    } finally {
      setIsLoading(false);
    }
  }, [onLogout]);

  // Initial load (inline so state updates happen strictly after await)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/rooms");
        if (cancelled) return;
        if (res.status === 401) {
          onLogout();
          return;
        }
        if (!res.ok) throw new Error("Failed to load projects");
        const data = await res.json();
        if (cancelled) return;
        setProjects(data.projects || []);
        setError(null);
      } catch {
        if (!cancelled) setError("Could not load your projects. Check your connection.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onLogout]);

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.room?.id) {
        throw new Error(data?.error || "Failed to create project");
      }
      onOpenProject(data.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
      setIsCreating(false);
    }
  };

  const handleJoin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = joinCode.trim();
    if (!code || isJoining) return;
    setIsJoining(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.room?.id) {
        if (data?.error === "NOT_FOUND") {
          setJoinError("Room not found. Check the code and try again.");
        } else if (data?.error === "INVALID_CODE") {
          setJoinError("That doesn't look like a valid room code.");
        } else {
          setJoinError(data?.error || "Failed to join room");
        }
        return;
      }
      onOpenProject(data.room.id);
    } catch {
      setJoinError("Network error. Please try again.");
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0a0a0a] text-neutral-200">
      {/* Top bar */}
      <header className="border-b border-neutral-800 bg-[#0e0e0e]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center space-x-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-100 text-neutral-950 font-bold font-mono text-sm tracking-tighter">
              T<span className="text-neutral-500">X</span>
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              TeXSpace
            </span>
            <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-mono text-neutral-400 border border-neutral-700">
              v2.0
            </span>
          </div>

          <div className="flex items-center space-x-3">
            <div
              className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-neutral-800"
              style={{ backgroundColor: user.color }}
              title={user.username}
            >
              {user.username.slice(0, 2).toUpperCase()}
            </div>
            <span className="hidden sm:inline text-xs font-medium text-neutral-300">
              {user.username}
            </span>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="flex items-center space-x-1 rounded-md px-2 py-1.5 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* Heading */}
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">
              Your projects
            </h1>
            <p className="mt-1 text-xs text-neutral-500">
              Open a LaTeX project or join a room by its code.
            </p>
          </div>
          <button
            type="button"
            onClick={loadProjects}
            title="Refresh"
            className="rounded-md p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Actions: new project + join by code */}
        <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={handleCreate}
            disabled={isCreating}
            className="flex items-center justify-between rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-900 to-[#141414] p-4 text-left transition-all hover:border-neutral-600 hover:from-neutral-800 disabled:opacity-60 group"
          >
            <div>
              <div className="flex items-center space-x-2 text-sm font-semibold text-white">
                {isCreating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 text-emerald-400" />
                )}
                <span>New LaTeX project</span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">
                Creates a room with a shareable 8-character code.
              </p>
            </div>
            <FolderOpen className="h-5 w-5 text-neutral-600 group-hover:text-neutral-300 transition-colors" />
          </button>

          <form
            onSubmit={handleJoin}
            className="rounded-xl border border-neutral-800 bg-[#111111] p-4"
          >
            <div className="flex items-center space-x-2 text-sm font-semibold text-white">
              <DoorOpen className="h-4 w-4 text-sky-400" />
              <span>Join by room code</span>
            </div>
            <div className="mt-3 flex items-center space-x-2">
              <div className="relative flex-1">
                <Hash className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-600" />
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value);
                    setJoinError(null);
                  }}
                  placeholder="e.g. k7m2p9qx or paste a link"
                  className="h-8 w-full rounded-md border border-neutral-800 bg-[#0a0a0a] pl-8 pr-2.5 font-mono text-xs text-white outline-none placeholder:text-neutral-600 focus:border-neutral-600"
                />
              </div>
              <button
                type="submit"
                disabled={isJoining || !joinCode.trim()}
                className="flex h-8 items-center space-x-1.5 rounded-md bg-white px-3 text-xs font-semibold text-black hover:bg-neutral-200 active:scale-95 transition-all disabled:opacity-40"
              >
                {isJoining ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <DoorOpen className="h-3.5 w-3.5" />
                )}
                <span>Join</span>
              </button>
            </div>
            {joinError && (
              <p className="mt-2 text-[11px] text-red-400">{joinError}</p>
            )}
          </form>
        </div>

        {/* Projects list */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-xs text-neutral-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading projects...
          </div>
        ) : error ? (
          <div className="flex items-center space-x-2 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-xs text-red-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-800 py-16 text-center">
            <div className="mb-3 rounded-full border border-neutral-800 bg-neutral-900 p-3">
              <Search className="h-5 w-5 text-neutral-600" />
            </div>
            <p className="text-sm font-medium text-neutral-300">
              No projects yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-neutral-500">
              Create your first LaTeX project above, or ask a colleague for a
              room code.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProject(p.id)}
                className="group flex flex-col justify-between rounded-xl border border-neutral-800 bg-[#111111] p-4 text-left transition-all hover:border-neutral-600 hover:bg-[#161616]"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <h3 className="line-clamp-1 text-sm font-semibold text-white group-hover:text-white">
                      {p.name || "Untitled Document"}
                    </h3>
                    {p.role === "owner" && (
                      <Crown
                        className="h-3.5 w-3.5 shrink-0 text-amber-400/80"
                        aria-label="Owner"
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center space-x-1.5 text-[11px] text-neutral-500">
                    <Users className="h-3 w-3" />
                    <span>
                      {p.memberCount}{" "}
                      {p.memberCount === 1 ? "member" : "members"}
                    </span>
                    {p.ownerName && (
                      <>
                        <span className="text-neutral-700">·</span>
                        <span className="truncate">by {p.ownerName}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <span className="flex items-center space-x-1 font-mono text-[10px] text-neutral-500">
                    <Clock className="h-3 w-3" />
                    <span>{formatRelativeTime(p.updatedAt)}</span>
                  </span>
                  <span className="rounded bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">
                    #{p.id}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-8 text-center text-[10px] text-neutral-600">
        Changes sync in real time via Yjs CRDT + Supabase Realtime. PDF is
        compiled only for the person who presses Compile.
      </footer>
    </div>
  );
}
