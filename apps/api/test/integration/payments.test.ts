import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/db/database.ts';
import { migrateToLatest } from '../../src/db/migrator.ts';
import { createMemoryStorage } from '../../src/modules/files/storage.ts';
import { createMemoryMailSender } from '../../src/modules/notifications/mail.ts';
import { createJobQueue, type JobQueue } from '../../src/modules/notifications/queue.ts';
import { buildTestApp, cronSecret, logger } from './harness.ts';

// Corre en GitHub Actions contra el Postgres temporal del job (nunca contra Neon).
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL_DIRECT para los tests de integración');

const db = createDatabase(url, { max: 8 });
const mails = createMemoryMailSender();
const storage = createMemoryStorage();
/** Reloj de la API: se adelanta para probar los vencimientos. */
let offsetMs = 0;
let queue: JobQueue;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  const { error } = await migrateToLatest(db);
  if (error) throw error;
  queue = await createJobQueue(url, logger);
  const built = buildTestApp({
    db,
    queue,
    mails,
    storage,
    now: () => new Date(Date.now() + offsetMs),
  });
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
const newEmail = () => `persona-${randomUUID()}@example.com`;

async function linkSentTo(email: string, path: string) {
  await queue.drain();
  const mail = mails.sent.findLast((m) => m.to === email && m.text.includes(path));
  if (!mail) throw new Error(`No llegó el mail con ${path} a ${email}`);
  const token = /token=([\w-]+)/.exec(mail.text)?.[1];
  if (!token) throw new Error('El mail no trae el token');
  return token;
}

async function person() {
  const email = newEmail();
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/register').send({ name: 'Cliente', email, password }).expect(202);
  const token = await linkSentTo(email, '/verificar-mail');
  await agent.post('/api/v1/auth/verify-email').send({ token }).expect(200);
  return { agent, email };
}

/** Negocio con un servicio de 30 min (+10 de preparación) y un recurso que atiende todos los días. */
async function bookableBusiness() {
  const owner = await person();
  const slug = `negocio-${randomUUID().slice(0, 8)}`;
  const created = await owner.agent
    .post('/api/v1/businesses')
    .send({ name: 'Peluquería Centro', slug, timezone: 'America/Argentina/Cordoba' })
    .expect(201);
  const base = `/api/v1/businesses/${created.body.business.id as string}`;
  await owner.agent
    .patch(`${base}/settings`)
    .send({ minNoticeMinutes: 0, slotIntervalMinutes: 30, maxActiveBookingsPerCustomer: 5 })
    .expect(200);
  const service = await owner.agent
    .post(`${base}/services`)
    .send({ name: 'Corte', durationMinutes: 30, bufferAfterMinutes: 10, priceCents: 800000 })
    .expect(201);
  const resource = await owner.agent.post(`${base}/resources`).send({ name: 'Ana' }).expect(201);
  await owner.agent
    .put(`${base}/resources/${resource.body.id as string}/services`)
    .send({ serviceIds: [service.body.id] })
    .expect(200);
  await owner.agent
    .put(`${base}/resources/${resource.body.id as string}/availability`)
    .send({
      rules: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        startTime: '09:00',
        endTime: '18:00',
      })),
    })
    .expect(200);
  return {
    owner,
    slug,
    base,
    serviceId: service.body.id as string,
    resourceId: resource.body.id as string,
  };
}

type Business = Awaited<ReturnType<typeof bookableBusiness>>;

/** Horarios libres de pasado mañana (lejos de la antelación y del cambio de día). */
async function freeSlots(business: Business) {
  const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const res = await request(app)
    .get(`/api/v1/public/businesses/${business.slug}/availability`)
    .query({ serviceId: business.serviceId, from: day, to: day })
    .expect(200);
  expect(res.headers['cache-control']).toContain('no-store');
  return { day, slots: res.body.slots as { startsAt: string; resourceIds: string[] }[] };
}

function reserve(
  agent: ReturnType<typeof request.agent>,
  business: Business,
  startsAt: string,
  key: string = randomUUID(),
) {
  return agent.post('/api/v1/bookings').set('Idempotency-Key', key).send({
    businessSlug: business.slug,
    serviceId: business.serviceId,
    resourceId: business.resourceId,
    startsAt,
  });
}

/** Negocio que cobra el total por transferencia, con 30 minutos para subir el comprobante. */
async function chargingBusiness() {
  const business = await bookableBusiness();
  await business.owner.agent
    .patch(`${business.base}/settings`)
    .send({
      paymentMode: 'FULL',
      paymentWindowMinutes: 30,
      transferAlias: 'peluqueria.centro',
      transferHolder: 'Ana Pérez',
    })
    .expect(200);
  return business;
}

async function pendingBooking(business: Business, hour: string) {
  const { day } = await freeSlots(business);
  const client = await person();
  const res = await reserve(client.agent, business, `${day}T${hour}:00-03:00`).expect(201);
  expect(res.body.booking.status).toBe('PENDING_PAYMENT');
  expect(res.body.payment).toMatchObject({ alias: 'peluqueria.centro' });
  return { client, bookingId: res.body.booking.id as string, startsAt: `${day}T${hour}:00-03:00` };
}

/** Pide la URL, «sube» los bytes al almacenamiento en memoria y confirma. */
async function sendReceipt(
  agent: ReturnType<typeof request.agent>,
  bookingId: string,
  bytes: Buffer,
  contentType = 'image/png',
) {
  const upload = await agent
    .post(`/api/v1/me/bookings/${bookingId}/receipt/upload-url`)
    .send({ contentType, sizeBytes: bytes.length });
  if (upload.status !== 201) return upload;
  const key = new URL(upload.body.uploadUrl as string).pathname.replace('/upload/', '');
  storage.objects.set(key, bytes);
  return agent
    .post(`/api/v1/me/bookings/${bookingId}/receipt`)
    .send({ fileId: upload.body.fileId });
}

const png = () =>
  sharp({ create: { width: 40, height: 40, channels: 3, background: '#88aaee' } })
    .png()
    .toBuffer();

const cron = () =>
  request(app).post('/api/v1/internal/cron').set('X-Cron-Secret', cronSecret).expect(200);

describe('cobro con comprobante', () => {
  it('reservar → subir el comprobante → aprobar confirma el turno y queda auditado', async () => {
    const business = await chargingBusiness();
    const { client, bookingId } = await pendingBooking(business, '10:00');

    expect((await sendReceipt(client.agent, bookingId, await png())).status).toBe(204);
    const mine = await client.agent.get(`/api/v1/me/bookings/${bookingId}`).expect(200);
    expect(mine.body.receipt).toEqual({ status: 'PENDING_REVIEW', rejectReason: null });
    const again = await client.agent
      .post(`/api/v1/me/bookings/${bookingId}/receipt/upload-url`)
      .send({ contentType: 'image/png', sizeBytes: 100 })
      .expect(409);
    expect(again.body.error.code).toBe('RECEIPT_ALREADY_SENT');

    const list = await business.owner.agent.get(`${business.base}/receipts`).expect(200);
    expect(list.body.data).toHaveLength(1);
    const receipt = list.body.data[0];
    expect(receipt).toMatchObject({
      status: 'PENDING_REVIEW',
      contentType: 'image/webp',
      booking: { id: bookingId, serviceName: 'Corte', customerName: 'Cliente' },
    });
    const file = await business.owner.agent
      .get(`${business.base}/receipts/${receipt.id as string}/file-url`)
      .expect(200);
    expect(file.body.url).toContain('disposition=inline');

    // El cliente ve su propio comprobante; otro cliente, no.
    const own = await client.agent
      .get(`/api/v1/me/bookings/${bookingId}/receipt/file-url`)
      .expect(200);
    expect(own.body.url).toContain('disposition=inline');
    const stranger = await person();
    await stranger.agent.get(`/api/v1/me/bookings/${bookingId}/receipt/file-url`).expect(404);

    // Otro cliente no puede subir al turno ajeno.
    await stranger.agent
      .post(`/api/v1/me/bookings/${bookingId}/receipt/upload-url`)
      .send({ contentType: 'image/png', sizeBytes: 100 })
      .expect(404);

    await business.owner.agent
      .post(`${business.base}/receipts/${receipt.id as string}/approve`)
      .expect(204);
    const confirmed = await client.agent.get(`/api/v1/me/bookings/${bookingId}`).expect(200);
    expect(confirmed.body).toMatchObject({
      status: 'CONFIRMED',
      receipt: { status: 'APPROVED' },
    });
    await business.owner.agent
      .post(`${business.base}/receipts/${receipt.id as string}/approve`)
      .expect(409);
    await queue.drain();
    expect(
      mails.sent.some((m) => m.to === client.email && m.subject.startsWith('Turno confirmado')),
    ).toBe(true);

    const audit = await business.owner.agent.get(`${business.base}/audit-log`).expect(200);
    expect(audit.body.data[0]).toMatchObject({
      action: 'receipt.approved',
      entityId: receipt.id,
      data: { bookingId },
    });
    // Ver el comprobante también quedó auditado (el cliente viendo el suyo, no).
    const views = audit.body.data.filter((e: { action: string }) => e.action === 'receipt.viewed');
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ entityId: receipt.id });
  });

  it('rechaza archivos que no son imagen ni PDF, y el negocio puede rechazar el comprobante', async () => {
    const business = await chargingBusiness();
    const { client, bookingId, startsAt } = await pendingBooking(business, '11:00');

    const fake = await sendReceipt(client.agent, bookingId, Buffer.from('no soy una imagen'));
    expect(fake.status).toBe(422);
    const tooBig = await client.agent
      .post(`/api/v1/me/bookings/${bookingId}/receipt/upload-url`)
      .send({ contentType: 'image/png', sizeBytes: 6 * 1024 * 1024 });
    expect(tooBig.status).toBe(422);

    const pdf = Buffer.from('%PDF-1.4\n%comprobante\n');
    expect((await sendReceipt(client.agent, bookingId, pdf, 'application/pdf')).status).toBe(204);
    const list = await business.owner.agent.get(`${business.base}/receipts`).expect(200);
    const receipt = list.body.data[0];
    expect(receipt.contentType).toBe('application/pdf');
    const file = await business.owner.agent
      .get(`${business.base}/receipts/${receipt.id as string}/file-url`)
      .expect(200);
    expect(file.body.url).toContain('disposition=attachment');

    await business.owner.agent
      .post(`${business.base}/receipts/${receipt.id as string}/reject`)
      .send({ reason: 'El monto no coincide' })
      .expect(204);
    const mine = await client.agent.get(`/api/v1/me/bookings/${bookingId}`).expect(200);
    expect(mine.body).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'BUSINESS',
      receipt: { status: 'REJECTED', rejectReason: 'El monto no coincide' },
    });
    // El horario quedó libre otra vez.
    const other = await person();
    await reserve(other.agent, business, startsAt).expect(201);
    await queue.drain();
    expect(
      mails.sent.some((m) => m.to === client.email && m.text.includes('El monto no coincide')),
    ).toBe(true);
  });

  it('un turno sin comprobante vence solo; uno con comprobante en revisión espera', async () => {
    const business = await chargingBusiness();
    const late = await pendingBooking(business, '12:00');
    const waiting = await pendingBooking(business, '13:00');
    expect((await sendReceipt(waiting.client.agent, waiting.bookingId, await png())).status).toBe(
      204,
    );

    // Sin el secreto no corre nada.
    await request(app).post('/api/v1/internal/cron').expect(401);
    await cron();
    expect((await late.client.agent.get(`/api/v1/me/bookings/${late.bookingId}`)).body.status).toBe(
      'PENDING_PAYMENT',
    );

    offsetMs = 31 * 60_000;
    try {
      const upload = await late.client.agent
        .post(`/api/v1/me/bookings/${late.bookingId}/receipt/upload-url`)
        .send({ contentType: 'image/png', sizeBytes: 100 })
        .expect(409);
      expect(upload.body.error.code).toBe('PAYMENT_EXPIRED');
      const res = await cron();
      expect(res.body.expiredBookings).toBeGreaterThanOrEqual(1);
    } finally {
      offsetMs = 0;
    }
    const expired = await late.client.agent
      .get(`/api/v1/me/bookings/${late.bookingId}`)
      .expect(200);
    expect(expired.body.status).toBe('EXPIRED');
    const kept = await waiting.client.agent
      .get(`/api/v1/me/bookings/${waiting.bookingId}`)
      .expect(200);
    expect(kept.body.status).toBe('PENDING_PAYMENT');
    expect(
      mails.sent.some((m) => m.to === late.client.email && m.subject.startsWith('Se venció')),
    ).toBe(true);
    // El horario vencido se liberó.
    const other = await person();
    await reserve(other.agent, business, late.startsAt).expect(201);
  });

  it('un negocio no ve los comprobantes de otro', async () => {
    const business = await chargingBusiness();
    const { client, bookingId } = await pendingBooking(business, '14:00');
    expect((await sendReceipt(client.agent, bookingId, await png())).status).toBe(204);
    const list = await business.owner.agent.get(`${business.base}/receipts`).expect(200);
    const receiptId = list.body.data[0].id as string;

    const other = await chargingBusiness();
    const theirs = await other.owner.agent.get(`${other.base}/receipts`).expect(200);
    expect(theirs.body.data).toHaveLength(0);
    await other.owner.agent.get(`${other.base}/receipts/${receiptId}/file-url`).expect(404);
    await other.owner.agent.post(`${other.base}/receipts/${receiptId}/approve`).expect(404);
  });
});
