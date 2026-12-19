import { env } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Sends one message. Resolves false on any failure; never throws. */
export interface Mailer {
  send(message: MailMessage): Promise<boolean>;
}

export const buildResetMessage = (to: string, link: string): MailMessage => ({
  to,
  subject: 'Recuperá tu contraseña',
  text: [
    'Recibimos un pedido para restablecer tu contraseña.',
    `Para elegir una nueva, abrí este enlace (vale 30 minutos y se usa una sola vez): ${link}`,
    'Si no lo pediste vos, ignorá este mensaje: tu contraseña no cambia.'
  ].join('\n\n')
});

interface ResendConfig {
  apiKey?: string;
  from?: string;
  fetch?: typeof fetch;
}

/** Thin wrapper over Resend's REST API (no SDK dependency). */
export const createResendMailer = ({ apiKey, from, fetch: fetchImpl = fetch }: ResendConfig): Mailer => ({
  async send(message) {
    if (!apiKey || !from) {
      console.error('Password recovery mail not sent: mail provider is not configured');
      return false;
    }
    try {
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text })
      });
      if (!response.ok) {
        console.error(`Password recovery mail rejected by provider (status ${response.status})`);
        return false;
      }
      return true;
    } catch {
      // The error text is dropped on purpose: it could echo the request body (and the link).
      console.error('Password recovery mail failed: provider unreachable');
      return false;
    }
  }
});

let mailer: Mailer = createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM });

export const getMailer = (): Mailer => mailer;

/** Test seam: swap the mailer for a recording double. */
export const setMailer = (next: Mailer): void => {
  mailer = next;
};

/** Frontend reset link; null when no public frontend URL can be determined. */
export const buildResetLink = (token: string): string | null => {
  const base = env.PUBLIC_APP_URL ?? (env.CORS_ORIGIN !== '*' ? env.CORS_ORIGIN : undefined);
  return base ? `${base.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}` : null;
};
