import { expect, test } from '@playwright/test';
import { confirmEmail, login, newEmail, password } from './helpers.ts';

test('crear cuenta, salir y volver a entrar', async ({ page }) => {
  const email = newEmail();
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Persona E2E');
  await page.getByLabel('Mail').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();

  // Sin sesión hasta abrir el enlace del mail; sin confirmar, no entra.
  await expect(page.getByText('Revisá tu mail')).toBeVisible();
  await page.goto('/entrar');
  await login(page, email);
  await expect(page.getByText('Mail o contraseña incorrectos')).toBeVisible();

  await confirmEmail(email);
  await login(page, email);
  await expect(page).toHaveURL(/\/cuenta$/);

  await page.getByRole('button', { name: /menú de la cuenta/ }).click();
  await page.getByRole('menuitem', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/entrar');
  await page.getByLabel('Mail').fill(email);
  await page.getByLabel('Contraseña').fill('una clave que no es');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Mail o contraseña incorrectos')).toBeVisible();

  await login(page, email);
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByText(email).first()).toBeVisible();
});
