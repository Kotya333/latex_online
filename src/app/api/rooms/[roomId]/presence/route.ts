import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { isValidRoomCode } from "@/lib/rooms";
import { roomEventHub } from "@/lib/room-events";

export const dynamic = "force-dynamic";

interface PresencePayload {
  clientId?: string;
  cursor?: { anchor: number; head: number } | null;
  compiling?: boolean;
}

/**
 * Lightweight relay for cursor positions / "user is compiling" flags.
 * Used by the SSE channel when Supabase Realtime is not configured
 * (single-process hosts only). Identity is taken from the session cookie —
 * clients cannot spoof other users.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { roomId } = await context.params;
  if (!isValidRoomCode(roomId)) {
    return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
  }

  try {
    const body: PresencePayload = (await req.json().catch(() => ({}))) ?? {};
    const clientId = typeof body.clientId === "string" ? body.clientId : "unknown";

    roomEventHub.emit(roomId, {
      type: "cursor",
      clientId,
      userId: user.id,
      username: user.username,
      color: user.color,
      cursor: body.cursor ?? null,
      compiling: Boolean(body.compiling),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
