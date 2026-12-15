export interface AuthUser {
  id: string;
  username: string;
  color: string;
}

export interface UserPresence {
  id: string;
  name: string;
  color: string;
  colorLight: string;
  compiling?: boolean;
}

export interface RoomMember {
  id: string;
  username: string;
  color: string;
  role: string;
}

export interface RoomData {
  id: string;
  name: string | null;
  snapshot?: string;
  ownerId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectSummary {
  id: string;
  name: string | null;
  role: string;
  ownerId: string | null;
  ownerName: string | null;
  memberCount: number;
  updatedAt: string;
}

export type CompilerEngine = "xelatex" | "pdflatex" | "lualatex";

export interface CompileIssue {
  line?: number;
  message: string;
  raw?: string;
}

export interface CompileResult {
  success: boolean;
  pdfUrl?: string;
  error?: string;
  log?: string;
  issues?: CompileIssue[];
}

export interface RoomFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
  createdAt?: string;
}

/**
 * Hard limits for room file uploads.
 * Vercel caps serverless request bodies at ~4.5 MB and uploads travel as
 * Base64 JSON (+33%), so 2 MB per file keeps requests safely under the cap.
 */
export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
export const MAX_FILES_PER_ROOM = 30;
export const MAX_TOTAL_FILE_BYTES = 8 * 1024 * 1024; // 8 MB per room
export const MAX_FILE_NAME_LENGTH = 120;
