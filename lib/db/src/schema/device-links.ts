import { pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const deviceLinksTable = pgTable("device_links", {
  localDeviceId: varchar("local_device_id", { length: 36 }).notNull(),
  tuyaDeviceId: text("tuya_device_id").notNull(),
  provider: varchar("provider", { length: 30 }).notNull().default("tuya"),
  lastSyncAt: timestamp("last_sync_at").defaultNow(),
}, (table) => ({
  pk: primaryKey({ columns: [table.localDeviceId, table.provider] }),
}));

export type DeviceLink = typeof deviceLinksTable.$inferSelect;
