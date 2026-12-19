import { createHash, randomBytes } from 'node:crypto';
import type { Types } from 'mongoose';
import { PasswordResetToken } from '../../tenancy/master-models.js';

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export interface ResetAccount {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
}

/** SHA-256 is enough: the token is 256 random bits, so it cannot be brute-forced offline. */
export const hashResetToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** Creates a single-use token. The plaintext is returned once and never stored. */
export const issueResetToken = async (
  account: ResetAccount
): Promise<{ token: string; expiresAt: Date }> => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await PasswordResetToken.create({ tokenHash: hashResetToken(token), ...account, expiresAt });
  return { token, expiresAt };
};

/**
 * Atomically marks a valid token as used and returns its account, or null when
 * the token is unknown, already used or expired (callers must not tell them apart).
 */
export const consumeResetToken = async (token: string): Promise<ResetAccount | null> => {
  const record = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: hashResetToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { usedAt: new Date() }
  );
  return record ? { tenantId: record.tenantId, userId: record.userId } : null;
};

/** Drops every outstanding token of an account (after a successful reset). */
export const revokeResetTokens = async (userId: Types.ObjectId): Promise<void> => {
  await PasswordResetToken.deleteMany({ userId });
};
