"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  Upload,
  Trash2,
  Paperclip,
  FileImage,
  FileText,
  Loader2,
  AlertCircle,
  Download,
} from "lucide-react";
import { RoomFile, MAX_FILE_BYTES, MAX_FILES_PER_ROOM, MAX_TOTAL_FILE_BYTES } from "@/lib/types";

interface FilesModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  onFilesChanged?: () => void;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("read error"));
    reader.readAsDataURL(file);
  });
}

export default function FilesModal({
  isOpen,
  onClose,
  roomId,
  onFilesChanged,
}: FilesModalProps) {
  // null = not loaded yet (shows the loading spinner)
  const [files, setFiles] = useState<RoomFile[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  const load = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}/files`);
      if (!res.ok) return;
      const data = await res.json();
      setFiles(Array.isArray(data.files) ? data.files : []);
    } catch {
      // ignore transient errors
    }
  }, [roomId]);

  useEffect(() => {
    if (!isOpen || !roomId) return;
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}/files`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setFiles(Array.isArray(data.files) ? data.files : []);
      } catch {
        // ignore transient errors
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, roomId]);

  const uploadOne = async (file: File): Promise<string | null> => {
    if (file.size > MAX_FILE_BYTES) {
      return `"${file.name}" is too large (max ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB).`;
    }
    const dataB64 = await fileToBase64(file);
    const res = await fetch(`/api/rooms/${roomId}/files`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, dataB64 }),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.message || data?.error || `Upload failed (${res.status})`;
  };

  const handleFiles = async (list: FileList | File[]) => {
    const items = Array.from(list);
    if (items.length === 0) return;
    setUploading(true);
    setError(null);
    const errors: string[] = [];
    for (const f of items) {
      try {
        const err = await uploadOne(f);
        if (err) errors.push(err);
      } catch {
        errors.push(`"${f.name}": upload failed.`);
      }
    }
    await load();
    onFilesChanged?.();
    setUploading(false);
    if (errors.length > 0) setError(errors.join(" "));
  };

  const handleDelete = async (file: RoomFile) => {
    setDeletingId(file.id);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomId}/files?id=${encodeURIComponent(file.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError(`Failed to delete "${file.name}".`);
      } else {
        await load();
        onFilesChanged?.();
      }
    } catch {
      setError(`Failed to delete "${file.name}".`);
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  const loading = files === null;
  const fileList = files ?? [];
  const totalBytes = fileList.reduce((acc, f) => acc + (f.size || 0), 0);
  const isImage = (f: RoomFile) => f.mimeType?.startsWith("image/");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-neutral-800 bg-[#141414] text-neutral-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 px-5 py-3.5">
          <div className="flex items-center space-x-2">
            <Paperclip className="h-4 w-4 text-neutral-400" />
            <h3 className="text-sm font-semibold text-white">Project files</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              onClose();
            }}
            className="rounded p-1 text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="mb-3 text-xs leading-relaxed text-neutral-400">
            Upload images, <span className="font-mono text-neutral-300">.bib</span>,{" "}
            <span className="font-mono text-neutral-300">.sty</span> or extra{" "}
            <span className="font-mono text-neutral-300">.tex</span> files. They are added to every
            compilation automatically — just reference them in your document, e.g.{" "}
            <span className="font-mono text-neutral-300">\includegraphics&#123;logo.png&#125;</span>.
          </p>

          {/* Drop zone */}
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              dragDepthRef.current += 1;
              setIsDragging(true);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={(e) => {
              e.preventDefault();
              dragDepthRef.current -= 1;
              if (dragDepthRef.current <= 0) {
                dragDepthRef.current = 0;
                setIsDragging(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              dragDepthRef.current = 0;
              setIsDragging(false);
              if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
              isDragging
                ? "border-blue-500 bg-blue-500/10"
                : "border-neutral-700 bg-[#0e0e0e]"
            }`}
          >
            <Upload className="mb-2 h-5 w-5 text-neutral-500" />
            <p className="text-xs text-neutral-400">
              Drag &amp; drop files here, or
            </p>
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="mt-2 flex items-center space-x-1.5 rounded-md bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{uploading ? "Uploading…" : "Choose files"}</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <p className="mt-3 text-[11px] text-neutral-500">
              Names: letters, digits, <span className="font-mono">. _ -</span> · max{" "}
              {Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB per file
            </p>
          </div>

          {error && (
            <div className="mt-3 flex items-start space-x-2 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* File list */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] text-neutral-500">
              <span>
                {fileList.length} / {MAX_FILES_PER_ROOM} files
              </span>
              <span>
                {formatBytes(totalBytes)} / {Math.round(MAX_TOTAL_FILE_BYTES / (1024 * 1024))} MB
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-6 text-xs text-neutral-500">
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Loading…
              </div>
            ) : fileList.length === 0 ? (
              <div className="rounded-lg border border-neutral-800/60 px-4 py-6 text-center text-xs text-neutral-500">
                No files yet. Uploaded files will appear here and be available during compilation.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {fileList.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-center justify-between rounded-md border border-neutral-800/70 bg-[#0e0e0e] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center space-x-2.5">
                      {isImage(f) ? (
                        <FileImage className="h-4 w-4 flex-shrink-0 text-emerald-400" />
                      ) : (
                        <FileText className="h-4 w-4 flex-shrink-0 text-blue-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs text-neutral-200">{f.name}</p>
                        <p className="text-[10px] text-neutral-500">{formatBytes(f.size)}</p>
                      </div>
                    </div>
                    <div className="ml-2 flex flex-shrink-0 items-center space-x-1">
                      <a
                        href={`/api/rooms/${roomId}/files/${f.id}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Open file"
                        className="rounded p-1.5 text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDelete(f)}
                        disabled={deletingId === f.id}
                        title="Delete file"
                        className="rounded p-1.5 text-neutral-500 transition-colors hover:bg-red-950/60 hover:text-red-300 disabled:opacity-50"
                      >
                        {deletingId === f.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-neutral-800/80 px-5 py-3">
          <p className="text-[11px] text-neutral-500">
            Files are shared with everyone in this room.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
