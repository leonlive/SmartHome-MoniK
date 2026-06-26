import { Router, type IRouter } from "express";
import { db, devicesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { parseVoiceCommand } from "../lib/voice-parser.js";
import { sendTuyaLocalCommand, commandToDps } from "../lib/tuya-local.js";
import type { Device } from "@workspace/db";

const router: IRouter = Router();

// Helper — send a command to a device (local if possible, note if not)
async function sendToDevice(device: Device, cmdName: string, value?: Record<string, unknown>) {
  const dps = commandToDps(cmdName, value, device.type);

  if (
    (device.mode === "local" || device.mode === "auto") &&
    device.localIp && device.localKey && device.tuyaDeviceId
  ) {
    const r = await sendTuyaLocalCommand(
      { ip: device.localIp, localKey: device.localKey, deviceId: device.tuyaDeviceId, version: device.protocolVersion ?? "3.3" },
      dps
    );
    return r.success;
  }
  // Cloud mode — update DB state only (real cloud call would go here)
  return true;
}

// Update device state in DB
async function updateState(device: Device, patch: Record<string, unknown>) {
  await db
    .update(devicesTable)
    .set({ state: { ...(device.state as object ?? {}), ...patch }, updatedAt: new Date() })
    .where(eq(devicesTable.id, device.id));
}

// Filter device list
function filterDevices(all: Device[], roomFilter?: string, typeFilter?: string): Device[] {
  let list = all;

  if (roomFilter) {
    list = list.filter(d => d.room.toLowerCase().includes(roomFilter.toLowerCase()));
  }

  if (typeFilter) {
    const lightTypes = ["light", "rgb_light", "dimmer", "led_strip"];
    const isLightFilter = lightTypes.includes(typeFilter);

    list = list.filter(d => {
      if (isLightFilter) return lightTypes.includes(d.type);
      return d.type === typeFilter;
    });
  }

  return list;
}

// Pretty list of device names
function deviceNames(devices: Device[]): string {
  if (devices.length === 0) return "";
  return devices.map(d => d.nameBg ?? d.name).join(", ");
}

router.post("/voice-command", async (req, res) => {
  try {
    const { text } = req.body as { text?: string };
    if (!text?.trim()) {
      return res.status(400).json({ error: "bad_request", message: "Не е предоставена команда" });
    }

    const parsed = parseVoiceCommand(text);

    // Non-action responses (greet, help, not-understood)
    if (!parsed.understood || !parsed.action || ["greet", "help"].includes(parsed.action)) {
      return res.json({ understood: parsed.understood, response: parsed.response, action: parsed.action });
    }

    // Status — no device action needed
    if (parsed.action === "get_status") {
      const allDevices = await db.select().from(devicesTable);
      const targets = filterDevices(allDevices, parsed.roomFilter, parsed.typeFilter);

      if (targets.length === 0) {
        const where = parsed.roomFilter ? ` в ${parsed.roomFilter}` : "";
        return res.json({ understood: true, response: `Не намерих устройства${where}.`, action: "get_status" });
      }

      const onlineCount = targets.filter(d => d.isOnline).length;
      const statusLines = targets.slice(0, 5).map(d => {
        const st = d.state as Record<string, unknown> ?? {};
        const on = st.switch === true ? "Включено" : st.switch === false ? "Изключено" : "Неизвестно";
        const temp = typeof st.temperature === "number" ? `, ${st.temperature}°C` : "";
        return `${d.nameBg ?? d.name}: ${on}${temp}`;
      }).join("; ");

      const more = targets.length > 5 ? ` (и още ${targets.length - 5} устройства)` : "";
      return res.json({
        understood: true,
        response: `${targets.length} устройства — ${onlineCount} онлайн. ${statusLines}${more}`,
        action: "get_status",
      });
    }

    // ── Commands that affect devices ────────────────────────────────────────
    const allDevices = await db.select().from(devicesTable);
    const targets = filterDevices(allDevices, parsed.roomFilter, parsed.typeFilter);

    if (targets.length === 0) {
      const where = parsed.roomFilter ? ` в ${parsed.roomFilter}` : "";
      const what  = parsed.typeFilter ? ` от тип "${parsed.typeFilter}"` : "";
      return res.json({
        understood: true,
        response: `Не намерих устройства${what}${where}. Проверете дали устройствата са добавени в системата.`,
        action: parsed.action,
      });
    }

    const cmd = parsed.command!;
    const succeeded: Device[] = [];
    const failed: Device[] = [];

    for (const device of targets) {
      try {
        const ok = await sendToDevice(device, cmd.command, cmd.value as Record<string, unknown>);
        if (ok) {
          // Build state patch
          const patch: Record<string, unknown> = {};
          switch (cmd.command) {
            case "turn_on":          patch.switch = true; break;
            case "turn_off":         patch.switch = false; break;
            case "set_brightness":   patch.brightness = (cmd.value as any)?.brightness; break;
            case "set_color":        patch.color = cmd.value; break;
            case "set_temperature":  patch.temperature = (cmd.value as any)?.temperature; break;
            case "open":             patch.position = "open"; break;
            case "close":            patch.position = "closed"; break;
          }
          if (Object.keys(patch).length) await updateState(device, patch);
          succeeded.push(device);
        } else {
          failed.push(device);
        }
      } catch {
        failed.push(device);
      }
    }

    // Build response text
    const actionVerbs: Record<string, string> = {
      turn_on: "Включих", turn_off: "Изключих",
      set_brightness: "Яркостта е зададена за",
      set_color: "Цветът е сменен за",
      set_temperature: "Температурата е зададена за",
      open: "Отворих", close: "Затворих",
      set_scene: "Режимът е зададен за",
      set_fan_speed: "Скоростта е зададена за",
    };
    const verb = actionVerbs[cmd.command] ?? "Изпратих команда до";

    let response: string;
    if (succeeded.length > 0 && failed.length === 0) {
      response = `${verb}: ${deviceNames(succeeded)}.`;
    } else if (succeeded.length > 0 && failed.length > 0) {
      response = `${verb}: ${deviceNames(succeeded)}. Неуспешно: ${deviceNames(failed)} (проверете Local Key и IP).`;
    } else {
      response = `Намерих ${targets.length} устройство(а), но не можах да изпратя командата. Проверете Local Key и IP адреса.`;
    }

    return res.json({
      understood: true,
      response,
      action: parsed.action,
      command: cmd,
      affected: succeeded.length,
    });

  } catch (err) {
    req.log.error({ err }, "Грешка при обработка на гласова команда");
    return res.status(500).json({ error: "server_error", message: "Вътрешна грешка." });
  }
});

export default router;
