import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { files } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/**
 * GET /api/rooms/[roomId]/files/[fileId] → raw file content (members only).
 * Useful for previewing/downloading the uploaded file.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ roomId: string; fileId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { roomId, fileId } = await context.params;
    if (!isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }
    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.roomId, roomId), eq(files.id, fileId)))
      .limit(1);

    if (!file) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    const bytes = Buffer.from(file.dataB64, "base64");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${encodeURIComponent(file.name)}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    console.error("get file error:", err);
    return NextResponse.json({ error: "FILE_FETCH_ERROR" }, { status: 500 });
  }
}
