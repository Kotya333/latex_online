import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { files } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";
import {
  canAddFile,
  fileExists,
  guessMimeType,
  listRoomFiles,
  roomFileUsage,
  sanitizeFileName,
} from "@/lib/files";
import { MAX_FILE_BYTES } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/rooms/[roomId]/files → list of uploaded files (metadata only).
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { roomId } = await context.params;
    if (!isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }
    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const roomFiles = await listRoomFiles(roomId);
    return NextResponse.json({
      files: roomFiles.sort((a, b) => a.name.localeCompare(b.name)),
    });
  } catch (err) {
    console.error("list files error:", err);
    return NextResponse.json({ error: "FILES_LIST_ERROR" }, { status: 500 });
  }
}

/**
 * POST /api/rooms/[roomId]/files → upload one file (JSON body: { name, dataB64 }).
 * Any room member may upload. Same-name files are rejected (delete first).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { roomId } = await context.params;
    if (!isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }
    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    }

    const name = sanitizeFileName((body as { name?: unknown }).name);
    if (!name) {
      return NextResponse.json(
        {
          error: "INVALID_FILE_NAME",
          message:
            "File name must use letters, digits, dots, dashes or underscores (max 120 chars, no leading dot).",
        },
        { status: 400 }
      );
    }

    const dataB64 = (body as { dataB64?: unknown }).dataB64;
    if (typeof dataB64 !== "string" || !dataB64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(dataB64)) {
      return NextResponse.json({ error: "INVALID_FILE_DATA" }, { status: 400 });
    }

    const size = Math.floor((dataB64.length * 3) / 4);
    if (size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error: "FILE_TOO_LARGE",
          message: `File is too large (max ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB).`,
        },
        { status: 413 }
      );
    }

    const existing = await fileExists(roomId, name);
    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: "FILE_EXISTS",
          message: `A file named "${name}" already exists. Delete it first or rename the new one.`,
        },
        { status: 409 }
      );
    }

    const usage = await roomFileUsage(roomId);
    const limitError = canAddFile(usage, size);
    if (limitError) {
      return NextResponse.json(
        { error: "ROOM_STORAGE_LIMIT", message: limitError },
        { status: 413 }
      );
    }

    const id = randomUUID().replace(/-/g, "").slice(0, 24);
    await db.insert(files).values({
      id,
      roomId,
      name,
      mimeType: guessMimeType(name),
      size,
      dataB64,
      uploadedBy: user.id,
    });

    return NextResponse.json(
      {
        file: {
          id,
          name,
          mimeType: guessMimeType(name),
          size,
          uploadedBy: user.id,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("upload file error:", err);
    return NextResponse.json({ error: "FILES_UPLOAD_ERROR" }, { status: 500 });
  }
}

/**
 * DELETE /api/rooms/[roomId]/files?id=... → delete one file (uploader, room owner, or any member).
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { roomId } = await context.params;
    if (!isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }
    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const fileId = req.nextUrl.searchParams.get("id");
    if (!fileId) {
      return NextResponse.json({ error: "MISSING_FILE_ID" }, { status: 400 });
    }

    const deleted = await db
      .delete(files)
      .where(and(eq(files.roomId, roomId), eq(files.id, fileId)))
      .returning({ id: files.id, name: files.name });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    return NextResponse.json({ deleted: deleted[0] });
  } catch (err) {
    console.error("delete file error:", err);
    return NextResponse.json({ error: "FILES_DELETE_ERROR" }, { status: 500 });
  }
}
