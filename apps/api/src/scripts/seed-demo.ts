import { sql, type Kysely, type Transaction } from 'kysely';
import {
  demoCustomer,
  demoPassword,
  demoSlug,
  demoUsers,
  legacyDemoCustomerEmail,
} from '@waver/shared';
import { z } from 'zod';
import { createDatabase } from '../db/database.ts';
import type { Database } from '../db/schema.ts';
import { hashPassword } from '../modules/accounts/passwords.ts';

/**
 * Datos de la demo pública (🚀 Deploy › Demo pública). Se puede correr las veces que haga falta:
 * borra el negocio de la demo con todo lo suyo y lo vuelve a crear, y deja a los tres usuarios de
 * prueba con su nombre y contraseña originales. El reinicio nocturno lo corre desde Actions.
 * Los mails a `@demo.waver` no salen (van al log).
 */
const [adminUser, staffUser] = demoUsers;

/** El negocio está en Buenos Aires (UTC−3 todo el año). */
const utcOffsetHours = -3;

/** Fecha y hora del negocio pasadas a instante: `daysFromToday` días hábiles desde hoy. */
function localTime(daysFromToday: number, hour: number, minute = 0): Date {
  const today = new Date(Date.now() + utcOffsetHours * 3_600_000);
  const date = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + daysFromToday),
  );
  // Domingo cerrado: el turno pasa al lunes.
  if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() + (daysFromToday < 0 ? -1 : 1));
  date.setUTCHours(hour - utcOffsetHours, minute);
  return date;
}

async function upsertUser(trx: Transaction<Database>, user: (typeof demoUsers)[number]) {
  const { email, name, legacyEmail } = user;
  const passwordHash = await hashPassword(demoPassword);
  // La contraseña de la demo es pública: el segundo factor no es obligatorio (D53).
  const values = {
    name,
    password_hash: passwordHash,
    email_verified_at: new Date(),
    mfa_exempt: true,
  };
  // Las cuentas de cuando la app se llamaba turnOK pasan al mail nuevo.
  const existing = await trx
    .selectFrom('users')
    .select('id')
    .where('email', 'in', [email, legacyEmail])
    .orderBy(sql`email = ${email}`, 'desc')
    .executeTakeFirst();
  if (existing) {
    await trx
      .updateTable('users')
      .set({ ...values, email })
      .where('id', '=', existing.id)
      .execute();
    await trx.deleteFrom('sessions').where('user_id', '=', existing.id).execute();
    return { id: existing.id, email, name };
  }
  const { id } = await trx
    .insertInto('users')
    .values({ email, ...values })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { id, email, name };
}

/** Borra el negocio de la demo con todo lo que cuelga de él (las tablas no borran en cascada). */
async function deleteDemoBusiness(trx: Transaction<Database>) {
  const business = await trx
    .selectFrom('businesses')
    .select('id')
    .where('slug', '=', demoSlug)
    .executeTakeFirst();
  if (!business) return;
  const byBusiness = [
    'audit_log',
    'product_events',
    'notifications_sent',
    'payment_receipts',
    'bookings',
    'business_customers',
    'custom_fields',
    'time_off',
    'availability_rules',
    'resource_services',
    'invitations',
    'business_members',
    'services',
    'resources',
    'business_settings',
    'business_slug_history',
  ] as const;
  for (const table of byBusiness) {
    await trx.deleteFrom(table).where('business_id', '=', business.id).execute();
  }
  await trx
    .updateTable('businesses')
    .set({ photo_file_id: null })
    .where('id', '=', business.id)
    .execute();
  await trx.deleteFrom('files').where('business_id', '=', business.id).execute();
  await trx.deleteFrom('businesses').where('id', '=', business.id).execute();
}

export async function seedDemo(db: Kysely<Database>): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await deleteDemoBusiness(trx);
    const admin = await upsertUser(trx, adminUser);
    const staff = await upsertUser(trx, staffUser);
    // El cliente de la demo ya no tiene cuenta (reserva sin entrar): se borra la de antes.
    await trx.deleteFrom('users').where('email', '=', legacyDemoCustomerEmail).execute();

    const { id: businessId } = await trx
      .insertInto('businesses')
      .values({
        slug: demoSlug,
        name: 'Peluquería Demo',
        description:
          'Negocio de prueba de Waver. Sacá un turno: los datos se reinician cada noche.',
        address: 'Av. Corrientes 1234, CABA',
        phone: '+54 11 5555-0000',
        booking_info_text:
          'Llegá 5 minutos antes. Si no podés venir, cancelá desde el enlace del mail.',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('business_settings')
      .values({
        business_id: businessId,
        payment_mode: 'deposit',
        deposit_kind: 'percent',
        deposit_value: 30,
        deposit_policy_text: 'La seña se descuenta del total y no se devuelve si no venís.',
        payment_window_minutes: 1440,
        transfer_alias: 'waver.demo',
        transfer_holder: 'Peluquería Demo',
      })
      .execute();

    const services = await trx
      .insertInto('services')
      .values([
        {
          business_id: businessId,
          name: 'Corte',
          duration_minutes: 30,
          price_cents: 1_500_000,
          position: 0,
        },
        {
          business_id: businessId,
          name: 'Color',
          duration_minutes: 90,
          price_cents: 4_500_000,
          position: 1,
        },
        {
          business_id: businessId,
          name: 'Barba',
          duration_minutes: 20,
          price_cents: 800_000,
          position: 2,
        },
      ])
      .returning(['id', 'name', 'duration_minutes', 'price_cents'])
      .execute();
    const [cut, color] = services as [(typeof services)[number], (typeof services)[number]];
    const resources = await trx
      .insertInto('resources')
      .values([
        { business_id: businessId, name: 'Ana', position: 0 },
        { business_id: businessId, name: 'Bruno', position: 1 },
      ])
      .returning('id')
      .execute();
    const [ana, bruno] = resources.map((row) => row.id) as [string, string];

    await trx
      .insertInto('resource_services')
      .values(
        [ana, bruno].flatMap((resourceId) =>
          services.map((service) => ({
            business_id: businessId,
            resource_id: resourceId,
            service_id: service.id,
          })),
        ),
      )
      .execute();
    // Lunes a sábado (0 es domingo), de 9 a 18.
    await trx
      .insertInto('availability_rules')
      .values(
        [ana, bruno].flatMap((resourceId) =>
          [1, 2, 3, 4, 5, 6].map((weekday) => ({
            business_id: businessId,
            resource_id: resourceId,
            weekday,
            start_time: '09:00',
            end_time: '18:00',
          })),
        ),
      )
      .execute();
    await trx
      .insertInto('business_members')
      .values([
        { business_id: businessId, user_id: admin.id, role: 'admin', resource_id: null },
        { business_id: businessId, user_id: staff.id, role: 'staff', resource_id: ana },
      ])
      .execute();

    const customers = await trx
      .insertInto('business_customers')
      .values([
        { business_id: businessId, ...demoCustomer },
        { business_id: businessId, name: 'María López', phone: '+54 11 5555-0101' },
      ])
      .returning('id')
      .execute();
    const [carlos, maria] = customers.map((row) => row.id) as [string, string];

    const booking = (
      service: typeof cut,
      resourceId: string,
      startsAt: Date,
      extra: Partial<{
        status: Database['bookings']['status'];
        customerId: string;
        source: Database['bookings']['source'];
        amountDue: number;
        paymentDueAt: Date | null;
      }> = {},
    ) => {
      const endsAt = new Date(startsAt.getTime() + service.duration_minutes * 60_000);
      return {
        business_id: businessId,
        business_customer_id: extra.customerId ?? carlos,
        service_id: service.id,
        resource_id: resourceId,
        starts_at: startsAt,
        ends_at: endsAt,
        blocked_range: sql<string>`tstzrange(${startsAt}, ${endsAt}, '[)')`,
        status: extra.status ?? 'confirmed',
        source: extra.source ?? 'online',
        service_name: service.name,
        duration_minutes: service.duration_minutes,
        price_cents: Number(service.price_cents),
        amount_due_cents: extra.amountDue ?? 0,
        payment_due_at: extra.paymentDueAt ?? null,
      };
    };
    await trx
      .insertInto('bookings')
      .values([
        booking(cut, ana, localTime(-7, 11), { status: 'completed' }),
        booking(cut, ana, localTime(1, 10)),
        booking(color, bruno, localTime(2, 15), {
          status: 'pending_payment',
          amountDue: Math.round(Number(color.price_cents) * 0.3),
          paymentDueAt: new Date(Date.now() + 1440 * 60_000),
        }),
        booking(cut, bruno, localTime(1, 11), {
          customerId: maria,
          source: 'staff',
        }),
      ])
      .execute();
  });
}

if (import.meta.main) {
  const url = z.url({ protocol: /^postgres(ql)?$/ }).safeParse(process.env.MIGRATION_DATABASE_URL);
  if (!url.success) {
    console.error('Falta MIGRATION_DATABASE_URL (cadena directa del dueño de la base) en el .env');
    process.exit(1);
  }
  const db = createDatabase(url.data, { max: 1 });
  try {
    await seedDemo(db);
    console.log(`Demo lista: /${demoSlug} (usuarios @demo.waver, contraseña ${demoPassword}).`);
  } finally {
    await db.destroy();
  }
}
