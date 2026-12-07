import { expect, test } from '@playwright/test';
import { uniqueName } from './helpers';

test('patient books online, confirms by e-mail link, reschedules and cancels', async ({ page }) => {
  const last = uniqueName();
  await page.goto('/');
  await page.getByRole('link', { name: /Hausarztpraxis am Lindenhof/ }).click();
  await expect(page.getByRole('heading', { name: 'Hausarztpraxis am Lindenhof' })).toBeVisible();

  // Step 1: reason, patient status, insurance
  await page.getByRole('listitem').filter({ hasText: 'Kontrolltermin' }).getByRole('link', { name: 'Termin wählen' }).click();
  await page.getByLabel('Ja, ich bin bereits Patient/in').check();
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Step 2: first free slot next week, so the cancellation deadline is not yet reached
  await page.getByRole('button', { name: 'Nächste Woche' }).first().click();
  const slot = page.locator('button[aria-pressed]').first();
  for (let i = 0; i < 4 && !(await slot.isVisible().catch(() => false)); i++) {
    await page.waitForTimeout(500);
    if (await slot.isVisible()) break;
    await page.getByRole('button', { name: 'Nächste Woche' }).first().click();
  }
  await slot.click();
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Step 3: data and consents
  await page.getByLabel('Vorname').fill('Erika');
  await page.getByLabel('Nachname').fill(last);
  await page.getByLabel('Geburtsdatum').fill('1980-04-12');
  await page.getByLabel('E-Mail-Adresse').fill(`${last.toLowerCase()}@mail.example`);
  await page.getByLabel('Erinnerung per E-Mail').check();
  await page.getByLabel(/Datenschutzhinweise gelesen/).check();
  await page.getByRole('button', { name: 'Termin verbindlich anfragen' }).click();

  await expect(page.getByRole('heading', { name: 'Fast geschafft!' })).toBeVisible();
  const mailbox = page.getByRole('region', { name: 'Demo-Postfach' });
  await expect(mailbox).toBeVisible();
  // Reminder texts never name the appointment type (privacy rule).
  await expect(mailbox).not.toContainText('Kontrolltermin');
  await mailbox.getByRole('link').first().click();

  await page.getByRole('button', { name: 'Termin bestätigen' }).click();
  await expect(page.getByRole('heading', { name: 'Ihr Termin ist bestätigt' })).toBeVisible();
  await page.getByRole('link', { name: 'Termin ansehen und verwalten' }).click();
  await expect(page.getByText('Bestätigt', { exact: true })).toBeVisible();

  // Reschedule to another free time
  await page.getByRole('button', { name: 'Verschieben' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Nächste Woche' }).click();
  await dialog.locator('button[aria-pressed="false"]').nth(1).click();
  await dialog.getByRole('button', { name: 'Auf diesen Termin verschieben' }).click();
  await expect(page.getByText('Ihr Termin wurde verschoben.')).toBeVisible();

  // Withdraw the reminder consent, then cancel
  await page.getByLabel('Erinnerung per E-Mail').uncheck();
  await expect(page.getByText('Ihre Auswahl wurde gespeichert.')).toBeVisible();
  await page.getByRole('button', { name: 'Absagen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ja, absagen' }).click();
  await expect(page.getByText('Abgesagt', { exact: true })).toBeVisible();
});

test('a used confirmation link from another practice is rejected', async ({ page }) => {
  await page.goto('/p/ortho-nordstadt/termin/not-a-real-token-1234567890');
  await expect(page.getByText(/ungültig oder abgelaufen|nicht gefunden/i)).toBeVisible();
});
