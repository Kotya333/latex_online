import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";
import { isKnownCursorColor } from "@/lib/colors";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const color = typeof body?.color === "string" ? body.color : "";

    if (!isKnownCursorColor(color)) {
      return NextResponse.json({ error: "Invalid color" }, { status: 400 });
    }

    const [updated] = await db
      .update(users)
      .set({ color })
      .where(eq(users.id, user.id))
      .returning();

    return NextResponse.json({
      user: { id: updated.id, username: updated.username, color: updated.color },
    });
  } catch (err: unknown) {
    console.error("Update profile error:", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
