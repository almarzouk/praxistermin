import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { DEMO_PASSWORD, login } from './helpers';

const check = async (page: import('@playwright/test').Page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
};

for (const path of ['/', '/login', '/p/lindenhof', '/p/lindenhof/buchen', '/p/lindenhof/warteliste', '/impressum', '/datenschutz', '/barrierefreiheit']) {
  test(`no serious WCAG 2.1 AA violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await check(page);
  });
}

test('no serious WCAG violations in the staff area', async ({ page }) => {
  await login(page, 'demo.verwaltung@praxis-lindenhof.example', DEMO_PASSWORD);
  for (const path of ['/app', '/app/kalender', '/app/wartezimmer', '/app/patienten', '/app/berichte']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await check(page);
  }
});

test('no serious WCAG violations on the other pages of the staff area', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, 'demo.verwaltung@praxis-lindenhof.example', DEMO_PASSWORD);
  for (const path of ['/app/warteliste', '/app/abwesenheiten', '/app/kommunikation', '/app/recall', '/app/termine/neu', '/app/praxis', '/app/verwaltung', '/app/konto']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await check(page);
  }
  await page.goto('/app/patienten');
  await page.locator('tbody a').first().click();
  await expect(page.getByRole('heading', { name: 'Stammdaten' })).toBeVisible();
  await check(page);
});

test('doctors on a phone: no serious WCAG violations and nothing wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'demo.arzt@praxis-lindenhof.example', DEMO_PASSWORD);
  for (const path of ['/app', '/app/mein-tag', '/app/kalender']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await check(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});
