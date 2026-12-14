type RoomEvent =
  | { type: "update"; id: number; updateB64: string; clientId?: string }
  | { type: "presence"; clientId: string; userId: string; username: string; color: string }
  | { type: "cursor"; clientId: string; userId: string; username: string; color: string; cursor?: { anchor: number; head: number } | null; compiling?: boolean };

type RoomListener = (event: RoomEvent) => void;

/**
 * In-memory pub/sub for SSE. Only effective when the app runs as a single
 * long-lived Node process (e.g. `next start` on a VM / Docker). On Vercel
 * serverless the client primarily relies on Supabase Realtime + polling.
 */
class RoomEventHub {
  private listeners: Map<string, Set<RoomListener>> = new Map();

  subscribe(roomId: string, listener: RoomListener): () => void {
    if (!this.listeners.has(roomId)) {
      this.listeners.set(roomId, new Set());
    }
    this.listeners.get(roomId)!.add(listener);

    return () => {
      const roomSet = this.listeners.get(roomId);
      if (roomSet) {
        roomSet.delete(listener);
        if (roomSet.size === 0) {
          this.listeners.delete(roomId);
        }
      }
    };
  }

  emit(roomId: string, event: RoomEvent) {
    const roomSet = this.listeners.get(roomId);
    if (roomSet) {
      for (const listener of roomSet) {
        try {
          listener(event);
        } catch (err) {
          console.error("Error invoking SSE listener:", err);
        }
      }
    }
  }
}

// Global singleton so hot-reloading doesn't wipe subscriptions
declare global {
  var __roomEventHub: RoomEventHub | undefined;
}

export const roomEventHub = globalThis.__roomEventHub ?? new RoomEventHub();
globalThis.__roomEventHub = roomEventHub;
