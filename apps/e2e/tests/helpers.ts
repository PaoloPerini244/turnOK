import { createHmac, randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import pg from 'pg';

export const password = 'una clave bien larga para e2e';
export const newEmail = () => `e2e-${randomUUID()}@example.com`;

/**
 * Los mails salen al log en el CI: para no depender de leerlos, la cuenta se confirma directo en
 * la base temporal (lo mismo que hace abrir el enlace del mail).
 */
export async function confirmEmail(email: string) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('update users set email_verified_at = now() where email = $1', [email]);
  } finally {
    await client.end();
  }
}

/** Cuenta creada por la API, con el mail confirmado y la sesión en `request`. */
export async function account(request: APIRequestContext, name = 'Cliente E2E') {
  const email = newEmail();
  const res = await request.post('/api/v1/auth/register', { data: { name, email, password } });
  if (!res.ok()) throw new Error(`registro: ${res.status()}`);
  await confirmEmail(email);
  // El registro no abre sesión (no revela si el mail ya tenía cuenta): se entra con la clave.
  const login = await request.post('/api/v1/auth/login', { data: { email, password } });
  if (!login.ok()) throw new Error(`login: ${login.status()}`);
  return { email, name };
}

async function ok(res: Awaited<ReturnType<APIRequestContext['post']>>, what: string) {
  if (!res.ok()) throw new Error(`${what}: ${res.status()} ${await res.text()}`);
  return res.json() as Promise<Record<string, unknown>>;
}

/** Secreto TOTP de cada cuenta con segundo factor (para que `login` complete el código). */
const totpSecrets = new Map<string, string>();
const lastSteps = new Map<string, number>();

function totpAt(secret: string, step: number) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = (mac.at(-1) ?? 0) & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * Código TOTP que todavía no se usó: la API acepta un paso de cada lado y rechaza repetir uno,
 * así que si ya se usaron el actual y el siguiente, espera al próximo paso de 30 s.
 */
export async function totpCode(secret: string) {
  const current = () => Math.floor(Date.now() / 30_000);
  let step = Math.max(current(), (lastSteps.get(secret) ?? -1) + 1);
  while (step > current() + 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    step = Math.max(current(), (lastSteps.get(secret) ?? -1) + 1);
  }
  lastSteps.set(secret, step);
  return totpAt(secret, step);
}

export function rememberTotp(email: string, secret: string) {
  totpSecrets.set(email, secret);
}

/** Activa el segundo factor por la API (obligatorio para administrar un negocio). */
export async function enableMfa(request: APIRequestContext, email: string) {
  const setup = await ok(
    await request.post('/api/v1/me/mfa/setup', { data: { password } }),
    'mfa setup',
  );
  const secret = String(setup.secret);
  await ok(
    await request.post('/api/v1/me/mfa/enable', { data: { code: await totpCode(secret) } }),
    'mfa enable',
  );
  rememberTotp(email, secret);
  return secret;
}

/** Negocio con un servicio «Corte» de 30 min y un recurso «Ana» que atiende de 9 a 18 todos los días. */
export async function bookableBusiness(request: APIRequestContext) {
  const owner = await account(request, 'Dueña E2E');
  await enableMfa(request, owner.email);
  const slug = `e2e-${randomUUID().slice(0, 8)}`;
  const created = (await ok(
    await request.post('/api/v1/businesses', {
      data: { name: 'Peluquería E2E', slug, timezone: 'America/Argentina/Cordoba' },
    }),
    'negocio',
  )) as { business: { id: string } };
  const businessId = created.business.id;
  const base = `/api/v1/businesses/${businessId}`;
  await ok(
    await request.patch(`${base}/settings`, {
      data: { minNoticeMinutes: 0, slotIntervalMinutes: 30, maxActiveBookingsPerCustomer: 5 },
    }),
    'reglas',
  );
  const service = (await ok(
    await request.post(`${base}/services`, {
      data: { name: 'Corte', durationMinutes: 30, priceCents: 800000 },
    }),
    'servicio',
  )) as { id: string };
  const resource = (await ok(
    await request.post(`${base}/resources`, { data: { name: 'Ana' } }),
    'recurso',
  )) as { id: string };
  await ok(
    await request.put(`${base}/resources/${resource.id}/services`, {
      data: { serviceIds: [service.id] },
    }),
    'servicios del recurso',
  );
  await ok(
    await request.put(`${base}/resources/${resource.id}/availability`, {
      data: {
        rules: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          weekday,
          startTime: '09:00',
          endTime: '18:00',
        })),
      },
    }),
    'horario',
  );
  return { owner, slug, businessId, serviceId: service.id };
}

/** Mañana en la zona del negocio (`YYYY-MM-DD`): lejos de la antelación y del horario de hoy. */
export function tomorrow() {
  const now = new Date(Date.now() + 86_400_000);
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Cordoba' });
}

export async function login(page: Page, email: string) {
  await page.getByLabel('Mail').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const secret = totpSecrets.get(email);
  if (secret) {
    await page.getByLabel('Código de la app').fill(await totpCode(secret));
    await page.getByRole('button', { name: 'Verificar' }).click();
  }
}
