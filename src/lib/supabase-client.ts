import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { SupabaseConfig } from "./types";

export function getSupabaseConfig(): SupabaseConfig {
  if (typeof window === "undefined") {
    return { url: "", anonKey: "", enabled: false };
  }

  const stored = localStorage.getItem("texspace_supabase_config");
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return {
        url: parsed.url || "",
        anonKey: parsed.anonKey || "",
        enabled: Boolean(parsed.enabled && parsed.url && parsed.anonKey),
      };
    } catch {
      // fallback
    }
  }

  return { url: "", anonKey: "", enabled: false };
}

export function saveSupabaseConfig(config: SupabaseConfig) {
  if (typeof window !== "undefined") {
    localStorage.setItem("texspace_supabase_config", JSON.stringify(config));
  }
}

export function createOptionalSupabaseClient(config: SupabaseConfig): SupabaseClient | null {
  if (!config.enabled || !config.url || !config.anonKey) {
    return null;
  }

  try {
    return createClient(config.url, config.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    });
  } catch (err) {
    console.error("Failed to create Supabase client:", err);
    return null;
  }
}
