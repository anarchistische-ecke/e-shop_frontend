const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');
const { products } = require('./fixtures/storefront');

async function openFixtureProduct(page) {
  // Use the client-rendered shell at the fixture URL. Browser mocks cannot intercept SSR catalog reads.
  await page.route('**/product/prod-satin-sand*', (route) =>
    route.continue({ url: new URL('/cart', route.request().url()).href })
  );
  await page.goto('/product/prod-satin-sand');
}

test('buy now submits once on a slow mobile connection', async ({ page }) => {
  const { cartState, stats } = await mockStorefrontApi(page, { addItemDelayMs: 700 });

  await openFixtureProduct(page);
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  const buyNowButton = page.getByRole('button', { name: 'Купить сейчас' });
  await buyNowButton.dblclick();

  await expect(page.getByRole('button', { name: 'Переходим к оформлению…' })).toBeDisabled();
  await expect(page).toHaveURL(/\/checkout$/);

  expect(stats.addItemRequests).toBe(1);
  expect(cartState.items).toHaveLength(1);
  expect(cartState.items[0].quantity).toBe(1);
});

test('mobile product page keeps gallery controls above the sticky cart bar and surfaces purchase info first', async ({ page }) => {
  await mockStorefrontApi(page);

  await openFixtureProduct(page);
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  const galleryRail = page.getByTestId('product-gallery-rail');
  const stickyBar = page.getByTestId('product-mobile-cart-bar');
  const purchaseCard = page.getByTestId('product-purchase-card');
  const mobileHighlights = page.getByTestId('product-mobile-highlights');

  await expect(galleryRail).toBeVisible();
  await expect(stickyBar).toBeVisible();
  await expect(purchaseCard).toBeVisible();
  await expect(mobileHighlights).toBeVisible();
  await expect(mobileHighlights.getByRole('button', { name: 'Доставка Бесплатно по России', exact: true })).toBeVisible();

  const [railBox, stickyBox, purchaseBox, highlightsBox] = await Promise.all([
    galleryRail.boundingBox(),
    stickyBar.boundingBox(),
    purchaseCard.boundingBox(),
    mobileHighlights.boundingBox(),
  ]);

  expect(railBox).not.toBeNull();
  expect(stickyBox).not.toBeNull();
  expect(purchaseBox).not.toBeNull();
  expect(highlightsBox).not.toBeNull();

  expect(railBox.y).toBeLessThan(stickyBox.y);
  expect(railBox.y).toBeLessThan(purchaseBox.y);
  expect(purchaseBox.y).toBeLessThan(highlightsBox.y);
  await expect(stickyBar).toContainText('Цена товара');
  await expect(purchaseCard.getByRole('button', { name: 'Купить сейчас' }))
    .toHaveAccessibleDescription('Бесплатная доставка по России. Способ и сроки уточнит менеджер.');
  await expect(purchaseCard.getByText('В комплекте', { exact: true })).toHaveCount(0);
});

test('mobile product contents follow the selected bedding size', async ({ page }) => {
  await mockStorefrontApi(page, {
    products: products.map((product) => product.id === 'prod-satin-sand' ? {
      ...product,
      variants: product.variants.map((variant, index) => ({
        ...variant,
        name: index === 0 ? '1,5' : 'Евро',
        stock: 5,
      })),
      specifications: [{
        title: 'Комплектация',
        description: '▸ Полуторное:\nодеяло 155×210 (1)\nпростыня 160×220 (1)\n▸ Евро:\nодеяло 200×220 (1)\nнаволочки 50×70 (2)\nбез простыни',
        items: [],
      }],
    } : product),
  });

  await openFixtureProduct(page);
  const purchaseCard = page.getByTestId('product-purchase-card');
  const contents = purchaseCard.getByRole('list').filter({ hasText: 'Одеяло' });
  await expect(contents.getByRole('listitem')).toHaveText(['Одеяло 155×210 · 1 шт.', 'Простыня 160×220 · 1 шт.']);

  await purchaseCard.getByRole('button', { name: /Евро В наличии/ }).click();
  await expect(contents.getByRole('listitem')).toHaveText([
    'Одеяло 200×220 · 1 шт.',
    'Наволочки 50×70 · 2 шт.',
    'Без простыни',
  ]);

  await purchaseCard.getByRole('button', { name: 'Таблица размеров' }).click();
  await expect(page.getByRole('button', { name: /Характеристики/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#pdp-details-panel')).toContainText('простыня 160×220');
});

test('mobile gallery swipes between images and still opens zoom on tap', async ({ page }) => {
  await mockStorefrontApi(page);

  await openFixtureProduct(page);
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  const galleryButton = page
    .getByTestId('product-gallery-card')
    .locator('button[aria-label="Увеличить изображение"]')
    .first();
  await expect(galleryButton).toBeVisible();

  const box = await galleryButton.boundingBox();
  expect(box).not.toBeNull();

  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.18, box.y + box.height * 0.5, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByRole('button', { name: 'Показать изображение 2' })).toHaveAttribute('aria-current', 'true');

  await galleryButton.click();
  await expect(page.getByTestId('product-media-viewer')).toBeVisible();
  await expect(page.getByTestId('product-media-counter')).toHaveText('2 / 3');
});

test('out-of-stock variant disables purchase CTAs and hides fake notify form', async ({ page }) => {
  await mockStorefrontApi(page, {
    products: products.map((product) =>
      product.id === 'prod-satin-sand'
        ? {
            ...product,
            variants: product.variants.map((variant) => ({
              ...variant,
              stock: 0,
            })),
          }
        : product
    ),
  });

  await openFixtureProduct(page);
  await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

  await expect(page.getByText('Нет в наличии для выбранного варианта').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Добавить в корзину' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Купить сейчас' })).toBeDisabled();
  await expect(page.getByText('Этот вариант сейчас недоступен')).toBeVisible();
  await expect(page.getByRole('button', { name: /240×260 Нет в наличии/ })).toBeDisabled();
  await expect(page.getByLabel('Электронная почта для уведомления')).toHaveCount(0);
});

test.describe('desktop product page variant selector', () => {
  test.use({
    viewport: { width: 1440, height: 960 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1
  });

  test('size button opens the variant list and selects a size', async ({ page }) => {
    await mockStorefrontApi(page);

    await openFixtureProduct(page);
    await expect(page.getByRole('heading', { name: /Песочный сатиновый комплект/i })).toBeVisible();

    const purchaseCard = page.getByTestId('product-purchase-card');
    const selectedSize = purchaseCard.getByRole('button', { name: /200×220 В наличии/ });
    const unavailableSize = purchaseCard.getByRole('button', { name: /240×260 Нет в наличии/ });

    await expect(selectedSize).toBeVisible();
    await expect(selectedSize).toHaveAttribute('aria-pressed', 'true');
    await expect(unavailableSize).toBeVisible();
    await expect(unavailableSize).toBeDisabled();
    await expect(page.getByRole('listbox', { name: 'Варианты товара' })).toHaveCount(0);
  });
});
