"use client";

import { useEffect, useState } from "react";
import { getApiBaseUrl } from "./api-base-url";

export const SYSTEM_SETTINGS_CHANGED_EVENT = "hinora-system-settings-changed";
const ASSISTANT_CACHE_KEY = "hinora_ai_assistant_enabled";
const MAINTENANCE_CACHE_KEY = "hinora_maintenance_mode";
const SETTINGS_SYNC_KEY = "hinora_system_settings_sync";

type SystemSettingsChangedDetail = {
  hinoraAiAssistant?: boolean;
  maintenanceMode?: boolean;
};

export type SystemEnvironment = "production" | "staging" | "development";
export type AuditLogRetention = "12" | "24" | "36" | "60";

export type SmtpPort = "25" | "465" | "587" | "2525";

export type SystemSettings = {
  maintenanceMode: boolean;
  hinoraAiAssistant: boolean;
  aiPolicyAnalysis: boolean;
  systemEmailSender: string;
  smtpHost: string;
  smtpPort: SmtpPort;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpPassSet: boolean;
  auditLogRetention: AuditLogRetention;
  environment: SystemEnvironment;
};

export const defaultSystemSettings: SystemSettings = {
  maintenanceMode: false,
  hinoraAiAssistant: true,
  aiPolicyAnalysis: true,
  systemEmailSender: "it@rbitogon.com",
  smtpHost: "mail.rbitogon.com",
  smtpPort: "465",
  smtpSecure: true,
  smtpUser: "it@rbitogon.com",
  smtpPass: "",
  smtpPassSet: false,
  auditLogRetention: "24",
  environment: "production",
};

const allowedRetention = new Set<AuditLogRetention>(["12", "24", "36", "60"]);
const allowedEnvironment = new Set<SystemEnvironment>(["production", "staging", "development"]);
const allowedSmtpPorts = new Set<SmtpPort>(["25", "465", "587", "2525"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: Set<T>, fallback: T): T {
  return typeof value === "string" && allowed.has(value as T) ? (value as T) : fallback;
}

export function normalizeSystemSettings(
  value: Partial<SystemSettings> | null | undefined,
): SystemSettings {
  const sender =
    typeof value?.systemEmailSender === "string" ? value.systemEmailSender.trim().toLowerCase() : "";

  return {
    maintenanceMode: asBoolean(value?.maintenanceMode, defaultSystemSettings.maintenanceMode),
    hinoraAiAssistant: asBoolean(value?.hinoraAiAssistant, defaultSystemSettings.hinoraAiAssistant),
    aiPolicyAnalysis: asBoolean(value?.aiPolicyAnalysis, defaultSystemSettings.aiPolicyAnalysis),
    systemEmailSender: emailPattern.test(sender) ? sender : defaultSystemSettings.systemEmailSender,
    smtpHost:
      typeof value?.smtpHost === "string" && value.smtpHost.trim()
        ? value.smtpHost.trim()
        : defaultSystemSettings.smtpHost,
    smtpPort: oneOf(value?.smtpPort, allowedSmtpPorts, defaultSystemSettings.smtpPort),
    smtpSecure: asBoolean(
      value?.smtpSecure,
      value?.smtpPort === "465" ? true : defaultSystemSettings.smtpSecure,
    ),
    smtpUser:
      typeof value?.smtpUser === "string" && value.smtpUser.trim()
        ? value.smtpUser.trim()
        : defaultSystemSettings.smtpUser,
    smtpPass: typeof value?.smtpPass === "string" ? value.smtpPass : "",
    smtpPassSet: asBoolean(value?.smtpPassSet, false),
    auditLogRetention: oneOf(
      value?.auditLogRetention,
      allowedRetention,
      defaultSystemSettings.auditLogRetention,
    ),
    environment: oneOf(value?.environment, allowedEnvironment, defaultSystemSettings.environment),
  };
}

export function isValidSystemEmail(value: string) {
  return emailPattern.test(value.trim().toLowerCase());
}

async function requestSystemSettings(init?: RequestInit) {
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
    | { data?: { systemSettings?: Partial<SystemSettings> }; message?: string }
    | null;

  if (!response.ok) {
    throw new Error(payload?.message ?? "Unable to load system settings.");
  }

  return normalizeSystemSettings(payload?.data?.systemSettings);
}

function readCachedAssistantEnabled() {
  return readCachedFlag(ASSISTANT_CACHE_KEY, true);
}

function writeCachedAssistantEnabled(enabled: boolean) {
  writeCachedFlag(ASSISTANT_CACHE_KEY, enabled);
}

function readCachedMaintenanceMode() {
  return readCachedFlag(MAINTENANCE_CACHE_KEY, false);
}

function writeCachedMaintenanceMode(enabled: boolean) {
  writeCachedFlag(MAINTENANCE_CACHE_KEY, enabled);
}

function readCachedFlag(key: string, fallback: boolean) {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === "0") return false;
    if (raw === "1") return true;
  } catch {
    // Ignore storage failures.
  }

  return fallback;
}

function writeCachedFlag(key: string, enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(key, enabled ? "1" : "0");
  } catch {
    // Ignore storage failures.
  }
}

function publishSystemSettings(settings: SystemSettings) {
  writeCachedAssistantEnabled(settings.hinoraAiAssistant);
  writeCachedMaintenanceMode(settings.maintenanceMode);
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(SYSTEM_SETTINGS_CHANGED_EVENT, {
      detail: {
        hinoraAiAssistant: settings.hinoraAiAssistant,
        maintenanceMode: settings.maintenanceMode,
      } satisfies SystemSettingsChangedDetail,
    }),
  );
  try {
    window.localStorage.setItem(
      SETTINGS_SYNC_KEY,
      JSON.stringify({
        hinoraAiAssistant: settings.hinoraAiAssistant,
        maintenanceMode: settings.maintenanceMode,
        t: Date.now(),
      }),
    );
  } catch {
    // Ignore storage failures.
  }
}

function applyChangedDetail(detail: SystemSettingsChangedDetail | undefined) {
  if (typeof detail?.hinoraAiAssistant === "boolean") {
    writeCachedAssistantEnabled(detail.hinoraAiAssistant);
  }
  if (typeof detail?.maintenanceMode === "boolean") {
    writeCachedMaintenanceMode(detail.maintenanceMode);
  }
}

export async function fetchSystemSettings() {
  return requestSystemSettings();
}

export async function persistSystemSettings(settings: SystemSettings) {
  const saved = await requestSystemSettings({
    method: "PATCH",
    body: JSON.stringify({ systemSettings: normalizeSystemSettings(settings) }),
  });
  publishSystemSettings(saved);
  return saved;
}

function parseSyncDetail(raw: string | null): SystemSettingsChangedDetail | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as SystemSettingsChangedDetail;
  } catch {
    return null;
  }
}

function subscribeToSystemSettings(onSettings: (settings: SystemSettingsChangedDetail) => void) {
  let cancelled = false;

  async function load() {
    try {
      const settings = await fetchSystemSettings();
      if (cancelled) {
        return;
      }
      writeCachedAssistantEnabled(settings.hinoraAiAssistant);
      writeCachedMaintenanceMode(settings.maintenanceMode);
      onSettings({
        hinoraAiAssistant: settings.hinoraAiAssistant,
        maintenanceMode: settings.maintenanceMode,
      });
    } catch {
      // Keep the cached or default value.
    }
  }

  void load();

  function onChanged(event: Event) {
    const detail = (event as CustomEvent<SystemSettingsChangedDetail>).detail;
    applyChangedDetail(detail);
    onSettings(detail ?? {});
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== SETTINGS_SYNC_KEY) {
      return;
    }
    const detail = parseSyncDetail(event.newValue);
    if (!detail) {
      return;
    }
    applyChangedDetail(detail);
    onSettings(detail);
  }

  function onVisible() {
    if (document.visibilityState === "visible") {
      void load();
    }
  }

  window.addEventListener(SYSTEM_SETTINGS_CHANGED_EVENT, onChanged);
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    cancelled = true;
    window.removeEventListener(SYSTEM_SETTINGS_CHANGED_EVENT, onChanged);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useHinoraAiAssistantEnabled() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(readCachedAssistantEnabled());
    return subscribeToSystemSettings((detail) => {
      if (typeof detail.hinoraAiAssistant === "boolean") {
        setEnabled(detail.hinoraAiAssistant);
      }
    });
  }, []);

  return enabled;
}

export function useMaintenanceModeEnabled() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(readCachedMaintenanceMode());
    return subscribeToSystemSettings((detail) => {
      if (typeof detail.maintenanceMode === "boolean") {
        setEnabled(detail.maintenanceMode);
      }
    });
  }, []);

  return enabled;
}
