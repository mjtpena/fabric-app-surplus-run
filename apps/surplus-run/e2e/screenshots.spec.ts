import { test, type Page } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const ADMIN = 'Alex Rivera';

async function prep(page: Page, path: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, path, ADMIN);
  await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
  await page.waitForTimeout(600);
}

test.describe('Surplus Run screenshots', () => {
  test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture screenshots.');

  test('desktop-light-stage', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'light' });
    await prep(page, '/');
    await page.screenshot({ path: 'docs/redesign/desktop-light-stage.png' });
  });

  test('desktop-dark-stage', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'dark' });
    await prep(page, '/');
    await page.screenshot({ path: 'docs/redesign/desktop-dark-stage.png' });
  });

  test('desktop-lens', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'dark' });
    await prep(page, '/');
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Chilled/i }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'docs/redesign/desktop-lens.png' });
  });

  test('desktop-tool', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    await page.emulateMedia({ colorScheme: 'light' });
    await prep(page, '/matching');
    await page.screenshot({ path: 'docs/redesign/desktop-tool.png' });
  });

  test('phone-light-stage', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone');
    await page.emulateMedia({ colorScheme: 'light' });
    await prep(page, '/');
    await page.screenshot({ path: 'docs/redesign/phone-light-stage.png' });
  });

  test('phone-dark-stage', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone');
    await page.emulateMedia({ colorScheme: 'dark' });
    await prep(page, '/');
    await page.screenshot({ path: 'docs/redesign/phone-dark-stage.png' });
  });
});
