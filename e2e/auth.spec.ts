import { expect, test } from '@playwright/test';
import { ADVISOR, login } from './fixtures';

test.describe('Authentication and roles', () => {
  test('anonymous users are sent to the login page', async ({ page }) => {
    await page.goto('/offers');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  });

  test('wrong password shows an error in Spanish', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Usuario').fill('admin');
    await page.getByLabel('Contraseña').fill('incorrecta');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(page.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos');
  });

  test('admin sees every module and the session survives a reload', async ({ page }) => {
    await login(page);
    for (const item of ['Panel', 'Lotes', 'Ofertas', 'Calendario', 'Usuarios']) {
      await expect(page.getByRole('link', { name: item, exact: true })).toBeVisible();
    }
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Panel financiero' })).toBeVisible();
  });

  test('advisor cannot see or open user management, nor edit lots', async ({ page }) => {
    await login(page, ADVISOR);
    await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
    await page.goto('/users');
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole('link', { name: 'Lotes' }).click();
    await expect(page.getByTestId('lots-table')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuevo lote' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  });

  test('logout clears the session', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });
});
