ALTER TABLE "OrganizationSettings" ADD COLUMN IF NOT EXISTS "documentSettings" JSONB;
ALTER TABLE "OrganizationSettings" ADD COLUMN IF NOT EXISTS "systemSettings" JSONB;
