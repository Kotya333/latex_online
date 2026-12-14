import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { rooms, members, users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { addMember, getMembership, isValidRoomCode, normalizeRoomCode } from "@/lib/rooms";

export const dynamic = "force-dynamic";

async function lookupRoom(code: string) {
  const rows = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      ownerId: rooms.ownerId,
      ownerName: users.username,
      memberCount: sql<number>`(
        select count(*)::int from texspace_members m2 where m2.room_id = ${rooms.id}
      )`,
    })
    .from(rooms)
    .leftJoin(users, eq(users.id, rooms.ownerId))
    .where(eq(rooms.id, code))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * GET /api/rooms/join?code=... → preview a room before joining (does not join).
 */
export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const code = normalizeRoomCode(new URL(req.url).searchParams.get("code"));
  if (!code || !isValidRoomCode(code)) {
    return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
  }

  const room = await lookupRoom(code);
  if (!room) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const isMember = await getMembership(code, user.id);
  return NextResponse.json({ room, isMember });
}

/**
 * POST /api/rooms/join → join a room by code. Body: { code }.
 * Anyone with the code (and an account) may join — like a shared link.
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const code = normalizeRoomCode(typeof body?.code === "string" ? body.code : "");
    if (!code || !isValidRoomCode(code)) {
      return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
    }

    const room = await lookupRoom(code);
    if (!room) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    await addMember(code, user.id, "editor");
    const updated = await lookupRoom(code);
    return NextResponse.json({ room: updated ?? room, joined: true });
  } catch (err: unknown) {
    console.error("Join room error:", err);
    return NextResponse.json({ error: "Failed to join room" }, { status: 500 });
  }
}
