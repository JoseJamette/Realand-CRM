import { expect, test } from '@playwright/test';
import { ADVISOR, autoConfirm, login } from './fixtures';

/** The core business journey: lot -> offer with payment plan -> accepted -> payments -> PDF. */
test.describe.serial('Sales flow', () => {
  test('filters the inventory by block, status and text', async ({ page }) => {
    await login(page);
    await page.getByRole('link', { name: 'Lotes' }).click();
    const rows = page.getByTestId('lots-table').locator('tbody tr');
    // other specs may add lots (CSV import), so assert on the seeded blocks only
    await expect(rows.first()).toBeVisible();
    await page.getByLabel('Filtrar por manzana').selectOption('B');
    await expect(rows).toHaveCount(12);
    await page.getByLabel('Filtrar por estado').selectOption('offered');
    await expect(rows).toHaveCount(2);
    await page.getByLabel('Filtrar por manzana').selectOption('');
    await page.getByLabel('Filtrar por estado').selectOption('');
    await page.getByLabel('Buscar lotes').fill('Esquinero');
    await expect(rows).toHaveCount(8);
  });

  test('advisor creates an offer with a live payment plan, accepts it and records payments', async ({ page }) => {
    await login(page, ADVISOR);
    await page.getByRole('link', { name: 'Lotes' }).click();
    await page.getByLabel('Filtrar por manzana').selectOption('C');
    await page.getByLabel('Filtrar por estado').selectOption('available');
    const lotRow = page.getByTestId('lots-table').locator('tbody tr').first();
    const lotName = (await lotRow.locator('td b').innerText()).trim();
    await lotRow.getByRole('link', { name: 'Ofertar' }).click();

    await expect(page.getByRole('heading', { name: 'Nueva oferta' })).toBeVisible();
    await page.getByLabel('Nombre del cliente').fill('Cliente E2E');
    await page.getByLabel('Documento de identidad').fill('1122334455');
    await page.getByLabel('Correo').fill('e2e@example.com');
    await page.getByLabel('Descuento', { exact: true }).selectOption('fixed');
    await page.getByLabel('Descuento (COP)').fill('1000000');
    await page.getByLabel('N.º de cuotas ordinarias').fill('12');

    // the preview is recalculated by the API: separation + 3 initial + 12 ordinary
    await expect(page.getByTestId('plan-table').locator('tbody tr')).toHaveCount(16);
    await expect(page.getByTestId('plan-summary')).toContainText('$ 1.000.000');

    // invalid terms show the API error and disable the submit button
    await page.getByLabel('Separación (COP)').fill('999999999999');
    await expect(page.getByRole('alert')).toContainText('cannot exceed');
    await expect(page.getByRole('button', { name: 'Crear oferta' })).toBeDisabled();
    await page.getByLabel('Separación (COP)').fill('5000000');
    await expect(page.getByRole('button', { name: 'Crear oferta' })).toBeEnabled();

    await page.getByRole('button', { name: 'Crear oferta' }).click();
    await expect(page.getByRole('heading', { name: /Oferta OF-/ })).toContainText('Pendiente');

    // payments are locked until the offer is accepted
    await expect(page.getByLabel('Cuota 1 pagada')).toBeDisabled();
    await page.getByRole('button', { name: 'Aceptar oferta' }).click();
    await expect(page.getByRole('heading', { name: /Oferta OF-/ })).toContainText('Aceptada');

    await page.getByLabel('Cuota 1 pagada').check();
    await page.getByLabel('Cuota 2 pagada').check();
    await expect(page.getByText('2 de 16 cuotas')).toBeVisible();

    // the PDF quote is generated in the browser
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar PDF' }).click();
    expect((await download).suggestedFilename()).toMatch(/^oferta-OF-\d{4}-\d{6}\.pdf$/);

    // the lot is now separated in the inventory
    await page.getByRole('link', { name: 'Lotes' }).click();
    await page.getByLabel('Buscar lotes').fill('');
    await page.getByLabel('Filtrar por estado').selectOption('separated');
    await expect(page.getByTestId('lots-table')).toContainText(lotName);
  });

  test('the dashboard reflects the new separation and the offer appears in the list', async ({ page }) => {
    await login(page);
    await expect(page.getByText(/Separado\s*3/)).toBeVisible();
    await page.getByRole('link', { name: 'Ofertas' }).click();
    await page.getByLabel('Buscar ofertas').fill('Cliente E2E');
    await expect(page.getByTestId('offers-table').locator('tbody tr')).toHaveCount(1);
    await expect(page.getByTestId('offers-table')).toContainText('Aceptada');
  });

  test('abandoning the offer releases the lot', async ({ page }) => {
    autoConfirm(page);
    await login(page);
    await page.getByRole('link', { name: 'Ofertas' }).click();
    await page.getByLabel('Buscar ofertas').fill('Cliente E2E');
    await page.getByTestId('offers-table').getByRole('link').first().click();
    await page.getByRole('button', { name: 'Marcar abandonada' }).click();
    await expect(page.getByRole('heading', { name: /Oferta OF-/ })).toContainText('Abandonada');
    await expect(page.getByText('0 de 16 cuotas')).toBeVisible();
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page).toHaveURL(/\/offers$/);
  });
});
