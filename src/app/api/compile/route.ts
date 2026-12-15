import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type CompilerEngine = "xelatex" | "pdflatex" | "lualatex";

const ALLOWED_COMPILERS: CompilerEngine[] = ["xelatex", "pdflatex", "lualatex"];
const DEFAULT_COMPILER: CompilerEngine = "xelatex";

interface CompileRequest {
  code: string;
  compiler?: string;
  resources?: Array<{
    main?: boolean;
    path?: string;
    content: string;
  }>;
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
async function compileWithLatexOnline(code: string, compiler: string) {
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
    const { code, resources = [] } = body;
    const compiler = normalizeCompiler(body.compiler);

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
      const fallback = await compileWithLatexOnline(code, compiler);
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
