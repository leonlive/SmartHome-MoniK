import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { and, eq } from "drizzle-orm";
import { db, deviceLinksTable, devicesTable, settingsTable } from "@workspace/db";
import { getTuyaDeviceList } from "../lib/tuya-cloud.js";

const router: IRouter = Router();

function mapTuyaCategory(category?: string): string {
  if (!category) return "switch";
  if (category.includes("light")) return "light";
  if (category.includes("socket")) return "socket";
  if (category.includes("fan")) return "fan";
  if (category.includes("sensor")) return "temperature_sensor";
  return "switch";
}

function mergeDeviceState(
  currentState: Record<string, unknown> | null | undefined,
  status: Array<{ code?: string; value?: unknown }> | undefined,
): Record<string, unknown> {
  const nextState = { ...(currentState || {}) };
  for (const item of status || []) {
    if (!item?.code) continue;
    nextState[item.code] = item.value;
  }
  return nextState;
}

router.post("/sync/tuya/full-import", async (req, res) => {
  const result = {
    imported: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    details: {
      imported: [] as Array<{ localDeviceId: string; tuyaDeviceId: string; name: string }>,
      updated: [] as Array<{ localDeviceId: string; tuyaDeviceId: string; name: string }>,
      skipped: [] as Array<{ tuyaDeviceId?: string; reason: string }>,
      failed: [] as Array<{ tuyaDeviceId?: string; reason: string }>,
    },
  };

  try {
    const [settings] = await db.select().from(settingsTable).where(eq(settingsTable.id, "default"));
    if (!settings?.tuyaClientId || !settings.tuyaClientSecret) {
      return res.status(400).json({
        error: "bad_request",
        message: "Липсват Tuya Cloud credentials в settings",
      });
    }

    const tuyaDevices = await getTuyaDeviceList({
      clientId: settings.tuyaClientId,
      clientSecret: settings.tuyaClientSecret,
      region: settings.tuyaRegion || "eu",
    });

    for (const tuyaDevice of tuyaDevices) {
      try {
        if (!tuyaDevice.id) {
          result.skipped += 1;
          result.details.skipped.push({ reason: "Липсва tuya device id" });
          continue;
        }

        const [existing] = await db
          .select()
          .from(devicesTable)
          .where(eq(devicesTable.tuyaDeviceId, tuyaDevice.id));

        if (existing) {
          const [updated] = await db
            .update(devicesTable)
            .set({
              name: tuyaDevice.name || existing.name,
              nameBg: tuyaDevice.name || existing.nameBg || existing.name,
              type: mapTuyaCategory(tuyaDevice.category) || existing.type,
              localIp: tuyaDevice.ip || existing.localIp,
              localKey: tuyaDevice.local_key || existing.localKey,
              isOnline: tuyaDevice.online ?? existing.isOnline,
              source: "tuya_cloud",
              updatedAt: new Date(),
            })
            .where(eq(devicesTable.id, existing.id))
            .returning();

          const [link] = await db
            .select()
            .from(deviceLinksTable)
            .where(
              and(
                eq(deviceLinksTable.localDeviceId, existing.id),
                eq(deviceLinksTable.provider, "tuya"),
              ),
            );

          if (link) {
            await db
              .update(deviceLinksTable)
              .set({ tuyaDeviceId: tuyaDevice.id, lastSyncAt: new Date() })
              .where(
                and(
                  eq(deviceLinksTable.localDeviceId, existing.id),
                  eq(deviceLinksTable.provider, "tuya"),
                ),
              );
          } else {
            await db.insert(deviceLinksTable).values({
              localDeviceId: existing.id,
              tuyaDeviceId: tuyaDevice.id,
              provider: "tuya",
              lastSyncAt: new Date(),
            });
          }

          result.updated += 1;
          result.details.updated.push({
            localDeviceId: updated.id,
            tuyaDeviceId: tuyaDevice.id,
            name: updated.name,
          });
        } else {
          const [inserted] = await db
            .insert(devicesTable)
            .values({
              id: randomUUID(),
              name: tuyaDevice.name || `Tuya ${tuyaDevice.id}`,
              nameBg: tuyaDevice.name || `Tuya ${tuyaDevice.id}`,
              type: mapTuyaCategory(tuyaDevice.category),
              room: "Неопределено",
              tuyaDeviceId: tuyaDevice.id,
              localIp: tuyaDevice.ip || null,
              localKey: tuyaDevice.local_key || null,
              mode: "cloud",
              source: "tuya_cloud",
              isOnline: tuyaDevice.online ?? false,
              state: {},
            })
            .returning();

          await db.insert(deviceLinksTable).values({
            localDeviceId: inserted.id,
            tuyaDeviceId: tuyaDevice.id,
            provider: "tuya",
            lastSyncAt: new Date(),
          });

          result.imported += 1;
          result.details.imported.push({
            localDeviceId: inserted.id,
            tuyaDeviceId: tuyaDevice.id,
            name: inserted.name,
          });
        }
      } catch (error) {
        result.failed += 1;
        result.details.failed.push({
          tuyaDeviceId: tuyaDevice.id,
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return res.json({
      success: true,
      ...result,
      total: tuyaDevices.length,
    });
  } catch (error) {
    req.log.error({ error }, "Грешка при Tuya full import");
    return res.status(500).json({
      error: "server_error",
      message: "Грешка при Tuya full import",
      ...result,
    });
  }
});

/**
 * Tuya Cloud webhook endpoint:
 * - receives near real-time device status updates from Tuya Cloud
 * - updates local device state immediately so UI can reflect physical button presses
 */
router.post("/sync/tuya/webhook", async (req, res) => {
  try {
    const body = req.body as {
      devId?: string;
      status?: Array<{ code?: string; value?: unknown }>;
      data?: { devId?: string; status?: Array<{ code?: string; value?: unknown }> };
      bizData?: { devId?: string; status?: Array<{ code?: string; value?: unknown }> };
    };

    const devId = body.devId || body.data?.devId || body.bizData?.devId;
    const status = body.status || body.data?.status || body.bizData?.status;

    if (!devId) {
      return res.status(202).json({ accepted: true, updated: false, reason: "missing_dev_id" });
    }

    const [device] = await db.select().from(devicesTable).where(eq(devicesTable.tuyaDeviceId, devId));
    if (!device) {
      return res.status(202).json({ accepted: true, updated: false, reason: "device_not_found" });
    }

    const mergedState = mergeDeviceState(device.state as Record<string, unknown> | undefined, status);
    const isOnline = typeof mergedState.online === "boolean"
      ? (mergedState.online as boolean)
      : device.isOnline;

    await db
      .update(devicesTable)
      .set({
        state: mergedState,
        isOnline,
        source: "tuya_cloud",
        updatedAt: new Date(),
      })
      .where(eq(devicesTable.id, device.id));

    await db
      .update(deviceLinksTable)
      .set({ lastSyncAt: new Date() })
      .where(
        and(
          eq(deviceLinksTable.localDeviceId, device.id),
          eq(deviceLinksTable.provider, "tuya"),
        ),
      );

    return res.json({
      accepted: true,
      updated: true,
      localDeviceId: device.id,
      tuyaDeviceId: devId,
      changedCodes: (status || []).map((s) => s.code).filter(Boolean),
    });
  } catch (error) {
    req.log.error({ error }, "Грешка при обработка на Tuya webhook");
    return res.status(500).json({ error: "server_error", message: "Грешка при обработка на Tuya webhook" });
  }
});

export default router;
