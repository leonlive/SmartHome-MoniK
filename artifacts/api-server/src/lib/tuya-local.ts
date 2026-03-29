import { createCipheriv, createDecipheriv, createHash } from "crypto";

const TUYA_PORT = 6668;
const PROTOCOL_33_HEADER = Buffer.from("000055aa", "hex");

function md5(str: string): Buffer {
  return createHash("md5").update(str).digest();
}

function generateSessionKey(localKey: string): Buffer {
  return md5(localKey);
}

function encryptPayload33(data: string, key: string): { encrypted: Buffer; hash: Buffer } {
  const keyBuf = generateSessionKey(key);
  const cipher = createCipheriv("aes-128-ecb", keyBuf, null);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(data, "utf8"), cipher.final()]);
  const hash = createHash("md5")
    .update(Buffer.concat([Buffer.from("data="), encrypted, Buffer.from(`||lpv=3.3||`), keyBuf]))
    .digest()
    .slice(8, 24);
  return { encrypted, hash };
}

export interface TuyaCommand {
  command: string;
  value?: unknown;
}

export interface TuyaLocalDevice {
  ip: string;
  localKey: string;
  deviceId: string;
  version?: string;
}

export async function sendTuyaLocalCommand(
  device: TuyaLocalDevice,
  dps: Record<string, unknown>,
  timeoutMs = 5000
): Promise<{ success: boolean; message: string; data?: unknown }> {
  return new Promise((resolve) => {
    const { createConnection } = require("net");

    const payload = JSON.stringify({
      devId: device.deviceId,
      uid: device.deviceId,
      t: Math.floor(Date.now() / 1000).toString(),
      dps,
    });

    const timer = setTimeout(() => {
      try {
        socket.destroy();
      } catch {}
      resolve({ success: false, message: "Изтекло времето за връзка" });
    }, timeoutMs);

    const socket = createConnection(TUYA_PORT, device.ip, () => {
      try {
        const { encrypted, hash } = encryptPayload33(payload, device.localKey);
        const prefix = Buffer.from("3.3\0\0\0\0\0\0\0\0\0", "utf8");
        const body = Buffer.concat([prefix, hash, encrypted]);
        const header = Buffer.alloc(16);
        PROTOCOL_33_HEADER.copy(header, 0);
        header.writeUInt32BE(body.length + 8, 12);
        const message = Buffer.concat([header, body, Buffer.from("0000aa55", "hex")]);
        socket.write(message);
      } catch (e) {
        clearTimeout(timer);
        socket.destroy();
        resolve({ success: false, message: "Грешка при изпращане на командата" });
      }
    });

    socket.on("data", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ success: true, message: "Командата е изпратена успешно" });
    });

    socket.on("error", (err) => {
      clearTimeout(timer);
      resolve({ success: false, message: `Грешка при свързване: ${err.message}` });
    });
  });
}

export async function getTuyaLocalStatus(
  device: TuyaLocalDevice,
  timeoutMs = 5000
): Promise<{ success: boolean; data?: Record<string, unknown>; message: string }> {
  return new Promise((resolve) => {
    const { createConnection } = require("net");

    const payload = JSON.stringify({
      devId: device.deviceId,
      uid: device.deviceId,
      t: Math.floor(Date.now() / 1000).toString(),
    });

    const timer = setTimeout(() => {
      try {
        socket.destroy();
      } catch {}
      resolve({ success: false, message: "Изтекло времето за връзка" });
    }, timeoutMs);

    const socket = createConnection(TUYA_PORT, device.ip, () => {
      try {
        const { encrypted, hash } = encryptPayload33(payload, device.localKey);
        const prefix = Buffer.from("3.3\0\0\0\0\0\0\0\0\0", "utf8");
        const body = Buffer.concat([prefix, hash, encrypted]);
        const header = Buffer.alloc(16);
        PROTOCOL_33_HEADER.copy(header, 0);
        header.writeUInt32BE(body.length + 8, 12);
        const message = Buffer.concat([header, body, Buffer.from("0000aa55", "hex")]);
        socket.write(message);
      } catch {
        clearTimeout(timer);
        socket.destroy();
        resolve({ success: false, message: "Грешка при изпращане на заявката" });
      }
    });

    let responseData = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      responseData = Buffer.concat([responseData, chunk]);
      clearTimeout(timer);
      socket.destroy();

      try {
        const keyBuf = generateSessionKey(device.localKey);
        const body = responseData.slice(20, responseData.length - 8);
        const prefix = body.slice(0, 15);
        const encrypted = body.slice(prefix.length);
        const decipher = createDecipheriv("aes-128-ecb", keyBuf, null);
        decipher.setAutoPadding(true);
        const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
        const parsed = JSON.parse(decrypted);
        resolve({ success: true, data: parsed.dps || parsed, message: "Успешно" });
      } catch {
        resolve({ success: true, data: {}, message: "Получен отговор" });
      }
    });

    socket.on("error", (err) => {
      clearTimeout(timer);
      resolve({ success: false, message: `Грешка: ${err.message}` });
    });
  });
}

export function commandToDps(command: string, value?: unknown): Record<string, unknown> {
  switch (command) {
    case "turn_on": return { "1": true };
    case "turn_off": return { "1": false };
    case "toggle": return {};
    case "set_brightness": {
      const brightness = typeof value === "object" && value && "brightness" in value
        ? (value as { brightness: number }).brightness
        : 1000;
      return { "2": Math.round((brightness as number / 100) * 1000) };
    }
    case "set_color": {
      const v = value as { r?: number; g?: number; b?: number } || {};
      const r = (v.r || 0).toString(16).padStart(2, "0");
      const g = (v.g || 0).toString(16).padStart(2, "0");
      const b = (v.b || 0).toString(16).padStart(2, "0");
      return { "5": `${r}${g}${b}03e803e8` };
    }
    case "set_temperature": {
      const v = value as { temperature?: number } || {};
      return { "2": (v.temperature || 20) * 10 };
    }
    case "open": return { "1": "open" };
    case "close": return { "1": "close" };
    case "stop": return { "1": "stop" };
    case "set_mode": {
      const v = value as { mode?: string } || {};
      return { "4": v.mode || "white" };
    }
    default: return { "1": true };
  }
}
