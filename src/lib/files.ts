import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { files } from "@/db/schema";
import {
  MAX_FILE_NAME_LENGTH,
  MAX_FILES_PER_ROOM,
  MAX_TOTAL_FILE_BYTES,
} from "@/lib/types";

/** Allowed characters in uploaded file names (keeps LaTeX paths sane). */
const NAME_RE = /^[a-zA-Z0-9._-]+$/;

export const BLOCKED_EXTENSIONS = [
  ".exe", ".dll", ".bat", ".cmd", ".com", ".msi", ".sh", ".ps1",
  ".php", ".js", ".mjs", ".cjs", ".html", ".htm", ".svg",
];

export function sanitizeFileName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Reject path traversal / directory components outright instead of silently
  // "fixing" them (a name like "../evil.png" must not turn into "evil.png").
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) return null;
  let name = raw.trim();
  if (!name || name.length > MAX_FILE_NAME_LENGTH) return null;
  if (name === "." || name === ".." || name.startsWith(".")) return null;
  if (!NAME_RE.test(name)) return null;
  const lower = name.toLowerCase();
  if (BLOCKED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return null;
  return name;
}

export function guessMimeType(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".eps")) return "application/postscript";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".tex")) return "text/x-tex";
  if (lower.endsWith(".bib")) return "text/x-bibtex";
  if (lower.endsWith(".sty")) return "text/x-tex";
  if (lower.endsWith(".cls")) return "text/x-tex";
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

/** Metadata for all files in a room (no content). */
export async function listRoomFiles(roomId: string) {
  return db
    .select({
      id: files.id,
      name: files.name,
      mimeType: files.mimeType,
      size: files.size,
      uploadedBy: files.uploadedBy,
      createdAt: files.createdAt,
    })
    .from(files)
    .where(eq(files.roomId, roomId));
}

/** Metadata + Base64 content for all files in a room (for compiling). */
export async function listRoomFilesWithContent(roomId: string) {
  return db
    .select({
      name: files.name,
      dataB64: files.dataB64,
    })
    .from(files)
    .where(eq(files.roomId, roomId));
}

export async function roomFileUsage(roomId: string) {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      totalBytes: sql<number>`coalesce(sum(size), 0)::bigint`,
    })
    .from(files)
    .where(eq(files.roomId, roomId));
  return {
    count: Number(row?.count ?? 0),
    totalBytes: Number(row?.totalBytes ?? 0),
  };
}

export function canAddFile(usage: { count: number; totalBytes: number }, size: number) {
  if (usage.count >= MAX_FILES_PER_ROOM) {
    return `Too many files in this room (max ${MAX_FILES_PER_ROOM}). Delete something first.`;
  }
  if (usage.totalBytes + size > MAX_TOTAL_FILE_BYTES) {
    const mb = Math.round(MAX_TOTAL_FILE_BYTES / (1024 * 1024));
    return `Room storage limit exceeded (max ${mb} MB total). Delete something first.`;
  }
  return null;
}

export function fileExists(roomId: string, name: string) {
  return db
    .select({ id: files.id })
    .from(files)
    .where(and(eq(files.roomId, roomId), eq(files.name, name)))
    .limit(1);
}
