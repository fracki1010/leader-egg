import type { Mailer, MailMessage } from '../mailer.js';

/** Test double: records messages instead of sending them. */
export const createRecordingMailer = (): Mailer & { sent: MailMessage[]; failing: boolean } => {
  const mailer = {
    sent: [] as MailMessage[],
    failing: false,
    async send(message: MailMessage) {
      if (mailer.failing) return false;
      mailer.sent.push(message);
      return true;
    }
  };
  return mailer;
};
