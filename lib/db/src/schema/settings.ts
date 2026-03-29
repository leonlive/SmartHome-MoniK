import { pgTable, text, boolean, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: varchar("id", { length: 36 }).primaryKey().default("default"),
  tuyaClientId: text("tuya_client_id"),
  tuyaClientSecret: text("tuya_client_secret"),
  tuyaRegion: varchar("tuya_region", { length: 5 }).default("eu"),
  networkMode: varchar("network_mode", { length: 10 }).notNull().default("auto"),
  localNetworkSubnet: text("local_network_subnet").default("192.168.1.0/24"),
  assistantName: text("assistant_name").default("Алисия"),
  language: varchar("language", { length: 5 }).default("bg"),
  voiceEnabled: boolean("voice_enabled").default(true),
  darkMode: boolean("dark_mode").default(true),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({
  updatedAt: true,
});
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
