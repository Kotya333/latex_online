import {
  pgTable,
  bigint,
  varchar,
  text,
  timestamp,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

/**
 * TeXSpace accounts. Login = username + password (no email confirmation needed).
 */
export const users = pgTable(
  "texspace_users",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    username: varchar("username", { length: 32 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    color: varchar("color", { length: 16 }).notNull().default("#3b82f6"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("texspace_users_username_idx").on(table.username)]
);

/**
 * Server-side sessions. Only a SHA-256 hash of the cookie token is stored.
 */
export const sessions = pgTable(
  "texspace_sessions",
  {
    tokenHash: varchar("token_hash", { length: 128 }).primaryKey(),
    userId: varchar("user_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("texspace_sessions_user_id_idx").on(table.userId)]
);

/**
 * Document rooms. `id` is a short human-friendly room code (e.g. "k7m2p9qx").
 */
export const rooms = pgTable("texspace_rooms", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: text("name"),
  snapshot: text("snapshot").notNull().default(""),
  ownerId: varchar("owner_id", { length: 64 }).references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Room membership: which users can open which rooms.
 */
export const members = pgTable(
  "texspace_members",
  {
    roomId: varchar("room_id", { length: 64 })
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 16 }).notNull().default("editor"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.userId] }),
    index("texspace_members_user_id_idx").on(table.userId),
  ]
);

/**
 * Yjs CRDT binary deltas (Base64 encoded), append-only log per room.
 */
export const updates = pgTable(
  "texspace_updates",
  {
    // Postgres returns bigint as a string by default — mode: "number" makes
    // Drizzle hand back real numbers so id comparisons work client-side.
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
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

/**
 * Binary/auxiliary files attached to a room (images, .bib, extra .tex, ...).
 * Content is Base64 encoded and injected into every compile request.
 */
export const files = pgTable(
  "texspace_files",
  {
    id: varchar("id", { length: 32 }).primaryKey(),
    roomId: varchar("room_id", { length: 64 })
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull().default("application/octet-stream"),
    size: bigint("size", { mode: "number" }).notNull().default(0),
    dataB64: text("data_b64").notNull(),
    uploadedBy: varchar("uploaded_by", { length: 64 }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("texspace_files_room_id_idx").on(table.roomId),
    uniqueIndex("texspace_files_room_name_idx").on(table.roomId, table.name),
  ]
);

export type UserRecord = typeof users.$inferSelect;
export type RoomRecord = typeof rooms.$inferSelect;
export type MemberRecord = typeof members.$inferSelect;
export type UpdateRecord = typeof updates.$inferSelect;
export type FileRecord = typeof files.$inferSelect;
