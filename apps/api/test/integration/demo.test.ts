import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/db/database.ts';
import { migrateToLatest } from '../../src/db/migrator.ts';
import { createMemoryStorage } from '../../src/modules/files/storage.ts';
import { createMemoryMailSender } from '../../src/modules/notifications/mail.ts';
import { createJobQueue, type JobQueue } from '../../src/modules/notifications/queue.ts';
import { demoPassword, demoSlug, demoUsers } from '@turnok/shared';
import { seedDemo } from '../../src/scripts/seed-demo.ts';
import { buildTestApp, logger } from './harness.ts';

// Corre en GitHub Actions contra el Postgres temporal del job (nunca contra Neon).
const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL_DIRECT para los tests de integración');

const db = createDatabase(url, { max: 4 });
let queue: JobQueue;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  const { error } = await migrateToLatest(db);
  if (error) throw error;
  queue = await createJobQueue(url, logger);
  app = buildTestApp({
    db,
    queue,
    mails: createMemoryMailSender(),
    storage: createMemoryStorage(),
  }).app;
});

afterAll(async () => {
  await queue.stop();
  await db.destroy();
});

describe('seed de la demo', () => {
  it('se puede correr dos veces seguidas y deja la demo usable', async () => {
    await seedDemo(db);
    await seedDemo(db);

    const page = await request(app).get(`/api/v1/public/businesses/${demoSlug}`).expect(200);
    expect(page.body.business.name).toBe('Peluquería Demo');

    const bookings = await db
      .selectFrom('bookings')
      .innerJoin('businesses', 'businesses.id', 'bookings.business_id')
      .select('bookings.status')
      .where('businesses.slug', '=', demoSlug)
      .execute();
    expect(bookings.map((row) => row.status).sort()).toEqual([
      'completed',
      'confirmed',
      'confirmed',
      'pending_payment',
    ]);

    for (const user of demoUsers) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: demoPassword })
        .expect(200);
    }
  });
});
