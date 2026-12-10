import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { decryptSecret, encryptSecret, isEncryptedSecret } from '../common/secret-box';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_ID = 'default';

const defaults = {
  organizationName: 'Rural Bank of Hinora',
  organizationCode: 'RBH',
  organizationAddress:
    'Main Corporate Office\nLa Trinidad, Benguet 2601\nPhilippines',
  organizationPhone: '+63 74 422 1000',
  logoUrl: '/branding/hinora-logo-icon.png',
  timeZone: 'asia-manila',
  dateFormat: 'mm-dd-yyyy',
  timeFormat: '12h',
  language: 'en-ph',
  landingPage: 'dashboard',
  policyVisibility: 'assigned',
} as const;

const passwordMinLengthValues = ['8', '10', '12', '16'] as const;
const passwordExpirationValues = ['30', '60', '90', 'never'] as const;
const sessionTimeoutValues = ['15', '30', '60', '120'] as const;
const maxLoginAttemptValues = ['3', '5', '8', '10'] as const;
const lockoutDurationValues = ['5', '15', '30', '60'] as const;
const concurrentSessionValues = ['1', '2', '3', '5'] as const;
const mfaPolicyValues = ['admins', 'all', 'optional'] as const;
const ipPolicyValues = ['any', 'whitelist'] as const;

export type SecuritySettings = {
  password: {
    minLength: (typeof passwordMinLengthValues)[number];
    uppercase: boolean;
    lowercase: boolean;
    numbers: boolean;
    special: boolean;
    expiration: (typeof passwordExpirationValues)[number];
  };
  sessionTimeout: (typeof sessionTimeoutValues)[number];
  maxLoginAttempts: (typeof maxLoginAttemptValues)[number];
  lockoutDuration: (typeof lockoutDurationValues)[number];
  maxConcurrentSessions: (typeof concurrentSessionValues)[number];
  mfaPolicy: (typeof mfaPolicyValues)[number];
  authMethods: {
    email: true;
    totp: boolean;
  };
  ipPolicy: (typeof ipPolicyValues)[number];
};

const documentFileTypes = [
  'PDF',
  'DOC',
  'DOCX',
  'XLSX',
  'PPTX',
  'TXT',
  'JPG',
  'PNG',
] as const;
const documentFileSizeValues = ['25', '50', '100', '250'] as const;
const documentVersionValues = ['5', '10', '25', 'all'] as const;
const documentRetentionValues = ['1y', '3y', '7y', '10y'] as const;
const documentStorageValues = ['supabase', 's3'] as const;
const auditLogRetentionValues = ['12', '24', '36', '60'] as const;
const systemEnvironmentValues = ['production', 'staging', 'development'] as const;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DocumentSettings = {
  maxFileSize: (typeof documentFileSizeValues)[number];
  allowedTypes: Array<(typeof documentFileTypes)[number]>;
  versionRetention: (typeof documentVersionValues)[number];
  retentionPeriod: (typeof documentRetentionValues)[number];
  autoProcessing: boolean;
  storageLocation: (typeof documentStorageValues)[number];
  encryptDocuments: boolean;
  scanMalware: boolean;
  restrictDownload: boolean;
  watermarkDocuments: boolean;
  auditAccess: boolean;
};

export type SystemSettings = {
  maintenanceMode: boolean;
  hinoraAiAssistant: boolean;
  aiPolicyAnalysis: boolean;
  systemEmailSender: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpPassSet: boolean;
  auditLogRetention: (typeof auditLogRetentionValues)[number];
  environment: (typeof systemEnvironmentValues)[number];
};

export const defaultSecuritySettings: SecuritySettings = {
  password: {
    minLength: '8',
    uppercase: true,
    lowercase: true,
    numbers: true,
    special: true,
    expiration: '90',
  },
  sessionTimeout: '30',
  maxLoginAttempts: '5',
  lockoutDuration: '15',
  maxConcurrentSessions: '2',
  mfaPolicy: 'optional',
  authMethods: {
    email: true,
    totp: false,
  },
  ipPolicy: 'any',
};

export const defaultDocumentSettings: DocumentSettings = {
  maxFileSize: '100',
  allowedTypes: [...documentFileTypes],
  versionRetention: '10',
  retentionPeriod: '7y',
  autoProcessing: true,
  storageLocation: 'supabase',
  encryptDocuments: true,
  scanMalware: true,
  restrictDownload: true,
  watermarkDocuments: false,
  auditAccess: true,
};

export const defaultSystemSettings: SystemSettings = {
  maintenanceMode: false,
  hinoraAiAssistant: true,
  aiPolicyAnalysis: true,
  systemEmailSender: 'it@rbitogon.com',
  smtpHost: 'mail.rbitogon.com',
  smtpPort: '465',
  smtpSecure: true,
  smtpUser: 'it@rbitogon.com',
  smtpPass: '',
  smtpPassSet: false,
  auditLogRetention: '24',
  environment: 'production',
};

@Injectable()
export class OrganizationSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const row = await this.ensureRow();
    return { data: this.toResponse(row) };
  }

  async getSystemSettings() {
    const row = await this.ensureRow();
    return this.normalizeSystem(row.systemSettings, { includePassword: true });
  }

  async getSecuritySettings() {
    const row = await this.ensureRow();
    return this.normalizeSecurity(row.securitySettings);
  }

  async update(body: Record<string, unknown>) {
    const row = await this.ensureRow();
    const hasSecurity = body.securitySettings !== undefined;
    const hasDocuments = body.documentSettings !== undefined;
    const hasSystem = body.systemSettings !== undefined;
    const hasOrganization = this.hasOrganizationFields(body);

    if (!hasOrganization && !hasSecurity && !hasDocuments && !hasSystem) {
      throw new BadRequestException('No settings to update.');
    }

    const data: Prisma.OrganizationSettingsUpdateInput = {};

    if (hasOrganization) {
      const organizationName = this.readRequiredString(
        body.organizationName,
        'organizationName',
      );
      const organizationCode = this.readRequiredString(
        body.organizationCode,
        'organizationCode',
      );
      data.organizationName = organizationName;
      data.organizationCode = organizationCode;
      data.organizationAddress = this.readString(body.organizationAddress);
      data.organizationPhone = this.readString(body.organizationPhone);
      data.logoUrl = this.readLogoUrl(body.logoUrl);
      data.timeZone = this.readOptionalString(body.timeZone) ?? defaults.timeZone;
      data.dateFormat =
        this.readOptionalString(body.dateFormat) ?? defaults.dateFormat;
      data.timeFormat =
        this.readOptionalString(body.timeFormat) ?? defaults.timeFormat;
      data.language = this.readOptionalString(body.language) ?? defaults.language;
      data.landingPage =
        this.readOptionalString(body.landingPage) ?? defaults.landingPage;
      data.policyVisibility =
        this.readOptionalString(body.policyVisibility) ??
        defaults.policyVisibility;
    }

    if (hasSecurity) {
      data.securitySettings = this.normalizeSecurity(
        body.securitySettings,
      ) as Prisma.InputJsonValue;
    }

    if (hasDocuments) {
      data.documentSettings = this.normalizeDocuments(
        body.documentSettings,
      ) as Prisma.InputJsonValue;
    }

    if (hasSystem) {
      const current = this.normalizeSystem(row.systemSettings, {
        includePassword: true,
      });
      data.systemSettings = this.toStoredSystem(
        this.normalizeSystem(body.systemSettings, {
          existingPass: current.smtpPass,
          includePassword: true,
        }),
      );
    }

    const updated = await this.prisma.organizationSettings.update({
      where: { id: DEFAULT_ID },
      data,
    });

    return { data: this.toResponse(updated) };
  }

  normalizeSecurity(value: unknown): SecuritySettings {
    const raw =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const passwordRaw =
      raw.password && typeof raw.password === 'object' && !Array.isArray(raw.password)
        ? (raw.password as Record<string, unknown>)
        : {};
    const methodsRaw =
      raw.authMethods &&
      typeof raw.authMethods === 'object' &&
      !Array.isArray(raw.authMethods)
        ? (raw.authMethods as Record<string, unknown>)
        : {};

    return {
      password: {
        minLength: this.oneOf(
          passwordRaw.minLength,
          passwordMinLengthValues,
          defaultSecuritySettings.password.minLength,
        ),
        uppercase: this.readBoolean(
          passwordRaw.uppercase,
          defaultSecuritySettings.password.uppercase,
        ),
        lowercase: this.readBoolean(
          passwordRaw.lowercase,
          defaultSecuritySettings.password.lowercase,
        ),
        numbers: this.readBoolean(
          passwordRaw.numbers,
          defaultSecuritySettings.password.numbers,
        ),
        special: this.readBoolean(
          passwordRaw.special,
          defaultSecuritySettings.password.special,
        ),
        expiration: this.oneOf(
          passwordRaw.expiration,
          passwordExpirationValues,
          defaultSecuritySettings.password.expiration,
        ),
      },
      sessionTimeout: this.oneOf(
        raw.sessionTimeout,
        sessionTimeoutValues,
        defaultSecuritySettings.sessionTimeout,
      ),
      maxLoginAttempts: this.oneOf(
        raw.maxLoginAttempts,
        maxLoginAttemptValues,
        defaultSecuritySettings.maxLoginAttempts,
      ),
      lockoutDuration: this.oneOf(
        raw.lockoutDuration,
        lockoutDurationValues,
        defaultSecuritySettings.lockoutDuration,
      ),
      maxConcurrentSessions: this.oneOf(
        raw.maxConcurrentSessions,
        concurrentSessionValues,
        defaultSecuritySettings.maxConcurrentSessions,
      ),
      mfaPolicy: this.oneOf(
        raw.mfaPolicy,
        mfaPolicyValues,
        defaultSecuritySettings.mfaPolicy,
      ),
      authMethods: {
        email: true,
        totp: this.readBoolean(
          methodsRaw.totp,
          defaultSecuritySettings.authMethods.totp,
        ),
      },
      ipPolicy: this.oneOf(
        raw.ipPolicy,
        ipPolicyValues,
        defaultSecuritySettings.ipPolicy,
      ),
    };
  }

  normalizeDocuments(value: unknown): DocumentSettings {
    const raw =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const types = Array.isArray(raw.allowedTypes)
      ? raw.allowedTypes.filter(
          (type): type is (typeof documentFileTypes)[number] =>
            typeof type === 'string' &&
            (documentFileTypes as readonly string[]).includes(type),
        )
      : defaultDocumentSettings.allowedTypes;

    return {
      maxFileSize: this.oneOf(
        raw.maxFileSize,
        documentFileSizeValues,
        defaultDocumentSettings.maxFileSize,
      ),
      allowedTypes: types.length > 0 ? types : [...defaultDocumentSettings.allowedTypes],
      versionRetention: this.oneOf(
        raw.versionRetention,
        documentVersionValues,
        defaultDocumentSettings.versionRetention,
      ),
      retentionPeriod: this.oneOf(
        raw.retentionPeriod,
        documentRetentionValues,
        defaultDocumentSettings.retentionPeriod,
      ),
      autoProcessing: this.readBoolean(
        raw.autoProcessing,
        defaultDocumentSettings.autoProcessing,
      ),
      storageLocation: this.oneOf(
        raw.storageLocation,
        documentStorageValues,
        defaultDocumentSettings.storageLocation,
      ),
      encryptDocuments: this.readBoolean(
        raw.encryptDocuments,
        defaultDocumentSettings.encryptDocuments,
      ),
      scanMalware: this.readBoolean(
        raw.scanMalware,
        defaultDocumentSettings.scanMalware,
      ),
      restrictDownload: this.readBoolean(
        raw.restrictDownload,
        defaultDocumentSettings.restrictDownload,
      ),
      watermarkDocuments: this.readBoolean(
        raw.watermarkDocuments,
        defaultDocumentSettings.watermarkDocuments,
      ),
      auditAccess: this.readBoolean(
        raw.auditAccess,
        defaultDocumentSettings.auditAccess,
      ),
    };
  }

  normalizeSystem(
    value: unknown,
    options?: { existingPass?: string; includePassword?: boolean },
  ): SystemSettings {
    const raw =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const sender =
      typeof raw.systemEmailSender === 'string'
        ? raw.systemEmailSender.trim().toLowerCase()
        : '';

    if (sender && !emailPattern.test(sender)) {
      throw new BadRequestException('systemEmailSender must be a valid email address.');
    }

    const smtpUser =
      typeof raw.smtpUser === 'string'
        ? raw.smtpUser.trim()
        : defaultSystemSettings.smtpUser;
    if (smtpUser && !emailPattern.test(smtpUser.toLowerCase()) && smtpUser.includes('@')) {
      throw new BadRequestException('smtpUser must be a valid mailbox username.');
    }

    const incomingPass = typeof raw.smtpPass === 'string' ? raw.smtpPass : '';
    const looksMasked = /^[•*]+$/.test(incomingPass.trim());
    const storedPass =
      incomingPass.trim().length > 0 && !looksMasked
        ? incomingPass
        : (options?.existingPass ?? incomingPass);
    const smtpPassPlain = storedPass.trim() ? decryptSecret(storedPass) : '';
    const smtpPort = this.oneOf(
      typeof raw.smtpPort === 'number' ? String(raw.smtpPort) : raw.smtpPort,
      ['25', '465', '587', '2525'] as const,
      defaultSystemSettings.smtpPort,
    );

    return {
      maintenanceMode: this.readBoolean(
        raw.maintenanceMode,
        defaultSystemSettings.maintenanceMode,
      ),
      hinoraAiAssistant: this.readBoolean(
        raw.hinoraAiAssistant,
        defaultSystemSettings.hinoraAiAssistant,
      ),
      aiPolicyAnalysis: this.readBoolean(
        raw.aiPolicyAnalysis,
        defaultSystemSettings.aiPolicyAnalysis,
      ),
      systemEmailSender:
        !sender || sender === 'noreply@hinora.com'
          ? defaultSystemSettings.systemEmailSender
          : sender,
      smtpHost:
        typeof raw.smtpHost === 'string' && raw.smtpHost.trim()
          ? raw.smtpHost.trim()
          : defaultSystemSettings.smtpHost,
      smtpPort,
      smtpSecure: this.readBoolean(
        raw.smtpSecure,
        smtpPort === '465' ? true : defaultSystemSettings.smtpSecure,
      ),
      smtpUser: smtpUser || defaultSystemSettings.smtpUser,
      smtpPass: options?.includePassword ? smtpPassPlain : '',
      smtpPassSet: smtpPassPlain.trim().length > 0 || isEncryptedSecret(storedPass),
      auditLogRetention: this.oneOf(
        raw.auditLogRetention,
        auditLogRetentionValues,
        defaultSystemSettings.auditLogRetention,
      ),
      environment: this.oneOf(
        raw.environment,
        systemEnvironmentValues,
        defaultSystemSettings.environment,
      ),
    };
  }

  private toStoredSystem(settings: SystemSettings): Prisma.InputJsonValue {
    const { smtpPassSet: _smtpPassSet, smtpPass, ...rest } = settings;
    return {
      ...rest,
      smtpPass: encryptSecret(smtpPass),
    } as Prisma.InputJsonValue;
  }

  private async ensureRow() {
    const existing = await this.prisma.organizationSettings.findUnique({
      where: { id: DEFAULT_ID },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.organizationSettings.create({
      data: {
        id: DEFAULT_ID,
        ...defaults,
        securitySettings: defaultSecuritySettings as Prisma.InputJsonValue,
        documentSettings: defaultDocumentSettings as Prisma.InputJsonValue,
        systemSettings: defaultSystemSettings as Prisma.InputJsonValue,
      },
    });
  }

  private toResponse(row: {
    organizationName: string;
    organizationCode: string;
    organizationAddress: string;
    organizationPhone: string;
    logoUrl: string | null;
    timeZone: string;
    dateFormat: string;
    timeFormat: string;
    language: string;
    landingPage: string;
    policyVisibility: string;
    securitySettings: Prisma.JsonValue | null;
    documentSettings: Prisma.JsonValue | null;
    systemSettings: Prisma.JsonValue | null;
  }) {
    return {
      organizationName: row.organizationName,
      organizationCode: row.organizationCode,
      organizationAddress: row.organizationAddress,
      organizationPhone: row.organizationPhone,
      logoUrl: row.logoUrl,
      timeZone: row.timeZone,
      dateFormat: row.dateFormat,
      timeFormat: row.timeFormat,
      language: row.language,
      landingPage: row.landingPage,
      policyVisibility: row.policyVisibility,
      securitySettings: this.normalizeSecurity(row.securitySettings),
      documentSettings: this.normalizeDocuments(row.documentSettings),
      systemSettings: this.normalizeSystem(row.systemSettings),
    };
  }

  private hasOrganizationFields(body: Record<string, unknown>) {
    return [
      'organizationName',
      'organizationCode',
      'organizationAddress',
      'organizationPhone',
      'logoUrl',
      'timeZone',
      'dateFormat',
      'timeFormat',
      'language',
      'landingPage',
      'policyVisibility',
    ].some((key) => key in body);
  }

  private oneOf<T extends string>(
    value: unknown,
    allowed: readonly T[],
    fallback: T,
  ): T {
    return typeof value === 'string' && allowed.includes(value as T)
      ? (value as T)
      : fallback;
  }

  private readBoolean(value: unknown, fallback: boolean) {
    return typeof value === 'boolean' ? value : fallback;
  }

  private readRequiredString(value: unknown, fieldName: string) {
    const text = this.readOptionalString(value);
    if (!text) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    return text;
  }

  private readOptionalString(value: unknown) {
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private readString(value: unknown) {
    return typeof value === 'string' ? value : '';
  }

  private readLogoUrl(value: unknown) {
    if (value === null) {
      return null;
    }
    if (typeof value !== 'string') {
      return defaults.logoUrl;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
