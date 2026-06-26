import { createHash, createHmac, randomUUID } from "crypto";

interface TuyaConfig {
  clientId: string;
  clientSecret: string;
  region: string;
}

export interface TuyaCloudDevice {
  id: string;
  name?: string;
  category?: string;
  product_name?: string;
  local_key?: string;
  ip?: string;
  online?: boolean;
}

interface TuyaApiResponse<T> {
  success: boolean;
  result: T;
  msg?: string;
}

const REGION_HOSTS: Record<string, string> = {
  cn: "openapi.tuyacn.com",
  us: "openapi.tuyaus.com",
  eu: "openapi.tuyaeu.com",
  in: "openapi.tuyain.com",
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function makeSign(
  clientId: string,
  clientSecret: string,
  timestamp: string,
  nonce: string,
  method: string,
  pathWithQuery: string,
  body: string,
  accessToken?: string,
): string {
  const contentHash = sha256(body || "");
  const stringToSign = `${method.toUpperCase()}\n${contentHash}\n\n${pathWithQuery}`;
  const signPayload = `${clientId}${accessToken ?? ""}${timestamp}${nonce}${stringToSign}`;
  return createHmac("sha256", clientSecret).update(signPayload).digest("hex").toUpperCase();
}

async function tuyaRequest<T>(
  config: TuyaConfig,
  method: string,
  pathWithQuery: string,
  body = "",
  accessToken?: string,
): Promise<TuyaApiResponse<T>> {
  const host = REGION_HOSTS[config.region] ?? REGION_HOSTS.eu;
  const url = `https://${host}${pathWithQuery}`;
  const timestamp = Date.now().toString();
  const nonce = randomUUID();
  const sign = makeSign(
    config.clientId,
    config.clientSecret,
    timestamp,
    nonce,
    method,
    pathWithQuery,
    body,
    accessToken,
  );

  const response = await fetch(url, {
    method,
    headers: {
      client_id: config.clientId,
      t: timestamp,
      nonce,
      sign_method: "HMAC-SHA256",
      sign,
      ...(accessToken ? { access_token: accessToken } : {}),
      "Content-Type": "application/json",
    },
    body: body || undefined,
  });

  const json = await response.json() as TuyaApiResponse<T>;
  if (!response.ok || !json.success) {
    throw new Error(json.msg || `Tuya API error (${response.status})`);
  }
  return json;
}

export async function getTuyaAccessToken(config: TuyaConfig): Promise<string> {
  const res = await tuyaRequest<{ access_token: string }>(config, "GET", "/v1.0/token?grant_type=1");
  return res.result.access_token;
}

export async function getTuyaDeviceList(config: TuyaConfig): Promise<TuyaCloudDevice[]> {
  const token = await getTuyaAccessToken(config);
  const pageSize = 100;
  let pageNo = 1;
  const devices: TuyaCloudDevice[] = [];

  while (true) {
    const result = await tuyaRequest<{ devices: TuyaCloudDevice[]; total: number }>(
      config,
      "GET",
      `/v1.0/iot-03/devices?page_size=${pageSize}&page_no=${pageNo}`,
      "",
      token,
    );
    const chunk = result.result.devices || [];
    devices.push(...chunk);

    if (chunk.length < pageSize || devices.length >= (result.result.total || 0)) break;
    pageNo += 1;
  }

  return devices;
}
