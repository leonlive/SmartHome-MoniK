import { Router, type IRouter } from "express";
import { db, devicesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { sendTuyaLocalCommand, getTuyaLocalStatus, commandToDps } from "../lib/tuya-local.js";

const router: IRouter = Router();

router.get("/devices", async (req, res) => {
  try {
    const devices = await db.select().from(devicesTable).orderBy(devicesTable.room);
    res.json(devices);
  } catch (err) {
    req.log.error({ err }, "Грешка при извличане на устройства");
    res.status(500).json({ error: "server_error", message: "Грешка при извличане на устройствата" });
  }
});

router.post("/devices", async (req, res) => {
  try {
    const body = req.body;
    const id = randomUUID();
    const [device] = await db
      .insert(devicesTable)
      .values({
        id,
        name: body.name,
        nameBg: body.nameBg || body.name,
        type: body.type,
        room: body.room,
        localIp: body.localIp || null,
        localKey: body.localKey || null,
        tuyaDeviceId: body.tuyaDeviceId || null,
        protocolVersion: body.protocolVersion || "3.3",
        isOnline: false,
        mode: body.mode || "auto",
        source: body.source || "manual",
        state: {},
        icon: body.icon || null,
      })
      .returning();
    res.status(201).json(device);
  } catch (err) {
    req.log.error({ err }, "Грешка при добавяне на устройство");
    res.status(500).json({ error: "server_error", message: "Грешка при добавяне на устройството" });
  }
});

router.get("/devices/:id", async (req, res) => {
  try {
    const [device] = await db
      .select()
      .from(devicesTable)
      .where(eq(devicesTable.id, req.params.id));
    if (!device) {
      return res.status(404).json({ error: "not_found", message: "Устройството не е намерено" });
    }
    return res.json(device);
  } catch (err) {
    req.log.error({ err }, "Грешка при извличане на устройство");
    return res.status(500).json({ error: "server_error", message: "Грешка при извличане на устройството" });
  }
});

router.put("/devices/:id", async (req, res) => {
  try {
    const body = req.body;
    const [device] = await db
      .update(devicesTable)
      .set({
        name: body.name,
        nameBg: body.nameBg,
        type: body.type,
        room: body.room,
        localIp: body.localIp,
        localKey: body.localKey,
        tuyaDeviceId: body.tuyaDeviceId,
        protocolVersion: body.protocolVersion,
        mode: body.mode,
        source: body.source,
        icon: body.icon,
        updatedAt: new Date(),
      })
      .where(eq(devicesTable.id, req.params.id))
      .returning();
    if (!device) {
      return res.status(404).json({ error: "not_found", message: "Устройството не е намерено" });
    }
    return res.json(device);
  } catch (err) {
    req.log.error({ err }, "Грешка при обновяване на устройство");
    return res.status(500).json({ error: "server_error", message: "Грешка при обновяване на устройството" });
  }
});

router.delete("/devices/:id", async (req, res) => {
  try {
    await db.delete(devicesTable).where(eq(devicesTable.id, req.params.id));
    res.json({ success: true, message: "Устройството е изтрито успешно" });
  } catch (err) {
    req.log.error({ err }, "Грешка при изтриване на устройство");
    res.status(500).json({ error: "server_error", message: "Грешка при изтриване на устройството" });
  }
});

router.post("/devices/:id/command", async (req, res) => {
  try {
    const { command, value } = req.body;
    const [device] = await db
      .select()
      .from(devicesTable)
      .where(eq(devicesTable.id, req.params.id));

    if (!device) {
      return res.status(404).json({ error: "not_found", message: "Устройството не е намерено" });
    }

    const dps = commandToDps(command, value);
    let result = { success: true, message: "Командата е симулирана (демо режим)" };

    if (device.mode === "local" && device.localIp && device.localKey && device.tuyaDeviceId) {
      result = await sendTuyaLocalCommand(
        {
          ip: device.localIp,
          localKey: device.localKey,
          deviceId: device.tuyaDeviceId,
          version: device.protocolVersion || "3.3",
        },
        dps
      );
    } else if (device.mode === "auto" && device.localIp && device.localKey && device.tuyaDeviceId) {
      result = await sendTuyaLocalCommand(
        {
          ip: device.localIp,
          localKey: device.localKey,
          deviceId: device.tuyaDeviceId,
          version: device.protocolVersion || "3.3",
        },
        dps
      );
    }

    const newState = { ...(device.state as Record<string, unknown> || {}) };
    if (command === "turn_on") newState.switch = true;
    if (command === "turn_off") newState.switch = false;
    if (command === "set_brightness" && value) newState.brightness = (value as { brightness: number }).brightness;
    if (command === "set_color" && value) newState.color = value;

    await db
      .update(devicesTable)
      .set({ state: newState, updatedAt: new Date() })
      .where(eq(devicesTable.id, req.params.id));

    return res.json(result);
  } catch (err) {
    req.log.error({ err }, "Грешка при изпращане на команда");
    return res.status(500).json({ error: "server_error", message: "Грешка при изпращане на командата" });
  }
});

router.get("/devices/:id/status", async (req, res) => {
  try {
    const [device] = await db
      .select()
      .from(devicesTable)
      .where(eq(devicesTable.id, req.params.id));

    if (!device) {
      return res.status(404).json({ error: "not_found", message: "Устройството не е намерено" });
    }

    if ((device.mode === "local" || device.mode === "auto") && device.localIp && device.localKey && device.tuyaDeviceId) {
      const status = await getTuyaLocalStatus({
        ip: device.localIp,
        localKey: device.localKey,
        deviceId: device.tuyaDeviceId,
        version: device.protocolVersion || "3.3",
      });

      if (status.success) {
        await db
          .update(devicesTable)
          .set({ isOnline: true, state: status.data as Record<string, unknown>, updatedAt: new Date() })
          .where(eq(devicesTable.id, req.params.id));
        return res.json({
          id: device.id,
          online: true,
          properties: status.data,
          lastSeen: new Date().toISOString(),
        });
      }
    }

    return res.json({
      id: device.id,
      online: device.isOnline || false,
      properties: device.state || {},
      lastSeen: device.updatedAt?.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Грешка при проверка на статус");
    return res.status(500).json({ error: "server_error", message: "Грешка при проверка на статуса" });
  }
});

export default router;
