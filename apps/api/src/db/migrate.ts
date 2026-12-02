import { z } from 'zod';
import { createDatabase } from './database.ts';
import { migrateToLatest } from './migrator.ts';

// Las migraciones van por la conexión directa de Neon (sin pooler).
const url = z.url({ protocol: /^postgres(ql)?$/ }).safeParse(process.env.DATABASE_URL_DIRECT);
if (!url.success) {
  console.error('Falta DATABASE_URL_DIRECT (cadena directa de Postgres) en el .env');
  process.exit(1);
}

const db = createDatabase(url.data, { max: 1 });
const { error, results = [] } = await migrateToLatest(db);
await db.destroy();

for (const result of results) {
  const mark = result.status === 'Success' ? '✔' : '✘';
  console.log(`${mark} ${result.migrationName} (${result.status})`);
}
if (error) {
  console.error('Falló la migración:', error);
  process.exit(1);
}
console.log(results.length === 0 ? 'La base ya está al día.' : 'Migraciones aplicadas.');
