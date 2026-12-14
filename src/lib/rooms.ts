import "server-only";
import { randomBytes } from "crypto";
import { eq, and, asc } from "drizzle-orm";
import { db } from "@/db";
import { rooms, members, updates } from "@/db/schema";
import { AuthUser } from "@/lib/types";

// Unambiguous lowercase alphanumerics (no 0/O, 1/l/i) → easy to dictate/type.
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateRoomCode(length = 8): string {
  const bytes = randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Accepts full URLs, "?room=code" fragments, pasted codes in any case.
 */
export function normalizeRoomCode(raw: string | null | undefined): string {
  if (!raw) return "";
  let value = raw.trim();

  const roomParam = value.match(/[?&]room=([a-zA-Z0-9_-]+)/);
  if (roomParam) value = roomParam[1];

  // Full URL without ?room= → use pathname as a last resort.
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      value = url.searchParams.get("room") || url.pathname.split("/").filter(Boolean).pop() || "";
    } catch {
      return "";
    }
  }

  return value.toLowerCase().slice(0, 64);
}

export function isValidRoomCode(code: string): boolean {
  return /^[a-z0-9_-]{4,64}$/.test(code);
}

export async function getMembership(roomId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ userId: members.userId })
    .from(members)
    .where(and(eq(members.roomId, roomId), eq(members.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function addMember(roomId: string, userId: string, role = "editor"): Promise<void> {
  await db
    .insert(members)
    .values({ roomId, userId, role })
    .onConflictDoNothing();
}

export async function getRoomUpdates(roomId: string) {
  return db
    .select({
      id: updates.id,
      updateB64: updates.updateB64,
      clientId: updates.clientId,
      createdAt: updates.createdAt,
    })
    .from(updates)
    .where(eq(updates.roomId, roomId))
    .orderBy(asc(updates.id));
}

export interface RoomWithAccess {
  room: typeof rooms.$inferSelect;
  isOwner: boolean;
}

/**
 * Loads a room by code only if the user is a member (or the owner).
 * Rooms with an owner are private; anyone with the link may join (see join route).
 */
export async function getRoomForMember(
  roomId: string,
  user: AuthUser
): Promise<RoomWithAccess | null> {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
  if (!room) return null;

  const isMember = await getMembership(roomId, user.id);
  if (!isMember) return null;

  return { room, isOwner: room.ownerId === user.id };
}
