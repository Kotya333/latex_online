import { NextRequest, NextResponse } from "next/server";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { rooms, members, users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from "@/lib/rooms";
import { DEFAULT_LATEX_CODE } from "@/lib/templates";

export const dynamic = "force-dynamic";

/**
 * GET /api/rooms → projects of the current user (dashboard).
 */
export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const rows = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        ownerId: rooms.ownerId,
        updatedAt: rooms.updatedAt,
        role: members.role,
        ownerName: users.username,
        memberCount: sql<number>`(
          select count(*)::int from texspace_members m2 where m2.room_id = ${rooms.id}
        )`,
      })
      .from(members)
      .innerJoin(rooms, eq(rooms.id, members.roomId))
      .leftJoin(users, eq(users.id, rooms.ownerId))
      .where(eq(members.userId, user.id))
      .orderBy(desc(rooms.updatedAt));

    return NextResponse.json({ projects: rows });
  } catch (err: unknown) {
    console.error("List rooms error:", err);
    return NextResponse.json({ error: "Failed to load projects" }, { status: 500 });
  }
}

/**
 * POST /api/rooms → create a new project room.
 * Body: { name?: string, code?: string } — optional preferred code (e.g. from ?room=).
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const name =
      typeof body?.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : "Untitled Document";

    let code = normalizeRoomCode(typeof body?.code === "string" ? body.code : "");
    if (code) {
      if (!isValidRoomCode(code)) {
        return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
      }
      const existing = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, code))
        .limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ error: "ROOM_EXISTS" }, { status: 409 });
      }
    } else {
      // Generate a unique short code (retry on the off-chance of collision)
      for (let attempt = 0; attempt < 5 && !code; attempt++) {
        const candidate = generateRoomCode(8);
        const existing = await db
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, candidate))
          .limit(1);
        if (existing.length === 0) code = candidate;
      }
      if (!code) {
        return NextResponse.json({ error: "Could not allocate room code" }, { status: 500 });
      }
    }

    const [room] = await db
      .insert(rooms)
      .values({
        id: code,
        name,
        snapshot: DEFAULT_LATEX_CODE,
        ownerId: user.id,
      })
      .returning();

    await db
      .insert(members)
      .values({ roomId: code, userId: user.id, role: "owner" })
      .onConflictDoNothing();

    return NextResponse.json({ room });
  } catch (err: unknown) {
    console.error("Create room error:", err);
    return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
  }
}
