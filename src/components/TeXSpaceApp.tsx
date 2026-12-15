"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import * as Y from "yjs";
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate } from "y-protocols/awareness";
import { EditorView } from "@codemirror/view";
import type { RealtimeChannel } from "@supabase/supabase-js";
import Header from "./Header";
import Editor from "./Editor";
import EditorToolbar from "./EditorToolbar";
import PdfViewer from "./PdfViewer";
import Footer from "./Footer";
import ShareModal from "./ShareModal";
import SettingsModal from "./SettingsModal";
import TemplatesModal from "./TemplatesModal";
import FilesModal from "./FilesModal";
import {
  AuthUser,
  UserPresence,
  RoomMember,
  CompileResult,
  CompilerEngine,
  RoomFile,
} from "@/lib/types";
import { colorLightFor } from "@/lib/colors";
import { uint8ArrayToBase64, base64ToUint8Array } from "@/lib/codec";
import { DEFAULT_LATEX_CODE, LatexTemplate } from "@/lib/templates";
import { joinRoomRealtime, broadcastEvent } from "@/lib/supabase-client";

interface TeXSpaceAppProps {
  roomId: string;
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onExit: () => void;
}

const MAX_PENDING_UPDATES = 500;
const POLL_INTERVAL_MS = 2500;
const CURSOR_SEND_THROTTLE_MS = 60;

export default function TeXSpaceApp({
  roomId,
  user,
  onUserUpdated,
  onExit,
}: TeXSpaceAppProps) {
  const [roomName, setRoomName] = useState<string>("Untitled Document");
  const [peers, setPeers] = useState<UserPresence[]>([]);
  const [members, setMembers] = useState<RoomMember[]>([]);

  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "connecting" | "offline"
  >("connecting");
  const [syncState, setSyncState] = useState<"synced" | "saving" | "offline">("synced");

  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({
    line: 1,
    col: 1,
  });
  const [wordCount, setWordCount] = useState<number>(0);
  // Yjs objects exposed to render via state (refs are read-only in render)
  const [editorCore, setEditorCore] = useState<{
    ytext: Y.Text;
    awareness: Awareness;
  } | null>(null);

  // Compilation state — strictly local to the user who pressed Compile
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileResult, setCompileResult] = useState<CompileResult | null>(null);

  // LaTeX engine (default XeLaTeX; remembered per browser)
  const [compiler, setCompiler] = useState<CompilerEngine>(() => {
    if (typeof window === "undefined") return "xelatex";
    const saved = window.localStorage.getItem("texspace_compiler");
    return saved === "pdflatex" || saved === "lualatex" || saved === "xelatex" ? saved : "xelatex";
  });
  const compilerRef = useRef<CompilerEngine>(compiler);

  // Mobile layout tab
  const [mobileTab, setMobileTab] = useState<"editor" | "pdf">("editor");

  // Room files (shared across the room, injected into compilations)
  const [roomFiles, setRoomFiles] = useState<RoomFile[]>([]);
  const filesSigRef = useRef<string>("");

  // Modals
  const [isFilesOpen, setIsFilesOpen] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState<boolean>(false);

  // Yjs refs
  const ydocRef = useRef<Y.Doc | null>(null);
  const ytextRef = useRef<Y.Text | null>(null);
  const awarenessRef = useRef<Awareness | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  // Stable client id for this tab/session — generated lazily inside the effect
  const clientIdRef = useRef<string>("");

  const channelRef = useRef<RealtimeChannel | null>(null);
  const supabaseReadyRef = useRef<boolean>(false);

  // Sync bookkeeping refs
  const lastUpdateIdRef = useRef<number>(0);
  const pendingUpdatesRef = useRef<string[]>([]);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCursorSentRef = useRef<number>(0);
  const membersSigRef = useRef<string>("");

  // Keep latest props in refs for long-lived closures (synced after render)
  const userRef = useRef(user);
  const isCompilingRef = useRef(isCompiling);

  useEffect(() => {
    userRef.current = user;
    isCompilingRef.current = isCompiling;
    compilerRef.current = compiler;
  }, [user, isCompiling, compiler]);

  const handleCompilerChange = useCallback((next: CompilerEngine) => {
    setCompiler(next);
    try {
      window.localStorage.setItem("texspace_compiler", next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const buildLocalUser = useCallback((u: AuthUser) => {
    return {
      id: u.id,
      name: u.username,
      color: u.color,
      colorLight: colorLightFor(u.color),
    };
  }, []);

  // -------------------------------------------------------------------------
  // Main effect: Yjs doc, awareness, realtime channels, persistence, polling
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!roomId) return;

    let disposed = false;

    if (!clientIdRef.current) {
      try {
        clientIdRef.current =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      } catch {
        clientIdRef.current = `client-${Date.now().toString(36)}`;
      }
    }

    const ydoc = new Y.Doc();
    const ytext = ydoc.getText("codemirror");
    const awareness = new Awareness(ydoc);

    ydocRef.current = ydoc;
    ytextRef.current = ytext;
    awarenessRef.current = awareness;

    lastUpdateIdRef.current = 0;
    pendingUpdatesRef.current = [];
    membersSigRef.current = "";
    supabaseReadyRef.current = false;

    awareness.setLocalStateField("user", buildLocalUser(userRef.current));

    // --- Peers from awareness ------------------------------------------------
    const handleAwarenessChange = () => {
      if (disposed) return;
      const states = awareness.getStates();
      const remote: UserPresence[] = [];

      states.forEach((state, clientID) => {
        if (clientID === ydoc.clientID) return;
        const u = state?.user as
          | { id?: string; name?: string; color?: string; colorLight?: string; compiling?: boolean }
          | undefined;
        if (!u || !u.id || !u.name || !u.color) return;
        remote.push({
          id: u.id,
          name: u.name,
          color: u.color,
          colorLight: u.colorLight || colorLightFor(u.color),
          compiling: Boolean(u.compiling),
        });
      });

      // De-duplicate peers by user id (keep first)
      const seen = new Set<string>();
      const unique = remote.filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });

      setPeers(unique);
    };

    awareness.on("change", handleAwarenessChange);

    // --- Outbound awareness via Supabase Realtime ----------------------------
    const handleAwarenessUpdate = (
      changes: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown
    ) => {
      if (origin === "supabase-awareness") return;

      const changedClients = [...changes.added, ...changes.updated, ...changes.removed];
      if (changedClients.length === 0) return;

      // Only broadcast our own client state
      if (!changedClients.includes(ydoc.clientID)) return;

      const encoded = encodeAwarenessUpdate(awareness, [ydoc.clientID]);
      broadcastEvent(channelRef.current, "awareness", {
        awarenessB64: uint8ArrayToBase64(encoded),
        sender: clientIdRef.current,
      });
    };

    awareness.on("update", handleAwarenessUpdate);

    // --- Tabs via BroadcastChannel (same browser, instant) --------------------
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(`texspace_tab_${roomId}`);
      bc.onmessage = (event) => {
        const data = event.data;
        if (!data || typeof data !== "object" || data.sender === clientIdRef.current) return;

        if (data.type === "update" && data.updateB64) {
          try {
            Y.applyUpdate(ydoc, base64ToUint8Array(data.updateB64), "apply-remote");
          } catch (e) {
            console.error("BC update apply error:", e);
          }
        } else if (data.type === "awareness" && data.awarenessB64) {
          try {
            applyAwarenessUpdate(
              awareness,
              base64ToUint8Array(data.awarenessB64),
              "supabase-awareness"
            );
          } catch (e) {
            console.error("BC awareness apply error:", e);
          }
        }
      };
    } catch (err) {
      console.warn("BroadcastChannel not supported:", err);
    }

    const REMOTE_ORIGINS = new Set([
      "bc",
      "supabase",
      "server-poll",
      "server-init",
      "apply-remote",
    ]);
    const isRemoteOrigin = (origin: unknown) =>
      typeof origin === "string" && REMOTE_ORIGINS.has(origin);

    const postLocalUpdate = (update: Uint8Array, origin: unknown) => {
      const b64 = uint8ArrayToBase64(update);

      // Skip the transport we received it from
      if (bc && origin !== "bc") {
        try {
          bc.postMessage({ type: "update", updateB64: b64, sender: clientIdRef.current });
        } catch {
          // ignore
        }
      }

      if (origin !== "supabase") {
        broadcastEvent(channelRef.current, "yjs-update", {
          updateB64: b64,
          sender: clientIdRef.current,
        });
      }

      // Persist local edits (local edits, initial template, template switches)
      if (!isRemoteOrigin(origin)) {
        persistUpdate(b64);
      }
    };

    const persistUpdate = (b64: string) => {
      setSyncState("saving");
      fetch(`/api/rooms/${roomId}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updateB64: b64, clientId: clientIdRef.current }),
      })
        .then((res) => {
          if (res.ok) {
            setSyncState("synced");
          } else {
            // Unauthorized here means session expired → back to login
            if (res.status === 401) {
              onExit();
            } else {
              pendingUpdatesRef.current.push(b64);
            }
          }
        })
        .catch(() => {
          pendingUpdatesRef.current.push(b64);
          if (pendingUpdatesRef.current.length > MAX_PENDING_UPDATES) {
            pendingUpdatesRef.current.shift();
          }
          setSyncState("offline");
        });
    };

    // --- Apply an incoming remote delta from any transport --------------------
    const applyRemoteDelta = (b64: string) => {
      try {
        Y.applyUpdate(ydoc, base64ToUint8Array(b64), "apply-remote");
      } catch (e) {
        console.error("Failed to apply remote Yjs update:", e);
      }
    };

    // --- HTTP fallback transport (works even without Supabase Realtime) -------
    const applyServerUpdates = (list: Array<{ id: number; updateB64: string }>) => {
      if (!Array.isArray(list) || list.length === 0) return;
      for (const upd of list) {
        const updId = Number(upd.id);
        if (Number.isFinite(updId) && updId > lastUpdateIdRef.current) {
          lastUpdateIdRef.current = updId;
        }
        try {
          Y.applyUpdate(ydoc, base64ToUint8Array(upd.updateB64), "apply-remote");
        } catch (e) {
          console.error("Error applying server update:", e);
        }
      }
    };

    const pollOnce = async () => {
      if (disposed) return;
      try {
        const res = await fetch(
          `/api/rooms/${roomId}/poll?since=${lastUpdateIdRef.current}`
        );
        if (!res.ok) {
          if (res.status === 401) {
            onExit();
            return;
          }
          throw new Error(`poll ${res.status}`);
        }
        const data = await res.json();

        const incoming = Array.isArray(data.updates) ? data.updates : [];
        if (incoming.length > 0) {
          applyServerUpdates(incoming);
        }

        // Advance the cursor even when there is nothing to apply (e.g. the only
        // updates are our own) so we don't re-request the same range forever.
        const latestId = Number(data.latestId);
        if (
          incoming.length === 0 &&
          Number.isFinite(latestId) &&
          latestId > lastUpdateIdRef.current
        ) {
          lastUpdateIdRef.current = latestId;
        }
        if (typeof data.roomName === "string" && data.roomName) {
          setRoomName((prev) => (prev !== data.roomName ? data.roomName : prev));
        }

        // Flush pending local updates (that failed to send earlier)
        if (pendingUpdatesRef.current.length > 0) {
          const queue = pendingUpdatesRef.current.splice(0);
          for (const b64 of queue) {
            persistUpdate(b64);
          }
        }

        setConnectionStatus((prev) => (prev === "offline" ? "connected" : prev));
      } catch (err) {
        console.warn("Poll failed:", err);
        setConnectionStatus("offline");
        setSyncState("offline");
      }
    };

    let pollTimer: ReturnType<typeof setInterval> | null = null;

    // --- Initial load: fetch room, members, full update log --------------------
    const loadRoom = async () => {
      setEditorCore({ ytext, awareness });
      setConnectionStatus("connecting");
      try {
        const res = await fetch(`/api/rooms/${roomId}`);
        if (res.status === 401) {
          onExit();
          return;
        }
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.error === "NOT_MEMBER" || data?.error === "NOT_FOUND") {
            onExit();
            return;
          }
          throw new Error("Failed to load room");
        }

        const data = await res.json();
        if (disposed) return;

        if (data.room?.name) setRoomName(data.room.name);
        if (Array.isArray(data.members)) {
          setMembers(data.members);
          membersSigRef.current = (data.members as RoomMember[])
            .map((m) => `${m.id}:${m.role}:${m.color}`)
            .join("|");
        }

        applyServerUpdates(data.updates || []);

        if (ytext.length === 0) {
          ydoc.transact(() => {
            ytext.insert(0, DEFAULT_LATEX_CODE);
          }, "init");
        }

        // Initial word count for the loaded document
        const initialWords = ytext.toString().trim().split(/\s+/).filter(Boolean).length;
        setWordCount(initialWords);

        setConnectionStatus("connected");
        pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS);
      } catch (err) {
        console.warn("Could not connect to server, falling back to local cache:", err);
        setConnectionStatus("offline");
        setSyncState("offline");

        const cached = localStorage.getItem(`texspace_cache_${roomId}`);
        if (ytext.length === 0) {
          ydoc.transact(() => ytext.insert(0, cached || DEFAULT_LATEX_CODE), "init");
        }
        pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS * 2);
      }
    };

    // --- Supabase Realtime channel ---------------------------------------------
    const rt = joinRoomRealtime(roomId, {
      onYjsUpdate: ({ updateB64, sender }) => {
        if (sender === clientIdRef.current) return;
        applyRemoteDelta(updateB64);
      },
      onAwareness: ({ awarenessB64, sender }) => {
        if (sender === clientIdRef.current) return;
        try {
          applyAwarenessUpdate(
            awareness,
            base64ToUint8Array(awarenessB64),
            "supabase-awareness"
          );
        } catch (e) {
          console.error("Awareness decode error:", e);
        }
      },
    });

    // Channel handle for outbound broadcasts (null when Supabase is not configured;
    // in that case HTTP polling + SSE presence relay cover synchronization)
    channelRef.current = rt.channel;
    supabaseReadyRef.current = Boolean(rt.channel);

    // --- Outbound Yjs delta handler ---------------------------------------------
    const handleYdocUpdate = (update: Uint8Array, origin: unknown) => {
      // Do not echo remote-applied updates back
      if (isRemoteOrigin(origin)) {
        return;
      }

      postLocalUpdate(update, origin);

      // Debounced snapshot save to DB + localStorage
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        const text = ytext.toString();
        try {
          localStorage.setItem(`texspace_cache_${roomId}`, text);
        } catch {
          // quota / privacy mode
        }
        fetch(`/api/rooms/${roomId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot: text }),
        }).catch(() => {});
      }, 3000);
    };

    ydoc.on("update", handleYdocUpdate);

    loadRoom();

    // --- Lightweight presence transports (cursor + compiling flag) -------------
    // Primary: Supabase Realtime awareness (position stored in awareness state)
    const cursorInterval = setInterval(() => {
      // Periodically re-announce awareness so late joiners see us even if
      // the initial broadcast was missed (Realtime has no state persistence).
      const encoded = encodeAwarenessUpdate(awareness, [ydoc.clientID]);
      const payload = uint8ArrayToBase64(encoded);
      broadcastEvent(channelRef.current, "awareness", {
        awarenessB64: payload,
        sender: clientIdRef.current,
      });
      if (bc) {
        try {
          bc.postMessage({
            type: "awareness",
            awarenessB64: payload,
            sender: clientIdRef.current,
          });
        } catch {
          // ignore
        }
      }
    }, 4000);

    // Fallback presence relay over HTTP/SSE (only without Supabase Realtime)
    const presenceInterval = setInterval(() => {
      if (supabaseReadyRef.current) return;
      const sel = editorViewRef.current?.state.selection.main;
      const cursor = sel ? { anchor: sel.anchor, head: sel.head } : null;
      fetch(`/api/rooms/${roomId}/presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: clientIdRef.current,
          cursor,
          compiling: isCompilingRef.current,
        }),
      }).catch(() => {});
    }, 1500);

    let sseCleanup: (() => void) | null = null;
    if (!supabaseReadyRef.current && typeof EventSource !== "undefined") {
      const sse = new EventSource(`/api/rooms/${roomId}/events`);
      sse.addEventListener("cursor", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data);
          if (!parsed || parsed.userId === userRef.current.id) return;
          // Reflect remote cursor position into awareness-like state is complex;
          // the peers list + compiling indicator are updated here instead.
          setPeers((prev) => {
            const exists = prev.some((p) => p.id === parsed.userId);
            if (parsed.compiling === undefined && parsed.cursor === null && !exists) return prev;
            const next = prev.map((p) =>
              p.id === parsed.userId
                ? { ...p, name: parsed.username, color: parsed.color, compiling: Boolean(parsed.compiling) }
                : p
            );
            if (!next.some((p) => p.id === parsed.userId)) {
              next.push({
                id: parsed.userId,
                name: parsed.username,
                color: parsed.color,
                colorLight: colorLightFor(parsed.color),
                compiling: Boolean(parsed.compiling),
              });
            }
            return next;
          });
        } catch {
          // ignore malformed events
        }
      });
      sseCleanup = () => sse.close();
    }

    // --- Cleanup ---------------------------------------------------------------
    return () => {
      disposed = true;
      try {
        // Announces removal of our cursor to peers before tearing down
        awareness.setLocalState(null);
      } catch {
        // ignore
      }
      ydoc.off("update", handleYdocUpdate);
      awareness.off("change", handleAwarenessChange);
      awareness.off("update", handleAwarenessUpdate);
      clearInterval(cursorInterval);
      clearInterval(presenceInterval);
      if (pollTimer) clearInterval(pollTimer);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
      if (sseCleanup) sseCleanup();
      if (rt.cleanup) rt.cleanup();
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      awareness.destroy();
      ydoc.destroy();
      setEditorCore(null);
      setConnectionStatus("connecting");
      ydocRef.current = null;
      ytextRef.current = null;
      awarenessRef.current = null;
      setCompileResult(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Refresh members list periodically (who has access to this room)
  useEffect(() => {
    if (!roomId) return;

    const run = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}/meta`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.room?.name) setRoomName(data.room.name);
        const list: RoomMember[] = Array.isArray(data.members) ? data.members : [];
        const sig = list.map((m) => `${m.id}:${m.role}:${m.color}`).join("|");
        if (sig !== membersSigRef.current) {
          membersSigRef.current = sig;
          setMembers(list);
        }
        const fileList: RoomFile[] = Array.isArray(data.files) ? data.files : [];
        const fileSig = fileList.map((f) => `${f.id}:${f.name}:${f.size}`).join("|");
        if (fileSig !== filesSigRef.current) {
          filesSigRef.current = fileSig;
          setRoomFiles(fileList);
        }
      } catch {
        // ignore transient poll errors
      }
    };

    void run();
    const timer = setInterval(() => {
      void run();
    }, 15000);
    return () => clearInterval(timer);
  }, [roomId]);

  // Update awareness when the signed-in user changes (e.g. new color in settings)
  useEffect(() => {
    if (!awarenessRef.current) return;
    awarenessRef.current.setLocalStateField("user", buildLocalUser(user));

    // Update all remote peers' local awareness of our new metadata:
    // Local state change triggers the awareness "update" event → broadcast.
  }, [user, buildLocalUser]);

  // ---------------------------------------------------------------------------
  // Compilation — strictly local to the user who pressed Compile
  // ---------------------------------------------------------------------------
  const handleCompile = useCallback(async () => {
    if (!ytextRef.current || isCompilingRef.current) return;

    const code = ytextRef.current.toString();
    if (!code.trim()) return;

    setIsCompiling(true);
    awarenessRef.current?.setLocalStateField("compiling", true);

    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, compiler: compilerRef.current, roomId }),
      });

      const contentType = res.headers.get("content-type") || "";

      if (res.ok && contentType.includes("pdf")) {
        const blob = await res.blob();
        let url: string;
        try {
          url = URL.createObjectURL(blob);
        } catch {
          // Fallback for environments with restrictive blob policies
          const buf = await blob.arrayBuffer();
          url = `data:application/pdf;base64,${uint8ArrayToBase64(new Uint8Array(buf))}`;
        }

        setCompileResult((prev) => {
          if (prev?.pdfUrl?.startsWith("blob:")) {
            try {
              URL.revokeObjectURL(prev.pdfUrl);
            } catch {
              // ignore
            }
          }
          return { success: true, pdfUrl: url };
        });

        setMobileTab("pdf");
      } else {
        const data = await res.json().catch(() => null);

        if (res.ok && (data?.pdfUrl || data?.pdfBase64 || data?.url)) {
          const url = data.pdfUrl || data.url || `data:application/pdf;base64,${data.pdfBase64}`;
          setCompileResult({ success: true, pdfUrl: url, log: data.log });
          setMobileTab("pdf");
          return;
        }

        setCompileResult((prev) => ({
          success: false,
          pdfUrl: prev?.pdfUrl,
          error: data?.error || "COMPILATION_ERROR",
          log: data?.log || "Compilation failed. Check syntax and packages.",
          issues: data?.issues || [],
        }));
        setMobileTab("pdf");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error";
      setCompileResult((prev) => ({
        success: false,
        pdfUrl: prev?.pdfUrl,
        error: "NETWORK_ERROR",
        log: `Failed to communicate with compiler: ${msg}`,
        issues: [],
      }));
      setMobileTab("pdf");
    } finally {
      setIsCompiling(false);
      awarenessRef.current?.setLocalStateField("compiling", false);
    }
  }, [roomId]);

  // Handle Room Name rename
  const handleRoomNameChange = (newName: string) => {
    setRoomName(newName);
    if (roomId) {
      fetch(`/api/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      }).catch(() => {});
    }
  };

  // Download .tex source file
  const handleDownloadTex = () => {
    if (!ytextRef.current) return;
    const content = ytextRef.current.toString();
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${roomName.replace(/[^a-zA-Z0-9-_]/g, "_") || "document"}.tex`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Download compiled PDF file (only exists for the user who compiled)
  const handleDownloadPdf = () => {
    if (!compileResult?.pdfUrl) return;
    const a = document.createElement("a");
    a.href = compileResult.pdfUrl;
    a.download = `${roomName.replace(/[^a-zA-Z0-9-_]/g, "_") || "document"}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Jump to specific line in editor
  const handleJumpToLine = (line: number) => {
    if (!editorViewRef.current) return;
    const view = editorViewRef.current;
    const targetLine = Math.min(Math.max(1, line), view.state.doc.lines);
    const lineObj = view.state.doc.line(targetLine);

    view.dispatch({
      selection: { anchor: lineObj.from },
      scrollIntoView: true,
    });
    view.focus();
    setMobileTab("editor");
  };

  // Select new template
  const handleSelectTemplate = (template: LatexTemplate) => {
    if (!ydocRef.current || !ytextRef.current) return;
    const ytext = ytextRef.current;

    ydocRef.current.transact(() => {
      ytext.delete(0, ytext.length);
      ytext.insert(0, template.code);
    }, "template-switch");

    setRoomName(template.name);
  };

  // Track word count
  const handleContentChange = (content: string) => {
    const words = content.trim().split(/\s+/).filter(Boolean).length;
    setWordCount(words);
  };

  // Cursor tracking → awareness + throttled presence relay
  const handleCursorChange = useCallback(
    (line: number, col: number) => {
      setCursorPos({ line, col });
      const awareness = awarenessRef.current;
      if (!awareness) return;

      // NOTE: never write plain numbers into awareness "cursor" — y-codemirror.next
      // stores Y.RelativePosition objects there and reads them on every render.
      // Writing {anchor: number, head: number} makes its decorations plugin crash
      // with "Cannot read properties of undefined (reading 'client')".
      // Remote cursors are handled by y-codemirror's own awareness integration.

      const view = editorViewRef.current;
      const now = Date.now();
      if (now - lastCursorSentRef.current >= CURSOR_SEND_THROTTLE_MS) {
        lastCursorSentRef.current = now;
        if (!supabaseReadyRef.current && view) {
          const sel = view.state.selection.main;
          fetch(`/api/rooms/${roomId}/presence`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientId: clientIdRef.current,
              cursor: { anchor: sel.anchor, head: sel.head },
              compiling: isCompilingRef.current,
            }),
          }).catch(() => {});
        }
      }
    },
    [roomId]
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0a0a0a] text-neutral-200">
      {/* Top Header */}
      <Header
        roomId={roomId}
        roomName={roomName}
        onRoomNameChange={handleRoomNameChange}
        peers={peers}
        currentUser={{
          id: user.id,
          name: user.username,
          color: user.color,
          colorLight: colorLightFor(user.color),
        }}
        connectionStatus={connectionStatus}
        isCompiling={isCompiling}
        onCompile={handleCompile}
        onDownloadTex={handleDownloadTex}
        onDownloadPdf={handleDownloadPdf}
        hasPdf={Boolean(compileResult?.pdfUrl)}
        onOpenShare={() => setIsShareOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenTemplates={() => setIsTemplatesOpen(true)}
        onOpenFiles={() => setIsFilesOpen(true)}
        fileCount={roomFiles.length}
        onExit={onExit}
      />

      {/* Mobile Tab Switcher */}
      <div className="flex h-9 items-center justify-around border-b border-neutral-800 bg-[#121212] px-2 text-xs font-medium md:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-1.5 text-center transition-colors ${
            mobileTab === "editor"
              ? "border-b-2 border-white font-semibold text-white"
              : "text-neutral-400"
          }`}
        >
          LaTeX Editor
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("pdf")}
          className={`flex-1 py-1.5 text-center transition-colors ${
            mobileTab === "pdf"
              ? "border-b-2 border-white font-semibold text-white"
              : "text-neutral-400"
          }`}
        >
          PDF Preview & Log
        </button>
      </div>

      {/* Main Split Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Pane: CodeMirror LaTeX Editor */}
        <div
          className={`min-w-0 flex-1 flex-col border-r border-neutral-800/80 md:w-1/2 ${
            mobileTab === "editor" ? "flex" : "hidden md:flex"
          }`}
        >
          <EditorToolbar editorViewRef={editorViewRef} />
          <div className="flex-1 overflow-hidden">
            {editorCore ? (
              <Editor
                ytext={editorCore.ytext}
                awareness={editorCore.awareness}
                onCompile={handleCompile}
                onCursorChange={handleCursorChange}
                onContentChange={handleContentChange}
                editorViewRef={editorViewRef}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-neutral-500">
                Initializing TeXSpace CRDT workspace...
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: PDF Preview & Compilation Console */}
        <div
          className={`min-w-0 flex-1 flex-col md:w-1/2 ${
            mobileTab === "pdf" ? "flex" : "hidden md:flex"
          }`}
        >
          <PdfViewer
            compileResult={compileResult}
            isCompiling={isCompiling}
            onCompile={handleCompile}
            onJumpToLine={handleJumpToLine}
            compiler={compiler}
            onCompilerChange={handleCompilerChange}
          />
        </div>
      </div>

      {/* Footer */}
      <Footer
        peers={peers}
        currentUser={{
          id: user.id,
          name: user.username,
          color: user.color,
          colorLight: colorLightFor(user.color),
        }}
        syncState={syncState}
        cursorPos={cursorPos}
        wordCount={wordCount}
      />

      {/* Modals */}
      <FilesModal
        isOpen={isFilesOpen}
        onClose={() => setIsFilesOpen(false)}
        roomId={roomId}
        onFilesChanged={() => {
          // refresh badge right away after upload/delete
          fetch(`/api/rooms/${roomId}/files`)
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data && Array.isArray(data.files)) {
                setRoomFiles(data.files);
                filesSigRef.current = data.files
                  .map((f: RoomFile) => `${f.id}:${f.name}:${f.size}`)
                  .join("|");
              }
            })
            .catch(() => {});
        }}
      />

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        roomId={roomId}
        roomName={roomName}
        members={members}
        onExit={onExit}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        onUpdateUser={async (color) => {
          try {
            const res = await fetch("/api/auth/me", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ color }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.user) {
              onUserUpdated(data.user as AuthUser);
            }
          } catch {
            // ignore
          }
        }}
        roomId={roomId}
      />

      <TemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onSelectTemplate={(t) => {
          handleSelectTemplate(t);
          setIsTemplatesOpen(false);
        }}
      />
    </div>
  );
}
