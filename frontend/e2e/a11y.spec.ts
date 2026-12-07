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
