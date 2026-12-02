import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { checkDatabase, createDatabase } from './db/database.ts';
import { createLogger } from './logger.ts';
import { createPwnedCheck } from './modules/accounts/passwords.ts';
import { createAccountsService } from './modules/accounts/service.ts';
import { createMailSender } from './modules/notifications/mail.ts';
import { createJobQueue } from './modules/notifications/queue.ts';

const config = loadConfig();
const logger = createLogger(config);
const db = createDatabase(config.DATABASE_URL);
// pg-boss va por la conexión directa (sin pooler), como las migraciones.
const queue = await createJobQueue(config.DATABASE_URL_DIRECT, logger);

const accounts = createAccountsService({
  db,
  queue,
  mailSender: createMailSender(config, logger),
  logger,
  appUrl: config.APP_URL,
  tokenSecret: config.SESSION_SECRET,
  isPasswordPwned: createPwnedCheck(logger),
});
for (const [name, handler] of Object.entries(accounts.jobHandlers)) {
  await queue.register(name, handler);
}
// Lo que quedó pendiente de la corrida anterior sale al arrancar.
void queue.drain();

const app = createApp({
  logger,
  accounts,
  appUrl: config.APP_URL,
  checkDatabase: () => checkDatabase(db),
  publicFilesUrl: config.R2_PUBLIC_BASE_URL,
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
