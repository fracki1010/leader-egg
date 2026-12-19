import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { startTestDatabase, stopTestDatabase, clearDatabase } from '../../../__tests__/helpers.js';
import { PasswordResetToken } from '../../../tenancy/master-models.js';
import {
  RESET_TOKEN_TTL_MS,
  consumeResetToken,
  hashResetToken,
  issueResetToken
} from '../reset-token.js';

const account = () => ({ tenantId: new Types.ObjectId(), userId: new Types.ObjectId() });

describe('password reset token rules', () => {
  beforeAll(startTestDatabase);
  afterAll(stopTestDatabase);
  beforeEach(clearDatabase);

  it('generates a different random token each time', async () => {
    const a = await issueResetToken(account());
    const b = await issueResetToken(account());
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(43);
  });

  it('stores only the hash, never the plaintext', async () => {
    const { token } = await issueResetToken(account());
    const stored = await PasswordResetToken.find().lean();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.tokenHash).toBe(hashResetToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it('expires 30 minutes after issue', async () => {
    const before = Date.now();
    const { expiresAt } = await issueResetToken(account());
    expect(RESET_TOKEN_TTL_MS).toBe(30 * 60 * 1000);
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + RESET_TOKEN_TTL_MS);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + RESET_TOKEN_TTL_MS);
  });

  it('returns the account for a valid token and refuses a second use', async () => {
    const owner = account();
    const { token } = await issueResetToken(owner);

    const first = await consumeResetToken(token);
    expect(String(first?.userId)).toBe(String(owner.userId));
    expect(String(first?.tenantId)).toBe(String(owner.tenantId));

    expect(await consumeResetToken(token)).toBeNull();
  });

  it('refuses an expired token and an unknown token', async () => {
    const { token } = await issueResetToken(account());
    await PasswordResetToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });

    expect(await consumeResetToken(token)).toBeNull();
    expect(await consumeResetToken('not-a-real-token')).toBeNull();
  });
});
