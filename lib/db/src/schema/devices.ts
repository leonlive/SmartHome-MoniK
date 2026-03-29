import { pgTable, text, boolean, jsonb, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const devicesTable = pgTable("devices", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: text("name").notNull(),
  nameBg: text("name_bg"),
  type: varchar("type", { length: 50 }).notNull(),
  room: text("room").notNull(),
  localIp: text("local_ip"),
  localKey: text("local_key"),
  tuyaDeviceId: text("tuya_device_id"),
  protocolVersion: varchar("protocol_version", { length: 5 }).default("3.3"),
  isOnline: boolean("is_online").default(false),
  mode: varchar("mode", { length: 10 }).notNull().default("auto"),
  state: jsonb("state").default({}),
  icon: text("icon"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertDeviceSchema = createInsertSchema(devicesTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertDevice = z.infer<typeof insertDeviceSchema>;
export type Device = typeof devicesTable.$inferSelect;
