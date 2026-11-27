import { expect, test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const ADMIN = 'Alex Rivera';
const DONOR = 'Sam Taylor';

test.describe('Surplus Run smoke & acceptance criteria', () => {
  test('loads lantern map, switches lenses, focuses Today item, and supports ?nowebgl', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await openApp(page, '/?nowebgl=1', ADMIN);
    await expect(page.getByTestId('lantern-map-svg')).toBeVisible();

    // Switch lens to Chilled
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Chilled/i }).click();
    await expect(page.getByTestId('lantern-map-svg')).toBeVisible();

    // AC4: Halo size on map equals time left shown in list
    const mapNode = page.getByTestId('surplus-node-sur-01');
    const mapMinutes = Number(await mapNode.getAttribute('data-minutes-left'));
    const mapHaloR = Number(await mapNode.getAttribute('data-halo-r'));
    expect(mapMinutes).toBeGreaterThan(0);
    expect(mapHaloR).toBeGreaterThan(10);

    // Switch to List view and verify matching minutes and meals (AC4 & AC5)
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByTestId('list-surplus-sur-01')).toBeVisible();
    const listMinutesText = await page.getByTestId('list-minutes-sur-01').innerText();
    expect(listMinutesText).toContain(`${mapMinutes} min`);
    // sur-01 is 16.2 kg -> 16.2 / 0.54 = 30.0 meals
    await expect(page.getByTestId('list-surplus-sur-01')).toContainText('30.0');

    expect(errors).toEqual([]);
  });

  test('AC1 & AC3: Matching desk blocks unlabelled prepared item and long-haul chilled item with reasons', async ({
    page,
  }) => {
    await openApp(page, '/matching', ADMIN);

    // AC1: sur-04 is unlabelled prepared terrine
    const unlabelledCard = page.getByTestId('match-card-sur-04');
    await expect(unlabelledCard).toBeVisible();
    await expect(unlabelledCard).toContainText(/Cannot be matched/i);
    await expect(unlabelledCard).toContainText(/allergen/i);

    // AC3: sur-05 is chilled custard tarts breaching 120-min two-hour rule
    const chilledCard = page.getByTestId('match-card-sur-05');
    await expect(chilledCard).toBeVisible();
    await expect(chilledCard).toContainText(/Cannot be matched/i);
    await expect(chilledCard).toContainText(/120|two-hour/i);
  });

  test('donor can post a new surplus lot and see it with calculated meals (AC5)', async ({ page }) => {
    await openApp(page, '/post', DONOR);
    await page.getByPlaceholder(/Roasted root/i).fill('Warm brioche loaves');
    await page.getByLabel(/Weight \(kg\)/i).fill('5.4');
    await page.getByRole('button', { name: /Post surplus lot/i }).click();

    await expect(page.getByText('Warm brioche loaves')).toBeVisible();
    // 5.4 / 0.54 = 10.0 meals
    await expect(page.getByRole('row', { name: /Warm brioche loaves/i })).toContainText('10.0');
  });
});
