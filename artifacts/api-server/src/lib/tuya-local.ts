import { createCipheriv, createDecipheriv, createHash } from "crypto";
import net from "net";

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
    const payload = JSON.stringify({
      devId: device.deviceId,
      uid: device.deviceId,
      t: Math.floor(Date.now() / 1000).toString(),
      dps,
    });

    const timer = setTimeout(() => {
      try { socket.destroy(); } catch {}
      resolve({ success: false, message: "Изтекло времето за връзка" });
    }, timeoutMs);

    const socket = net.createConnection(TUYA_PORT, device.ip, () => {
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
    const payload = JSON.stringify({
      devId: device.deviceId,
      uid: device.deviceId,
      t: Math.floor(Date.now() / 1000).toString(),
    });

    const timer = setTimeout(() => {
      try { socket.destroy(); } catch {}
      resolve({ success: false, message: "Изтекло времето за връзка" });
    }, timeoutMs);

    const socket = net.createConnection(TUYA_PORT, device.ip, () => {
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
    socket.on("data", (chunk: Buffer) => {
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

// ─────────────────────────────────────────────────────────────
// commandToDps — maps high-level commands to Tuya DPS payloads
// Covers Wi-Fi, RF (via gateway), IR blaster, Zigbee, etc.
// RF and Zigbee sub-devices are controlled through their hub
// using the same DPS interface — the hub bridges the protocol.
// ─────────────────────────────────────────────────────────────
export function commandToDps(
  command: string,
  value?: unknown,
  deviceType?: string
): Record<string, unknown> {
  switch (command) {
    // ── Basic on/off (Wi-Fi switch, relay, RF switch via gateway, BLE switch, Zigbee switch)
    case "turn_on":  return { "1": true };
    case "turn_off": return { "1": false };
    case "toggle":   return {};

    // ── Lighting
    case "set_brightness": {
      const b = typeof value === "object" && value && "brightness" in value
        ? (value as { brightness: number }).brightness
        : (typeof value === "number" ? value : 100);
      // DPS 2 for brightness: Tuya scale 0-1000 (maps from 0-100%)
      return { "2": Math.round((b as number / 100) * 1000) };
    }
    case "set_color": {
      const v = (value as { r?: number; g?: number; b?: number }) || {};
      const r = (v.r || 0).toString(16).padStart(2, "0");
      const g = (v.g || 0).toString(16).padStart(2, "0");
      const b = (v.b || 0).toString(16).padStart(2, "0");
      // DPS 5: RRGGBB + hue+sat in Tuya format
      return { "5": `${r}${g}${b}03e803e8`, "4": "colour" };
    }
    case "set_color_temp": {
      // DPS 3: color temperature 0-1000 (cold=0, warm=1000)
      const v = (value as { colorTemp?: number }) || {};
      return { "3": Math.round((v.colorTemp || 50) * 10) };
    }
    case "set_mode": {
      const v = (value as { mode?: string }) || {};
      // DPS 4: "white" | "colour" | "scene" | "music"
      return { "4": v.mode || "white" };
    }

    // ── LED Strip specific
    case "set_scene": {
      const v = (value as { scene?: string }) || {};
      return { "4": "scene", "6": v.scene || "000e0d0000000000000000c803e8" };
    }

    // ── Thermostat / Climate
    case "set_temperature": {
      const v = (value as { temperature?: number }) || {};
      // DPS 2: temperature × 10 (Tuya stores as integer × 10)
      return { "2": Math.round((v.temperature || 20) * 10) };
    }
    case "set_mode_heat":  return { "4": "hot" };
    case "set_mode_cool":  return { "4": "cold" };
    case "set_mode_auto":  return { "4": "auto" };
    case "set_fan_speed": {
      const v = (value as { speed?: string }) || {};
      // DPS 5: "1"|"2"|"3" or "low"|"mid"|"high"
      return { "5": v.speed || "2" };
    }

    // ── Curtain / Blinds / Garage (RF curtain motors via RF gateway use same DPS)
    case "open":  return deviceType === "garage_door" ? { "1": true }  : { "1": "open" };
    case "close": return deviceType === "garage_door" ? { "1": false } : { "1": "close" };
    case "stop":  return { "1": "stop" };
    case "set_position": {
      const v = (value as { position?: number }) || {};
      // DPS 3: position 0-100 (%)
      return { "3": Math.round(v.position || 50) };
    }

    // ── Fan
    case "fan_speed_low":    return { "3": "1" };
    case "fan_speed_mid":    return { "3": "2" };
    case "fan_speed_high":   return { "3": "3" };
    case "fan_oscillate_on": return { "8": true };
    case "fan_oscillate_off":return { "8": false };

    // ── Lock
    case "unlock": return { "8": true };
    case "lock":   return { "8": false };

    // ── IR Blaster — send a learned/encoded IR signal
    // Tuya IR Hub uses DPS 201 for sending, DPS 202 for study mode
    // key1 is base64-encoded IR waveform data
    case "ir_send": {
      const v = (value as { irCode?: string; head?: string }) || {};
      return {
        "201": {
          control: "send_ir",
          head: v.head || "",
          key1: v.irCode || "",
          type: 0,
          delay: 300,
        }
      };
    }
    case "ir_study_start": {
      // Put IR blaster into learning mode — it will record next received signal
      return { "201": { control: "study" } };
    }
    case "ir_study_end": {
      return { "201": { control: "study_exit" } };
    }
    // Power/Vol/Mute for known IR device types
    case "ir_power": {
      const v = (value as { irCode?: string }) || {};
      return { "201": { control: "send_ir", head: "", key1: v.irCode || "", type: 0, delay: 300 } };
    }

    // ── RF Gateway — send RF signal to paired sub-device
    // RF sub-devices (switches, curtains) are registered under the gateway
    // and appear as independent Tuya devices with their own devId
    // Control is sent directly to the sub-device via the gateway's local IP
    // DPS for RF switch sub-device: same as regular switch (DPS 1)
    // DPS for RF curtain sub-device: DPS 1 = "open"/"close"/"stop"
    // (No special handling needed — sub-devices look like normal devices)

    // ── 433 MHz RF Remote Copier (learns and replays RF codes)
    // Typically DPS 201 (similar to IR) or DPS 1-6 per channel
    case "rf_send": {
      const v = (value as { channel?: number; rfCode?: string }) || {};
      return {
        "201": {
          control: "send_rf",
          channel: v.channel || 1,
          key: v.rfCode || "",
        }
      };
    }
    case "rf_study": {
      const v = (value as { channel?: number }) || {};
      return { "201": { control: "study", channel: v.channel || 1 } };
    }

    // ── Alarm / Siren
    case "alarm_on":  return { "1": true, "2": "sound" };
    case "alarm_off": return { "1": false };

    // ── Doorbell
    case "doorbell_mute":   return { "10": true };
    case "doorbell_unmute": return { "10": false };

    default:
      return { "1": true };
  }
}

// ─────────────────────────────────────────────────────────────
// Protocol capabilities — describes what each comm protocol
// can do (for UI hints and validation)
// ─────────────────────────────────────────────────────────────
export const PROTOCOL_INFO: Record<string, {
  label: string;
  labelBg: string;
  frequency: string;
  range: string;
  needsGateway: boolean;
  gatewayType?: string;
  description: string;
}> = {
  wifi: {
    label: "Wi-Fi 2.4GHz",
    labelBg: "Wi-Fi 2.4GHz",
    frequency: "2.4 GHz",
    range: "~50м (вкъщи)",
    needsGateway: false,
    description: "Директна връзка. Устройството се свързва директно с рутера.",
  },
  ble: {
    label: "Bluetooth Low Energy",
    labelBg: "Bluetooth LE",
    frequency: "2.4 GHz (BLE)",
    range: "~10м",
    needsGateway: true,
    gatewayType: "ble_gateway",
    description: "Нисковолтов Bluetooth. Изисква BLE Gateway за дистанционно управление.",
  },
  ble_mesh: {
    label: "Bluetooth Mesh (SIG Mesh)",
    labelBg: "Bluetooth Мреж",
    frequency: "2.4 GHz (BLE Mesh)",
    range: "~30м (мрежово)",
    needsGateway: true,
    gatewayType: "ble_gateway",
    description: "Bluetooth мрежа — умни лампи и светлини. Изисква BLE/Mesh Gateway.",
  },
  zigbee: {
    label: "Zigbee",
    labelBg: "Zigbee",
    frequency: "2.4 GHz (Zigbee)",
    range: "~100м (мрежово)",
    needsGateway: true,
    gatewayType: "zigbee_hub",
    description: "Нисковолтов mesh протокол. Идеален за сензори и ключове. Изисква Zigbee Gateway.",
  },
  rf_433: {
    label: "RF 433 MHz",
    labelBg: "RF 433 MHz",
    frequency: "433 MHz",
    range: "~100м (открито)",
    needsGateway: true,
    gatewayType: "rf_gateway",
    description: "Нискочестотно радио. Пробива стени. Ключове, завеси, гаражи. Изисква RF Gateway.",
  },
  rf_433_92: {
    label: "RF 433.92 MHz",
    labelBg: "RF 433.92 MHz",
    frequency: "433.92 MHz",
    range: "~100м (открито)",
    needsGateway: true,
    gatewayType: "rf_gateway",
    description: "Точна честота 433.92 MHz — най-разпространеният RF стандарт в Европа.",
  },
  rf_315: {
    label: "RF 315 MHz",
    labelBg: "RF 315 MHz",
    frequency: "315 MHz",
    range: "~80м (открито)",
    needsGateway: true,
    gatewayType: "rf_gateway",
    description: "315 MHz RF — използва се в САЩ и Азия за гаражни врати и дистанционни.",
  },
  rf_868: {
    label: "RF 868 MHz",
    labelBg: "RF 868 MHz",
    frequency: "868 MHz",
    range: "~200м (открито)",
    needsGateway: true,
    gatewayType: "rf_gateway",
    description: "868 MHz RF — европейски стандарт, по-дълъг обхват, по-малко смущения.",
  },
  rf_sub1ghz: {
    label: "Sub-1GHz RF",
    labelBg: "Sub-1GHz RF",
    frequency: "< 1 GHz",
    range: "~150м",
    needsGateway: true,
    gatewayType: "rf_gateway",
    description: "Обобщен sub-1GHz — за устройства без точно зададена честота.",
  },
  ir: {
    label: "Infrared (IR)",
    labelBg: "Инфрачервено (IR)",
    frequency: "38 kHz (IR)",
    range: "~8м (пряка видимост)",
    needsGateway: true,
    gatewayType: "ir_hub",
    description: "Инфрачервено — ТВ, климатици, HI-FI. Изисква IR Blaster/Hub в същата стая.",
  },
  matter_wifi: {
    label: "Matter over Wi-Fi",
    labelBg: "Matter (Wi-Fi)",
    frequency: "2.4 / 5 GHz",
    range: "~50м",
    needsGateway: false,
    description: "Нов универсален стандарт Matter — съвместим с Apple Home, Google Home, Alexa.",
  },
  matter_thread: {
    label: "Matter over Thread",
    labelBg: "Matter (Thread)",
    frequency: "2.4 GHz (Thread)",
    range: "~30м (мрежово)",
    needsGateway: true,
    gatewayType: "zigbee_hub",
    description: "Matter Thread mesh — новият стандарт за mesh мрежи. Изисква Thread Border Router.",
  },
  nb_iot: {
    label: "NB-IoT / LTE",
    labelBg: "NB-IoT / LTE",
    frequency: "LTE",
    range: "Неограничен (мрежа)",
    needsGateway: false,
    description: "Мобилна мрежа (SIM карта) — за устройства на открито без Wi-Fi.",
  },
};
