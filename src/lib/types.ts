export interface UserPresence {
  id: string;
  name: string;
  color: string;
  colorLight: string;
}

export interface RoomData {
  id: string;
  name: string;
  snapshot: string;
  createdAt?: string;
  updatedAt?: string;
}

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

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  enabled: boolean;
}
