import { createClient, SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";

/**
 * Anon (publishable) credentials are safe to ship to the browser — that is the
 * whole point of Supabase's anon key. They are provided at build time via the
 * NEXT_PUBLIC_* env vars on Vercel (see .env.example / README).
 *
 * Realtime Broadcast is used as a pure message bus for:
 *   - Yjs CRDT deltas (live document text for collaborators)
 *   - awareness state (colored cursors + usernames in CodeMirror)
 *   - membership updates (live list of users in the room)
 * Persistence stays in our own PostgreSQL tables via the Next.js API.
 */
export function getSupabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url: url.trim(), anonKey: anonKey.trim() };
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = "";

export function getSupabaseRealtimeClient(): SupabaseClient | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const key = `${config.url}|${config.anonKey}`;
  if (cachedClient && cachedKey === key) return cachedClient;

  try {
    cachedClient = createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 30 } },
    });
    cachedKey = key;
    return cachedClient;
  } catch (err) {
    console.error("Failed to create Supabase realtime client:", err);
    return null;
  }
}

export interface RealtimeHandlers {
  onYjsUpdate: (payload: { updateB64: string; sender: string }) => void;
  onAwareness: (payload: { awarenessB64: string; sender: string }) => void;
}

export interface RoomRealtime {
  /** Channel for outbound broadcast (null if Supabase is not configured). */
  channel: RealtimeChannel | null;
  /** Call on unmount to unsubscribe and free the channel. */
  cleanup: () => void;
}

/**
 * Joins the room's Broadcast channel and dispatches incoming events.
 * Broadcast (not Postgres Changes) is used as a pure message bus, so no table
 * grants or Realtime publications are needed — it works out of the box.
 */
export function joinRoomRealtime(roomId: string, handlers: RealtimeHandlers): RoomRealtime {
  const client = getSupabaseRealtimeClient();
  if (!client) return { channel: null, cleanup: () => {} };

  let channel: RealtimeChannel | null = null;

  try {
    channel = client.channel(`texspace_room_${roomId}`, {
      config: { broadcast: { self: false, ack: false } },
    });

    channel.on("broadcast", { event: "yjs-update" }, (message) => {
      const payload = message.payload as { updateB64?: string; sender?: string } | undefined;
      if (payload?.updateB64 && typeof payload.sender === "string") {
        handlers.onYjsUpdate({ updateB64: payload.updateB64, sender: payload.sender });
      }
    });

    channel.on("broadcast", { event: "awareness" }, (message) => {
      const payload = message.payload as { awarenessB64?: string; sender?: string } | undefined;
      if (payload?.awarenessB64 && typeof payload.sender === "string") {
        handlers.onAwareness({ awarenessB64: payload.awarenessB64, sender: payload.sender });
      }
    });

    channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn(`Supabase realtime channel ${roomId}: ${status}`);
      }
    });
  } catch (err) {
    console.error("Supabase channel subscription error:", err);
    channel = null;
  }

  return {
    channel,
    cleanup: () => {
      if (channel && client) {
        try {
          client.removeChannel(channel);
        } catch {
          // ignore
        }
      }
    },
  };
}

/**
 * Sends a broadcast event over the given channel (no-op if channel is null).
 */
export function broadcastEvent(
  channel: RealtimeChannel | null,
  event: string,
  payload: Record<string, unknown>
): void {
  if (!channel) return;
  try {
    channel.send({ type: "broadcast", event, payload });
  } catch (err) {
    console.warn("Supabase broadcast failed:", err);
  }
}
