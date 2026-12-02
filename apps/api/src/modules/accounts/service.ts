import type {
  forgotPasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
  resetPasswordInputSchema,
  User,
} from '@turnok/shared';
import type { Kysely } from 'kysely';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { Database } from '../../db/schema.ts';
import { AppError } from '../../http/errors.ts';
import type { MailSender } from '../notifications/mail.ts';
import type { JobQueue } from '../notifications/queue.ts';
import { alreadyRegisteredMail, resetPasswordMail, verifyEmailMail } from './emails.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import * as repo from './repository.ts';
import { hashToken, newToken } from './tokens.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const SESSION_TTL_MS = 30 * DAY;
const SESSION_RENEW_AFTER_MS = DAY;
const VERIFY_EMAIL_TTL_MS = DAY;
const RESET_PASSWORD_TTL_MS = 15 * MINUTE;

export const jobs = {
  verificationRequested: 'account.verification-requested',
  passwordResetRequested: 'account.password-reset-requested',
  registeredAgain: 'account.registered-again',
} as const;

const verificationJobSchema = z.object({ userId: z.string() });
const passwordResetJobSchema = z.object({ email: z.string() });

export interface AccountsDeps {
  db: Kysely<Database>;
  queue: JobQueue;
  mailSender: MailSender;
  logger: Logger;
  appUrl: string;
  /** Secreto para el HMAC de los tokens (`SESSION_SECRET`). */
  tokenSecret: string;
  isPasswordPwned: (password: string) => Promise<boolean>;
  now?: () => Date;
}

export interface RequestMeta {
  ip: string | undefined;
  userAgent: string | undefined;
}

export interface Authenticated {
  user: User;
  /** La sesión se extendió otros 30 días: hay que reenviar la cookie. */
  renewed: boolean;
}

type UserRow = Awaited<ReturnType<typeof repo.findUserById>> & object;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    emailVerified: row.email_verified_at !== null,
  };
}

const invalidLink = () =>
  new AppError(400, 'BAD_REQUEST', 'El enlace no es válido o ya venció. Pedí uno nuevo.');

const isUniqueViolation = (err: unknown) => (err as { code?: unknown }).code === '23505';

export type AccountsService = ReturnType<typeof createAccountsService>;

export function createAccountsService(deps: AccountsDeps) {
  const { db, queue, mailSender, appUrl, tokenSecret, logger } = deps;
  const now = deps.now ?? (() => new Date());
  const hash = (token: string) => hashToken(token, tokenSecret);
  // Para que un mail inexistente tarde lo mismo que una contraseña equivocada.
  let dummyHash: Promise<string> | undefined;

  async function assertNotPwned(password: string) {
    if (await deps.isPasswordPwned(password)) {
      const message = 'Esa contraseña apareció en filtraciones conocidas. Elegí otra.';
      throw new AppError(422, 'VALIDATION_ERROR', message, [{ path: ['password'], message }]);
    }
  }

  async function startSession(trx: Kysely<Database>, userId: string, meta: RequestMeta) {
    const token = newToken();
    await repo.insertSession(trx, {
      token_hash: hash(token),
      user_id: userId,
      expires_at: new Date(now().getTime() + SESSION_TTL_MS),
      ip: meta.ip ?? null,
      user_agent: meta.userAgent?.slice(0, 300) ?? null,
    });
    return token;
  }

  /** Procesa la cola apenas se confirmó la transacción (sin demorar la respuesta). */
  function sendQueuedMails() {
    void queue.drain();
  }

  async function issueLink(userId: string, purpose: 'verify_email' | 'reset_password') {
    const token = newToken();
    const ttl = purpose === 'verify_email' ? VERIFY_EMAIL_TTL_MS : RESET_PASSWORD_TTL_MS;
    await db.transaction().execute(async (trx) => {
      await repo.expireEmailTokens(trx, userId, purpose, now());
      await repo.insertEmailToken(trx, {
        user_id: userId,
        purpose,
        token_hash: hash(token),
        expires_at: new Date(now().getTime() + ttl),
      });
    });
    return token;
  }

  return {
    /**
     * Misma respuesta exista o no la cuenta (no revela qué mails están registrados): la cuenta
     * nueva recibe el enlace para confirmar el mail y la que ya existe, un aviso. La sesión
     * empieza al confirmar el mail, así «registrarse y entrar» tampoco lo revela.
     */
    async register(input: z.output<typeof registerInputSchema>) {
      await assertNotPwned(input.password);
      const passwordHash = await hashPassword(input.password);
      await db
        .transaction()
        .execute(async (trx) => {
          const user = await repo.insertUser(trx, {
            email: input.email,
            name: input.name,
            password_hash: passwordHash,
          });
          await queue.send(trx, jobs.verificationRequested, { userId: user.id });
        })
        .catch(async (err: unknown) => {
          if (!isUniqueViolation(err)) throw err;
          await db
            .transaction()
            .execute((trx) => queue.send(trx, jobs.registeredAgain, { email: input.email }));
        });
      sendQueuedMails();
    },

    /** Confirma el mail y abre la sesión: abrir el enlace prueba que el mail es suyo. */
    async verifyEmail(token: string, meta: RequestMeta) {
      return db.transaction().execute(async (trx) => {
        const userId = await repo.consumeEmailToken(trx, 'verify_email', hash(token), now());
        if (!userId) throw invalidLink();
        await repo.markEmailVerified(trx, userId, now());
        const row = await repo.findUserById(trx, userId);
        if (!row) throw invalidLink();
        return { user: toUser(row), token: await startSession(trx, userId, meta) };
      });
    },

    async resendVerification(user: User) {
      if (user.emailVerified) return;
      await db
        .transaction()
        .execute((trx) => queue.send(trx, jobs.verificationRequested, { userId: user.id }));
      sendQueuedMails();
    },

    async login(input: z.output<typeof loginInputSchema>, meta: RequestMeta) {
      const row = await repo.findUserByEmail(db, input.email);
      dummyHash ??= hashPassword('contraseña-de-relleno-para-igualar-tiempos');
      const ok = await verifyPassword(row?.password_hash ?? (await dummyHash), input.password);
      // Sin el mail confirmado no se entra (con la misma respuesta): si no, registrarse con
      // una contraseña propia y probar entrar revelaría si el mail ya tenía cuenta.
      if (!row || !ok || !row.email_verified_at) {
        // Sin el mail (dato personal): la IP alcanza para ver intentos repetidos en los logs.
        logger.warn({ event: 'login_failed', ip: meta.ip }, 'inicio de sesión fallido');
        throw new AppError(401, 'UNAUTHENTICATED', 'Mail o contraseña incorrectos');
      }
      // Siempre un token nuevo al entrar (contra fijación de sesión).
      const token = await startSession(db, row.id, meta);
      return { user: toUser(row), token };
    },

    async logout(token: string) {
      await repo.deleteSession(db, hash(token));
    },

    /** Misma respuesta y mismo trabajo exista o no la cuenta: el mail lo decide la cola. */
    async forgotPassword(input: z.output<typeof forgotPasswordInputSchema>) {
      await db
        .transaction()
        .execute((trx) => queue.send(trx, jobs.passwordResetRequested, { email: input.email }));
      sendQueuedMails();
    },

    async resetPassword(input: z.output<typeof resetPasswordInputSchema>) {
      await assertNotPwned(input.password);
      const passwordHash = await hashPassword(input.password);
      await db.transaction().execute(async (trx) => {
        const userId = await repo.consumeEmailToken(
          trx,
          'reset_password',
          hash(input.token),
          now(),
        );
        if (!userId) throw invalidLink();
        await repo.updateUser(trx, userId, { password_hash: passwordHash });
        // Abrir el enlace prueba que el mail es suyo.
        await repo.markEmailVerified(trx, userId, now());
        await repo.expireEmailTokens(trx, userId, 'reset_password', now());
        await repo.deleteUserSessions(trx, userId);
      });
    },

    async authenticate(token: string): Promise<Authenticated | null> {
      const tokenHash = hash(token);
      const current = now();
      const row = await repo.findSession(db, tokenHash, current);
      if (!row) return null;
      const renewed = current.getTime() - row.last_seen_at.getTime() > SESSION_RENEW_AFTER_MS;
      if (renewed) {
        await repo.renewSession(
          db,
          row.session_id,
          current,
          new Date(current.getTime() + SESSION_TTL_MS),
        );
      }
      return { user: toUser(row), renewed };
    },

    async updateMe(
      userId: string,
      changes: { name?: string | undefined; phone?: string | null | undefined },
    ) {
      const set: { name?: string; phone?: string | null } = {};
      if (changes.name !== undefined) set.name = changes.name;
      if (changes.phone !== undefined) set.phone = changes.phone;
      return toUser(await repo.updateUser(db, userId, set));
    },

    /** Tarea programada: borra las sesiones y los enlaces de mail vencidos. */
    async purgeExpired(): Promise<number> {
      const sessions = await db
        .deleteFrom('sessions')
        .where('expires_at', '<', now())
        .executeTakeFirst();
      const tokens = await db
        .deleteFrom('email_tokens')
        .where('expires_at', '<', now())
        .executeTakeFirst();
      return Number(sessions.numDeletedRows) + Number(tokens.numDeletedRows);
    },

    /** Trabajos de la cola: crean el enlace al momento de mandar el mail (el token nunca se guarda en claro). */
    jobHandlers: {
      async [jobs.verificationRequested](data: unknown) {
        const { userId } = verificationJobSchema.parse(data);
        const user = await repo.findUserById(db, userId);
        if (!user || user.email_verified_at) return;
        const token = await issueLink(user.id, 'verify_email');
        await mailSender.send(
          verifyEmailMail(user.email, user.name, `${appUrl}/verificar-mail?token=${token}`),
        );
      },
      /** Alguien se registró con un mail que ya tiene cuenta. */
      async [jobs.registeredAgain](data: unknown) {
        const { email } = passwordResetJobSchema.parse(data);
        const user = await repo.findUserByEmail(db, email);
        if (!user) return;
        if (!user.email_verified_at) {
          const token = await issueLink(user.id, 'verify_email');
          await mailSender.send(
            verifyEmailMail(user.email, user.name, `${appUrl}/verificar-mail?token=${token}`),
          );
          return;
        }
        await mailSender.send(
          alreadyRegisteredMail(user.email, user.name, {
            login: `${appUrl}/entrar`,
            reset: `${appUrl}/recuperar-clave`,
          }),
        );
      },
      async [jobs.passwordResetRequested](data: unknown) {
        const { email } = passwordResetJobSchema.parse(data);
        const user = await repo.findUserByEmail(db, email);
        if (!user) {
          logger.info('recuperación pedida para un mail sin cuenta');
          return;
        }
        const token = await issueLink(user.id, 'reset_password');
        await mailSender.send(
          resetPasswordMail(user.email, user.name, `${appUrl}/restablecer-clave?token=${token}`),
        );
      },
    },
  };
}
