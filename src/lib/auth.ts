import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions } from "@/db/schema";
import { AuthUser } from "@/lib/types";

export const SESSION_COOKIE = "texspace_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 90; // 90 days

export function hashPassword(password: string): string {
  // bcryptjs is pure JS, so a synchronous 10-round hash (~80ms) keeps the API simple.
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function validateUsername(raw: string): { ok: true; username: string } | { ok: false; error: string } {
  const username = raw.trim();
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: "Username must be 3-24 characters: Latin letters, digits or underscore.",
    };
  }
  return { ok: true, username };
}

export function validatePassword(password: string): { ok: true } | { ok: false; error: string } {
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    return { ok: false, error: "Password must be 6-128 characters long." };
  }
  return { ok: true };
}

/**
 * Creates a session row and sets the httpOnly cookie. Call only in route handlers.
 */
export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);

  await db.insert(sessions).values({
    tokenHash,
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    try {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  }

  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Reads the session cookie and returns the authenticated user (or null).
 * Works in both route handlers and server components.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const tokenHash = hashToken(token);

    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        color: users.color,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (rows.length === 0) return null;

    const { id, username, color } = rows[0];
    return { id, username, color };
  } catch (err) {
    console.error("getAuthUser error:", err);
    return null;
  }
}
