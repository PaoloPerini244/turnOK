import { randomUUID } from 'node:crypto';
import { platformSummarySchema } from '@turnok/shared';
import { sql } from 'kysely';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/db/database.ts';
import { stepAt, totpCode } from '../../src/modules/accounts/totp.ts';
import { createMemoryMailSender } from '../../src/modules/notifications/mail.ts';
import { createJobQueue, type JobQueue } from '../../src/modules/notifications/queue.ts';
import { buildTestApp, logger } from './harness.ts';

// Panel de la plataforma (Hito 17). Corre contra el Postgres temporal del CI, con turnok_api.
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL_DIRECT para los tests de integración');

const db = createDatabase(url, { max: 4 });
const mails = createMemoryMailSender();
let clock = Date.now();
const now = () => new Date(clock);
const nextCode = (secret: string) => {
  clock += 30_000;
  return totpCode(secret, stepAt(now()));
};
const adminEmail = `plataforma-${randomUUID()}@example.com`;
let queue: JobQueue;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  queue = await createJobQueue(url, logger);
  const built = buildTestApp({ db, queue, mails, now, platformAdmins: [adminEmail] });
  for (const [name, handler] of Object.entries(built.jobHandlers)) {
    await queue.register(name, handler);
  }
  app = built.app;
});

afterAll(async () => {
  await queue.stop();
  await db.destroy();
});

const password = 'una clave bien larga';

/** Cuenta confirmada con la sesión abierta en `agent`. */
async function person(email = `plataforma-otro-${randomUUID()}@example.com`) {
  await request(app).post('/api/v1/auth/register').send({ name: 'Ana', email, password });
  await queue.drain();
  const mail = mails.sent.findLast((m) => m.to === email && m.text.includes('/verificar-mail'));
  const token = /token=([\w-]+)/.exec(mail?.text ?? '')?.[1];
  const agent = request.agent(app);
  expect((await agent.post('/api/v1/auth/verify-email').send({ token })).status).toBe(200);
  return { email, agent };
}

async function enableMfa(agent: ReturnType<typeof request.agent>) {
  const setup = await agent.post('/api/v1/me/mfa/setup').send({ password });
  const { secret } = setup.body as { secret: string };
  const res = await agent.post('/api/v1/me/mfa/enable').send({ code: nextCode(secret) });
  expect(res.status).toBe(200);
}

function expectHidden(res: request.Response) {
  expect(res.status).toBe(404);
  expect(res.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
}

describe('quién entra al panel de la plataforma', () => {
  it('sin sesión: 404, como si no existiera', async () => {
    expectHidden(await request(app).get('/api/v1/platform/summary'));
    expectHidden(await request(app).get('/api/v1/platform/no-existe'));
  });

  it('administrador de un negocio con segundo factor: 404 y /me no nombra el panel', async () => {
    const { agent } = await person();
    await enableMfa(agent);
    const created = await agent.post('/api/v1/businesses').send({
      name: 'Negocio ajeno',
      slug: `ajeno-${randomUUID().slice(0, 8)}`,
      timezone: 'America/Argentina/Cordoba',
    });
    expect(created.status).toBe(201);
    expectHidden(await agent.get('/api/v1/platform/summary'));
    expect((await agent.get('/api/v1/me')).body).not.toHaveProperty('platformAdmin');
  });

  it('cuenta de la demo (exenta del segundo factor): 404', async () => {
    const { email, agent } = await person();
    await db.updateTable('users').set({ mfa_exempt: true }).where('email', '=', email).execute();
    expectHidden(await agent.get('/api/v1/platform/summary'));
  });

  it('el administrador sin segundo factor: MFA_REQUIRED; con él, ve el resumen', async () => {
    const { agent } = await person(adminEmail);
    expect((await agent.get('/api/v1/me')).body).toMatchObject({ platformAdmin: true });
    expect((await agent.get('/api/v1/me/mfa')).body).toMatchObject({ required: true });
    const blocked = await agent.get('/api/v1/platform/summary');
    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({ error: { code: 'MFA_REQUIRED' } });

    await enableMfa(agent);
    const res = await agent.get('/api/v1/platform/summary');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const summary = platformSummarySchema.parse(res.body);
    expect(summary.users.total).toBeGreaterThanOrEqual(3);
    expect(summary.users.mfa).toBeGreaterThanOrEqual(2);
    expect(summary.businesses.active).toBeGreaterThanOrEqual(1);
    expect(summary.trend).toHaveLength(30);
    // Solo conteos: ningún mail ni nombre en la respuesta.
    expect(JSON.stringify(res.body)).not.toMatch(/@|Ana/);

    // Cada lectura queda en la auditoría de la plataforma.
    const views = await db
      .selectFrom('platform_audit_log')
      .innerJoin('users', 'users.id', 'platform_audit_log.actor_user_id')
      .select(['action', 'platform_audit_log.data'])
      .where('users.email', '=', adminEmail)
      .execute();
    expect(views).toEqual([{ action: 'platform.view', data: { section: 'summary' } }]);

    // Nada que cambie datos.
    expectHidden(await agent.post('/api/v1/platform/summary').send({}));
    expectHidden(await agent.delete('/api/v1/platform/summary'));
  });
});

describe('permisos en la base', () => {
  it('turnok_api solo agrega a la auditoría de la plataforma y no puede crear funciones ahí', async () => {
    await expect(sql`update platform_audit_log set action = 'x'`.execute(db)).rejects.toThrow(
      /permission denied/,
    );
    await expect(sql`delete from platform_audit_log`.execute(db)).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      sql`create function platform.otra() returns int language sql as 'select 1'`.execute(db),
    ).rejects.toThrow(/permission denied/);
  });
});
