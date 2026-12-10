import { createHmac } from 'node:crypto';

export const ACCESS_JWT_AUDIENCE = 'hinora-access';
export const MFA_JWT_AUDIENCE = 'hinora-mfa';
export const JWT_ISSUER = 'hinora';

export function getAccessJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      'JWT_SECRET must be set to a secret at least 32 characters long.',
    );
  }
  return secret;
}

export function getMfaJwtSecret() {
  const dedicated = process.env.JWT_MFA_SECRET?.trim();
  if (dedicated) {
    return dedicated;
  }
  return createHmac('sha256', getAccessJwtSecret()).update('hinora-mfa-challenge').digest('hex');
}

export function getSecretBoxKey() {
  const dedicated = process.env.MAIL_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim();
  if (!dedicated) {
    throw new Error('JWT_SECRET or MAIL_ENCRYPTION_KEY must be set to encrypt mailbox passwords.');
  }
  return dedicated;
}
