import { expect, test } from '@playwright/test';
import { DEMO_PASSWORD, login, STAFF_PASSWORD } from './helpers';

test('the staff area requires a login', async ({ page }) => {
  await page.goto('/app/patienten');
  await expect(page).toHaveURL(/\/login\?next=/);
  const res = await page.request.get('/api/v1/patients');
  expect(res.status()).toBe(401);
});

test('demo accounts are read-only, enforced by the API', async ({ page }) => {
  await login(page, 'demo.empfang@praxis-lindenhof.example', DEMO_PASSWORD);
  await page.goto('/app/patienten/neu');
  await page.getByLabel('Vorname').fill('Nur');
  await page.getByLabel('Nachname').fill('Lesen');
  await page.getByLabel('Geburtsdatum').fill('1990-01-01');
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByText(/Demo-Konto mit Lesezugriff|Demo-Zugänge können nur lesen/)).toBeVisible();

  const res = await page.request.post('/api/v1/patients', {
    data: { firstName: 'Direkt', lastName: 'Aufruf', birthDate: '1990-01-01', insuranceType: 'gkv' },
    headers: { Origin: 'http://localhost:3320' },
  });
  expect(res.status()).toBe(403);
  expect((await res.json()).code).toBe('demo_read_only');
});

test('a doctor cannot open admin pages or admin API routes', async ({ page }) => {
  await login(page, 'demo.arzt@praxis-lindenhof.example', DEMO_PASSWORD);
  await expect(page.getByRole('link', { name: 'Berichte' })).toHaveCount(0);
  await page.goto('/app/berichte');
  await expect(page.getByText('Kein Zugriff')).toBeVisible();
  expect((await page.request.get('/api/v1/reports/overview?from=2026-01-01&to=2026-01-31')).status()).toBe(403);
  expect((await page.request.get('/api/v1/audit-events')).status()).toBe(403);
});

test('data of another practice is not reachable', async ({ page }) => {
  // Find a patient id of the orthopaedic practice, then try it as the family practice.
  await login(page, 'demo.verwaltung@ortho-nordstadt.example', DEMO_PASSWORD);
  const list = await (await page.request.get('/api/v1/patients?pageSize=1')).json();
  const foreignId = list.items[0].id as string;
  await page.request.post('/api/v1/auth/logout', { headers: { Origin: 'http://localhost:3320' } });

  await login(page, 'demo.verwaltung@praxis-lindenhof.example', DEMO_PASSWORD);
  expect((await page.request.get(`/api/v1/patients/${foreignId}`)).status()).toBe(404);
  await page.goto(`/app/patienten/${foreignId}`);
  await expect(page.getByText(/Nicht gefunden/)).toBeVisible();
});

test('a foreign origin cannot use a session (CSRF)', async ({ page }) => {
  test.skip(!STAFF_PASSWORD, 'E2E_STAFF_PASSWORD not set');
  await login(page, 'julia.meyer@praxis-lindenhof.example', STAFF_PASSWORD);
  const res = await page.request.post('/api/v1/patients', {
    data: { firstName: 'Fremd', lastName: 'Seite', birthDate: '1990-01-01', insuranceType: 'gkv' },
    headers: { Origin: 'https://evil.example' },
  });
  expect(res.status()).toBe(403);
});
