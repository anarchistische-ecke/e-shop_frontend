const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');

test.beforeEach(async ({ page }) => {
  await mockStorefrontApi(page);
  await page.goto('/catalog');
});

test('draft search, enter, clear and back history', async ({ page }) => {
  const search = page.locator('#catalog-search');
  const clear = page.getByRole('search', { name: 'Поиск по каталогу' }).getByRole('button', { name: 'Очистить поиск' });
  const blanket = page.locator('.product-card').getByText('Плед Облако');
  const sand = page.locator('.product-card').getByText('Песочный сатиновый комплект');

  await expect(page).not.toHaveURL(/[?&]query=/);
  await search.fill('Плед');
  await expect(page).not.toHaveURL(/[?&]query=/);
  await expect(blanket).toBeVisible();
  await expect(sand).toBeVisible();

  await search.press('Enter');
  await expect(page).toHaveURL(/[?&]query=/);
  await expect(blanket).toBeVisible();
  await expect(sand).toBeHidden();

  await clear.click();
  await expect(page).not.toHaveURL(/[?&]query=/);
  await expect(sand).toBeVisible();
  await expect(blanket).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/[?&]query=/);
  await expect(search).toHaveValue('Плед');
  await expect(blanket).toBeVisible();
  await expect(sand).toBeHidden();
});

test('heart toggle on first card only', async ({ page }) => {
  const hearts = page.locator('.product-card button[aria-pressed]');
  const first = hearts.first();
  const second = hearts.nth(1);

  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(second).toHaveAttribute('aria-pressed', 'false');

  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(second).toHaveAttribute('aria-pressed', 'false');

  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(second).toHaveAttribute('aria-pressed', 'false');
});
