import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildResetMessage, createResendMailer } from '../mailer.js';

const TOKEN = 'secret-token-value';
const LINK = `https://app.example.com/reset-password?token=${TOKEN}`;

afterEach(() => vi.restoreAllMocks());

describe('reset mail message', () => {
  it('addresses the recipient and carries exactly one link', () => {
    const message = buildResetMessage('ana@example.com', LINK);
    expect(message.to).toBe('ana@example.com');
    expect(message.text.match(/https?:\/\//g)).toHaveLength(1);
    expect(message.text).toContain(LINK);
  });
});

describe('Resend mailer', () => {
  const message = buildResetMessage('ana@example.com', LINK);

  it('posts the message to Resend with the configured key and sender', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    const mailer = createResendMailer({ apiKey: 'k-123', from: 'no-reply@example.com', fetch: fetchMock });

    await expect(mailer.send(message)).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer k-123');
    expect(JSON.parse(init.body)).toMatchObject({ from: 'no-reply@example.com', to: ['ana@example.com'] });
  });

  it('returns false and logs without the token when the provider fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 422 });
    const mailer = createResendMailer({ apiKey: 'k-123', from: 'no-reply@example.com', fetch: fetchMock });

    await expect(mailer.send(message)).resolves.toBe(false);
    expect(error).toHaveBeenCalled();
    expect(JSON.stringify(error.mock.calls)).not.toContain(TOKEN);
  });

  it('returns false when the network call throws, and when not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const throwing = createResendMailer({
      apiKey: 'k-123',
      from: 'a@b.com',
      fetch: vi.fn().mockRejectedValue(new Error(`boom ${TOKEN}`))
    });
    await expect(throwing.send(message)).resolves.toBe(false);

    const fetchSpy = vi.fn();
    const unconfigured = createResendMailer({ fetch: fetchSpy });
    await expect(unconfigured.send(message)).resolves.toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
