import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rooms, members, users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";
import { listRoomFiles } from "@/lib/files";

export const dynamic = "force-dynamic";

/**
 * Lightweight endpoint polled by the editor to refresh room name + member list
 * (who joined the room) without downloading the whole update log.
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

    const [room] = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        ownerId: rooms.ownerId,
        updatedAt: rooms.updatedAt,
      })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);

    if (!room) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }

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

    const roomFiles = await listRoomFiles(roomId);

    return NextResponse.json({
      room,
      members: roomMembers,
      files: roomFiles
        .map((f) => ({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          size: f.size,
          uploadedBy: f.uploadedBy,
          createdAt: f.createdAt,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  } catch (err: unknown) {
    console.error("Room meta error:", err);
    return NextResponse.json({ error: "Failed to load room info" }, { status: 500 });
  }
}
