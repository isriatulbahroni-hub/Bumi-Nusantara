import { expect, test } from '@playwright/test';

test('layar muat menampilkan 8 modul berstatus mock, tanpa error konsol', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  const rows = page.locator('#loading li[data-module]');
  await expect(rows).toHaveCount(8);
  await expect(page.locator('#loading[data-ready="true"]')).toBeVisible();
  for (const badge of await page.locator('#loading .badge').all()) {
    await expect(badge).toHaveAttribute('data-status', 'mock');
  }
  expect(errors).toEqual([]);
});

test('pemilih kualitas mengganti pilihan', async ({ page }) => {
  await page.goto('/');
  const high = page.locator('button[data-quality="high"]');
  await high.click();
  await expect(high).toHaveAttribute('aria-pressed', 'true');
});
