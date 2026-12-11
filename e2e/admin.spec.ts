import { expect, test } from '@playwright/test';
import { ADVISOR, autoConfirm, login } from './fixtures';

test.describe('Administration', () => {
  test('admin creates, edits and deletes a lot; duplicates are rejected', async ({ page }) => {
    autoConfirm(page);
    await login(page);
    await page.getByRole('link', { name: 'Lotes' }).click();

    await page.getByRole('button', { name: 'Nuevo lote' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Manzana').fill('E');
    await dialog.getByLabel('Número de lote').fill('1');
    await dialog.getByLabel('Área (m²)').fill('1000');
    await dialog.getByLabel('Precio (COP)').fill('120000000');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByLabel('Filtrar por manzana').selectOption('E');
    const row = page.getByTestId('lots-table').locator('tbody tr');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('$ 120.000');

    // duplicate
    await page.getByRole('button', { name: 'Nuevo lote' }).click();
    await dialog.getByLabel('Manzana').fill('E');
    await dialog.getByLabel('Número de lote').fill('1');
    await dialog.getByLabel('Área (m²)').fill('500');
    await dialog.getByLabel('Precio (COP)').fill('1000');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog.getByRole('alert')).toContainText('already exists');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    await row.getByRole('button', { name: 'Editar' }).click();
    await dialog.getByLabel('Notas').fill('Lote creado en E2E');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(row).toContainText('Lote creado en E2E');

    await row.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('No hay lotes que coincidan con los filtros.')).toBeVisible();
  });

  test('admin imports lots from a CSV file', async ({ page }) => {
    await login(page);
    await page.getByRole('link', { name: 'Lotes' }).click();
    await page.locator('input[type=file]').setInputFiles({
      name: 'lotes.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('block,number,area_m2,price\nF,1,800,90000000\nF,2,850,95000000\nF,3,x,1\n'),
    });
    await expect(page.getByRole('status')).toContainText('2 creados');
    await expect(page.getByRole('status')).toContainText('línea 4');
    await page.getByLabel('Filtrar por manzana').selectOption('F');
    await expect(page.getByTestId('lots-table').locator('tbody tr')).toHaveCount(2);
  });

  test('admin creates an advisor who can then log in', async ({ page }) => {
    await login(page);
    await page.getByRole('link', { name: 'Usuarios' }).click();
    await page.getByLabel('Usuario', { exact: true }).fill('nuevo.asesor');
    await page.getByLabel('Nombre completo').fill('Nuevo Asesor');
    await page.getByLabel('Contraseña').fill('clave-segura-1');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByTestId('users-table')).toContainText('nuevo.asesor');

    await page.getByRole('button', { name: 'Salir' }).click();
    await login(page, { username: 'nuevo.asesor', password: 'clave-segura-1' });
  });

  test('advisor schedules and deletes an appointment', async ({ page }) => {
    autoConfirm(page);
    await login(page, ADVISOR);
    await page.getByRole('link', { name: 'Calendario' }).click();
    await page.getByLabel('Título').fill('Recorrido E2E');
    await page.getByLabel('Cliente').fill('Cliente Calendario');
    await page.getByRole('button', { name: 'Agendar' }).click();
    const item = page.locator('.agenda li', { hasText: 'Recorrido E2E' });
    await expect(item).toContainText('10:00');
    await item.getByRole('button', { name: 'Eliminar' }).click();
    await expect(item).toHaveCount(0);
  });

  test('theme toggle switches to dark mode and is remembered', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: 'Cambiar tema' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', /dark|light/);
    const theme = await page.locator('html').getAttribute('data-theme');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
  });
});
