const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');

test('bedding sizes calculator on mobile', async ({ page }) => {
  await mockStorefrontApi(page);

  await page.goto('/info/razmery-postelnogo-belya');

  const output = page.locator('article output');
  const widthInput = page.getByRole('textbox', { name: 'Ширина матраса' });

  await expect(output).toContainText('220 × 260 см');

  await widthInput.fill('');
  await expect(output).toContainText('Введите целые');

  await widthInput.fill('180');
  await expect(output).toContainText('240 × 260 см');

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(hasHorizontalOverflow).toBe(false);

  await page.getByRole('link', { name: /^Семейный/ }).click();
  await expect(page).toHaveURL(/\/category\/kpb\?bedSize=family$/);
});
