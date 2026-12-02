import nodemailer from 'nodemailer';
import type { Logger } from 'pino';
import type { Config } from '../../config.ts';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Interfaz única para mandar mails: cambiar de proveedor es cambiar variables. */
export interface MailSender {
  send(mail: Mail): Promise<void>;
}

type MailConfig = Pick<Config, 'MAIL_PROVIDER' | 'SMTP_USER' | 'SMTP_PASS' | 'MAIL_FROM'>;

/** Dominio de los usuarios de la demo pública: sus mails no salen, van al log. */
export const demoMailDomain = '@demo.turnok';

export function createMailSender(config: MailConfig, logger: Logger): MailSender {
  const { MAIL_PROVIDER, SMTP_USER, SMTP_PASS, MAIL_FROM } = config;
  if (!SMTP_USER || !SMTP_PASS) {
    // Solo pasa en desarrollo (en producción el SMTP es obligatorio, D29).
    logger.warn('Sin buzón de Ethereal: los mails se muestran en el log (pnpm mail:ethereal)');
    return createLogMailSender(logger);
  }
  return skipDemoMails(
    createSmtpSender(MAIL_PROVIDER, SMTP_USER, SMTP_PASS, MAIL_FROM, logger),
    logger,
  );
}

/** Los mails a direcciones de la demo (`@demo.turnok`) no se mandan: se registran en el log. */
export function skipDemoMails(sender: MailSender, logger: Logger): MailSender {
  const log = createLogMailSender(logger);
  return {
    send: (mail) =>
      mail.to.toLowerCase().endsWith(demoMailDomain) ? log.send(mail) : sender.send(mail),
  };
}

function createSmtpSender(
  MAIL_PROVIDER: MailConfig['MAIL_PROVIDER'],
  SMTP_USER: string,
  SMTP_PASS: string,
  MAIL_FROM: string,
  logger: Logger,
): MailSender {
  const transport = nodemailer.createTransport(
    MAIL_PROVIDER === 'gmail'
      ? {
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        }
      : { host: 'smtp.ethereal.email', port: 587, auth: { user: SMTP_USER, pass: SMTP_PASS } },
  );
  return {
    async send(mail) {
      const info = await transport.sendMail({ from: MAIL_FROM, ...mail });
      if (MAIL_PROVIDER === 'ethereal') {
        logger.info(
          { preview: nodemailer.getTestMessageUrl(info) },
          `mail de prueba: ${mail.subject}`,
        );
      }
    },
  };
}

function createLogMailSender(logger: Logger): MailSender {
  return {
    send(mail) {
      logger.info({ to: mail.to, subject: mail.subject }, `mail (sin enviar):\n${mail.text}`);
      return Promise.resolve();
    },
  };
}

/** Guarda los mails en memoria: para los tests. */
export function createMemoryMailSender(): MailSender & { sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    send(mail) {
      sent.push(mail);
      return Promise.resolve();
    },
  };
}
