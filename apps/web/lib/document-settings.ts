import { getApiBaseUrl } from "./api-base-url";

export type DocumentFileType = "PDF" | "DOC" | "DOCX" | "XLSX" | "PPTX" | "TXT" | "JPG" | "PNG";

export type DocumentSettings = {
  maxFileSize: string;
  allowedTypes: DocumentFileType[];
  versionRetention: string;
  retentionPeriod: string;
  autoProcessing: boolean;
  storageLocation: string;
  encryptDocuments: boolean;
  scanMalware: boolean;
  restrictDownload: boolean;
  watermarkDocuments: boolean;
  auditAccess: boolean;
};

export const allDocumentFileTypes: DocumentFileType[] = [
  "PDF",
  "DOC",
  "DOCX",
  "XLSX",
  "PPTX",
  "TXT",
  "JPG",
  "PNG",
];

export const defaultDocumentSettings: DocumentSettings = {
  maxFileSize: "100",
  allowedTypes: [...allDocumentFileTypes],
  versionRetention: "10",
  retentionPeriod: "7y",
  autoProcessing: true,
  storageLocation: "supabase",
  encryptDocuments: true,
  scanMalware: true,
  restrictDownload: true,
  watermarkDocuments: false,
  auditAccess: true,
};

const allowedFileSizes = new Set(["25", "50", "100", "250"]);
const allowedVersions = new Set(["5", "10", "25", "all"]);
const allowedRetention = new Set(["1y", "3y", "7y", "10y"]);
const allowedStorage = new Set(["supabase", "s3"]);
const allowedTypes = new Set<DocumentFileType>(allDocumentFileTypes);

function oneOf(value: unknown, allowed: Set<string>, fallback: string) {
  return typeof value === "string" && allowed.has(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

export function normalizeDocumentSettings(
  value: Partial<DocumentSettings> | null | undefined,
): DocumentSettings {
  const types = Array.isArray(value?.allowedTypes)
    ? value.allowedTypes.filter((type): type is DocumentFileType => allowedTypes.has(type as DocumentFileType))
    : defaultDocumentSettings.allowedTypes;

  return {
    maxFileSize: oneOf(value?.maxFileSize, allowedFileSizes, defaultDocumentSettings.maxFileSize),
    allowedTypes: types.length > 0 ? types : [...defaultDocumentSettings.allowedTypes],
    versionRetention: oneOf(
      value?.versionRetention,
      allowedVersions,
      defaultDocumentSettings.versionRetention,
    ),
    retentionPeriod: oneOf(
      value?.retentionPeriod,
      allowedRetention,
      defaultDocumentSettings.retentionPeriod,
    ),
    autoProcessing: asBoolean(value?.autoProcessing, defaultDocumentSettings.autoProcessing),
    storageLocation: oneOf(
      value?.storageLocation,
      allowedStorage,
      defaultDocumentSettings.storageLocation,
    ),
    encryptDocuments: asBoolean(value?.encryptDocuments, defaultDocumentSettings.encryptDocuments),
    scanMalware: asBoolean(value?.scanMalware, defaultDocumentSettings.scanMalware),
    restrictDownload: asBoolean(value?.restrictDownload, defaultDocumentSettings.restrictDownload),
    watermarkDocuments: asBoolean(
      value?.watermarkDocuments,
      defaultDocumentSettings.watermarkDocuments,
    ),
    auditAccess: asBoolean(value?.auditAccess, defaultDocumentSettings.auditAccess),
  };
}

async function requestDocumentSettings(init?: RequestInit) {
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
    | { data?: { documentSettings?: Partial<DocumentSettings> }; message?: string }
    | null;

  if (!response.ok) {
    throw new Error(payload?.message ?? "Unable to load document settings.");
  }

  return normalizeDocumentSettings(payload?.data?.documentSettings);
}

export async function fetchDocumentSettings() {
  return requestDocumentSettings();
}

export async function persistDocumentSettings(settings: DocumentSettings) {
  return requestDocumentSettings({
    method: "PATCH",
    body: JSON.stringify({ documentSettings: normalizeDocumentSettings(settings) }),
  });
}
