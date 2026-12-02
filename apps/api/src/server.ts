import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { checkDatabase, createDatabase } from './db/database.ts';
import { createLogger } from './logger.ts';

const config = loadConfig();
const logger = createLogger(config);
const db = createDatabase(config.DATABASE_URL);

const app = createApp({
  logger,
  checkDatabase: () => checkDatabase(db),
  publicFilesUrl: config.R2_PUBLIC_BASE_URL,
});

const server = app.listen(config.PORT, () => {
  logger.info(`API escuchando en http://localhost:${config.PORT}`);
});

function shutdown(signal: string) {
  logger.info({ signal }, 'cerrando la API');
  server.close(() => {
    void db.destroy().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
