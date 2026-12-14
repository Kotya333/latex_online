import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { updates, rooms } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/**
 * Combined polling endpoint used when Supabase Realtime is not configured:
 * returns new updates (id > since), latest update id, room name and updated_at.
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
    const since = parseInt(url.searchParams.get("since") || "0", 10) || 0;

    // since=0 → the client needs the whole log (e.g. recovery after offline);
    // since>0 → only newer deltas. Cursor advances on the client as it applies.
    const whereClause =
      since > 0
        ? and(eq(updates.roomId, roomId), gt(updates.id, since))
        : eq(updates.roomId, roomId);

    const newUpdates = await db
      .select({
        id: updates.id,
        updateB64: updates.updateB64,
        clientId: updates.clientId,
      })
      .from(updates)
      .where(whereClause)
      .orderBy(asc(updates.id))
      .limit(500);

    const [latest] = await db
      .select({ id: updates.id })
      .from(updates)
      .where(eq(updates.roomId, roomId))
      .orderBy(desc(updates.id))
      .limit(1);

    const [room] = await db
      .select({ name: rooms.name, updatedAt: rooms.updatedAt })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);

    return NextResponse.json({
      updates: newUpdates,
      latestId: latest?.id ?? 0,
      roomName: room?.name ?? null,
      updatedAt: room?.updatedAt ?? null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
