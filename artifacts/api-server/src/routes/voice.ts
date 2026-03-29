import { Router, type IRouter } from "express";
import { db, devicesTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { parseVoiceCommand } from "../lib/voice-parser.js";
import { sendTuyaLocalCommand, commandToDps } from "../lib/tuya-local.js";

const router: IRouter = Router();

router.post("/voice-command", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: "bad_request", message: "Не е предоставена команда" });
    }

    const parsed = parseVoiceCommand(text);

    if (!parsed.understood || !parsed.action || parsed.action === "greet" || parsed.action === "help") {
      return res.json({
        understood: parsed.understood,
        response: parsed.response,
        action: parsed.action,
      });
    }

    if (parsed.action === "get_status") {
      return res.json({
        understood: true,
        response: parsed.response,
        action: "get_status",
      });
    }

    const allDevices = await db.select().from(devicesTable);
    let targetDevices = allDevices;

    if (parsed.roomFilter) {
      targetDevices = targetDevices.filter((d) =>
        d.room.toLowerCase().includes(parsed.roomFilter!.toLowerCase())
      );
    }

    if (parsed.typeFilter) {
      targetDevices = targetDevices.filter((d) =>
        d.type === parsed.typeFilter ||
        (parsed.typeFilter === "light" && (d.type === "light" || d.type === "rgb_light" || d.type === "dimmer")) ||
        (parsed.typeFilter === "rgb_light" && (d.type === "rgb_light" || d.type === "light"))
      );
    }

    if (parsed.action === "turn_on" || parsed.action === "turn_off" || parsed.action === "set_color" || parsed.action === "set_brightness") {
      const cmd = parsed.command!;
      const dps = commandToDps(cmd.command, cmd.value);
      const results = [];

      for (const device of targetDevices) {
        let success = true;
        if ((device.mode === "local" || device.mode === "auto") && device.localIp && device.localKey && device.tuyaDeviceId) {
          const r = await sendTuyaLocalCommand(
            { ip: device.localIp, localKey: device.localKey, deviceId: device.tuyaDeviceId, version: device.protocolVersion || "3.3" },
            dps
          );
          success = r.success;
        }

        if (success) {
          const newState = { ...(device.state as Record<string, unknown> || {}) };
          if (cmd.command === "turn_on") newState.switch = true;
          if (cmd.command === "turn_off") newState.switch = false;
          if (cmd.command === "set_brightness") newState.brightness = (cmd.value as { brightness: number }).brightness;
          if (cmd.command === "set_color") newState.color = cmd.value;

          await db.update(devicesTable).set({ state: newState, updatedAt: new Date() }).where(eq(devicesTable.id, device.id));
          results.push(device.nameBg || device.name);
        }
      }

      const deviceList = results.length > 0 ? results.join(", ") : "никои устройства";
      const actionText = cmd.command === "turn_on" ? "Включих" : cmd.command === "turn_off" ? "Изключих" : "Обнових";
      const response = results.length > 0
        ? `${actionText}: ${deviceList}.`
        : `Не намерих подходящи устройства${parsed.roomFilter ? " в " + parsed.roomFilter + "та" : ""}.`;

      return res.json({
        understood: true,
        response,
        action: parsed.action,
        command: cmd,
      });
    }

    res.json({
      understood: parsed.understood,
      response: parsed.response,
      action: parsed.action,
    });
  } catch (err) {
    req.log.error({ err }, "Грешка при обработка на гласова команда");
    res.status(500).json({ error: "server_error", message: "Грешка при обработка на командата" });
  }
});

export default router;
