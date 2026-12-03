import { expect, test } from '@playwright/test';
import pg from 'pg';
import { account, confirmEmail, enableMfa, login, password } from './helpers.ts';

/** Panel de la plataforma (Hito 17): el mail de PLATFORM_ADMINS lo ve; el resto, 404. */
const adminEmail = 'plataforma-e2e@example.com';

test('el administrador de la plataforma ve el resumen; otra cuenta, no', async ({
  page,
  request,
}) => {
  // El mail es fijo (va en PLATFORM_ADMINS): se borra lo que haya dejado un reintento.
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('delete from users where email = $1', [adminEmail]);
  } finally {
    await client.end();
  }
  const res = await request.post('/api/v1/auth/register', {
    data: { name: 'Admin Plataforma', email: adminEmail, password },
  });
  expect(res.ok()).toBe(true);
  await confirmEmail(adminEmail);
  expect(
    (await request.post('/api/v1/auth/login', { data: { email: adminEmail, password } })).ok(),
  ).toBe(true);
  await enableMfa(request, adminEmail);

  await page.goto('/entrar?next=/plataforma');
  await login(page, adminEmail);
  await expect(page).toHaveURL(/\/plataforma$/);
  await expect(page.getByRole('heading', { name: 'Plataforma' })).toBeVisible();
  await expect(page.getByText('Con segundo factor')).toBeVisible();
  await expect(page.getByText('Turnos por día (30 días)')).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
  // Solo mirar: ningún botón en el contenido del panel.
  await expect(page.locator('main').getByRole('button')).toHaveCount(0);

  // Otra cuenta: la página no existe y la API responde 404.
  await page.context().clearCookies();
  await account(page.request);
  expect((await page.request.get('/api/v1/platform/summary')).status()).toBe(404);
  await page.goto('/plataforma');
  await expect(page.getByText(/no existe|no encontr/i).first()).toBeVisible();
});
