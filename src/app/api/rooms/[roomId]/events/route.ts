import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { getMembership, isValidRoomCode } from "@/lib/rooms";
import { roomEventHub } from "@/lib/room-events";

export const dynamic = "force-dynamic";

/**
 * SSE stream for room events (updates). Requires an authenticated member.
 * Works reliably only on single-process Node hosts; on serverless it degrades
 * gracefully and clients fall back to Supabase Realtime / polling.
 */
export async function GET(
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
  if (!(await getMembership(roomId, user.id))) {
    return NextResponse.json({ error: "NOT_MEMBER" }, { status: 403 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(`event: connected\ndata: ${JSON.stringify({ roomId })}\n\n`)
      );

      const unsubscribe = roomEventHub.subscribe(roomId, (event) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
          );
        } catch (err) {
          console.error("SSE enqueue error:", err);
        }
      });

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch {
          clearInterval(heartbeat);
          unsubscribe();
        }
      }, 25000);

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
