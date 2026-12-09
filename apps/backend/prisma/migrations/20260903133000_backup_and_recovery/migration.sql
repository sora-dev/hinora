CREATE TYPE "BackupType" AS ENUM ('FULL', 'INCREMENTAL', 'DATABASE', 'CONFIGURATION');
CREATE TYPE "BackupStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');
CREATE TYPE "BackupFrequency" AS ENUM ('HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY');
CREATE TYPE "BackupDestination" AS ENUM ('SUPABASE', 'S3');
CREATE TYPE "BackupRestoreStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');
CREATE TYPE "BackupExportStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

CREATE TABLE "BackupRecord" (
    "id" TEXT NOT NULL,
    "backupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "BackupType" NOT NULL,
    "status" "BackupStatus" NOT NULL DEFAULT 'RUNNING',
    "statusDetail" TEXT,
    "sizeBytes" BIGINT NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "storageName" TEXT NOT NULL DEFAULT 'Database Storage',
    "storageRegion" TEXT NOT NULL DEFAULT 'Primary',
    "checksum" TEXT NOT NULL DEFAULT '',
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "includedItems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT NOT NULL DEFAULT '',
    "payload" JSONB,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "restorePoint" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "BackupRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BackupSchedule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "backupType" "BackupType" NOT NULL,
    "frequency" "BackupFrequency" NOT NULL,
    "weekday" TEXT NOT NULL DEFAULT 'sunday',
    "time" TEXT NOT NULL DEFAULT '02:00',
    "retentionPolicy" TEXT NOT NULL DEFAULT 'custom',
    "retentionLimit" INTEGER NOT NULL DEFAULT 30,
    "destination" "BackupDestination" NOT NULL DEFAULT 'SUPABASE',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BackupSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BackupRetentionPolicy" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "appliesTo" TEXT NOT NULL DEFAULT 'all',
    "keepLast" INTEGER NOT NULL DEFAULT 30,
    "cadence" TEXT NOT NULL DEFAULT 'daily',
    "protectLocked" BOOLEAN NOT NULL DEFAULT true,
    "protectRestorePoints" BOOLEAN NOT NULL DEFAULT true,
    "protectInUse" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BackupRetentionPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BackupRestoreRun" (
    "id" TEXT NOT NULL,
    "backupRecordId" TEXT,
    "sourceName" TEXT NOT NULL,
    "restoreType" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "includedItems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createSafetyBackup" BOOLEAN NOT NULL DEFAULT true,
    "status" "BackupRestoreStatus" NOT NULL DEFAULT 'RUNNING',
    "statusDetail" TEXT,
    "requestedBy" TEXT NOT NULL,
    "requestedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "BackupRestoreRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BackupExportJob" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "exportType" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "BackupExportStatus" NOT NULL DEFAULT 'RUNNING',
    "statusDetail" TEXT,
    "sizeBytes" BIGINT NOT NULL DEFAULT 0,
    "payload" JSONB,
    "requestedBy" TEXT NOT NULL,
    "requestedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "BackupExportJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BackupRecord_backupId_key" ON "BackupRecord"("backupId");
CREATE INDEX "BackupRecord_createdAt_idx" ON "BackupRecord"("createdAt");
CREATE INDEX "BackupRecord_status_createdAt_idx" ON "BackupRecord"("status", "createdAt");
CREATE INDEX "BackupRecord_type_createdAt_idx" ON "BackupRecord"("type", "createdAt");
CREATE INDEX "BackupSchedule_enabled_nextRunAt_idx" ON "BackupSchedule"("enabled", "nextRunAt");
CREATE INDEX "BackupRetentionPolicy_active_appliesTo_idx" ON "BackupRetentionPolicy"("active", "appliesTo");
CREATE INDEX "BackupRestoreRun_createdAt_idx" ON "BackupRestoreRun"("createdAt");
CREATE INDEX "BackupExportJob_createdAt_idx" ON "BackupExportJob"("createdAt");
CREATE INDEX "BackupExportJob_status_createdAt_idx" ON "BackupExportJob"("status", "createdAt");
