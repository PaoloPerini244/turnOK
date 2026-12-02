import { expect, test } from '@playwright/test';
import { account, login } from './helpers.ts';

test('descargar mis datos y borrar la cuenta', async ({ page, request }) => {
  const client = await account(request, 'Para Borrar');
  await page.goto('/entrar');
  await login(page, client.email);
  await expect(page).toHaveURL(/\/cuenta$/);

  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar mis datos' }).click();
  expect((await download).suggestedFilename()).toBe('turnok-mis-datos.json');

  await page.getByRole('button', { name: 'Borrar mi cuenta' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Escribí tu contraseña para confirmar').fill('no es la clave');
  await dialog.getByRole('button', { name: 'Borrar para siempre' }).click();
  await expect(dialog.getByText('La contraseña no es correcta')).toBeVisible();
  await dialog
    .getByLabel('Escribí tu contraseña para confirmar')
    .fill('una clave bien larga para e2e');
  await dialog.getByRole('button', { name: 'Borrar para siempre' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/entrar');
  await login(page, client.email);
  await expect(page.getByText('Mail o contraseña incorrectos')).toBeVisible();
});
