import { getApiBaseUrl } from "./api-base-url";

export type MfaPolicy = "admins" | "all" | "optional";
export type IpPolicy = "any" | "whitelist";
export type AuthMethod = "email" | "totp";

export type PasswordPolicy = {
  minLength: string;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  special: boolean;
  expiration: string;
};

export type SecuritySettings = {
  password: PasswordPolicy;
  sessionTimeout: string;
  maxLoginAttempts: string;
  lockoutDuration: string;
  maxConcurrentSessions: string;
  mfaPolicy: MfaPolicy;
  authMethods: Record<AuthMethod, boolean>;
  ipPolicy: IpPolicy;
};

export const defaultSecuritySettings: SecuritySettings = {
  password: {
    minLength: "8",
    uppercase: true,
    lowercase: true,
    numbers: true,
    special: true,
    expiration: "90",
  },
  sessionTimeout: "30",
  maxLoginAttempts: "5",
  lockoutDuration: "15",
  maxConcurrentSessions: "2",
  mfaPolicy: "optional",
  authMethods: {
    email: true,
    totp: false,
  },
  ipPolicy: "any",
};

const allowedMinLength = new Set(["8", "10", "12", "16"]);
const allowedExpiration = new Set(["30", "60", "90", "never"]);
const allowedTimeout = new Set(["15", "30", "60", "120"]);
const allowedAttempts = new Set(["3", "5", "8", "10"]);
const allowedLockout = new Set(["5", "15", "30", "60"]);
const allowedConcurrent = new Set(["1", "2", "3", "5"]);
const allowedMfa = new Set<MfaPolicy>(["admins", "all", "optional"]);
const allowedIp = new Set<IpPolicy>(["any", "whitelist"]);

function oneOf(value: unknown, allowed: Set<string>, fallback: string) {
  return typeof value === "string" && allowed.has(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

export function normalizeSecuritySettings(
  value: Partial<SecuritySettings> | null | undefined,
): SecuritySettings {
  const password = value?.password;
  const methods = value?.authMethods;

  return {
    password: {
      minLength: oneOf(password?.minLength, allowedMinLength, defaultSecuritySettings.password.minLength),
      uppercase: asBoolean(password?.uppercase, defaultSecuritySettings.password.uppercase),
      lowercase: asBoolean(password?.lowercase, defaultSecuritySettings.password.lowercase),
      numbers: asBoolean(password?.numbers, defaultSecuritySettings.password.numbers),
      special: asBoolean(password?.special, defaultSecuritySettings.password.special),
      expiration: oneOf(password?.expiration, allowedExpiration, defaultSecuritySettings.password.expiration),
    },
    sessionTimeout: oneOf(value?.sessionTimeout, allowedTimeout, defaultSecuritySettings.sessionTimeout),
    maxLoginAttempts: oneOf(value?.maxLoginAttempts, allowedAttempts, defaultSecuritySettings.maxLoginAttempts),
    lockoutDuration: oneOf(value?.lockoutDuration, allowedLockout, defaultSecuritySettings.lockoutDuration),
    maxConcurrentSessions: oneOf(
      value?.maxConcurrentSessions,
      allowedConcurrent,
      defaultSecuritySettings.maxConcurrentSessions,
    ),
    mfaPolicy: oneOf(value?.mfaPolicy, allowedMfa, defaultSecuritySettings.mfaPolicy) as MfaPolicy,
    authMethods: {
      email: true,
      totp: asBoolean(methods?.totp, defaultSecuritySettings.authMethods.totp),
    },
    ipPolicy: oneOf(value?.ipPolicy, allowedIp, defaultSecuritySettings.ipPolicy) as IpPolicy,
  };
}

async function requestSecurity(init?: RequestInit) {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    throw new Error("API is not configured.");
  }

  const isGet = !init?.method || init.method === "GET";
  const response = await fetch(`${apiBaseUrl}/organization-settings`, {
    ...init,
    headers: {
      ...(isGet ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json().catch(() => null)) as
    | { data?: { securitySettings?: Partial<SecuritySettings> }; message?: string }
    | null;

  if (!response.ok) {
    throw new Error(payload?.message ?? "Unable to load security settings.");
  }

  return normalizeSecuritySettings(payload?.data?.securitySettings);
}

export async function fetchSecuritySettings() {
  return requestSecurity();
}

export async function persistSecuritySettings(settings: SecuritySettings) {
  return requestSecurity({
    method: "PATCH",
    body: JSON.stringify({ securitySettings: normalizeSecuritySettings(settings) }),
  });
}
