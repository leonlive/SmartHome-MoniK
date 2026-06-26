import { Router, type IRouter } from "express";
import { discoverTuyaDevices, guessDeviceType } from "../lib/tuya-discovery.js";
import { db, devicesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const router: IRouter = Router();

router.post("/devices/discover", async (req, res) => {
  req.log.info("Стартиране на сканиране на мрежата за Tuya устройства...");

  try {
    const timeoutMs = typeof req.body?.timeout === "number" ? req.body.timeout : 5000;
    const discovered = await discoverTuyaDevices(Math.min(timeoutMs, 15000));

    req.log.info({ count: discovered.length }, "Открити устройства");

    // Load existing devices to check for duplicates
    const existingDevices = await db.select().from(devicesTable);
    const existingIps = new Set(existingDevices.map((d) => d.localIp).filter(Boolean));
    const existingTuyaIds = new Set(existingDevices.map((d) => d.tuyaDeviceId).filter(Boolean));

    const results = discovered.map((dev) => {
      const alreadyAdded =
        (dev.ip && existingIps.has(dev.ip)) ||
        (dev.gwId && existingTuyaIds.has(dev.gwId));

      return {
        ip: dev.ip,
        gwId: dev.gwId,
        version: dev.version,
        productKey: dev.productKey,
        suggestedType: guessDeviceType(dev),
        alreadyAdded,
        encrypt: dev.encrypt,
      };
    });

    return res.json({
      found: results.length,
      devices: results,
      message:
        results.length === 0
          ? "Не са открити устройства в мрежата. Уверете се, че устройствата са включени и в същата Wi-Fi мрежа."
          : `Открити са ${results.length} устройства.`,
    });
  } catch (err) {
    req.log.error({ err }, "Грешка при сканиране");
    return res.status(500).json({
      error: "discovery_error",
      message: "Грешка при сканиране на мрежата. Проверете мрежовите права.",
    });
  }
});

router.post("/devices/import", async (req, res) => {
  try {
    const { devices } = req.body as {
      devices: Array<{
        ip: string;
        gwId: string;
        version: string;
        suggestedType: string;
        name?: string;
        room?: string;
        localKey?: string;
      }>;
    };

    if (!Array.isArray(devices) || devices.length === 0) {
      return res.status(400).json({ error: "bad_request", message: "Не са предоставени устройства за импортиране" });
    }

    const imported = [];
    for (const dev of devices) {
      const id = randomUUID();
      const name = dev.name || `Устройство ${dev.ip}`;
      const [inserted] = await db
        .insert(devicesTable)
        .values({
          id,
          name,
          nameBg: name,
          type: dev.suggestedType || "switch",
          room: dev.room || "Неопределено",
          localIp: dev.ip,
          localKey: dev.localKey || null,
          tuyaDeviceId: dev.gwId || null,
          protocolVersion: (dev.version || "3.3") as "3.1" | "3.3" | "3.4",
          isOnline: true,
          mode: "local",
          source: "tuya_local_discovery",
          state: {},
          icon: null,
        })
        .returning();
      imported.push(inserted);
    }

    return res.json({
      success: true,
      imported: imported.length,
      devices: imported,
      message: `Успешно импортирани ${imported.length} устройства.`,
    });
  } catch (err) {
    req.log.error({ err }, "Грешка при импортиране");
    return res.status(500).json({ error: "server_error", message: "Грешка при импортиране на устройствата" });
  }
});

export default router;
