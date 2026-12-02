import type { Kysely } from 'kysely';
import type { Database, EmailTokenPurpose } from '../../db/schema.ts';

type Db = Kysely<Database>;

const userColumns = [
  'users.id',
  'users.email',
  'users.name',
  'users.phone',
  'users.email_verified_at',
] as const;

export function findUserById(db: Db, id: string) {
  return db.selectFrom('users').select(userColumns).where('id', '=', id).executeTakeFirst();
}

export function findUserByEmail(db: Db, email: string) {
  return db
    .selectFrom('users')
    .select([...userColumns, 'users.password_hash'])
    .where('email', '=', email)
    .executeTakeFirst();
}

export function insertUser(db: Db, user: { email: string; name: string; password_hash: string }) {
  return db.insertInto('users').values(user).returning(userColumns).executeTakeFirstOrThrow();
}

export function updateUser(
  db: Db,
  id: string,
  changes: { name?: string; phone?: string | null; password_hash?: string },
) {
  return db
    .updateTable('users')
    .set({ ...changes, updated_at: new Date() })
    .where('id', '=', id)
    .returning(userColumns)
    .executeTakeFirstOrThrow();
}

export async function markEmailVerified(db: Db, id: string, at: Date) {
  await db
    .updateTable('users')
    .set({ email_verified_at: at, updated_at: at })
    .where('id', '=', id)
    .where('email_verified_at', 'is', null)
    .execute();
}

export async function insertSession(
  db: Db,
  session: {
    token_hash: string;
    user_id: string;
    expires_at: Date;
    ip: string | null;
    user_agent: string | null;
  },
) {
  await db.insertInto('sessions').values(session).execute();
}

export function findSession(db: Db, tokenHash: string, now: Date) {
  return db
    .selectFrom('sessions')
    .innerJoin('users', 'users.id', 'sessions.user_id')
    .select([...userColumns, 'sessions.id as session_id', 'sessions.last_seen_at'])
    .where('sessions.token_hash', '=', tokenHash)
    .where('sessions.expires_at', '>', now)
    .executeTakeFirst();
}

export async function renewSession(db: Db, sessionId: string, now: Date, expiresAt: Date) {
  await db
    .updateTable('sessions')
    .set({ last_seen_at: now, expires_at: expiresAt })
    .where('id', '=', sessionId)
    .execute();
}

export async function deleteSession(db: Db, tokenHash: string) {
  await db.deleteFrom('sessions').where('token_hash', '=', tokenHash).execute();
}

export async function deleteUserSessions(db: Db, userId: string) {
  await db.deleteFrom('sessions').where('user_id', '=', userId).execute();
}

export async function insertEmailToken(
  db: Db,
  token: { user_id: string; purpose: EmailTokenPurpose; token_hash: string; expires_at: Date },
) {
  await db.insertInto('email_tokens').values(token).execute();
}

/** Marca el token como usado si sigue vigente; devuelve su usuario. Un solo uso, aun en carrera. */
export async function consumeEmailToken(
  db: Db,
  purpose: EmailTokenPurpose,
  tokenHash: string,
  now: Date,
) {
  const row = await db
    .updateTable('email_tokens')
    .set({ used_at: now })
    .where('token_hash', '=', tokenHash)
    .where('purpose', '=', purpose)
    .where('used_at', 'is', null)
    .where('expires_at', '>', now)
    .returning('user_id')
    .executeTakeFirst();
  return row?.user_id;
}

/** Invalida los enlaces pendientes de ese tipo (al pedir uno nuevo o al usarlo). */
export async function expireEmailTokens(
  db: Db,
  userId: string,
  purpose: EmailTokenPurpose,
  now: Date,
) {
  await db
    .updateTable('email_tokens')
    .set({ used_at: now })
    .where('user_id', '=', userId)
    .where('purpose', '=', purpose)
    .where('used_at', 'is', null)
    .execute();
}
