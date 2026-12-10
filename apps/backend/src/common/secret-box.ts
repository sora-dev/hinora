import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { getSecretBoxKey } from '../auth/jwt-secrets';

const PREFIX = 'enc:v1:';

function keyBytes() {
  return createHash('sha256').update(getSecretBoxKey()).digest();
}

export function isEncryptedSecret(value: string) {
  return value.startsWith(PREFIX);
}

export function encryptSecret(plain: string) {
  if (!plain) {
    return '';
  }
  if (isEncryptedSecret(plain)) {
    return plain;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export const BACKUP_ENC_FORMAT = 'HINORA-BACKUP-ENC-v1';

export function encryptBackupJson(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.from(
    JSON.stringify({
      format: BACKUP_ENC_FORMAT,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    }),
  );
}

export function decryptBackupJson(buffer: Buffer) {
  const parsed = JSON.parse(buffer.toString('utf8')) as {
    format?: string;
    iv?: string;
    tag?: string;
    data?: string;
  };
  if (parsed.format !== BACKUP_ENC_FORMAT) {
    return buffer.toString('utf8');
  }
  if (!parsed.iv || !parsed.tag || !parsed.data) {
    throw new Error('Encrypted backup is incomplete.');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    keyBytes(),
    Buffer.from(parsed.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function decryptSecret(value: string) {
  if (!value) {
    return '';
  }
  if (!isEncryptedSecret(value)) {
    return value;
  }
  const parts = value.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Stored secret is not readable.');
  }
  const [ivPart, tagPart, dataPart] = parts;
  const decipher = createDecipheriv(
    'aes-256-gcm',
    keyBytes(),
    Buffer.from(ivPart, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
