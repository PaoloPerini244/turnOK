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
  // Mi cuenta termina de cargar con la tarjeta del segundo factor; si el menú se abre antes, puede
  // cerrarse mientras se acomoda la página: se vuelve a abrir.
  await expect(page.getByRole('button', { name: 'Activar el segundo factor' })).toBeVisible();
  await expect(async () => {
    const salir = page.getByRole('menuitem', { name: 'Salir' });
    if (!(await salir.isVisible())) {
      await page.getByRole('button', { name: /menú de la cuenta/ }).click();
    }
    await salir.click({ timeout: 2_000 });
  }).toPass();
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
