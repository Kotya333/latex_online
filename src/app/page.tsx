"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, DoorOpen, Plus, ArrowLeft, AlertTriangle, Hash } from "lucide-react";
import { AuthUser } from "@/lib/types";
import AuthScreen from "@/components/AuthScreen";
import Dashboard from "@/components/Dashboard";
import TeXSpaceApp from "@/components/TeXSpaceApp";

type Phase =
  | { kind: "loading" }
  | { kind: "auth"; pendingRoom: string }
  | { kind: "dashboard"; notice?: string }
  | { kind: "joining"; code: string }
  | { kind: "offer-create"; code: string; error?: string }
  | { kind: "room"; roomId: string };

function readRoomParam(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  return (params.get("room") || "").trim().toLowerCase();
}

export default function HomePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const initialisedRef = useRef(false);

  // Resolve access to a room (join if it exists, offer creation otherwise)
  const resolveRoomParam = useCallback(async (rawCode: string) => {
    const code = rawCode.trim().toLowerCase();
    if (!code) {
      setPhase({ kind: "dashboard" });
      return;
    }

    setPhase({ kind: "joining", code });

    try {
      // Preview: does the room exist?
      const previewRes = await fetch(`/api/rooms/join?code=${encodeURIComponent(code)}`);
      const preview = await previewRes.json().catch(() => null);

      if (previewRes.status === 401) {
        setPhase({ kind: "auth", pendingRoom: code });
        return;
      }

      if (previewRes.ok && preview?.room?.id) {
        // Room exists → join (idempotent) and open it
        const joinRes = await fetch("/api/rooms/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        const joinData = await joinRes.json().catch(() => null);
        if (joinRes.ok && joinData?.room?.id) {
          setPhase({ kind: "room", roomId: joinData.room.id });
          return;
        }
        setPhase({ kind: "offer-create", code, error: joinData?.error });
        return;
      }

      if (preview?.error === "NOT_FOUND") {
        // Doesn't exist yet → offer to create it with exactly this code
        setPhase({ kind: "offer-create", code });
        return;
      }

      if (preview?.error === "INVALID_CODE") {
        setPhase({
          kind: "offer-create",
          code,
          error: "That doesn't look like a valid room code (4-64 latin letters/digits).",
        });
        return;
      }

      setPhase({ kind: "dashboard", notice: "Could not resolve the room link." });
    } catch {
      setPhase({ kind: "dashboard", notice: "Network error while resolving the room link." });
    }
  }, []);

  // Boot: check session, then route by URL
  useEffect(() => {
    if (initialisedRef.current) return;
    initialisedRef.current = true;

    (async () => {
      const roomParam = readRoomParam();
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            setUser(data.user as AuthUser);
            await resolveRoomParam(roomParam);
            return;
          }
        }
      } catch {
        // fall through to auth screen
      }
      setPhase({ kind: "auth", pendingRoom: roomParam });
    })();
  }, [resolveRoomParam]);

  // Auth success → continue to where the user wanted to go
  const handleAuthenticated = useCallback(
    async (authed: AuthUser) => {
      setUser(authed);
      const roomParam = readRoomParam();
      await resolveRoomParam(roomParam);
    },
    [resolveRoomParam]
  );

  // Open a project room (from dashboard / after creating)
  const openProject = useCallback((roomId: string) => {
    if (typeof window !== "undefined") {
      const url = `${window.location.pathname}?room=${encodeURIComponent(roomId)}`;
      window.history.pushState(null, "", url);
    }
    setPhase({ kind: "room", roomId });
  }, []);

  // Close a room → back to dashboard
  const exitRoom = useCallback(() => {
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", window.location.pathname);
    }
    setPhase({ kind: "dashboard" });
  }, []);

  // Logout (from dashboard header or expired session)
  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setUser(null);
    setPhase({ kind: "auth", pendingRoom: "" });
  }, []);

  // Create a room with a specific code (from offer-create screen)
  const createWithCode = useCallback(
    async (code: string) => {
      setPhase({ kind: "joining", code });
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => null);

        if (res.status === 409) {
          // Room appeared in the meantime → just join it
          const joinRes = await fetch("/api/rooms/join", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
          });
          const joinData = await joinRes.json().catch(() => null);
          if (joinRes.ok && joinData?.room?.id) {
            openProject(joinData.room.id);
            return;
          }
        }

        if (res.ok && data?.room?.id) {
          openProject(data.room.id);
          return;
        }

        setPhase({
          kind: "offer-create",
          code,
          error: data?.error || "Failed to create the room.",
        });
      } catch {
        setPhase({ kind: "offer-create", code, error: "Network error. Please try again." });
      }
    },
    [openProject]
  );

  // Browser back/forward support
  useEffect(() => {
    const onPopState = () => {
      if (!user) return;
      const code = readRoomParam();
      if (code) {
        if (phase.kind !== "room" || phase.roomId !== code) {
          resolveRoomParam(code);
        }
      } else if (phase.kind === "room") {
        setPhase({ kind: "dashboard" });
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user, phase, resolveRoomParam]);

  // ---------------------------------------------------------------------------
  // Render phases
  // ---------------------------------------------------------------------------
  if (phase.kind === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a] text-xs text-neutral-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading TeXSpace...
      </div>
    );
  }

  if (phase.kind === "auth" || !user) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        pendingRoomCode={phase.kind === "auth" ? phase.pendingRoom : ""}
      />
    );
  }

  if (phase.kind === "joining") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0a] gap-3">
        <div className="flex items-center space-x-2 text-sm text-neutral-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Joining room</span>
          <span className="flex items-center rounded bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 font-mono text-xs text-white">
            <Hash className="mr-0.5 h-3 w-3 text-neutral-500" />
            {phase.code}
          </span>
        </div>
        <p className="text-[11px] text-neutral-500">
          Signing you in and syncing the document...
        </p>
      </div>
    );
  }

  if (phase.kind === "offer-create") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a] p-4">
        <div className="w-full max-w-sm rounded-xl border border-neutral-800 bg-[#141414] p-5 shadow-2xl">
          <div className="flex items-center space-x-2 text-sm font-semibold text-white">
            <DoorOpen className="h-4 w-4 text-sky-400" />
            <span>Room not found</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            There is no room with code{" "}
            <span className="rounded bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-white">
              {phase.code}
            </span>{" "}
            yet. You can create it right now — anyone with the link will be able
            to join.
          </p>

          {phase.error && (
            <div className="mt-3 flex items-start space-x-2 rounded-md border border-red-900/50 bg-red-950/30 px-3 py-2 text-[11px] text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>{phase.error}</span>
            </div>
          )}

          <div className="mt-4 flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setPhase({ kind: "dashboard" })}
              className="flex items-center space-x-1.5 rounded-md bg-neutral-800/70 px-3 py-2 text-xs font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>My projects</span>
            </button>
            <button
              type="button"
              onClick={() => createWithCode(phase.code)}
              className="flex flex-1 items-center justify-center space-x-1.5 rounded-md bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-neutral-200 active:scale-[0.98] transition-all"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create room {phase.code}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase.kind === "room") {
    return (
      <TeXSpaceApp
        key={phase.roomId}
        roomId={phase.roomId}
        user={user}
        onUserUpdated={(updated) => setUser(updated)}
        onExit={exitRoom}
      />
    );
  }

  // dashboard
  return (
    <Dashboard
      user={user}
      initialRoomCode=""
      onOpenProject={openProject}
      onLogout={handleLogout}
    />
  );
}
