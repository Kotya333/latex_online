import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt, desc, asc } from "drizzle-orm";
import { db } from "@/db";
import { updates, rooms as roomsTable } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";
import { roomEventHub } from "@/lib/room-events";

export const dynamic = "force-dynamic";

const MAX_UPDATE_B64 = 2 * 1024 * 1024; // 2 MB safety cap per delta

/**
 * GET /api/rooms/[roomId]/updates?since=<id>
 * Returns updates newer than `since` (all updates when `since` is omitted/0).
 */
export async function GET(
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
    if (!(await getMembership(roomId, user.id))) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const url = new URL(req.url);
    const sinceParam = url.searchParams.get("since");
    const sinceId = sinceParam ? parseInt(sinceParam, 10) || 0 : 0;

    const condition =
      sinceId > 0
        ? and(eq(updates.roomId, roomId), gt(updates.id, sinceId))
        : eq(updates.roomId, roomId);

    const roomUpdates = await db
      .select({
        id: updates.id,
        updateB64: updates.updateB64,
        clientId: updates.clientId,
        createdAt: updates.createdAt,
      })
      .from(updates)
      .where(condition)
      .orderBy(asc(updates.id));

    return NextResponse.json({ updates: roomUpdates });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/rooms/[roomId]/updates → append a Yjs delta (members only).
 * Body: { updateB64, clientId }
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
    if (!(await getMembership(roomId, user.id))) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const body = await req.json();
    const { updateB64, clientId } = body ?? {};

    if (!updateB64 || typeof updateB64 !== "string" || updateB64.length > MAX_UPDATE_B64) {
      return NextResponse.json({ error: "Missing updateB64 string" }, { status: 400 });
    }

    const [inserted] = await db
      .insert(updates)
      .values({
        roomId,
        updateB64,
        clientId: typeof clientId === "string" ? clientId.slice(0, 64) : null,
      })
      .returning();

    // Touch room.updated_at so the dashboard sorts by recent activity
    await db
      .update(roomsTable)
      .set({ updatedAt: new Date() })
      .where(eq(roomsTable.id, roomId));

    // Notify SSE subscribers (works on single-process Node hosts)
    roomEventHub.emit(roomId, {
      type: "update",
      id: inserted.id,
      updateB64: inserted.updateB64,
      clientId: inserted.clientId || undefined,
    });

    return NextResponse.json({
      success: true,
      id: inserted.id,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
