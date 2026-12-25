import { expect, test } from '@playwright/test';
import { login, STAFF_PASSWORD, uniqueName } from './helpers';

test.skip(!STAFF_PASSWORD, 'E2E_STAFF_PASSWORD not set');

test('reception registers a patient, books, moves and cancels an appointment', async ({ page }) => {
  const last = uniqueName();
  await login(page, 'julia.meyer@praxis-lindenhof.example', STAFF_PASSWORD);
  await expect(page.getByRole('heading', { name: /Guten Tag, Julia/ })).toBeVisible();

  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Patienten' }).click();
  await page.getByRole('link', { name: 'Neue Person' }).click();
  await page.getByLabel('Vorname').fill('Max');
  await page.getByLabel('Nachname').fill(last);
  await page.getByLabel('Geburtsdatum').fill('1975-02-03');
  await page.getByLabel('E-Mail-Adresse').fill(`${last.toLowerCase()}@mail.example`);
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByRole('heading', { name: `${last}, Max` })).toBeVisible();

  await page.getByLabel('Recall per E-Mail').check();
  await expect(page.getByText('Einwilligung gespeichert.')).toBeVisible();

  await page.getByRole('link', { name: 'Termin buchen' }).click();
  await page.getByRole('combobox', { name: 'Patient/in' }).fill(last);
  await page.getByRole('option', { name: new RegExp(last) }).click();
  await page.getByLabel('Terminart').selectOption({ label: 'Kontrolltermin (15 min)' });
  await page.locator('button[aria-pressed]').first().click();
  await page.getByRole('button', { name: 'Termin anlegen' }).click();
  await expect(page.getByRole('heading', { name: /Kontrolltermin/ })).toBeVisible();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();

  await page.getByRole('button', { name: 'Verschieben' }).click();
  await page.getByRole('dialog').locator('button[aria-pressed="false"]').nth(2).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verschieben' }).click();
  await expect(page.getByText('Termin verschoben.')).toBeVisible();

  await page.getByRole('button', { name: 'Absagen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Absagen' }).click();
  await expect(page.getByText('Abgesagt').first()).toBeVisible();
});

test('admin sees reports and the audit log records the patient view', async ({ page }) => {
  await login(page, 'verwaltung@praxis-lindenhof.example', STAFF_PASSWORD);
  await page.goto('/app/berichte');
  await expect(page.getByText('No-Show-Quote', { exact: true })).toBeVisible();
  await page.goto('/app/patienten');
  await page.locator('tbody a').first().click();
  await expect(page.getByRole('heading', { name: 'Stammdaten' })).toBeVisible();
  await page.goto('/app/verwaltung');
  await page.getByRole('tab', { name: 'Protokoll' }).click();
  await expect(page.getByRole('cell', { name: 'patient.viewed' }).first()).toBeVisible();
});

test('reports can be recalculated and show the real share of missed appointments', async ({ page }) => {
  await login(page, 'verwaltung@praxis-lindenhof.example', STAFF_PASSWORD);
  const answer = page.waitForResponse((r) => r.url().includes('/reports/no-shows'));
  await page.goto('/app/berichte');
  const { byWeekday } = (await (await answer).json()) as { byWeekday: { finished: number; noShows: number }[] };
  // "finished" already contains the missed appointments.
  const day = byWeekday.find((d) => d.finished > 0)!;
  const share = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 }).format(day.noShows / day.finished);
  const row = page.getByRole('listitem').filter({ hasText: `${day.noShows} von ${day.finished}` }).first();
  await expect(row).toContainText(share);

  await page.getByRole('button', { name: 'Neu berechnen' }).click();
  await expect(page.getByText('Kennzahlen aktualisiert.')).toBeVisible();
});

test('the practice day on the start page can be moved through and opened', async ({ page }) => {
  await login(page, 'julia.meyer@praxis-lindenhof.example', STAFF_PASSWORD);
  const hand = page.getByRole('slider', { name: 'Uhrzeit' });
  await hand.focus();
  await page.keyboard.press('End');
  await expect(hand).toHaveText('19:00');
  await page.keyboard.press('Home');
  await expect(hand).toHaveText('07:00');

  await page.getByRole('button', { name: 'Terminart', exact: true }).click();
  await expect(page).toHaveURL(/farbe=type/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Terminart', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
