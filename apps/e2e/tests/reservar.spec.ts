import { expect, test } from '@playwright/test';
import { account, bookableBusiness, login, tomorrow } from './helpers.ts';

test('un cliente reserva en la página pública, el negocio lo ve y el cliente cancela', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const business = await bookableBusiness(request);
  const client = await account(request, 'Cliente E2E');
  const day = tomorrow();

  await page.goto(`/${business.slug}?servicio=${business.serviceId}&fecha=${day}`);
  await expect(page.getByText('Peluquería E2E').first()).toBeVisible();
  await page.getByRole('button', { name: '10:30' }).click();
  await page.getByRole('button', { name: 'Entrar y reservar' }).click();
  await login(page, client.email);

  await page.getByRole('button', { name: 'Reservar a las 10:30' }).click();
  await expect(page.getByText('¡Turno confirmado!')).toBeVisible();

  // El negocio lo ve en la agenda de ese día.
  const ownerPage = await browser.newPage();
  await ownerPage.goto(`${baseURL}/entrar?next=/panel/${business.businessId}/agenda`);
  await login(ownerPage, business.owner.email);
  await ownerPage.getByRole('button', { name: 'Siguiente' }).click();
  await expect(ownerPage.getByText('Cliente E2E')).toBeVisible();
  await ownerPage.close();

  await page.getByRole('button', { name: 'Ver mis turnos' }).click();
  await expect(page).toHaveURL(/\/mis-turnos$/);
  await expect(page.getByText('Peluquería E2E')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Cancelar turno' }).click();
  await expect(page.getByText('Cancelado')).toBeVisible();
});
