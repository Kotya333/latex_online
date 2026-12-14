import { pgTable, serial, varchar, text, timestamp, index, bigint } from "drizzle-orm/pg-core";

export const rooms = pgTable(
  "texspace_rooms",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: text("name").notNull().default("Untitled Document"),
    snapshot: text("snapshot").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  }
);

export const updates = pgTable(
  "texspace_updates",
  {
    id: serial("id").primaryKey(),
    roomId: varchar("room_id", { length: 64 })
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    updateB64: text("update_b64").notNull(),
    clientId: varchar("client_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("texspace_updates_room_id_id_idx").on(table.roomId, table.id),
  ]
);

export type Room = typeof rooms.$inferSelect;
export type InsertRoom = typeof rooms.$inferInsert;
export type UpdateRecord = typeof updates.$inferSelect;
export type InsertUpdateRecord = typeof updates.$inferInsert;
