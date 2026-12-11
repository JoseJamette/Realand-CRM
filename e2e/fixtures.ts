import { expect, Page } from '@playwright/test';

export const ADMIN = { username: 'admin', password: 'admin1234' };
export const ADVISOR = { username: 'asesor', password: 'asesor1234' };

export async function login(page: Page, user = ADMIN): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(user.username);
  await page.getByLabel('Contraseña').fill(user.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('heading', { name: 'Panel financiero' })).toBeVisible();
}

/** Accept native confirm() dialogs used before destructive actions. */
export function autoConfirm(page: Page): void {
  page.on('dialog', (d) => d.accept());
}
