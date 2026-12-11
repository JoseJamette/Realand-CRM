import { expect, test } from '@playwright/test';
import { ADVISOR, login } from './fixtures';

test('mobile: the menu opens from the top bar and navigates', async ({ page }) => {
  await login(page, ADVISOR);
  const lotsLink = page.getByRole('link', { name: 'Lotes' });
  await expect(lotsLink).not.toBeInViewport();
  await page.getByRole('button', { name: 'Menú' }).click();
  await expect(lotsLink).toBeInViewport();
  await lotsLink.click();
  await expect(page.getByRole('heading', { name: 'Inventario de lotes' })).toBeVisible();
  await expect(lotsLink).not.toBeInViewport();
});
