import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, updates } from "@/db/schema";
import { eq, and, gt, asc } from "drizzle-orm";
import { roomEventHub } from "@/lib/room-events";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await context.params;
    const url = new URL(req.url);
    const sinceParam = url.searchParams.get("since");
    const sinceId = sinceParam ? parseInt(sinceParam, 10) : 0;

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

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await context.params;
    const body = await req.json();
    const { updateB64, clientId } = body;

    if (!updateB64 || typeof updateB64 !== "string") {
      return NextResponse.json({ error: "Missing updateB64 string" }, { status: 400 });
    }

    // Ensure room exists
    await db
      .insert(rooms)
      .values({
        id: roomId,
        name: "Untitled Document",
        snapshot: "",
      })
      .onConflictDoNothing();

    // Insert update record
    const [inserted] = await db
      .insert(updates)
      .values({
        roomId,
        updateB64,
        clientId: clientId || null,
      })
      .returning();

    // Notify active SSE subscribers
    roomEventHub.emit(roomId, {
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
