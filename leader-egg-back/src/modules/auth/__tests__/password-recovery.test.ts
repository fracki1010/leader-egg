import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import supertest from 'supertest';
import mongoose from 'mongoose';
import { startTestDatabase, stopTestDatabase, clearDatabase } from '../../../__tests__/helpers.js';
import { app } from '../../../app.js';
import { env } from '../../../config/env.js';
import { provisionTenant } from '../../../tenancy/tenants.js';
import { PasswordResetToken, Tenant } from '../../../tenancy/master-models.js';
import { refreshTenantCache } from '../../../tenancy/tenants.js';
import { getTenantConnection } from '../../../tenancy/registry.js';
import { runWithTenancy } from '../../../tenancy/context.js';
import { User } from '../model.js';
import { setMailer } from '../mailer.js';
import { settlePasswordResetRequests } from '../service.js';
import { resetLoginRateLimits } from '../rate-limit.js';
import { createRecordingMailer } from './recording-mailer.js';

const request = supertest(app);
const mailer = createRecordingMailer();

const EMAIL = 'owner@recovery.test';
const OLD_PASSWORD = 'old-secret-1';

const dropTenantDatabases = async (): Promise<void> => {
  const { databases } = await mongoose.connection.db!.admin().listDatabases();
  for (const db of databases) {
    if (db.name?.startsWith('tenant_')) {
      await mongoose.connection.useDb(db.name).dropDatabase();
    }
  }
};

// The answer is sent before the background work ends; wait for that work so
// its writes cannot leak into the next test's clean database.
const requestReset = async (email: string, status = 200) => {
  const response = await request.post('/api/v1/auth/forgot-password').send({ email }).expect(status);
  await settlePasswordResetRequests();
  return response;
};

describe('password recovery — request', () => {
  beforeAll(async () => {
    await startTestDatabase();
    setMailer(mailer);
  });
  afterAll(async () => {
    await dropTenantDatabases();
    await stopTestDatabase();
  });
  beforeEach(async () => {
    await clearDatabase();
    await dropTenantDatabases();
    resetLoginRateLimits();
    mailer.sent.length = 0;
    mailer.failing = false;
    await provisionTenant({
      name: 'Recovery Tenant',
      slug: 'recovery-tenant',
      adminName: 'Owner',
      adminEmail: EMAIL,
      adminPassword: OLD_PASSWORD
    });
  });

  it('answers identically for a known and an unknown address', async () => {
    const known = await requestReset(EMAIL, 200);
    const unknown = await requestReset('nobody@recovery.test', 200);

    expect(unknown.body).toEqual(known.body);
    expect(typeof known.body.message).toBe('string');
  });

  it('creates no token for an unknown address', async () => {
    await requestReset('nobody@recovery.test', 200);
    expect(await PasswordResetToken.countDocuments()).toBe(0);
  });

  it('sends exactly one mail with one link to a known address, and stores one token', async () => {
    await requestReset(EMAIL, 200);
    await vi.waitFor(() => expect(mailer.sent).toHaveLength(1));

    const [message] = mailer.sent;
    expect(message!.to).toBe(EMAIL);
    const links = message!.text.match(/https?:\/\/\S+/g) ?? [];
    expect(links).toHaveLength(1);
    expect(links[0]).toMatch(/^https:\/\/app\.test\/reset-password\?token=/);
    expect(await PasswordResetToken.countDocuments()).toBe(1);
  });

  it('sends no mail for an unknown address', async () => {
    await requestReset('nobody@recovery.test', 200);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(mailer.sent).toHaveLength(0);
  });

  it('keeps the same answer when the mail provider fails', async () => {
    mailer.failing = true;
    const known = await requestReset(EMAIL, 200);
    const unknown = await requestReset('nobody@recovery.test', 200);
    expect(known.body).toEqual(unknown.body);
  });

  it('limits recovery requests per address, even though every one answers 200', async () => {
    for (let i = 0; i < env.RECOVERY_RATE_LIMIT_MAX; i += 1) {
      await requestReset(EMAIL, 200);
    }
    const blocked = await requestReset(EMAIL, 429);
    expect(blocked.headers['retry-after']).toBeDefined();

    // Another address from the same client is a separate bucket.
    await requestReset('other@recovery.test', 200);
  });
});

const NEW_PASSWORD = 'brand-new-secret-2';

const login = (password: string) => request.post('/api/v1/auth/login').send({ email: EMAIL, password });
const redeem = (token: string, newPassword = NEW_PASSWORD) =>
  request.post('/api/v1/auth/reset-password').send({ token, newPassword });

/** Requests a reset for EMAIL and returns the plaintext token read from the recorded mail. */
const requestToken = async (): Promise<string> => {
  const before = mailer.sent.length;
  await requestReset(EMAIL, 200);
  await vi.waitFor(() => expect(mailer.sent.length).toBeGreaterThan(before));
  const link = mailer.sent.at(-1)!.text.match(/https?:\/\/\S+/)![0];
  return new URL(link).searchParams.get('token')!;
};

describe('password recovery — redeem', () => {
  beforeAll(async () => {
    await startTestDatabase();
    setMailer(mailer);
  });
  afterAll(async () => {
    await dropTenantDatabases();
    await stopTestDatabase();
  });
  beforeEach(async () => {
    await clearDatabase();
    await dropTenantDatabases();
    resetLoginRateLimits();
    mailer.sent.length = 0;
    await provisionTenant({
      name: 'Recovery Tenant',
      slug: 'recovery-tenant',
      adminName: 'Owner',
      adminEmail: EMAIL,
      adminPassword: OLD_PASSWORD
    });
  });

  it('sets the new password and refuses the old one', async () => {
    const token = await requestToken();
    await redeem(token).expect(200);

    await login(NEW_PASSWORD).expect(200);
    await login(OLD_PASSWORD).expect(401);
  });

  it('ends the sessions that existed before the reset', async () => {
    const { body } = await login(OLD_PASSWORD).expect(200);
    await request.get('/api/v1/auth/me').set('Authorization', `Bearer ${body.token}`).expect(200);

    await redeem(await requestToken()).expect(200);

    await request.get('/api/v1/auth/me').set('Authorization', `Bearer ${body.token}`).expect(401);
  });

  it('applies the existing password rule and keeps the link usable after a rejected password', async () => {
    const token = await requestToken();
    await redeem(token, 'short').expect(400);
    await redeem(token).expect(200);
  });

  it('refuses a used, repeated, expired or unknown link with one and the same message', async () => {
    const used = await requestToken();
    await redeem(used).expect(200);
    const repeated = await redeem(used, 'another-secret-3').expect(400);

    const expired = await requestToken();
    await PasswordResetToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    const expiredAnswer = await redeem(expired).expect(400);

    const unknown = await redeem('not-a-real-token').expect(400);

    expect(expiredAnswer.body).toEqual(repeated.body);
    expect(unknown.body).toEqual(repeated.body);
    // The repeated attempt must not have changed the password.
    await login(NEW_PASSWORD).expect(200);
  });

  it('invalidates the other outstanding links of the account after a reset', async () => {
    const first = await requestToken();
    const second = await requestToken();
    await redeem(second).expect(200);
    await redeem(first, 'another-secret-3').expect(400);
  });
});

describe('password recovery — account guards', () => {
  const setBusinessActive = async (active: boolean): Promise<void> => {
    await Tenant.updateOne({ slug: 'recovery-tenant' }, { active });
    await refreshTenantCache();
  };

  beforeAll(async () => {
    await startTestDatabase();
    setMailer(mailer);
  });
  afterAll(async () => {
    await dropTenantDatabases();
    await stopTestDatabase();
  });
  beforeEach(async () => {
    await clearDatabase();
    await dropTenantDatabases();
    resetLoginRateLimits();
    mailer.sent.length = 0;
    await provisionTenant({
      name: 'Recovery Tenant',
      slug: 'recovery-tenant',
      adminName: 'Owner',
      adminEmail: EMAIL,
      adminPassword: OLD_PASSWORD
    });
  });
  afterEach(async () => {
    await setBusinessActive(true);
  });

  it('sends no mail when the business is deactivated', async () => {
    await setBusinessActive(false);
    await requestReset(EMAIL, 200);
    expect(mailer.sent).toHaveLength(0);
  });

  it('refuses a link when the business is deactivated after the link was sent', async () => {
    const token = await requestToken();
    await setBusinessActive(false);
    await redeem(token).expect(400);
    await setBusinessActive(true);
    await login(OLD_PASSWORD).expect(200);
  });

  it('refuses a link when the account was deleted after the link was sent', async () => {
    const token = await requestToken();
    const tenant = await Tenant.findOne({ slug: 'recovery-tenant' });
    const connection = getTenantConnection(tenant!.dbName);
    await runWithTenancy({ connection, tenantId: tenant!.id }, () => User.deleteOne({ email: EMAIL }));
    await redeem(token).expect(400);
  });
});
