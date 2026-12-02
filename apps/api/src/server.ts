import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { checkDatabase, createDatabase } from './db/database.ts';
import { createLogger } from './logger.ts';
import { createPwnedCheck } from './modules/accounts/passwords.ts';
import { createAccountsService } from './modules/accounts/service.ts';
import { createAvailabilityService } from './modules/availability/service.ts';
import { createBookingsService } from './modules/bookings/service.ts';
import { createBusinessesService } from './modules/businesses/service.ts';
import { createCatalogService } from './modules/catalog/service.ts';
import { relaxedAuthLimits } from './modules/accounts/routes.ts';
import { createFilesCleanup } from './modules/files/cleanup.ts';
import { createPrivacyService } from './modules/privacy/service.ts';
import { createR2Storage } from './modules/files/storage.ts';
import { createMailSender } from './modules/notifications/mail.ts';
import { createJobQueue } from './modules/notifications/queue.ts';
import { createPaymentsService } from './modules/payments/service.ts';

const config = loadConfig();
const logger = createLogger(config);
const db = createDatabase(config.DATABASE_URL);
// pg-boss va por la conexión directa (sin pooler), como las migraciones.
const queue = await createJobQueue(config.DATABASE_URL_DIRECT, logger);

const mailSender = createMailSender(config, logger);
const accounts = createAccountsService({
  db,
  queue,
  mailSender,
  logger,
  appUrl: config.APP_URL,
  tokenSecret: config.SESSION_SECRET,
  isPasswordPwned: createPwnedCheck(logger),
});
// R2 es opcional en desarrollo: sin él, las subidas responden 503 (ver config.ts).
const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET_PUBLIC,
  R2_BUCKET_PRIVATE,
  R2_PUBLIC_BASE_URL,
} = config;
const storage =
  R2_ACCOUNT_ID &&
  R2_ACCESS_KEY_ID &&
  R2_SECRET_ACCESS_KEY &&
  R2_BUCKET_PUBLIC &&
  R2_BUCKET_PRIVATE &&
  R2_PUBLIC_BASE_URL
    ? createR2Storage({
        R2_ACCOUNT_ID,
        R2_ACCESS_KEY_ID,
        R2_SECRET_ACCESS_KEY,
        R2_BUCKET_PUBLIC,
        R2_BUCKET_PRIVATE,
        R2_PUBLIC_BASE_URL,
      })
    : undefined;
const businesses = createBusinessesService({
  db,
  queue,
  mailSender,
  logger,
  appUrl: config.APP_URL,
  tokenSecret: config.SESSION_SECRET,
  storage,
});
const payments = createPaymentsService({ db, queue, logger, storage });
const catalog = createCatalogService({ db });
const availability = createAvailabilityService({ db });
const bookings = createBookingsService({
  db,
  queue,
  mailSender,
  logger,
  appUrl: config.APP_URL,
  tokenSecret: config.SESSION_SECRET,
});

for (const [name, handler] of Object.entries({
  ...accounts.jobHandlers,
  ...businesses.jobHandlers,
  ...bookings.jobHandlers,
})) {
  await queue.register(name, handler);
}
// Lo que quedó pendiente de la corrida anterior sale al arrancar.
void queue.drain();

const app = createApp({
  logger,
  ...(config.NODE_ENV === 'test' && { authLimits: relaxedAuthLimits }),
  accounts,
  businesses,
  catalog,
  availability,
  bookings,
  payments,
  files: createFilesCleanup({ db, logger, storage }),
  privacy: createPrivacyService({ db, logger, storage }),
  cronSecret: config.CRON_SECRET,
  drainQueue: () => queue.drain(),
  appUrl: config.APP_URL,
  checkDatabase: () => checkDatabase(db),
  publicFilesUrl: config.R2_PUBLIC_BASE_URL,
  proxySecret: config.PROXY_SECRET,
  version: process.env.RENDER_GIT_COMMIT,
});

const server = app.listen(config.PORT, () => {
  logger.info(`API escuchando en http://localhost:${config.PORT}`);
});

function shutdown(signal: string) {
  logger.info({ signal }, 'cerrando la API');
  server.close(() => {
    void queue
      .stop()
      .then(() => db.destroy())
      .finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
