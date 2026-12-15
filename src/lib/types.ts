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
