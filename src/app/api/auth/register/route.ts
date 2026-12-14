import { NextRequest, NextResponse } from "next/server";
import { randomUUID, createHash } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  createSession,
  hashPassword,
  validatePassword,
  validateUsername,
} from "@/lib/auth";
import { CURSOR_COLORS } from "@/lib/colors";

export const dynamic = "force-dynamic";

function pickColor(username: string): string {
  const digest = createHash("sha1").update(username.toLowerCase()).digest();
  return CURSOR_COLORS[digest[0] % CURSOR_COLORS.length].color;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const rawUsername = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const usernameCheck = validateUsername(rawUsername);
    if (!usernameCheck.ok) {
      return NextResponse.json({ error: usernameCheck.error }, { status: 400 });
    }
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      return NextResponse.json({ error: passwordCheck.error }, { status: 400 });
    }

    const username = usernameCheck.username;

    // Case-insensitive uniqueness check
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.username}) = lower(${username})`)
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "This username is already taken. Please choose another one." },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(users)
      .values({
        id: randomUUID(),
        username,
        passwordHash: hashPassword(password),
        color: pickColor(username),
      })
      .returning();

    await createSession(created.id);

    return NextResponse.json({
      user: { id: created.id, username: created.username, color: created.color },
    });
  } catch (err: unknown) {
    console.error("Register error:", err);
    const message = err instanceof Error ? err.message : "Registration failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
