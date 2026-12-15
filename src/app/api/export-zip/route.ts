import { NextRequest } from "next/server";
import JSZip from "jszip";
import { getAuthUser } from "@/lib/auth";
import { getRoomForMember, isValidRoomCode } from "@/lib/rooms";
import { DEFAULT_LATEX_CODE } from "@/lib/templates";
import { listRoomFilesWithContent } from "@/lib/files";

export const dynamic = "force-dynamic";

/**
 * GET /api/export-zip?room=<code>
 * Builds a ZIP with the room's *source* artifacts (main.tex + README).
 * Compiled PDFs are never stored server-side: compilation happens per-user.
 */
export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "UNAUTHORIZED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const roomId = (new URL(req.url).searchParams.get("room") || "").toLowerCase();
  if (!roomId || !isValidRoomCode(roomId)) {
    return new Response(JSON.stringify({ error: "Invalid room code" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const access = await getRoomForMember(roomId, user);
  if (!access) {
    return new Response(JSON.stringify({ error: "NOT_MEMBER" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const snapshot = access.room.snapshot || DEFAULT_LATEX_CODE;
    const safeName =
      (access.room.name || "document").replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 60) ||
      "document";

    const zip = new JSZip();
    zip.file(`${safeName}.tex`, snapshot);

    // Attached room files (images, .bib, ...) — everything needed to compile locally.
    const attached = await listRoomFilesWithContent(roomId);
    for (const f of attached) {
      zip.file(f.name, Buffer.from(f.dataB64, "base64"));
    }

    zip.file(
      "README.txt",
      [
        "TeXSpace project export",
        `Room: ${roomId}`,
        `Exported by: ${user.username}`,
        `Date: ${new Date().toISOString()}`,
        "",
        "Compile with XeLaTeX:  latexmk -xelatex -interaction=nonstopmode " + safeName + ".tex",
        attached.length > 0
          ? `Attached files (${attached.length}): ` + attached.map((f) => f.name).join(", ")
          : "No attached files.",
      ].join("\n")
    );

    const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename=${safeName}.zip`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error building zip";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
