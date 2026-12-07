import { expect, type Page } from '@playwright/test';

export const DEMO_PASSWORD = 'PraxisTermin-Demo-2026';
/** Writable staff accounts use the seed password from the environment (never committed). */
export const STAFF_PASSWORD = process.env.E2E_STAFF_PASSWORD ?? '';

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel(/^Passwort/).fill(password);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
}

export const uniqueName = () => `Test${Date.now().toString(36)}`;
