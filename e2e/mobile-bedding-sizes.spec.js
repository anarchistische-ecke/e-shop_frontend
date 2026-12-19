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

test('Taplink collections lead to size help and delivery details on mobile', async ({ page }) => {
  await mockStorefrontApi(page);
  for (const name of ['Евро', 'Египетский хлопок']) {
    await page.goto('/?utm_source=taplink&utm_campaign=bedding');
    await page.getByTestId('home-hero').getByRole('link', { name, exact: true }).click();

    const sizeLink = page
      .locator('[data-testid=category-header]')
      .getByRole('link', { name: 'Как выбрать размер' });
    const deliveryLink = page
      .locator('[data-testid=category-header]')
      .getByRole('link', { name: 'Бесплатная доставка по России' });

    await expect(sizeLink).toBeVisible();
    await expect(sizeLink).toHaveAttribute('href', /\/info\/razmery-postelnogo-belya/);
    await expect(deliveryLink).toBeVisible();
    await expect(deliveryLink).toHaveAttribute('href', /\/info\/delivery/);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
    await sizeLink.click();
    await expect(page.locator('article output')).toContainText('220 × 260 см');
  }
});
