import { randomUUID } from 'node:crypto';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.ts';
import { checkDatabase, createDatabase } from '../../src/db/database.ts';
import { migrateToLatest } from '../../src/db/migrator.ts';
import { defaultAuthLimits, type AuthLimits } from '../../src/modules/accounts/routes.ts';
import { createAccountsService } from '../../src/modules/accounts/service.ts';
import { createMemoryMailSender } from '../../src/modules/notifications/mail.ts';
import { createJobQueue, type JobQueue } from '../../src/modules/notifications/queue.ts';

// Corre en GitHub Actions contra el Postgres temporal del job (nunca contra Neon).
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL_DIRECT para los tests de integración');

const appUrl = 'http://localhost:5180';
const logger = pino({ level: 'silent' });
const db = createDatabase(url, { max: 4 });
const mails = createMemoryMailSender();
const leakedPassword = 'contraseña filtrada';
let queue: JobQueue;

const relaxed = Object.fromEntries(
  Object.keys(defaultAuthLimits).map((key) => [key, { limit: 1000, windowMs: 60_000 }]),
) as AuthLimits;

function buildApp(authLimits: AuthLimits = relaxed) {
  const accounts = createAccountsService({
    db,
    queue,
    mailSender: mails,
    logger,
    appUrl,
    tokenSecret: 'x'.repeat(32),
    isPasswordPwned: (password) => Promise.resolve(password === leakedPassword),
  });
  return {
    accounts,
    app: createApp({
      logger,
      accounts,
      appUrl,
      authLimits,
      checkDatabase: () => checkDatabase(db),
    }),
  };
}

let app: ReturnType<typeof buildApp>['app'];

beforeAll(async () => {
  const { error } = await migrateToLatest(db);
  if (error) throw error;
  queue = await createJobQueue(url, logger);
  const built = buildApp();
  for (const [name, handler] of Object.entries(built.accounts.jobHandlers)) {
    await queue.register(name, handler);
  }
  app = built.app;
});

afterAll(async () => {
  await queue.stop();
  await db.destroy();
});

const newEmail = () => `persona-${randomUUID()}@example.com`;
const password = 'una clave bien larga';

/** Espera a que la cola mande los mails y devuelve el token del último enlace a ese mail. */
async function linkTokenSentTo(email: string, path: string) {
  await queue.drain();
  const mail = mails.sent.findLast((m) => m.to === email && m.text.includes(path));
  if (!mail) throw new Error(`No llegó el mail con ${path} a ${email}`);
  const token = /token=([\w-]+)/.exec(mail.text)?.[1];
  if (!token) throw new Error('El mail no trae el token');
  return token;
}

async function register(email = newEmail()) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send({ name: 'Ana', email, password });
  expect(res.status).toBe(201);
  return { agent, email, res };
}

describe('registro y verificación de mail', () => {
  it('crea la cuenta, deja la sesión iniciada y manda el mail de verificación', async () => {
    const { agent, email, res } = await register();
    expect(res.body.user).toMatchObject({ email, name: 'Ana', emailVerified: false });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(res.headers['cache-control']).toBe('private, no-store');

    const token = await linkTokenSentTo(email, '/verificar-mail');
    const verify = await agent.post('/api/v1/auth/verify-email').send({ token });
    expect(verify.status).toBe(204);

    const me = await agent.get('/api/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.user.emailVerified).toBe(true);

    // El enlace sirve una sola vez.
    const again = await agent.post('/api/v1/auth/verify-email').send({ token });
    expect(again.status).toBe(400);
  });

  it('guarda el mail en minúsculas y no deja repetirlo', async () => {
    const email = newEmail();
    await register(email.toUpperCase());
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Otra', email, password });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rechaza contraseñas cortas y filtradas', async () => {
    const short = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Ana', email: newEmail(), password: 'corta' });
    expect(short.status).toBe(422);

    const leaked = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Ana', email: newEmail(), password: leakedPassword });
    expect(leaked.status).toBe(422);
    expect(leaked.body.error.details[0].path).toEqual(['password']);
  });

  it('reenviar la verificación manda un enlace nuevo y vence el anterior', async () => {
    const { agent, email } = await register();
    const first = await linkTokenSentTo(email, '/verificar-mail');
    expect((await agent.post('/api/v1/auth/resend-verification')).status).toBe(204);
    const second = await linkTokenSentTo(email, '/verificar-mail');
    expect(second).not.toBe(first);
    expect((await agent.post('/api/v1/auth/verify-email').send({ token: first })).status).toBe(400);
    expect((await agent.post('/api/v1/auth/verify-email').send({ token: second })).status).toBe(
      204,
    );
  });
});

describe('entrar y salir', () => {
  it('entra con la contraseña correcta, sale y la sesión deja de servir', async () => {
    const { email } = await register();
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'otra clave larga' });
    expect(wrong.status).toBe(401);
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: newEmail(), password });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);

    const agent = request.agent(app);
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: email.toUpperCase(), password });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe(email);
    expect((await agent.get('/api/v1/me')).status).toBe(200);

    expect((await agent.post('/api/v1/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/v1/me')).status).toBe(401);
  });

  it('sin sesión, /me responde 401', async () => {
    const res = await request(app).get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('edita nombre y teléfono', async () => {
    const { agent } = await register();
    const res = await agent
      .patch('/api/v1/me')
      .send({ name: 'Ana María', phone: '+54 351 555-1234' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Ana María', phone: '+54 351 555-1234' });
  });

  it('frena un pedido que viene de otro sitio', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://malo.example')
      .send({ email: newEmail(), password });
    expect(res.status).toBe(403);
  });

  it('limita los intentos de login por cuenta', async () => {
    const limited = buildApp({ ...relaxed, loginPerAccount: { limit: 2, windowMs: 60_000 } }).app;
    const email = newEmail();
    const attempt = () => request(limited).post('/api/v1/auth/login').send({ email, password });
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeDefined();
  });
});

describe('recuperar la contraseña', () => {
  it('cambia la contraseña con el enlace y cierra todas las sesiones', async () => {
    const { agent, email } = await register();

    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({ email });
    expect(forgot.status).toBe(202);
    const token = await linkTokenSentTo(email, '/restablecer-clave');

    const newPassword = 'otra clave bien larga';
    const reset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: newPassword });
    expect(reset.status).toBe(204);

    expect((await agent.get('/api/v1/me')).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password })).status).toBe(
      401,
    );
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: newPassword });
    expect(login.status).toBe(200);
    expect(login.body.user.emailVerified).toBe(true);

    const reuse = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'una tercera clave larga' });
    expect(reuse.status).toBe(400);
  });

  it('responde igual si la cuenta no existe y no manda mail', async () => {
    const email = newEmail();
    const before = mails.sent.length;
    const res = await request(app).post('/api/v1/auth/forgot-password').send({ email });
    expect(res.status).toBe(202);
    await queue.drain();
    expect(mails.sent.slice(before).some((m) => m.to === email)).toBe(false);
  });

  it('rechaza un enlace inventado', async () => {
    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'a'.repeat(43), password: 'otra clave bien larga' });
    expect(res.status).toBe(400);
  });
});
