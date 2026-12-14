"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { EditorView } from "@codemirror/view";
import Header from "./Header";
import Editor from "./Editor";
import EditorToolbar from "./EditorToolbar";
import PdfViewer from "./PdfViewer";
import Footer from "./Footer";
import ShareModal from "./ShareModal";
import SettingsModal from "./SettingsModal";
import TemplatesModal from "./TemplatesModal";
import { UserPresence, CompileResult, SupabaseConfig } from "@/lib/types";
import { getOrCreateUser, saveUser } from "@/lib/user";
import { getSupabaseConfig, saveSupabaseConfig, createOptionalSupabaseClient } from "@/lib/supabase-client";
import { uint8ArrayToBase64, base64ToUint8Array } from "@/lib/codec";
import { DEFAULT_LATEX_CODE, LatexTemplate } from "@/lib/templates";

export default function TeXSpaceApp() {
  const [roomId, setRoomId] = useState<string>("");
  const [roomName, setRoomName] = useState<string>("Main Document");
  const [currentUser, setCurrentUser] = useState<UserPresence>({
  id: "default",
  name: "Collaborator",
  color: "#3b82f6",
  colorLight: "rgba(59, 130, 246, 0.2)",
});

useEffect(() => {
  const user = getOrCreateUser();
  setCurrentUser(user);
  clientIdRef.current = user.id;
  if (awarenessRef.current) {
    awarenessRef.current.setLocalStateField("user", {
      id: user.id,
      name: user.name,
      color: user.color,
      colorLight: user.colorLight,
    });
  }
}, []);

const [peers, setPeers] = useState<UserPresence[]>([]);

  const [connectionStatus, setConnectionStatus] = useState<"connected" | "connecting" | "offline">("connecting");
  const [syncState, setSyncState] = useState<"synced" | "saving" | "offline">("synced");

  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [wordCount, setWordCount] = useState<number>(0);

  // Compilation state
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileResult, setCompileResult] = useState<CompileResult | null>(null);

  // Mobile layout tab
  const [mobileTab, setMobileTab] = useState<"editor" | "pdf">("editor");

  // Modals
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState<boolean>(false);

  // Supabase config
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(getSupabaseConfig);

  // Yjs refs
  const ydocRef = useRef<Y.Doc | null>(null);
  const ytextRef = useRef<Y.Text | null>(null);
  const awarenessRef = useRef<Awareness | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const clientIdRef = useRef<string>(currentUser.id);

  // Debounce ref for cloud snapshot saves
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize Room ID from query param or generate new UUID
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    let id = params.get("room");

    if (!id) {
      id = crypto.randomUUID();
      const newUrl = `${window.location.pathname}?room=${id}`;
      window.history.replaceState(null, "", newUrl);
    }

    setRoomId(id);
  }, []);

  // Initialize Yjs, awareness, BroadcastChannel, and server sync
  useEffect(() => {
    if (!roomId) return;

    const ydoc = new Y.Doc();
    const ytext = ydoc.getText("codemirror");
    const awareness = new Awareness(ydoc);

    ydocRef.current = ydoc;
    ytextRef.current = ytext;
    awarenessRef.current = awareness;

    // Set awareness local state
    awareness.setLocalStateField("user", {
      id: currentUser.id,
      name: currentUser.name,
      color: currentUser.color,
      colorLight: currentUser.colorLight,
    });

    // Update peers state on awareness changes
    const handleAwarenessChange = () => {
      const states = awareness.getStates();
      const remotePeers: UserPresence[] = [];

      states.forEach((state, clientID) => {
        if (clientID !== ydoc.clientID && state.user) {
          remotePeers.push(state.user as UserPresence);
        }
      });

      setPeers(remotePeers);
    };

    awareness.on("change", handleAwarenessChange);

    // Channel 1: Local BroadcastChannel for instant multi-tab sync
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(`texspace_room_${roomId}`);

      bc.onmessage = (event) => {
        const data = event.data;
        if (!data || typeof data !== "object") return;

        if (data.type === "update" && data.update && data.senderId !== clientIdRef.current) {
          const updateBytes = base64ToUint8Array(data.update);
          Y.applyUpdate(ydoc, updateBytes, "broadcast");
        } else if (data.type === "awareness" && data.states && data.senderId !== clientIdRef.current) {
          // Sync remote awareness state
          data.states.forEach(([cid, state]: [number, Record<string, unknown>]) => {
            if (cid !== ydoc.clientID) {
              awareness.setLocalStateField("user", currentUser);
            }
          });
        }
      };
    } catch (err) {
      console.warn("BroadcastChannel not supported in this environment:", err);
    }

    // Channel 2: Load initial room data and existing updates from server
    let sseSource: EventSource | null = null;

    const loadRoom = async () => {
      setConnectionStatus("connecting");
      try {
        const res = await fetch(`/api/rooms/${roomId}`);
        if (!res.ok) throw new Error("Failed to load room");

        const data = await res.json();
        if (data.room?.name) {
          setRoomName(data.room.name);
        }

        // Apply any recorded updates
        if (Array.isArray(data.updates) && data.updates.length > 0) {
          ydoc.transact(() => {
            for (const upd of data.updates) {
              try {
                const bytes = base64ToUint8Array(upd.updateB64);
                Y.applyUpdate(ydoc, bytes, "server-init");
              } catch (e) {
                console.error("Error applying update:", e);
              }
            }
          }, "server-init");
        }

        // If doc is still empty, populate with snapshot or default template
        if (ytext.toString().trim().length === 0) {
          const initialContent = data.room?.snapshot || DEFAULT_LATEX_CODE;
          ydoc.transact(() => {
            ytext.insert(0, initialContent);
          }, "init");
        }

        setConnectionStatus("connected");

        // Connect SSE for server push updates
        sseSource = new EventSource(`/api/rooms/${roomId}/events`);

        sseSource.addEventListener("update", (ev) => {
          try {
            const parsed = JSON.parse(ev.data);
            if (parsed.clientId !== clientIdRef.current && parsed.updateB64) {
              const bytes = base64ToUint8Array(parsed.updateB64);
              Y.applyUpdate(ydoc, bytes, "server-sse");
            }
          } catch (e) {
            console.error("Error parsing SSE update:", e);
          }
        });

        sseSource.onerror = () => {
          setConnectionStatus("connecting");
        };

        sseSource.onopen = () => {
          setConnectionStatus("connected");
        };
      } catch (err) {
        console.warn("Could not connect to server, falling back to local cache:", err);
        setConnectionStatus("offline");
        setSyncState("offline");

        // Try restoring from localStorage
        const cached = localStorage.getItem(`texspace_cache_${roomId}`);
        if (ytext.toString().trim().length === 0) {
          ytext.insert(0, cached || DEFAULT_LATEX_CODE);
        }
      }
    };

    loadRoom();

    // Listen to local Yjs updates and transmit to peers & server
    const handleYdocUpdate = (update: Uint8Array, origin: unknown) => {
      // Don't echo back updates received from peers
      if (origin === "broadcast" || origin === "server-sse" || origin === "server-init") {
        return;
      }

      setSyncState("saving");
      const b64 = uint8ArrayToBase64(update);

      // Send to BroadcastChannel
      if (bc) {
        bc.postMessage({
          type: "update",
          update: b64,
          senderId: clientIdRef.current,
        });
      }

      // Send to Server
      fetch(`/api/rooms/${roomId}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updateB64: b64,
          clientId: clientIdRef.current,
        }),
      })
        .then(() => setSyncState("synced"))
        .catch(() => setSyncState("offline"));

      // Debounce saving full snapshot to cloud & localStorage
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        const text = ytext.toString();
        localStorage.setItem(`texspace_cache_${roomId}`, text);

        fetch(`/api/rooms/${roomId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot: text }),
        }).catch(() => { });
      }, 3500);
    };

    ydoc.on("update", handleYdocUpdate);

    // Channel 3: Optional Supabase Realtime Provider
    let sbChannel: ReturnType<NonNullable<ReturnType<typeof createOptionalSupabaseClient>>["channel"]> | null = null;
    const sbClient = createOptionalSupabaseClient(supabaseConfig);

    if (sbClient) {
      try {
        sbChannel = sbClient
          .channel(`texspace_room_${roomId}`)
          .on("broadcast", { event: "yjs_update" }, ({ payload }) => {
            if (payload?.senderId !== clientIdRef.current && payload?.updateB64) {
              const bytes = base64ToUint8Array(payload.updateB64);
              Y.applyUpdate(ydoc, bytes, "supabase-broadcast");
            }
          })
          .subscribe();
      } catch (err) {
        console.error("Supabase channel subscription error:", err);
      }
    }

    return () => {
      ydoc.off("update", handleYdocUpdate);
      awareness.off("change", handleAwarenessChange);
      if (bc) bc.close();
      if (sseSource) sseSource.close();
      if (sbChannel) sbChannel.unsubscribe();
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      ydoc.destroy();
    };
  }, [roomId, supabaseConfig]);

  // Update awareness when currentUser changes
  useEffect(() => {
    if (!awarenessRef.current) return;
    awarenessRef.current.setLocalStateField("user", {
      id: currentUser.id,
      name: currentUser.name,
      color: currentUser.color,
      colorLight: currentUser.colorLight,
    });
  }, [currentUser]);

  // Compile LaTeX Document
    // Compile LaTeX Document
  const handleCompile = useCallback(async () => {
    if (!ytextRef.current || isCompiling) return;

    const code = ytextRef.current.toString();
    if (!code.trim()) return;

    setIsCompiling(true);

    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const contentType = res.headers.get("content-type") || "";

      if (res.ok && contentType.includes("pdf")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);

        setCompileResult({
          success: true,
          pdfUrl: url,
        });

        setMobileTab("pdf");
      } else {
        const data = await res.json().catch(() => null);

        if (res.ok && (data?.pdfUrl || data?.pdfBase64 || data?.url)) {
          const url =
            data.pdfUrl ||
            data.url ||
            `data:application/pdf;base64,${data.pdfBase64}`;

          setCompileResult({
            success: true,
            pdfUrl: url,
            log: data.log,
          });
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
    }
  }, [isCompiling]);


  // Auto-compile starter document on initial load (only once)
  const hasInitialCompiledRef = useRef(false);

  useEffect(() => {
    if (!roomId || hasInitialCompiledRef.current) return;

    const timer = setTimeout(() => {
      hasInitialCompiledRef.current = true;
      handleCompile();
    }, 1200);

    return () => clearTimeout(timer);
  }, [roomId]);


  // Handle Room Name rename
  const handleRoomNameChange = (newName: string) => {
    setRoomName(newName);
    if (roomId) {
      fetch(`/api/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      }).catch(() => { });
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

  // Download compiled PDF file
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
    setTimeout(() => handleCompile(), 300);
  };

  // Create brand new room
  const handleCreateNewRoom = () => {
    const newId = crypto.randomUUID();
    window.location.href = `/?room=${newId}`;
  };

  // Track word count
  const handleContentChange = (content: string) => {
    const words = content.trim().split(/\s+/).filter(Boolean).length;
    setWordCount(words);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0a0a0a] text-neutral-200">
      {/* Top Header */}
      <Header
        roomName={roomName}
        onRoomNameChange={handleRoomNameChange}
        peers={peers}
        currentUser={currentUser}
        connectionStatus={connectionStatus}
        isCompiling={isCompiling}
        onCompile={handleCompile}
        onDownloadTex={handleDownloadTex}
        onDownloadPdf={handleDownloadPdf}
        hasPdf={Boolean(compileResult?.pdfUrl)}
        onOpenShare={() => setIsShareOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenTemplates={() => setIsTemplatesOpen(true)}
      />

      {/* Mobile Tab Switcher */}
      <div className="flex md:hidden h-9 items-center justify-around border-b border-neutral-800 bg-[#121212] px-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-1.5 text-center transition-colors ${mobileTab === "editor"
              ? "border-b-2 border-white text-white font-semibold"
              : "text-neutral-400"
            }`}
        >
          LaTeX Editor
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("pdf")}
          className={`flex-1 py-1.5 text-center transition-colors ${mobileTab === "pdf"
              ? "border-b-2 border-white text-white font-semibold"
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
          className={`min-w-0 flex-1 md:w-1/2 flex-col border-r border-neutral-800/80 ${
            mobileTab === "editor" ? "flex" : "hidden md:flex"
          }`}
        >
          <EditorToolbar editorView={editorViewRef.current} />
          <div className="flex-1 overflow-hidden">
            {ytextRef.current && awarenessRef.current ? (
              <Editor
                ytext={ytextRef.current}
                awareness={awarenessRef.current}
                onCompile={handleCompile}
                onCursorChange={(line, col) => setCursorPos({ line, col })}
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
          className={`min-w-0 flex-1 md:w-1/2 flex-col ${
            mobileTab === "pdf" ? "flex" : "hidden md:flex"
          }`}
        >
          <PdfViewer
            compileResult={compileResult}
            isCompiling={isCompiling}
            onCompile={handleCompile}
            onJumpToLine={handleJumpToLine}
          />
        </div>
      </div>


      {/* Footer */}
      <Footer
        peers={peers}
        currentUser={currentUser}
        syncState={syncState}
        cursorPos={cursorPos}
        wordCount={wordCount}
      />

      {/* Modals */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        roomId={roomId}
        onCreateNewRoom={handleCreateNewRoom}
        peersCount={peers.length}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        currentUser={currentUser}
        onUpdateUser={(updated) => {
          setCurrentUser(updated);
          saveUser(updated);
        }}
        supabaseConfig={supabaseConfig}
        onUpdateSupabaseConfig={(updated) => {
          setSupabaseConfig(updated);
          saveSupabaseConfig(updated);
        }}
      />

      <TemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />
    </div>
  );
}
