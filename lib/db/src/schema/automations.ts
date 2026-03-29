import { pgTable, text, boolean, jsonb, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const automationsTable = pgTable("automations", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: text("name").notNull(),
  nameBg: text("name_bg"),
  enabled: boolean("enabled").default(true),
  trigger: jsonb("trigger").notNull(),
  conditions: jsonb("conditions").default([]),
  actions: jsonb("actions").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertAutomationSchema = createInsertSchema(automationsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertAutomation = z.infer<typeof insertAutomationSchema>;
export type Automation = typeof automationsTable.$inferSelect;
