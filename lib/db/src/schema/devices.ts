import { pgTable, text, boolean, jsonb, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Communication protocols — mirrors every protocol Tuya supports
export const COMM_PROTOCOLS = [
  "wifi",        // Wi-Fi 2.4GHz — Tuya Local Protocol 3.1/3.3/3.4
  "ble",         // Bluetooth Low Energy (BLE) — small sensors, buttons
  "ble_mesh",    // Bluetooth Mesh (SIG Mesh) — smart bulbs, lighting networks
  "zigbee",      // Zigbee 2.4GHz mesh — requires Zigbee Gateway hub
  "rf_433",      // 433 MHz RF — switches, curtain motors, remote controls
  "rf_433_92",   // 433.92 MHz RF — European variant, most common RF frequency
  "rf_315",      // 315 MHz RF — US/Asian RF devices
  "rf_868",      // 868 MHz RF — European LoRa/RF variant
  "rf_sub1ghz",  // Generic sub-1GHz RF
  "ir",          // Infrared — TV, AC, set-top box remotes (via IR blaster)
  "matter_wifi", // Matter over Wi-Fi — new universal standard
  "matter_thread", // Matter over Thread — new mesh protocol
  "nb_iot",      // NB-IoT/LTE — outdoor/industrial devices
  "zigbee_wifi", // Tuya combo: Zigbee + Wi-Fi gateway in one device
] as const;

export type CommProtocol = (typeof COMM_PROTOCOLS)[number];

// All device types Tuya supports — including gateway/hub types
export const DEVICE_TYPES = [
  // Switches & Relays
  "switch", "relay", "double_switch", "triple_switch",
  // Lighting
  "light", "rgb_light", "dimmer", "led_strip",
  // Power
  "socket", "power_strip",
  // Climate
  "thermostat", "fan", "humidifier", "air_purifier", "heater",
  // Sensors
  "temperature_sensor", "humidity_sensor", "motion_sensor",
  "door_sensor", "smoke_detector", "water_leak_sensor",
  "co2_sensor", "pm25_sensor", "air_quality_sensor",
  // Security
  "camera", "alarm",
  // Covers
  "curtain", "garage_door",
  // RF-specific
  "rf_switch",       // Switch controlled via 433 MHz RF gateway
  "rf_curtain",      // Curtain motor via 433 MHz RF (e.g. Dooya, Somfy compatible)
  "rf_remote",       // RF remote control cloner (copies 433/315 MHz remotes)
  // IR-specific
  "ir_blaster",      // IR Universal Remote Hub (learns & re-transmits IR codes)
  "ir_ac",           // AC controlled via IR blaster
  "ir_tv",           // TV controlled via IR blaster
  // Gateway/Hub types — bridge other protocols to Wi-Fi/Cloud
  "zigbee_hub",      // Zigbee Gateway (bridges Zigbee devices to Wi-Fi)
  "rf_gateway",      // RF 433 MHz Gateway (bridges RF devices to Wi-Fi)
  "ble_gateway",     // Bluetooth Gateway (bridges BLE devices to Wi-Fi)
  "ir_hub",          // IR Hub (controls IR devices via Wi-Fi)
  // Misc
  "lock", "doorbell", "vacuum",
] as const;

export type DeviceType = (typeof DEVICE_TYPES)[number];

export const devicesTable = pgTable("devices", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: text("name").notNull(),
  nameBg: text("name_bg"),
  type: varchar("type", { length: 50 }).notNull(),
  room: text("room").notNull(),

  // Wi-Fi / Local protocol
  localIp: text("local_ip"),
  localKey: text("local_key"),
  tuyaDeviceId: text("tuya_device_id"),
  protocolVersion: varchar("protocol_version", { length: 5 }).default("3.3"),

  // Communication protocol (wifi, ble, zigbee, rf_433, rf_433_92, rf_315, rf_868, ir, etc.)
  commProtocol: varchar("comm_protocol", { length: 30 }).default("wifi"),

  // Gateway/parent device — RF, Zigbee, BLE sub-devices connect via a parent hub
  // e.g. a 433MHz curtain motor has parentDeviceId = the RF Gateway's device ID in DB
  parentDeviceId: varchar("parent_device_id", { length: 36 }),

  // RF-specific: frequency in MHz as text ("433", "433.92", "315", "868")
  rfFrequency: varchar("rf_frequency", { length: 10 }),

  // IR-specific: stored learned IR codes { "power": "base64...", "vol_up": "base64..." }
  irCodes: jsonb("ir_codes").default({}),

  // BLE-specific: MAC address and BLE service UUID
  bleMac: varchar("ble_mac", { length: 17 }),
  bleServiceUuid: varchar("ble_service_uuid", { length: 36 }),

  // Zigbee-specific: short address within Zigbee mesh
  zigbeeAddr: varchar("zigbee_addr", { length: 10 }),

  // Connectivity & state
  isOnline: boolean("is_online").default(false),
  mode: varchar("mode", { length: 10 }).notNull().default("auto"),
  source: varchar("source", { length: 30 }).default("manual"),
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
