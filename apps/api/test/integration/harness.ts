import { pino } from 'pino';
import type { Kysely } from 'kysely';
import { createApp } from '../../src/app.ts';
import { checkDatabase } from '../../src/db/database.ts';
import type { Database } from '../../src/db/schema.ts';
import type { AuthLimits } from '../../src/modules/accounts/routes.ts';
import { createAccountsService } from '../../src/modules/accounts/service.ts';
import { createAvailabilityService } from '../../src/modules/availability/service.ts';
import { createBusinessesService } from '../../src/modules/businesses/service.ts';
import { createCatalogService } from '../../src/modules/catalog/service.ts';
import type { FileStorage } from '../../src/modules/files/storage.ts';
import type { MailSender } from '../../src/modules/notifications/mail.ts';
import type { JobQueue } from '../../src/modules/notifications/queue.ts';

export const appUrl = 'http://localhost:5180';
export const logger = pino({ level: 'silent' });

/** La API entera con dependencias de prueba (mails en memoria, R2 en memoria). */
export function buildTestApp(deps: {
  db: Kysely<Database>;
  queue: JobQueue;
  mails: MailSender;
  storage?: FileStorage;
  authLimits?: AuthLimits;
  isPasswordPwned?: (password: string) => Promise<boolean>;
}) {
  const { db, queue, mails } = deps;
  const common = { db, queue, mailSender: mails, logger, appUrl, tokenSecret: 'x'.repeat(32) };
  const accounts = createAccountsService({
    ...common,
    isPasswordPwned: deps.isPasswordPwned ?? (() => Promise.resolve(false)),
  });
  const businesses = createBusinessesService({ ...common, storage: deps.storage });
  const app = createApp({
    logger,
    accounts,
    businesses,
    catalog: createCatalogService({ db }),
    availability: createAvailabilityService({ db }),
    appUrl,
    authLimits: deps.authLimits,
    checkDatabase: () => checkDatabase(db),
  });
  return {
    app,
    accounts,
    businesses,
    jobHandlers: { ...accounts.jobHandlers, ...businesses.jobHandlers },
  };
}
