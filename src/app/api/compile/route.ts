import { NextRequest, NextResponse } from "next/server";
import { isValidRoomCode, getMembership } from "@/lib/rooms";
import { listRoomFilesWithContent } from "@/lib/files";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type CompilerEngine = "xelatex" | "pdflatex" | "lualatex";

const ALLOWED_COMPILERS: CompilerEngine[] = ["xelatex", "pdflatex", "lualatex"];
const DEFAULT_COMPILER: CompilerEngine = "xelatex";

interface CompileRequest {
  code: string;
  compiler?: string;
  roomId?: string;
  resources?: Array<{
    main?: boolean;
    path?: string;
    content: string;
  }>;
}

interface RoomFileResource {
  name: string;
  dataB64: string;
}

function normalizeCompiler(value: unknown): CompilerEngine {
  if (typeof value === "string" && (ALLOWED_COMPILERS as string[]).includes(value)) {
    return value as CompilerEngine;
  }
  return DEFAULT_COMPILER;
}

interface ParsedIssue {
  line?: number;
  message: string;
  raw?: string;
}

function parseLatexLog(log: string): ParsedIssue[] {
  const issues: ParsedIssue[] = [];
  const lines = log.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const matchLineError = line.match(/(?:\.\/)?__main_document__\.tex:(\d+):\s*(.+)/);
    if (matchLineError) {
      issues.push({
        line: parseInt(matchLineError[1], 10),
        message: matchLineError[2].trim(),
        raw: line,
      });
      continue;
    }

    if (line.startsWith("! ")) {
      let message = line.slice(2).trim();
      let lineNum: number | undefined;

      for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
        const lineMatch = lines[j].match(/^l\.(\d+)\s*(.*)/);
        if (lineMatch) {
          lineNum = parseInt(lineMatch[1], 10);
          if (lineMatch[2].trim()) {
            message += ` (${lineMatch[2].trim()})`;
          }
          break;
        }
      }

      issues.push({
        line: lineNum,
        message,
        raw: line,
      });
    }
  }

  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.line || 0}:${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
/**
 * Minimal POSIX (ustar) tar writer — lets us send the main .tex plus attached
 * room files (images, .bib, ...) to latexonline.cc in a single archive.
 */
function tarHeader(name: string, size: number): Uint8Array {
  const header = new Uint8Array(512);
  const enc = new TextEncoder();
  const put = (str: string, offset: number) => {
    const bytes = enc.encode(str);
    header.set(bytes.subarray(0, 100), offset);
  };
  put(name, 0);
  put("0000644\0", 100);
  put("0000000\0", 108);
  put("0000000\0", 116);
  put(size.toString(8).padStart(11, "0") + "\0", 124);
  put(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136);
  // checksum: spaces during calculation
  for (let i = 148; i < 156; i++) header[i] = 0x20;
  header[156] = 0x30; // '0' = regular file
  put("ustar\0", 257);
  put("00", 263);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  put(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  return header;
}

function buildTar(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const entry of entries) {
    chunks.push(tarHeader(entry.name, entry.data.length));
    chunks.push(entry.data);
    const pad = (512 - (entry.data.length % 512)) % 512;
    if (pad > 0) chunks.push(new Uint8Array(pad));
  }
  chunks.push(new Uint8Array(1024)); // end-of-archive marker
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function compileWithLatexOnline(
  code: string,
  compiler: string,
  roomFiles: RoomFileResource[] = []
) {
  // With attached files we must send the whole "project" as a tar archive.
  if (roomFiles.length > 0) {
    const enc = new TextEncoder();
    const entries: Array<{ name: string; data: Uint8Array }> = [
      { name: "main.tex", data: enc.encode(code) },
    ];
    for (const f of roomFiles) {
      entries.push({ name: f.name, data: new Uint8Array(Buffer.from(f.dataB64, "base64")) });
    }
    const tar = buildTar(entries);
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(tar)], { type: "application/x-tar" }), "project.tar");
    const url = new URL("https://latexonline.cc/data");
    url.searchParams.set("target", "main.tex");
    url.searchParams.set("command", compiler);

    const res = await fetch(url.toString(), { method: "POST", body: form });
    const contentType = res.headers.get("content-type") || "";
    if (res.ok && contentType.includes("pdf")) {
      return { ok: true as const, pdfBuffer: await res.arrayBuffer() };
    }
    const errorText = await res.text().catch(() => "");
    return { ok: false as const, log: errorText };
  }

  const baseUrl = "https://latexonline.cc" + "/compile";
  const url = new URL(baseUrl);
  url.searchParams.set("text", code);
  url.searchParams.set("command", compiler);

  const res = await fetch(url.toString(), { method: "GET" });
  const contentType = res.headers.get("content-type") || "";

  if (res.ok && contentType.includes("pdf")) {
    return { ok: true as const, pdfBuffer: await res.arrayBuffer() };
  }

  const errorText = await res.text().catch(() => "");
  return { ok: false as const, log: errorText };
}


export async function POST(req: NextRequest) {
  try {
    const body: CompileRequest = await req.json();
    const { code, resources = [], roomId } = body;
    const compiler = normalizeCompiler(body.compiler);

    // Attached room files (images, .bib, ...) become compile resources.
    let roomFiles: RoomFileResource[] = [];
    if (typeof roomId === "string" && isValidRoomCode(roomId)) {
      const user = await getAuthUser();
      if (user && (await getMembership(roomId, user.id))) {
        roomFiles = await listRoomFilesWithContent(roomId);
      }
    }

    if (!code || typeof code !== "string") {
      return NextResponse.json(
        { error: "Missing or invalid 'code' field" },
        { status: 400 }
      );
    }

    const payload = {
      compiler,
      resources: [
        {
          main: true,
          content: code,
        },
        ...resources.filter((r) => !r.main),
        ...roomFiles.map((f) => ({
          path: f.name,
          file: f.dataB64,
        })),
      ],
    };

    const upstreamResponse = await fetch("https://latex.ytotech.com/builds/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const contentType = upstreamResponse.headers.get("content-type") || "";

    if (upstreamResponse.ok && contentType.includes("pdf")) {
      const pdfBuffer = await upstreamResponse.arrayBuffer();
      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": "inline; filename=document.pdf",
          "Cache-Control": "no-store",
        },
      });
    }

    const errorJson = await upstreamResponse.json().catch(() => null);

    // Если основной сервер превысил квоту — переключаемся на запасной latexonline.cc
    if (errorJson?.error === "QUOTA_EXCEEDED" || upstreamResponse.status === 429) {
      const fallback = await compileWithLatexOnline(code, compiler, roomFiles);
      if (fallback.ok) {
        return new NextResponse(fallback.pdfBuffer, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": "inline; filename=document.pdf",
            "Cache-Control": "no-store",
          },
        });
      }

      const fallbackIssues = parseLatexLog(fallback.log);
      return NextResponse.json(
        {
          success: false,
          error: "COMPILATION_ERROR",
          log: fallback.log || "Compilation failed on fallback server.",
          issues: fallbackIssues,
        },
        { status: 400 }
      );
    }

    let rawLog = "";
    if (errorJson && typeof errorJson === "object") {
      if (errorJson.log_files && errorJson.log_files["__main_document__.log"]) {
        rawLog = errorJson.log_files["__main_document__.log"];
      } else if (errorJson.logs) {
        rawLog = errorJson.logs;
      }
    }

    const issues = parseLatexLog(rawLog);

    return NextResponse.json(
      {
        success: false,
        error: errorJson?.error || "COMPILATION_ERROR",
        log: rawLog || "Compilation failed with unknown error.",
        issues,
      },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal compilation proxy error";
    return NextResponse.json(
      {
        success: false,
        error: "PROXY_ERROR",
        log: `Error connecting to LaTeX compiler service: ${message}`,
        issues: [],
      },
      { status: 502 }
    );
  }
}
