import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rooms, members, users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, getRoomUpdates, isValidRoomCode } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/**
 * GET /api/rooms/[roomId] → room info + members + full Yjs update log (for members only).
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
    if (!roomId || !isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }

    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const roomUpdates = await getRoomUpdates(roomId);

    const roomMembers = await db
      .select({
        id: users.id,
        username: users.username,
        color: users.color,
        role: members.role,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.roomId, roomId));

    const [owner] = room.ownerId
      ? await db
          .select({ username: users.username })
          .from(users)
          .where(eq(users.id, room.ownerId))
          .limit(1)
      : [];

    return NextResponse.json({
      room: {
        id: room.id,
        name: room.name,
        ownerId: room.ownerId,
        ownerName: owner?.username ?? null,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
      },
      members: roomMembers,
      updates: roomUpdates,
    });
  } catch (err: unknown) {
    console.error("DB ERROR", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/rooms/[roomId] → rename room / save snapshot (members only).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { roomId } = await context.params;
    if (!roomId || !isValidRoomCode(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }

    const isMember = await getMembership(roomId, user.id);
    if (!isMember) {
      return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
    }

    const body = await req.json();
    const { name, snapshot } = body ?? {};

    const updateValues: Partial<{ name: string; snapshot: string; updatedAt: Date }> = {
      updatedAt: new Date(),
    };

    if (typeof name === "string" && name.trim()) {
      updateValues.name = name.trim().slice(0, 200);
    }
    if (typeof snapshot === "string") {
      updateValues.snapshot = snapshot;
    }

    const [updatedRoom] = await db
      .update(rooms)
      .set(updateValues)
      .where(eq(rooms.id, roomId))
      .returning();

    if (!updatedRoom) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    return NextResponse.json({ room: updatedRoom });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
