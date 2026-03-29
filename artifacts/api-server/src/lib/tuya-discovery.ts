import dgram from "dgram";
import { createDecipheriv, createHash } from "crypto";

export interface DiscoveredDevice {
  ip: string;
  gwId: string;
  active: number;
  ability: number;
  mode: number;
  encrypt: boolean;
  productKey: string;
  version: string;
  token?: boolean;
  wf_cfg?: number;
}

const DISCOVERY_TIMEOUT = 5000;
const TUYA_UDP_PORT_31 = 6666;
const TUYA_UDP_PORT_33 = 6667;
const TUYA_UDP_PORT_34 = 7000;

function udpKey31(): Buffer {
  return createHash("md5").update("yGAdlopoPVldABfn").digest();
}

function decryptUdpPayload(data: Buffer): DiscoveredDevice | null {
  try {
    const prefix = Buffer.from("000055aa", "hex");
    const suffix = Buffer.from("0000aa55", "hex");
    if (!data.slice(0, 4).equals(prefix)) return null;

    const payloadSize = data.readUInt32BE(12);
    const raw = data.slice(20, 8 + payloadSize);

    // Try raw JSON first (unencrypted)
    try {
      const str = raw.toString("utf8").replace(/\0/g, "").trim();
      const json = JSON.parse(str);
      if (json.gwId || json.devId) {
        return {
          ip: json.ip || "",
          gwId: json.gwId || json.devId || "",
          active: json.active ?? 2,
          ability: json.ability ?? 0,
          mode: json.mode ?? 0,
          encrypt: json.encrypt ?? false,
          productKey: json.productKey || "",
          version: json.version || "3.1",
          token: json.token,
          wf_cfg: json.wf_cfg,
        };
      }
    } catch {}

    // Try decrypting (v3.1 uses md5 of "yGAdlopoPVldABfn")
    try {
      const key = udpKey31();
      const decipher = createDecipheriv("aes-128-ecb", key, null);
      decipher.setAutoPadding(true);
      const decrypted = Buffer.concat([decipher.update(raw), decipher.final()]);
      const str = decrypted.toString("utf8").replace(/\0/g, "").trim();
      const json = JSON.parse(str);
      if (json.gwId || json.devId) {
        return {
          ip: json.ip || "",
          gwId: json.gwId || json.devId || "",
          active: json.active ?? 2,
          ability: json.ability ?? 0,
          mode: json.mode ?? 0,
          encrypt: json.encrypt ?? false,
          productKey: json.productKey || "",
          version: json.version || "3.1",
        };
      }
    } catch {}
  } catch {}
  return null;
}

export async function discoverTuyaDevices(timeoutMs = DISCOVERY_TIMEOUT): Promise<DiscoveredDevice[]> {
  const found = new Map<string, DiscoveredDevice>();

  const listenOnPort = (port: number): Promise<void> => {
    return new Promise((resolve) => {
      const socket = dgram.createSocket("udp4");

      socket.on("error", () => {
        try { socket.close(); } catch {}
        resolve();
      });

      socket.on("message", (msg, rinfo) => {
        const device = decryptUdpPayload(msg);
        if (device) {
          device.ip = rinfo.address;
          if (device.gwId) {
            found.set(device.gwId, device);
          }
        } else {
          // Try raw JSON directly
          try {
            const str = msg.toString("utf8").replace(/\0/g, "").trim();
            const json = JSON.parse(str);
            if (json.gwId || json.devId) {
              const dev: DiscoveredDevice = {
                ip: rinfo.address,
                gwId: json.gwId || json.devId || rinfo.address,
                active: json.active ?? 2,
                ability: json.ability ?? 0,
                mode: json.mode ?? 0,
                encrypt: json.encrypt ?? false,
                productKey: json.productKey || "",
                version: json.version || "3.3",
              };
              found.set(dev.gwId, dev);
            }
          } catch {}
        }
      });

      socket.bind(port, () => {
        socket.setBroadcast(true);

        // Send discovery broadcast
        const msg = Buffer.from(JSON.stringify({ from: "app" }));
        socket.send(msg, 0, msg.length, port, "255.255.255.255");

        setTimeout(() => {
          try { socket.close(); } catch {}
          resolve();
        }, timeoutMs);
      });
    });
  };

  await Promise.all([
    listenOnPort(TUYA_UDP_PORT_31),
    listenOnPort(TUYA_UDP_PORT_33),
    listenOnPort(TUYA_UDP_PORT_34).catch(() => {}),
  ]);

  return Array.from(found.values());
}

// Map productKey or version to a device type (best guess)
export function guessDeviceType(device: DiscoveredDevice): string {
  // Without productKey lookup we can only guess based on ability flags
  const ability = device.ability;
  if (ability & 0x01) return "light";
  if (ability & 0x02) return "switch";
  if (ability & 0x04) return "socket";
  return "switch"; // default
}
