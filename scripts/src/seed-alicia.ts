import { db, devicesTable, settingsTable, automationsTable } from "@workspace/db";
import { randomUUID } from "crypto";

async function seed() {
  try {
    await db.insert(settingsTable).values({
      id: "default",
      networkMode: "auto",
      assistantName: "Алисия",
      language: "bg",
      voiceEnabled: true,
      darkMode: true,
      tuyaRegion: "eu",
      localNetworkSubnet: "192.168.1.0/24",
    }).onConflictDoNothing();
    console.log("Настройките са записани");
  } catch (e) {
    console.log("Настройки - пропускане:", (e as Error).message);
  }

  const devices = [
    { id: randomUUID(), name: "Главна светлина", nameBg: "Главна светлина", type: "light", room: "Хол", localIp: "192.168.1.101", mode: "auto", state: { switch: false, brightness: 80 }, icon: "💡", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "RGB Лампа", nameBg: "RGB Лампа", type: "rgb_light", room: "Спалня", localIp: "192.168.1.102", mode: "auto", state: { switch: true, color: { r: 100, g: 100, b: 255 }, brightness: 60 }, icon: "🌈", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Контакт TV", nameBg: "Контакт TV", type: "socket", room: "Хол", localIp: "192.168.1.103", mode: "auto", state: { switch: true }, icon: "🔌", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Реле котел", nameBg: "Реле котел", type: "relay", room: "Баня", localIp: "192.168.1.104", mode: "local", state: { switch: false }, icon: "⚙️", isOnline: false, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Завеси хол", nameBg: "Завеси хол", type: "curtain", room: "Хол", localIp: "192.168.1.105", mode: "auto", state: { position: 50 }, icon: "🪟", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Термостат спалня", nameBg: "Термостат спалня", type: "thermostat", room: "Спалня", localIp: "192.168.1.106", mode: "auto", state: { temperature: 21, target: 22 }, icon: "🌡️", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Сензор температура", nameBg: "Сензор температура", type: "temperature_sensor", room: "Кухня", mode: "auto", state: { temperature: 22.5, humidity: 55 }, icon: "📊", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Сензор движение", nameBg: "Сензор движение", type: "motion_sensor", room: "Коридор", mode: "auto", state: { motion: false }, icon: "👁️", isOnline: true, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Сензор врата", nameBg: "Сензор врата", type: "door_sensor", room: "Коридор", mode: "auto", state: { open: false }, icon: "🚪", isOnline: false, protocolVersion: "3.3" as const },
    { id: randomUUID(), name: "Вентилатор спалня", nameBg: "Вентилатор спалня", type: "fan", room: "Спалня", localIp: "192.168.1.110", mode: "auto", state: { switch: false, speed: 1 }, icon: "🌀", isOnline: true, protocolVersion: "3.3" as const },
  ];

  for (const device of devices) {
    try {
      await db.insert(devicesTable).values(device);
    } catch (e) {
      console.log(`Устройство пропуснато: ${(e as Error).message}`);
    }
  }
  console.log(`${devices.length} устройства са добавени`);

  const automations = [
    {
      id: randomUUID(),
      name: "Добро утро",
      nameBg: "Добро утро",
      enabled: true,
      trigger: { type: "time", value: { time: "07:00" } },
      conditions: [],
      actions: [{ deviceId: "all", command: "turn_on", value: { brightness: 50 } }],
    },
    {
      id: randomUUID(),
      name: "Лека нощ",
      nameBg: "Лека нощ",
      enabled: true,
      trigger: { type: "time", value: { time: "23:00" } },
      conditions: [],
      actions: [{ deviceId: "all", command: "turn_off" }],
    },
    {
      id: randomUUID(),
      name: "Засякъл движение",
      nameBg: "Засякъл движение",
      enabled: false,
      trigger: { type: "device_state", value: { property: "motion", value: true } },
      conditions: [],
      actions: [{ deviceId: "all_lights", command: "turn_on", value: { brightness: 100 } }],
    },
  ];

  for (const automation of automations) {
    try {
      await db.insert(automationsTable).values(automation);
    } catch (e) {
      console.log(`Автоматизация пропусната: ${(e as Error).message}`);
    }
  }
  console.log(`${automations.length} автоматизации са добавени`);
  process.exit(0);
}

seed().catch((e) => {
  console.error("Грешка при seed:", e);
  process.exit(1);
});
