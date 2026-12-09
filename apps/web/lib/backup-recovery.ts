import { getApiBaseUrl } from "./api-base-url";

export type BackupType = "Full" | "Incremental" | "Database" | "Configuration";
export type BackupStatus = "Success" | "Running" | "Failed";

export type BackupRecord = {
  id: string;
  backupId: string;
  name: string;
  type: BackupType;
  dateLabel: string;
  dateValue: string;
  createdBy: string;
  size: string;
  sizeBytes: number;
  status: BackupStatus;
  statusDetail?: string;
  storageName: string;
  storageRegion: string;
  checksum: string;
  duration: string;
  includedItems: string;
  notes: string;
  locked: boolean;
  restorePoint: boolean;
};

export type BackupSchedule = {
  id: string;
  name: string;
  description: string;
  backupType: "full" | "incremental" | "database" | "configuration";
  frequency: "hourly" | "daily" | "weekly" | "monthly";
  weekday: "sunday" | "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday";
  time: string;
  retentionPolicy: "7" | "14" | "30" | "90" | "custom";
  retentionLimit: number;
  destination: "supabase" | "s3";
  enabled: boolean;
  nextRun: string;
  nextRunValue: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type BackupScheduleInput = Omit<
  BackupSchedule,
  "id" | "nextRun" | "nextRunValue" | "createdBy" | "createdAt" | "updatedAt"
>;

export type RetentionPolicy = {
  id: string;
  name: string;
  description: string;
  appliesTo: "all" | "full" | "incremental" | "archive";
  keepLast: number;
  cadence: "daily" | "weekly" | "monthly";
  protectLocked: boolean;
  protectRestorePoints: boolean;
  protectInUse: boolean;
  active: boolean;
  totalBackups: number;
  oldestBackup: string;
  createdBy: string;
  createdAt: string;
  lastModified: string;
};

export type RetentionPolicyInput = Pick<
  RetentionPolicy,
  | "name"
  | "description"
  | "appliesTo"
  | "keepLast"
  | "cadence"
  | "protectLocked"
  | "protectRestorePoints"
  | "protectInUse"
  | "active"
>;

export type BackupOverview = {
  recentBackups: BackupRecord[];
  lastSuccessfulBackup: BackupRecord | null;
  nextScheduledBackup: BackupSchedule | null;
  restorePoints: number;
  activeRetentionPolicy: RetentionPolicy | null;
};

type RawBackup = {
  id: string;
  backupId: string;
  name: string;
  type: string;
  status: string;
  statusDetail?: string | null;
  sizeBytes: number;
  createdBy: string;
  storageName: string;
  storageRegion: string;
  checksum: string;
  durationMs: number;
  includedItems: string[];
  notes: string;
  locked: boolean;
  restorePoint: boolean;
  createdAt: string;
};

type RawSchedule = Omit<BackupSchedule, "backupType" | "frequency" | "destination" | "nextRun" | "nextRunValue"> & {
  backupType: BackupSchedule["backupType"];
  frequency: BackupSchedule["frequency"];
  destination: BackupSchedule["destination"];
  nextRunAt: string;
};

type RawRetention = Omit<RetentionPolicy, "oldestBackup" | "lastModified"> & {
  oldestBackup: string | null;
  updatedAt: string;
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

function mapBackup(row: RawBackup): BackupRecord {
  const type = `${row.type.charAt(0)}${row.type.slice(1).toLowerCase()}` as BackupType;
  const status = `${row.status.charAt(0)}${row.status.slice(1).toLowerCase()}` as BackupStatus;
  return {
    id: row.id,
    backupId: row.backupId,
    name: row.name,
    type,
    dateLabel: formatDate(row.createdAt),
    dateValue: row.createdAt,
    createdBy: row.createdBy,
    size: formatBytes(row.sizeBytes),
    sizeBytes: row.sizeBytes,
    status,
    statusDetail: row.statusDetail ?? undefined,
    storageName: row.storageName,
    storageRegion: row.storageRegion,
    checksum: row.checksum,
    duration: formatDuration(row.durationMs),
    includedItems: row.includedItems.join(", "),
    notes: row.notes,
    locked: row.locked,
    restorePoint: row.restorePoint,
  };
}

function mapSchedule(row: RawSchedule): BackupSchedule {
  return {
    ...row,
    nextRun: formatDate(row.nextRunAt),
    nextRunValue: row.nextRunAt,
  };
}

function mapRetention(row: RawRetention): RetentionPolicy {
  return {
    ...row,
    oldestBackup: formatDate(row.oldestBackup),
    lastModified: formatDate(row.updatedAt),
  };
}

function apiErrorMessage(payload: { message?: string | string[] } | null, fallback: string) {
  const message = payload?.message;
  if (Array.isArray(message)) return message.filter(Boolean).join(" ") || fallback;
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new Error("API is not configured.");
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });
  const payload = (await response.json().catch(() => null)) as { data?: T; message?: string | string[] } | null;
  if (!response.ok) throw new Error(apiErrorMessage(payload, "Backup request failed."));
  return payload?.data as T;
}

async function downloadFromApi(path: string, fallbackName: string) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new Error("API is not configured.");
  const response = await fetch(`${baseUrl}${path}`);
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    throw new Error(apiErrorMessage(payload, "Unable to download file."));
  }
  const blob = await response.blob();
  const header = response.headers.get("Content-Disposition");
  const match = header?.match(/filename="([^"]+)"/);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = match?.[1] ?? fallbackName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function fetchBackupOverview(): Promise<BackupOverview> {
  const raw = await request<{
    recentBackups: RawBackup[];
    lastSuccessfulBackup: RawBackup | null;
    nextScheduledBackup: RawSchedule | null;
    restorePoints: number;
    activeRetentionPolicy: RawRetention | null;
  }>("/backups/overview");
  return {
    recentBackups: raw.recentBackups.map(mapBackup),
    lastSuccessfulBackup: raw.lastSuccessfulBackup ? mapBackup(raw.lastSuccessfulBackup) : null,
    nextScheduledBackup: raw.nextScheduledBackup ? mapSchedule(raw.nextScheduledBackup) : null,
    restorePoints: raw.restorePoints,
    activeRetentionPolicy: raw.activeRetentionPolicy ? mapRetention(raw.activeRetentionPolicy) : null,
  };
}

export async function fetchBackups() {
  return (await request<RawBackup[]>("/backups")).map(mapBackup);
}

export async function runBackupNow() {
  return mapBackup(
    await request<RawBackup>("/backups", {
      method: "POST",
      body: JSON.stringify({ type: "full" }),
    }),
  );
}

export async function importBackup(file: File) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new Error("API is not configured.");
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`${baseUrl}/backups/import`, {
    method: "POST",
    body: form,
  });
  const payload = (await response.json().catch(() => null)) as { data?: RawBackup; message?: string | string[] } | null;
  if (!response.ok || !payload?.data) {
    throw new Error(apiErrorMessage(payload, "Unable to import backup."));
  }
  return mapBackup(payload.data);
}

export async function verifyBackup(id: string) {
  return request<{ valid: boolean; checksum: string; expectedChecksum: string }>(`/backups/${id}/verify`, {
    method: "POST",
  });
}

export async function deleteBackup(id: string) {
  return request<{ id: string }>(`/backups/${id}`, { method: "DELETE" });
}

export async function downloadBackup(id: string) {
  await downloadFromApi(`/backups/${id}/download`, `${id}.hbak`);
}

export async function fetchBackupSchedules() {
  return (await request<RawSchedule[]>("/backups/schedules/list")).map(mapSchedule);
}

export async function createBackupSchedule(input: BackupScheduleInput) {
  return mapSchedule(
    await request<RawSchedule>("/backups/schedules", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}

export async function updateBackupSchedule(id: string, input: BackupScheduleInput) {
  return mapSchedule(
    await request<RawSchedule>(`/backups/schedules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  );
}

export async function deleteBackupSchedule(id: string) {
  return request<{ id: string }>(`/backups/schedules/${id}`, { method: "DELETE" });
}

export async function fetchRetentionPolicies() {
  return (await request<RawRetention[]>("/backups/retention/list")).map(mapRetention);
}

export async function createRetentionPolicy(input: RetentionPolicyInput) {
  return mapRetention(
    await request<RawRetention>("/backups/retention", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}

export async function updateRetentionPolicy(id: string, input: RetentionPolicyInput) {
  return mapRetention(
    await request<RawRetention>(`/backups/retention/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  );
}

export async function deleteRetentionPolicy(id: string) {
  return request<{ id: string }>(`/backups/retention/${id}`, { method: "DELETE" });
}

export async function restoreBackup(input: {
  backupId: string;
  environment: "production" | "staging" | "development";
  createSafetyBackup: boolean;
  acknowledged: boolean;
}) {
  return request<{ id: string; status: string }>("/backups/restore", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      restoreType: "full",
      includedItems: ["Database", "Files", "Configurations"],
    }),
  });
}

export async function createDataExport(input: {
  categories: string[];
  format: "zip" | "sql" | "csv";
  destination: "download" | "storage";
  compress: boolean;
  includeMetadata: boolean;
}) {
  return request<{ id: string; name: string; status: string }>("/backups/exports", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type DataExportJob = {
  id: string;
  name: string;
  exportType: string;
  format: string;
  destination: string;
  categories: string[];
  status: string;
  statusDetail?: string | null;
  sizeBytes: number;
  requestedBy: string;
  createdAt: string;
};

export async function fetchDataExports() {
  return request<DataExportJob[]>("/backups/exports/list");
}

export type ExportCategoryStats = {
  count: number;
  countLabel: string;
  sizeMb: number;
};

export async function fetchExportStats() {
  return request<Record<"database" | "documents" | "users" | "config" | "audit" | "app", ExportCategoryStats>>(
    "/backups/exports/stats",
  );
}

export async function deleteDataExport(id: string) {
  return request<{ id: string }>(`/backups/exports/${id}`, { method: "DELETE" });
}

export async function downloadDataExport(id: string) {
  await downloadFromApi(`/backups/exports/${id}/download`, `${id}.zip`);
}
