import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, updates } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { DEFAULT_LATEX_CODE } from "@/lib/templates";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await context.params;

    if (!roomId || typeof roomId !== "string") {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }

    // Try to find existing room
    let [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);

    // If room does not exist, create it with starter template
    if (!room) {
      const [newRoom] = await db
        .insert(rooms)
        .values({
          id: roomId,
          name: "Untitled Document",
          snapshot: DEFAULT_LATEX_CODE,
        })
        .returning();
      room = newRoom;
    }

    // Fetch existing Yjs updates for this room
    const roomUpdates = await db
      .select({
        id: updates.id,
        updateB64: updates.updateB64,
        clientId: updates.clientId,
        createdAt: updates.createdAt,
      })
      .from(updates)
      .where(eq(updates.roomId, roomId))
      .orderBy(asc(updates.id));

    return NextResponse.json({
      room,
      updates: roomUpdates,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    console.error("DB ERROR", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await context.params;
    const body = await req.json();
    const { name, snapshot } = body;

    const updateValues: Partial<{ name: string; snapshot: string; updatedAt: Date }> = {
      updatedAt: new Date(),
    };

    if (typeof name === "string" && name.trim()) {
      updateValues.name = name.trim();
    }
    if (typeof snapshot === "string") {
      updateValues.snapshot = snapshot;
    }

    const [updatedRoom] = await db
      .insert(rooms)
      .values({
        id: roomId,
        name: updateValues.name || "Untitled Document",
        snapshot: updateValues.snapshot || DEFAULT_LATEX_CODE,
      })
      .onConflictDoUpdate({
        target: rooms.id,
        set: updateValues,
      })
      .returning();

    return NextResponse.json({ room: updatedRoom });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
