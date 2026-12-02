import { Kysely, PostgresDialect, sql } from 'kysely';
import pg from 'pg';
import type { Database } from './schema.ts';

export function createDatabase(connectionString: string, { max = 5 } = {}): Kysely<Database> {
  const pool = new pg.Pool({
    connectionString,
    max,
    // Neon apagado tarda en prender: margen para la primera conexión.
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}

export async function checkDatabase(db: Kysely<Database>): Promise<void> {
  await sql`select 1`.execute(db);
}
