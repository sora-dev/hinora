import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  BackupDestination,
  BackupExportStatus,
  BackupFrequency,
  BackupRestoreStatus,
  BackupStatus,
  BackupType,
  Prisma,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { decryptBackupJson, encryptBackupJson } from '../common/secret-box';
import { OrganizationSettingsService } from '../organization-settings/organization-settings.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

type Actor = { id?: string; name: string };
type Snapshot = {
  version: 1;
  createdAt: string;
  includedItems: string[];
  data: Record<string, unknown>;
};

const FULL_BACKUP_ITEMS = ['Database', 'Files', 'Configurations'];

const backupSelect = {
  id: true,
  backupId: true,
  name: true,
  type: true,
  status: true,
  statusDetail: true,
  sizeBytes: true,
  createdBy: true,
  storageName: true,
  storageRegion: true,
  checksum: true,
  durationMs: true,
  includedItems: true,
  notes: true,
  locked: true,
  restorePoint: true,
  createdAt: true,
  completedAt: true,
} satisfies Prisma.BackupRecordSelect;

@Injectable()
export class BackupsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackupsService.name);
  private scheduleTimer?: NodeJS.Timeout;
  private checkingSchedules = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly organizationSettings: OrganizationSettingsService,
  ) {}

  onModuleInit() {
    void this.ensureDefaults();
    void this.runDueSchedules();
    this.scheduleTimer = setInterval(() => void this.runDueSchedules(), 60_000);
  }

  onModuleDestroy() {
    if (this.scheduleTimer) clearInterval(this.scheduleTimer);
  }

  async overview() {
    await this.ensureDefaults();
    const [records, schedules, retentionPolicies] = await Promise.all([
      this.prisma.backupRecord.findMany({
        select: backupSelect,
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.backupSchedule.findMany({
        orderBy: { nextRunAt: 'asc' },
      }),
      this.prisma.backupRetentionPolicy.findMany({
        where: { active: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const successful = records.filter((item) => item.status === BackupStatus.SUCCESS);
    return {
      data: {
        recentBackups: records.map((item) => this.backupDto(item)),
        lastSuccessfulBackup: successful[0] ? this.backupDto(successful[0]) : null,
        nextScheduledBackup: schedules.find((item) => item.enabled)
          ? this.scheduleDto(schedules.find((item) => item.enabled)!)
          : null,
        restorePoints: await this.prisma.backupRecord.count({
          where: { status: BackupStatus.SUCCESS },
        }),
        activeRetentionPolicy: retentionPolicies[0]
          ? this.retentionDto(retentionPolicies[0])
          : null,
      },
    };
  }

  async listBackups() {
    const rows = await this.prisma.backupRecord.findMany({
      select: backupSelect,
      orderBy: { createdAt: 'desc' },
    });
    return { data: rows.map((row) => this.backupDto(row)) };
  }

  async createBackup(
    body: Record<string, unknown>,
    actor: Actor,
    options?: { scheduleId?: string; safety?: boolean },
  ) {
    const startedAt = Date.now();
    const type = BackupType.FULL;
    const includedItems = [...FULL_BACKUP_ITEMS];
    const now = new Date();
    const stamp = now.toISOString().replace(/\D/g, '').slice(0, 14);
    const backupId = `bkp_${stamp}_${type.toLowerCase()}_${randomUUID().slice(0, 8)}`;
    const row = await this.prisma.backupRecord.create({
      data: {
        backupId,
        name:
          this.readOptionalString(body.name) ??
          (options?.safety ? 'Pre-restore Safety Backup' : 'Manual Backup'),
        type,
        status: BackupStatus.RUNNING,
        createdBy: actor.name,
        createdByUserId: actor.id,
        storageName: 'Hinora Database',
        storageRegion: 'Primary region',
        includedItems,
        notes: await this.backupNotes(body, options),
      },
    });

    try {
      const snapshot = this.sanitizeSnapshot(await this.createSnapshot());
      const serialized = this.stableStringify(snapshot);
      const completed = await this.prisma.backupRecord.update({
        where: { id: row.id },
        data: {
          status: BackupStatus.SUCCESS,
          sizeBytes: Buffer.byteLength(serialized),
          checksum: createHash('sha256').update(serialized).digest('hex'),
          durationMs: Math.max(1, Date.now() - startedAt),
          payload: snapshot as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
        select: backupSelect,
      });
      await this.applyRetentionPolicies();
      return { data: this.backupDto(completed) };
    } catch (error) {
      await this.prisma.backupRecord.update({
        where: { id: row.id },
        data: {
          status: BackupStatus.FAILED,
          statusDetail: error instanceof Error ? error.message : 'Backup failed.',
          durationMs: Math.max(1, Date.now() - startedAt),
          completedAt: new Date(),
        },
      });
      throw error;
    }
  }

  async verifyBackup(id: string) {
    const row = await this.getBackupWithPayload(id);
    if (row.status !== BackupStatus.SUCCESS || !row.payload) {
      throw new BadRequestException('Only successful backups can be verified.');
    }
    const checksum = createHash('sha256')
      .update(this.stableStringify(row.payload))
      .digest('hex');
    return {
      data: {
        valid: checksum === row.checksum,
        checksum,
        expectedChecksum: row.checksum,
      },
    };
  }

  async downloadBackup(id: string) {
    const row = await this.getBackupWithPayload(id);
    if (row.status !== BackupStatus.SUCCESS || !row.payload) {
      throw new BadRequestException('This backup is not available for download.');
    }
    const snapshot = this.sanitizeSnapshot(row.payload as Snapshot);
    const inner = JSON.stringify({
      format: 'HINORA-BACKUP',
      checksum: createHash('sha256')
        .update(this.stableStringify(snapshot))
        .digest('hex'),
      backup: snapshot,
    });
    return {
      fileName: `${row.backupId}.hbak`,
      buffer: encryptBackupJson(inner),
    };
  }

  async importBackup(file: Express.Multer.File | undefined, actor: Actor) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('A .hbak backup file is required.');
    }
    let envelope: {
      format?: string;
      checksum?: string;
      backup?: Snapshot;
    };
    try {
      const decoded = decryptBackupJson(file.buffer);
      envelope = JSON.parse(decoded) as typeof envelope;
    } catch {
      throw new BadRequestException('The uploaded backup is not valid JSON.');
    }
    if (envelope.format !== 'HINORA-BACKUP' || !envelope.backup) {
      throw new BadRequestException('The uploaded file is not a Hinora backup.');
    }
    const checksum = createHash('sha256')
      .update(this.stableStringify(envelope.backup))
      .digest('hex');
    if (checksum !== envelope.checksum) {
      throw new BadRequestException('Backup integrity verification failed.');
    }
    envelope.backup = this.sanitizeSnapshot(envelope.backup);
    const createdAt = new Date(envelope.backup.createdAt);
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const serialized = JSON.stringify(envelope.backup);
    const row = await this.prisma.backupRecord.create({
      data: {
        backupId: `bkp_import_${stamp}_${randomUUID().slice(0, 8)}`,
        name: file.originalname.replace(/\.hbak$/i, '') || 'Imported Backup',
        type: BackupType.FULL,
        status: BackupStatus.SUCCESS,
        sizeBytes: Buffer.byteLength(serialized),
        createdBy: actor.name,
        createdByUserId: actor.id,
        storageName: 'Imported Backup',
        storageRegion: 'Uploaded file',
        checksum,
        includedItems: envelope.backup.includedItems,
        notes: `Imported from ${file.originalname}`,
        payload: envelope.backup as Prisma.InputJsonValue,
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
        completedAt: new Date(),
      },
      select: backupSelect,
    });
    return { data: this.backupDto(row) };
  }

  async removeBackup(id: string) {
    const row = await this.getBackupWithPayload(id);
    if (row.locked) throw new BadRequestException('Locked backups cannot be deleted.');
    await this.prisma.backupRecord.delete({ where: { id } });
    return { data: { id } };
  }

  async listSchedules() {
    await this.ensureDefaults();
    const rows = await this.prisma.backupSchedule.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return { data: rows.map((row) => this.scheduleDto(row)) };
  }

  async createSchedule(body: Record<string, unknown>, actor: Actor) {
    const input = this.readSchedule(body);
    const row = await this.prisma.backupSchedule.create({
      data: {
        ...input,
        nextRunAt: this.nextRun(input.frequency, input.weekday, input.time),
        createdBy: actor.name,
      },
    });
    return { data: this.scheduleDto(row) };
  }

  async updateSchedule(id: string, body: Record<string, unknown>) {
    await this.requireSchedule(id);
    const input = this.readSchedule(body);
    const row = await this.prisma.backupSchedule.update({
      where: { id },
      data: {
        ...input,
        nextRunAt: this.nextRun(input.frequency, input.weekday, input.time),
      },
    });
    return { data: this.scheduleDto(row) };
  }

  async removeSchedule(id: string) {
    await this.requireSchedule(id);
    await this.prisma.backupSchedule.delete({ where: { id } });
    return { data: { id } };
  }

  async listRetentionPolicies() {
    await this.ensureDefaults();
    const rows = await this.prisma.backupRetentionPolicy.findMany({
      orderBy: { createdAt: 'asc' },
    });
    const stats = await this.backupStats();
    return { data: rows.map((row) => this.retentionDto(row, stats)) };
  }

  async createRetentionPolicy(body: Record<string, unknown>, actor: Actor) {
    const row = await this.prisma.backupRetentionPolicy.create({
      data: { ...this.readRetention(body), createdBy: actor.name },
    });
    await this.applyRetentionPolicies();
    return { data: this.retentionDto(row, await this.backupStats()) };
  }

  async updateRetentionPolicy(id: string, body: Record<string, unknown>) {
    await this.requireRetention(id);
    const row = await this.prisma.backupRetentionPolicy.update({
      where: { id },
      data: this.readRetention(body),
    });
    await this.applyRetentionPolicies();
    return { data: this.retentionDto(row, await this.backupStats()) };
  }

  async removeRetentionPolicy(id: string) {
    await this.requireRetention(id);
    await this.prisma.backupRetentionPolicy.delete({ where: { id } });
    return { data: { id } };
  }

  async restore(body: Record<string, unknown>, actor: Actor) {
    const backupId = this.readRequiredString(body.backupId, 'backupId');
    const backup = await this.getBackupWithPayload(backupId);
    if (backup.status !== BackupStatus.SUCCESS || !backup.payload) {
      throw new BadRequestException('The selected backup cannot be restored.');
    }
    if (body.acknowledged !== true) {
      throw new BadRequestException('Restore confirmation is required.');
    }
    const configured = (await this.organizationSettings.getSystemSettings())
      .environment;
    const environment = this.readOptionalString(body.environment) ?? configured;
    if (environment !== configured) {
      throw new BadRequestException(
        `Restores are only allowed for the ${configured} environment configured in System Settings.`,
      );
    }
    const includedItems = [...FULL_BACKUP_ITEMS];
    const createSafetyBackup = body.createSafetyBackup !== false;
    const run = await this.prisma.backupRestoreRun.create({
      data: {
        backupRecordId: backup.id,
        sourceName: backup.name,
        restoreType: 'full',
        environment,
        includedItems,
        createSafetyBackup,
        requestedBy: actor.name,
        requestedByUserId: actor.id,
      },
    });

    try {
      if (createSafetyBackup) {
        await this.createBackup({ type: 'full' }, actor, { safety: true });
      }
      await this.restoreSnapshot(
        backup.payload as unknown as Snapshot,
        backup.createdAt,
      );
      const completed = await this.prisma.backupRestoreRun.update({
        where: { id: run.id },
        data: { status: BackupRestoreStatus.COMPLETED, completedAt: new Date() },
      });
      return { data: this.restoreDto(completed) };
    } catch (error) {
      await this.prisma.backupRestoreRun.update({
        where: { id: run.id },
        data: {
          status: BackupRestoreStatus.FAILED,
          statusDetail: error instanceof Error ? error.message : 'Restore failed.',
          completedAt: new Date(),
        },
      });
      throw error;
    }
  }

  async listExports() {
    const rows = await this.prisma.backupExportJob.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return { data: rows.map((row) => this.exportDto(row)) };
  }

  async exportStats() {
    const [
      users,
      policies,
      categories,
      departments,
      locations,
      audits,
      assignments,
      results,
      certificates,
      settings,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.policy.count(),
      this.prisma.category.count(),
      this.prisma.department.count(),
      this.prisma.location.count(),
      this.prisma.auditLog.count(),
      this.prisma.policyAssignment.count(),
      this.prisma.testResult.count(),
      this.prisma.certificate.count(),
      this.prisma.organizationSettings.count(),
    ]);
    const databaseCount = categories + departments + locations + assignments;
    const appCount = assignments + results + certificates;
    return {
      data: {
        database: {
          count: databaseCount,
          countLabel: `${databaseCount} records`,
          sizeMb: Number((databaseCount * 0.04).toFixed(2)),
        },
        documents: {
          count: policies,
          countLabel: `${policies} files`,
          sizeMb: Number((policies * 0.35).toFixed(2)),
        },
        users: {
          count: users,
          countLabel: `${users} users`,
          sizeMb: Number(Math.max(0.1, users * 0.02).toFixed(2)),
        },
        config: {
          count: settings,
          countLabel: 'Settings',
          sizeMb: 0.2,
        },
        audit: {
          count: audits,
          countLabel: `${audits} records`,
          sizeMb: Number((audits * 0.01).toFixed(2)),
        },
        app: {
          count: appCount,
          countLabel: 'App data',
          sizeMb: Number((appCount * 0.03).toFixed(2)),
        },
      },
    };
  }

  async createExport(body: Record<string, unknown>, actor: Actor) {
    const categories = this.readCategories(body.categories);
    const format = (this.readOptionalString(body.format) ?? 'zip').toLowerCase();
    if (!['zip', 'sql', 'csv'].includes(format)) {
      throw new BadRequestException('Export format is invalid.');
    }
    const destination = this.readOptionalString(body.destination) ?? 'download';
    const now = new Date();
    const name = `hinora-export-${now.toISOString().slice(0, 10)}.${format}`;
    const job = await this.prisma.backupExportJob.create({
      data: {
        name,
        exportType: categories.length === 6 ? 'Full Export' : 'Custom Export',
        format: format.toUpperCase(),
        destination,
        categories,
        requestedBy: actor.name,
        requestedByUserId: actor.id,
      },
    });
    try {
      const payload = await this.createExportPayload(
        categories,
        body.includeMetadata !== false,
        body.compress !== false,
      );
      const serialized = this.serializeExport(payload, format);
      const completed = await this.prisma.backupExportJob.update({
        where: { id: job.id },
        data: {
          status: BackupExportStatus.COMPLETED,
          sizeBytes: Buffer.byteLength(serialized),
          payload: payload as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      return { data: this.exportDto(completed) };
    } catch (error) {
      await this.prisma.backupExportJob.update({
        where: { id: job.id },
        data: {
          status: BackupExportStatus.FAILED,
          statusDetail: error instanceof Error ? error.message : 'Export failed.',
          completedAt: new Date(),
        },
      });
      throw error;
    }
  }

  async downloadExport(id: string) {
    const row = await this.prisma.backupExportJob.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Export was not found.');
    if (row.status !== BackupExportStatus.COMPLETED || !row.payload) {
      throw new BadRequestException('This export is not available for download.');
    }
    return {
      fileName: row.name,
      contentType:
        row.format === 'ZIP'
          ? 'application/zip'
          : row.format === 'CSV'
          ? 'text/csv'
          : row.format === 'SQL'
            ? 'application/sql'
            : 'application/json',
      buffer:
        row.format === 'ZIP'
          ? this.createZip(
              'hinora-export.json',
              Buffer.from(
                JSON.stringify(
                  this.exportContent(row.payload as Record<string, unknown>),
                  null,
                  2,
                ),
              ),
              (row.payload as Record<string, unknown>)._options !== null &&
                (
                  (row.payload as Record<string, unknown>)._options as {
                    compress?: boolean;
                  }
                )?.compress !== false,
            )
          : Buffer.from(
              this.serializeExport(
                row.payload as Record<string, unknown>,
                row.format.toLowerCase(),
              ),
            ),
    };
  }

  async removeExport(id: string) {
    const row = await this.prisma.backupExportJob.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Export was not found.');
    await this.prisma.backupExportJob.delete({ where: { id } });
    return { data: { id } };
  }

  private async createSnapshot(): Promise<Snapshot> {
    const includedItems = [...FULL_BACKUP_ITEMS];
    const data: Record<string, unknown> = {};
    data.organizationSettings = await this.prisma.organizationSettings.findMany();
    data.roles = await this.prisma.roleDefinition.findMany();
    data.rolePermissions = await this.prisma.roleModulePermission.findMany();
    const [
        users,
        locations,
        departments,
        categories,
        policies,
        assessments,
        questions,
        options,
        assignments,
        readingProgress,
        bookmarkCollections,
        policyBookmarks,
        testResults,
        certificates,
        assessmentDrafts,
        auditLogs,
        reportHistory,
        notificationMessages,
        notificationBatches,
        notificationRules,
      ] = await Promise.all([
        this.prisma.user.findMany(),
        this.prisma.location.findMany(),
        this.prisma.department.findMany(),
        this.prisma.category.findMany(),
        this.prisma.policy.findMany(),
        this.prisma.assessment.findMany(),
        this.prisma.assessmentQuestion.findMany(),
        this.prisma.assessmentQuestionOption.findMany(),
        this.prisma.policyAssignment.findMany(),
        this.prisma.policyReadingProgress.findMany(),
        this.prisma.bookmarkCollection.findMany(),
        this.prisma.policyBookmark.findMany(),
        this.prisma.testResult.findMany(),
        this.prisma.certificate.findMany(),
        this.prisma.assessmentDraft.findMany(),
        this.prisma.auditLog.findMany(),
        this.prisma.reportHistory.findMany(),
        this.prisma.notificationMessage.findMany(),
        this.prisma.notificationBatch.findMany(),
        this.prisma.notificationRule.findMany(),
      ]);
      Object.assign(data, {
        users,
        locations,
        departments,
        categories,
        policies,
        assessments,
        questions,
        options,
        assignments,
        readingProgress,
        bookmarkCollections,
        policyBookmarks,
        testResults,
        certificates,
        assessmentDrafts,
        auditLogs,
        reportHistory,
        notificationMessages,
        notificationBatches,
        notificationRules,
      });
    const files = await this.prisma.policy.findMany({
        select: { id: true, fileName: true, filePath: true, fileType: true },
      });
      data.files = await Promise.all(
        files.map(async (file) => ({
          ...file,
          contentBase64:
            this.storage.isConfigured() &&
            this.storage.isStorageFilePath(file.filePath)
              ? (await this.storage.downloadFile(file.filePath)).toString(
                  'base64',
                )
              : null,
        })),
      );
    return this.sanitizeSnapshot({
      version: 1,
      createdAt: new Date().toISOString(),
      includedItems,
      data: JSON.parse(JSON.stringify(data)) as Record<string, unknown>,
    });
  }

  private sanitizeSnapshot(snapshot: Snapshot): Snapshot {
    const data = { ...(snapshot.data ?? {}) };
    delete data.sessions;
    delete data.userSessions;
    delete data.emailOtps;
    delete data.emailOtp;
    if (Array.isArray(data.users)) {
      data.users = data.users.map((raw) => {
        if (!raw || typeof raw !== 'object') {
          return raw;
        }
        const user = { ...(raw as Record<string, unknown>) };
        delete user.password;
        return user;
      });
    }
    if (Array.isArray(data.organizationSettings)) {
      data.organizationSettings = data.organizationSettings.map((raw) =>
        this.stripSmtpPass(raw),
      );
    }
    return { ...snapshot, data };
  }

  private stripSmtpPass(raw: unknown) {
    if (!raw || typeof raw !== 'object') {
      return raw;
    }
    const row = { ...(raw as Record<string, unknown>) };
    if (row.systemSettings && typeof row.systemSettings === 'object') {
      const systemSettings = {
        ...(row.systemSettings as Record<string, unknown>),
      };
      delete systemSettings.smtpPass;
      row.systemSettings = systemSettings;
    }
    return row;
  }

  private async hydrateUsersForRestore(value: unknown) {
    if (!Array.isArray(value)) {
      return value;
    }
    const rows = await Promise.all(
      value.map(async (raw) => {
        if (!raw || typeof raw !== 'object' || !('id' in raw)) {
          return raw;
        }
        const user = { ...(raw as Record<string, unknown>) };
        delete user.password;
        const existing = await this.prisma.user.findUnique({
          where: { id: String(user.id) },
          select: { password: true },
        });
        if (existing?.password) {
          user.password = existing.password;
        } else {
          user.password = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
          user.mustChangePassword = true;
        }
        return user;
      }),
    );
    return rows;
  }

  private async preserveSmtpPass(value: unknown) {
    if (!Array.isArray(value)) {
      return value;
    }
    return Promise.all(
      value.map(async (raw) => {
        const stripped = this.stripSmtpPass(raw);
        if (!stripped || typeof stripped !== 'object' || !('id' in stripped)) {
          return stripped;
        }
        const row = { ...(stripped as Record<string, unknown>) };
        const existing = await this.prisma.organizationSettings.findUnique({
          where: { id: String(row.id) },
          select: { systemSettings: true },
        });
        const current =
          existing?.systemSettings &&
          typeof existing.systemSettings === 'object' &&
          !Array.isArray(existing.systemSettings)
            ? (existing.systemSettings as Record<string, unknown>)
            : {};
        const incoming =
          row.systemSettings &&
          typeof row.systemSettings === 'object' &&
          !Array.isArray(row.systemSettings)
            ? (row.systemSettings as Record<string, unknown>)
            : {};
        row.systemSettings = {
          ...incoming,
          smtpPass:
            typeof current.smtpPass === 'string' ? current.smtpPass : '',
        };
        return row;
      }),
    );
  }

  private async restoreSnapshot(snapshot: Snapshot, backupCreatedAt: Date) {
    if (!snapshot || snapshot.version !== 1 || !snapshot.data) {
      throw new BadRequestException('Unsupported or damaged backup payload.');
    }
    const sanitized = this.sanitizeSnapshot(snapshot);
    await this.restoreRows(
      this.prisma.organizationSettings,
      await this.preserveSmtpPass(sanitized.data.organizationSettings),
    );
    const users = await this.hydrateUsersForRestore(sanitized.data.users);
    await this.restoreRows(this.prisma.roleDefinition, sanitized.data.roles);
    await this.restoreRows(
      this.prisma.roleModulePermission,
      sanitized.data.rolePermissions,
    );
      await this.restoreRows(this.prisma.user, users, [
        'departmentId',
        'locationId',
        'reportsToUserId',
      ]);
      await this.restoreRows(this.prisma.location, sanitized.data.locations, [
        'managerUserId',
      ]);
      await this.restoreRows(this.prisma.department, sanitized.data.departments, [
        'parentDepartmentId',
        'headUserId',
        'locationId',
      ]);
      await this.restoreRows(this.prisma.category, sanitized.data.categories, [
        'parentId',
      ]);
      await this.restoreRows(this.prisma.location, sanitized.data.locations);
      await this.restoreRows(this.prisma.department, sanitized.data.departments);
      await this.restoreRows(this.prisma.category, sanitized.data.categories);
      await this.restoreRows(this.prisma.user, users);
      await this.restoreRows(this.prisma.policy, sanitized.data.policies);
      await this.restoreRows(this.prisma.assessment, sanitized.data.assessments);
      await this.restoreRows(
        this.prisma.assessmentQuestion,
        sanitized.data.questions,
      );
      await this.restoreRows(
        this.prisma.assessmentQuestionOption,
        sanitized.data.options,
      );
      await this.restoreRows(
        this.prisma.policyAssignment,
        sanitized.data.assignments,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.policyReadingProgress,
        sanitized.data.readingProgress,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.policyBookmark,
        sanitized.data.policyBookmarks,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.bookmarkCollection,
        sanitized.data.bookmarkCollections,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.testResult,
        sanitized.data.testResults,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.certificate,
        sanitized.data.certificates,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.assessmentDraft,
        sanitized.data.assessmentDrafts,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.auditLog,
        sanitized.data.auditLogs,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.reportHistory,
        sanitized.data.reportHistory,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.notificationMessage,
        sanitized.data.notificationMessages,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.notificationBatch,
        sanitized.data.notificationBatches,
        [],
        true,
      );
      await this.restoreRows(
        this.prisma.notificationRule,
        sanitized.data.notificationRules,
        [],
        true,
      );
    if (!Array.isArray(sanitized.data.assignments)) {
      await this.prisma.policyAssignment.deleteMany({
        where: { createdAt: { gt: backupCreatedAt } },
      });
    }
    if (!Array.isArray(sanitized.data.notificationMessages)) {
      await this.prisma.notificationMessage.deleteMany({
        where: { createdAt: { gt: backupCreatedAt } },
      });
    }
    if (!Array.isArray(sanitized.data.notificationBatches)) {
      await this.prisma.notificationBatch.deleteMany({
        where: { createdAt: { gt: backupCreatedAt } },
      });
    }

    if (Array.isArray(sanitized.data.files)) {
      for (const value of sanitized.data.files) {
        if (!value || typeof value !== 'object') continue;
        const file = value as Record<string, unknown>;
        if (
          typeof file.filePath === 'string' &&
          typeof file.fileType === 'string' &&
          typeof file.contentBase64 === 'string'
        ) {
          await this.storage.restoreFile(
            file.filePath,
            Buffer.from(file.contentBase64, 'base64'),
            file.fileType,
          );
        }
      }
    }
  }

  private async restoreRows(
    model: {
      upsert(args: unknown): Promise<unknown>;
      deleteMany(args: unknown): Promise<unknown>;
    },
    value: unknown,
    omit: string[] = [],
    replace = false,
  ) {
    if (!Array.isArray(value)) return;
    const rows = value.filter(
      (raw): raw is Record<string, unknown> =>
        Boolean(raw && typeof raw === 'object' && 'id' in raw),
    );
    if (replace) {
      const snapshotIds = rows.map((row) => String(row.id));
      await model.deleteMany(
        snapshotIds.length === 0
          ? {}
          : { where: { id: { notIn: snapshotIds } } },
      );
    }
    for (let index = 0; index < rows.length; index += 10) {
      await Promise.all(
        rows.slice(index, index + 10).map((source) => {
          const row = { ...source };
          for (const key of omit) row[key] = null;
          return model.upsert({
            where: { id: row.id },
            create: row,
            update: row,
          });
        }),
      );
    }
  }

  private async createExportPayload(
    categories: string[],
    includeMetadata: boolean,
    compress: boolean,
  ) {
    const payload: Record<string, unknown> = {
      _options: { compress, includeMetadata },
      ...(includeMetadata
        ? {
            format: 'HINORA-EXPORT',
            version: 1,
            exportedAt: new Date().toISOString(),
          }
        : {}),
    };
    if (categories.includes('database')) {
      payload.database = {
        categories: await this.prisma.category.findMany(),
        departments: await this.prisma.department.findMany(),
        locations: await this.prisma.location.findMany(),
      };
    }
    if (categories.includes('documents')) {
      payload.documents = await this.prisma.policy.findMany();
    }
    if (categories.includes('users')) {
      payload.users = await this.prisma.user.findMany({
        select: {
          id: true,
          email: true,
          username: true,
          firstName: true,
          lastName: true,
          department: true,
          role: true,
          roleTitle: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    }
    if (categories.includes('config')) {
      payload.config = (await this.prisma.organizationSettings.findMany()).map(
        (row) => this.stripSmtpPass(row),
      );
    }
    if (categories.includes('audit')) {
      payload.audit = await this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
      });
    }
    if (categories.includes('app')) {
      payload.app = {
        assignments: await this.prisma.policyAssignment.findMany(),
        testResults: await this.prisma.testResult.findMany(),
        certificates: await this.prisma.certificate.findMany(),
      };
    }
    return JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
  }

  private serializeExport(payload: Record<string, unknown>, format: string) {
    payload = this.exportContent(payload);
    if (format === 'csv') {
      const rows = Array.isArray(payload.users) ? payload.users : [];
      if (!rows.length) {
        return [
          'category,data',
          ...Object.entries(payload).map(
            ([category, data]) =>
              `${this.csvCell(category)},${this.csvCell(JSON.stringify(data))}`,
          ),
        ].join('\n');
      }
      const keys = Object.keys(rows[0] as Record<string, unknown>);
      return [
        keys.join(','),
        ...rows.map((row) =>
          keys
            .map((key) =>
              this.csvCell((row as Record<string, unknown>)[key] ?? ''),
            )
            .join(','),
        ),
      ].join('\n');
    }
    if (format === 'sql') {
      return `-- Hinora portable data export\n-- Generated ${new Date().toISOString()}\nSELECT $hinora$${JSON.stringify(payload)}$hinora$::jsonb AS hinora_export;\n`;
    }
    return JSON.stringify(payload, null, 2);
  }

  private exportContent(payload: Record<string, unknown>) {
    const { _options, ...content } = payload;
    void _options;
    return content;
  }

  private csvCell(value: unknown) {
    return `"${String(value).replace(/"/g, '""')}"`;
  }

  private createZip(fileName: string, content: Buffer, compress = true) {
    const name = Buffer.from(fileName);
    const crc = this.crc32(content);
    const stored = compress ? deflateRawSync(content) : content;
    const method = compress ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(name.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(stored.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(0, 42);

    const centralOffset = local.length + name.length + stored.length;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(central.length + name.length, 12);
    end.writeUInt32LE(centralOffset, 16);
    return Buffer.concat([local, name, stored, central, name, end]);
  }

  private crc32(buffer: Buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  private stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${this.stableStringify(object[key])}`,
      )
      .join(',')}}`;
  }

  private async runDueSchedules() {
    if (this.checkingSchedules) return;
    this.checkingSchedules = true;
    try {
      const due = await this.prisma.backupSchedule.findMany({
        where: { enabled: true, nextRunAt: { lte: new Date() } },
      });
      for (const schedule of due) {
        await this.createBackup(
          {
            name: schedule.name,
            type: schedule.backupType.toLowerCase(),
          },
          { name: 'System Scheduler' },
          { scheduleId: schedule.id },
        );
        await this.prisma.backupSchedule.update({
          where: { id: schedule.id },
          data: {
            lastRunAt: new Date(),
            nextRunAt: this.nextRun(
              schedule.frequency,
              schedule.weekday,
              schedule.time,
            ),
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Backup schedule check skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.checkingSchedules = false;
    }
  }

  private async applyRetentionPolicies() {
    const policies = await this.prisma.backupRetentionPolicy.findMany({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
    });
    for (const policy of policies) {
      const type =
        policy.appliesTo === 'full'
          ? BackupType.FULL
          : policy.appliesTo === 'incremental'
            ? BackupType.INCREMENTAL
            : undefined;
      const rows = await this.prisma.backupRecord.findMany({
        where: {
          status: BackupStatus.SUCCESS,
          ...(type ? { type } : {}),
          ...(policy.protectLocked ? { locked: false } : {}),
          ...(policy.protectRestorePoints ? { restorePoint: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        skip: policy.keepLast,
        select: { id: true },
      });
      if (rows.length) {
        await this.prisma.backupRecord.deleteMany({
          where: { id: { in: rows.map((row) => row.id) } },
        });
      }
    }
  }

  private async ensureDefaults() {
    const [scheduleCount, policyCount] = await Promise.all([
      this.prisma.backupSchedule.count(),
      this.prisma.backupRetentionPolicy.count(),
    ]);
    await this.prisma.backupSchedule.updateMany({
      where: { backupType: { not: BackupType.FULL } },
      data: { backupType: BackupType.FULL },
    });
    if (!scheduleCount) {
      await this.prisma.backupSchedule.create({
        data: {
          name: 'Daily Full Backup',
          description: 'Full system backup',
          backupType: BackupType.FULL,
          frequency: BackupFrequency.DAILY,
          weekday: 'sunday',
          time: '02:00',
          retentionPolicy: '30',
          retentionLimit: 30,
          destination: BackupDestination.SUPABASE,
          enabled: true,
          nextRunAt: this.nextRun(BackupFrequency.DAILY, 'sunday', '02:00'),
          createdBy: 'System Administrator',
        },
      });
    }
    if (!policyCount) {
      await this.prisma.backupRetentionPolicy.create({
        data: {
          name: 'Standard Retention Policy',
          description: 'Default retention for all backups',
          appliesTo: 'all',
          keepLast: 30,
          cadence: 'daily',
          protectLocked: true,
          protectRestorePoints: false,
          protectInUse: true,
          active: true,
          createdBy: 'System Administrator',
        },
      });
    }
  }

  private readSchedule(body: Record<string, unknown>) {
    const frequency = this.enumValue(
      body.frequency,
      BackupFrequency,
      'frequency',
    );
    const time = this.readOptionalString(body.time) ?? '02:00';
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new BadRequestException('Schedule time is invalid.');
    }
    return {
      name: this.readRequiredString(body.name, 'name'),
      description: this.readOptionalString(body.description) ?? '',
      backupType: BackupType.FULL,
      frequency,
      weekday: this.readOptionalString(body.weekday) ?? 'sunday',
      time,
      retentionPolicy:
        this.readOptionalString(body.retentionPolicy) ?? 'custom',
      retentionLimit: this.positiveInt(body.retentionLimit, 'retentionLimit'),
      destination: this.enumValue(
        body.destination,
        BackupDestination,
        'destination',
      ),
      enabled: body.enabled !== false,
    };
  }

  private readRetention(body: Record<string, unknown>) {
    const appliesTo = this.readOptionalString(body.appliesTo) ?? 'all';
    const cadence = this.readOptionalString(body.cadence) ?? 'daily';
    if (!['all', 'full', 'incremental', 'archive'].includes(appliesTo)) {
      throw new BadRequestException('appliesTo is invalid.');
    }
    if (!['daily', 'weekly', 'monthly'].includes(cadence)) {
      throw new BadRequestException('cadence is invalid.');
    }
    return {
      name: this.readRequiredString(body.name, 'name'),
      description: this.readOptionalString(body.description) ?? '',
      appliesTo,
      keepLast: this.positiveInt(body.keepLast, 'keepLast'),
      cadence,
      protectLocked: body.protectLocked !== false,
      protectRestorePoints: body.protectRestorePoints !== false,
      protectInUse: body.protectInUse !== false,
      active: body.active !== false,
    };
  }

  private nextRun(
    frequency: BackupFrequency,
    weekday: string,
    time: string,
    from = new Date(),
  ) {
    const [hour, minute] = time.split(':').map(Number);
    if (frequency === BackupFrequency.HOURLY) {
      return new Date(from.getTime() + 60 * 60 * 1000);
    }
    const manilaOffsetMs = 8 * 60 * 60 * 1000;
    const manilaNow = new Date(from.getTime() + manilaOffsetMs);
    const next = new Date(manilaNow);
    next.setUTCSeconds(0, 0);
    next.setUTCHours(hour, minute, 0, 0);
    if (frequency === BackupFrequency.DAILY) {
      if (next <= manilaNow) next.setUTCDate(next.getUTCDate() + 1);
    } else if (frequency === BackupFrequency.WEEKLY) {
      const days = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ];
      const target = Math.max(0, days.indexOf(weekday.toLowerCase()));
      let delta = (target - next.getUTCDay() + 7) % 7;
      if (delta === 0 && next <= manilaNow) delta = 7;
      next.setUTCDate(next.getUTCDate() + delta);
    } else {
      next.setUTCDate(1);
      if (next <= manilaNow) next.setUTCMonth(next.getUTCMonth() + 1);
    }
    return new Date(next.getTime() - manilaOffsetMs);
  }

  private readCategories(value: unknown) {
    const allowed = ['database', 'documents', 'users', 'config', 'audit', 'app'];
    if (!Array.isArray(value)) {
      throw new BadRequestException('Select at least one export category.');
    }
    const categories = value.filter(
      (item): item is string =>
        typeof item === 'string' && allowed.includes(item),
    );
    if (!categories.length) {
      throw new BadRequestException('Select at least one export category.');
    }
    return [...new Set(categories)];
  }

  private enumValue<T extends Record<string, string>>(
    value: unknown,
    values: T,
    field: string,
  ): T[keyof T] {
    const normalized =
      typeof value === 'string' ? value.trim().toUpperCase() : '';
    const found = Object.values(values).find((item) => item === normalized);
    if (!found) throw new BadRequestException(`${field} is invalid.`);
    return found as T[keyof T];
  }

  private positiveInt(value: unknown, field: string) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10_000) {
      throw new BadRequestException(`${field} must be a positive integer.`);
    }
    return parsed;
  }

  private readRequiredString(value: unknown, field: string) {
    const result = this.readOptionalString(value);
    if (!result) throw new BadRequestException(`${field} is required.`);
    return result;
  }

  private readOptionalString(value: unknown) {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private async getBackupWithPayload(id: string) {
    const row = await this.prisma.backupRecord.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Backup was not found.');
    return row;
  }

  private async requireSchedule(id: string) {
    const row = await this.prisma.backupSchedule.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Backup schedule was not found.');
    return row;
  }

  private async requireRetention(id: string) {
    const row = await this.prisma.backupRetentionPolicy.findUnique({
      where: { id },
    });
    if (!row) throw new NotFoundException('Retention policy was not found.');
    return row;
  }

  private async backupStats() {
    const rows = await this.prisma.backupRecord.findMany({
      where: { status: BackupStatus.SUCCESS },
      select: { type: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows;
  }

  private async backupNotes(
    body: Record<string, unknown>,
    options?: { scheduleId?: string; safety?: boolean },
  ) {
    const custom = this.readOptionalString(body.notes);
    if (custom) {
      return custom;
    }
    const environment = (await this.organizationSettings.getSystemSettings())
      .environment;
    const origin = options?.scheduleId
      ? 'Automatically generated by backup schedule'
      : options?.safety
        ? 'Pre-restore safety backup'
        : 'Started manually from Backup & Recovery';
    return `${origin} (${environment})`;
  }

  private backupDto(row: {
    id: string;
    backupId: string;
    name: string;
    type: BackupType;
    status: BackupStatus;
    statusDetail: string | null;
    sizeBytes: bigint;
    createdBy: string;
    storageName: string;
    storageRegion: string;
    checksum: string;
    durationMs: number;
    includedItems: string[];
    notes: string;
    locked: boolean;
    restorePoint: boolean;
    createdAt: Date;
    completedAt: Date | null;
  }) {
    return {
      ...row,
      sizeBytes: Number(row.sizeBytes),
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }

  private scheduleDto(row: {
    id: string;
    name: string;
    description: string;
    backupType: BackupType;
    frequency: BackupFrequency;
    weekday: string;
    time: string;
    retentionPolicy: string;
    retentionLimit: number;
    destination: BackupDestination;
    enabled: boolean;
    nextRunAt: Date;
    lastRunAt: Date | null;
    createdBy: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      ...row,
      backupType: row.backupType.toLowerCase(),
      frequency: row.frequency.toLowerCase(),
      destination: row.destination.toLowerCase(),
      nextRunAt: row.nextRunAt.toISOString(),
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private retentionDto(
    row: {
      id: string;
      name: string;
      description: string;
      appliesTo: string;
      keepLast: number;
      cadence: string;
      protectLocked: boolean;
      protectRestorePoints: boolean;
      protectInUse: boolean;
      active: boolean;
      createdBy: string;
      createdAt: Date;
      updatedAt: Date;
    },
    stats: Array<{ type: BackupType; createdAt: Date }> = [],
  ) {
    const matching = stats.filter(
      (item) =>
        row.appliesTo === 'all' ||
        item.type.toLowerCase() === row.appliesTo,
    );
    return {
      ...row,
      totalBackups: matching.length,
      oldestBackup: matching[0]?.createdAt.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private restoreDto(row: {
    id: string;
    backupRecordId: string | null;
    sourceName: string;
    restoreType: string;
    environment: string;
    includedItems: string[];
    createSafetyBackup: boolean;
    status: BackupRestoreStatus;
    statusDetail: string | null;
    requestedBy: string;
    createdAt: Date;
    completedAt: Date | null;
  }) {
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }

  private exportDto(row: {
    id: string;
    name: string;
    exportType: string;
    format: string;
    destination: string;
    categories: string[];
    status: BackupExportStatus;
    statusDetail: string | null;
    sizeBytes: bigint;
    requestedBy: string;
    createdAt: Date;
    completedAt: Date | null;
  }) {
    return {
      ...row,
      sizeBytes: Number(row.sizeBytes),
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }
}
