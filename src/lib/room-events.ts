type UpdateListener = (update: { id: number; updateB64: string; clientId?: string }) => void;

class RoomEventHub {
  private listeners: Map<string, Set<UpdateListener>> = new Map();

  subscribe(roomId: string, listener: UpdateListener): () => void {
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

  emit(roomId: string, update: { id: number; updateB64: string; clientId?: string }) {
    const roomSet = this.listeners.get(roomId);
    if (roomSet) {
      for (const listener of roomSet) {
        try {
          listener(update);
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
