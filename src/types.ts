export interface Env {
  DEVICE_REGISTRY: DurableObjectNamespace;
  DEVICE_HUB: DurableObjectNamespace;
  AUTH_HMAC_SECRET: string;
  ADMIN_TOKEN: string;
  SERVICE_NAME?: string;
  SERVICE_VERSION?: string;
  STUN_URLS?: string;
  CORS_ORIGINS?: string;
  WINDOWS_UPDATE_MANIFEST?: string;
  MOBILE_UPDATE_MANIFEST?: string;
}

export type Platform = "windows" | "android" | "ios" | "web" | "unknown";

export interface ChallengeClaims {
  typ: "dexk-challenge";
  v: 2;
  nonce: string;
  pkh: string;
  iat: number;
  exp: number;
}

export interface AccessClaims {
  typ: "dexk-access";
  v: 2;
  sub: string;
  pkh: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface DeviceRecord {
  deviceId: string;
  publicKey: string;
  publicKeyHash: string;
  deviceName: string;
  platform: Platform;
  createdAt: number;
  lastSeenAt: number;
  revoked: boolean;
}

export interface SocketAttachment {
  connectionId: string;
  deviceId: string;
  deviceName: string;
  platform: Platform;
  connectedAt: number;
}
