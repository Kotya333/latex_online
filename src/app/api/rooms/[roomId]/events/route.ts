import { NextRequest } from "next/server";
import { roomEventHub } from "@/lib/room-events";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Initial ping
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ roomId })}\n\n`));

      // Subscribe to room updates
      const unsubscribe = roomEventHub.subscribe(roomId, (update) => {
        try {
          controller.enqueue(
            encoder.encode(`event: update\ndata: ${JSON.stringify(update)}\n\n`)
          );
        } catch (err) {
          console.error("SSE enqueue error:", err);
        }
      });

      // Heartbeat every 25 seconds to keep connection alive through proxies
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
