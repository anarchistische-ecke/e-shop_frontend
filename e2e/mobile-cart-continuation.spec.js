const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');
const { products } = require('./fixtures/storefront');

async function addOne(page, stock) {
  const result = await mockStorefrontApi(page, {
    products: products.map((product) =>
      stock && product.id === 'prod-satin-sand'
        ? { ...product, variants: product.variants.map((variant) => ({ ...variant, stock })) }
        : product
    ),
  });
  // Use the client-rendered shell at the fixture URL. Browser mocks cannot intercept SSR catalog reads.
  await page.route('**/product/prod-satin-sand*', (route) =>
    route.continue({ url: new URL('/cart', route.request().url()).href })
  );
  await page.goto('/product/prod-satin-sand');
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();
  await page.getByTestId('product-mobile-cart-bar').getByRole('button', { name: 'В корзину' }).click();
  await page.getByRole('button', { name: 'Закрыть уведомление' }).click();
  return result;
}

test('mobile sticky bar shows cart continuation links after adding to cart', async ({ page }) => {
  const { stats, cartState } = await addOne(page);
  const stickyBar = page.getByTestId('product-mobile-cart-bar');

  const checkoutLink = stickyBar.getByRole('link', { name: 'К оформлению' });
  await expect(checkoutLink).toBeVisible();
  await expect(checkoutLink).toHaveAttribute('href', '/checkout');

  const cartLink = stickyBar.getByRole('link', { name: /В корзине/ });
  await expect(cartLink).toBeVisible();
  await expect(cartLink).toHaveAttribute('href', '/cart');
  await expect(cartLink).toContainText('1 шт.');

  await checkoutLink.click();
  await expect(page).toHaveURL(/\/checkout$/);
  expect(stats.addItemRequests).toBe(1);
  expect(cartState.items.map((item) => item.quantity)).toEqual([1]);
});

test('inline purchase card checkout link opens checkout without another POST', async ({ page }) => {
  const { stats, cartState } = await addOne(page);

  const purchaseCard = page.getByTestId('product-purchase-card');
  await purchaseCard.scrollIntoViewIfNeeded();

  const inlineCheckoutLink = purchaseCard.getByRole('link', { name: 'К оформлению' });
  await expect(inlineCheckoutLink).toBeVisible();

  await inlineCheckoutLink.click();
  await expect(page).toHaveURL(/\/checkout$/);
  expect(stats.addItemRequests).toBe(1);
  expect(cartState.items.map((item) => item.quantity)).toEqual([1]);
});

test('variant change keeps buy now for unadded size and checkout for added size', async ({ page }) => {
  const { stats, cartState } = await addOne(page, 5);

  const purchaseCard = page.getByTestId('product-purchase-card');
  await expect(purchaseCard.getByRole('link', { name: 'К оформлению' })).toBeVisible();

  await page.goto('/product/prod-satin-sand?variant=var-satin-sand-240');
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  await expect(purchaseCard.getByRole('button', { name: 'Купить сейчас' })).toBeVisible();

  await page.goto('/product/prod-satin-sand?variant=var-satin-sand-200');
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  await expect(purchaseCard.getByRole('link', { name: 'К оформлению' })).toBeVisible();
  expect(stats.addItemRequests).toBe(1);
  expect(cartState.items.map((item) => item.quantity)).toEqual([1]);
});

test('add more is disabled at stock limit and checkout proceeds with full quantity', async ({ page }) => {
  const { stats, cartState } = await addOne(page, 2);

  const purchaseCard = page.getByTestId('product-purchase-card');
  await expect(purchaseCard.getByRole('button', { name: 'Увеличить количество' })).toBeDisabled();

  await purchaseCard.getByRole('button', { name: 'Добавить ещё' }).click();
  await expect(purchaseCard).toContainText('Всё доступное количество уже в корзине.');
  await expect(purchaseCard.getByRole('link', { name: 'К оформлению' })).toBeVisible();
  await purchaseCard.getByRole('link', { name: 'К оформлению' }).click();
  await expect(page).toHaveURL(/\/checkout/);
  expect(stats.addItemRequests).toBe(2);
  expect(cartState.items.map((item) => item.quantity)).toEqual([2]);
});

test('persistent cart bar link opens the cart after a normal add', async ({ page }) => {
  const { stats, cartState } = await addOne(page);

  await page
    .getByTestId('product-mobile-cart-bar')
    .getByRole('link', { name: /В корзине/ })
    .click();
  await expect(page).toHaveURL(/\/cart/);
  expect(stats.addItemRequests).toBe(1);
  expect(cartState.items.map((item) => item.quantity)).toEqual([1]);
});
