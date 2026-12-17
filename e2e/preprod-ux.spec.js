const { test, expect } = require('@playwright/test');
const { publicOrder } = require('./fixtures/storefront');
const {
  createCustomerOrder,
  mockStorefrontApi,
} = require('./support/mockStorefrontApi');
const { seedCustomerSession } = require('./support/customerAuth');

async function completeCheckoutForm(page) {
  await page.getByLabel(/Электронная почта/i).fill('buyer@example.com');
  await page.getByLabel(/^Имя/i).fill('Иван Петров');
  await page.getByLabel(/^Телефон/i).fill('+79990000000');
  await page.getByLabel(/Город/i).fill('Москва');
  await page.getByLabel(/Улица, дом/i).fill('Тестовая улица, 1');
  await page.locator('#checkout-form').getByRole('button', { name: 'Проверить заказ' }).click();
}

test('wishlist persists to favorites and supports direct add-to-cart for single-variant products', async ({ page }) => {
  await mockStorefrontApi(page);

  await page.goto('/product/prod-towels-moss/towels-moss');
  await expect(page.getByRole('heading', { name: /Набор полотенец Лесной мох/i })).toBeVisible();

  await page.getByRole('button', { name: 'Добавить в избранное' }).first().click();
  await expect(page.getByRole('button', { name: 'Убрать из избранного' }).first()).toBeVisible();

  await page.goto('/favorites');
  await expect(page.getByRole('heading', { name: 'Сохранённые товары' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Набор полотенец Лесной мох/i }).first()).toBeVisible();

  await page.getByRole('button', { name: 'В корзину' }).first().click();
  await expect(page.getByText('Добавлено в корзину').first()).toBeVisible();

  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Набор полотенец Лесной мох' })).toBeVisible();
});

test('cart checkout creates an embedded payment session and /pay/:token can request a new session', async ({ page }, testInfo) => {
  testInfo.storefrontApi = await mockStorefrontApi(page, {
    paymentProvider: {
      confirmationMode: 'EMBEDDED',
      checkoutDescription:
        'Оплата во встроенной защищённой форме ТестКасса. Данные карты не хранятся в браузере магазина.',
      resumePaymentLabel: 'Открыть форму оплаты через ТестКасса',
    },
    checkoutResponse: {
      order: publicOrder,
      payment: {
        paymentId: 'payment-e2e-checkout',
        confirmationType: 'EMBEDDED',
        confirmationToken: 'ct-e2e-checkout',
        confirmationUrl: '',
      },
    },
    payResponse: {
      paymentId: 'payment-e2e-pay',
      confirmationType: 'EMBEDDED',
      confirmationToken: 'ct-e2e-pay',
      confirmationUrl: '',
    },
  });

  await page.goto('/product/prod-satin-sand/satin-sand');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('link', { name: 'Открыть корзину' }).click();
  await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
  await completeCheckoutForm(page);

  await page.locator('#checkout-form').getByRole('button', { name: /^Оплатить/ }).click();
  await expect(page).toHaveURL(/\/order\/order-e2e-token$/);
  await expect(page.locator('[data-testid="mock-yookassa-widget"]')).toBeVisible();
  expect(testInfo.storefrontApi.stats.checkoutRequests).toBe(1);
  expect(testInfo.storefrontApi.stats.checkoutPayloads[0]).toMatchObject({
    receiptEmail: 'buyer@example.com',
    customerName: 'Иван Петров',
    confirmationMode: 'EMBEDDED',
  });

  await page.goto(`/pay/${publicOrder.publicToken}`);
  await expect(page.getByRole('heading', { name: 'Оплата заказа' })).toBeVisible();
  await page.getByRole('button', { name: /Оплатить/i }).first().click();
  await expect(page.locator('[data-testid="mock-yookassa-widget"]')).toBeVisible();
  expect(testInfo.storefrontApi.stats.publicPayRequests).toBe(1);
  expect(testInfo.storefrontApi.stats.publicPayPayloads[0]).toMatchObject({
    receiptEmail: 'buyer@example.com',
    confirmationMode: 'EMBEDDED',
  });
});

test('checkout uses a new attempt after the server detects a changed cart', async ({ page }) => {
  const api = await mockStorefrontApi(page);
  const paymentUrl = 'https://payments.example.test/checkout';
  await page.route(paymentUrl, (route) => route.fulfill({ body: 'Test payment page' }));
  let staleKey;
  await page.route('**/orders/checkout', async (route) => {
    if (staleKey) {
      return route.fallback();
    }
    staleKey = route.request().postDataJSON().idempotencyKey;
    return route.fulfill({
      status: 409,
      json: { code: 'CHECKOUT_CART_CHANGED', message: 'Проверьте состав корзины перед оплатой.' },
    });
  });

  await page.goto('/product/prod-satin-sand/satin-sand');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('link', { name: 'Открыть корзину' }).click();
  await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
  await completeCheckoutForm(page);
  const pay = page.locator('#checkout-form').getByRole('button', { name: /^Оплатить/ });

  await pay.click();
  await expect(page.getByText('Корзина изменилась', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
  await pay.click();
  await expect(page).toHaveURL(paymentUrl);
  expect(staleKey).toBeTruthy();
  expect(api.stats.checkoutRequests).toBe(1);
  expect(api.stats.checkoutPayloads[0].idempotencyKey).not.toEqual(staleKey);
  expect(api.stats.publicPayRequests).toBe(0);
});

test('account reorder adds order items back to cart and RMA creation records selected items', async ({ page }, testInfo) => {
  const returnableOrder = createCustomerOrder();
  testInfo.storefrontApi = await mockStorefrontApi(page, {
    customerOrders: [returnableOrder],
  });
  await seedCustomerSession(page);

  await page.goto('/account#orders');
  await expect(page.getByRole('heading', { name: 'Мои заказы' })).toBeVisible();
  await expect(page.getByText(`Заказ ${String(returnableOrder.id).slice(0, 8)}...`).first()).toBeVisible();

  await page.getByRole('button', { name: 'Повторить', exact: true }).first().click();
  await expect(page.getByText('Товары добавлены в корзину')).toBeVisible();
  expect(testInfo.storefrontApi.stats.addItemPayloads).toContainEqual({
    variantId: 'var-satin-sand-200',
    quantity: 1,
  });

  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Песочный сатиновый комплект' })).toBeVisible();

  await page.goto('/account#orders');
  await page.getByRole('button', { name: 'Возврат' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Заявка на возврат' })).toBeVisible();

  await page.getByRole('checkbox').first().check();
  await page.getByLabel('Причина').fill('Не подошёл оттенок');
  await page.getByLabel('Желаемое решение').selectOption('Обмен');
  await page.getByRole('button', { name: 'Отправить заявку' }).click();

  await expect(page.getByText('Заявка на возврат создана')).toBeVisible();
  await expect(page.getByText('RMA-E2E-001')).toBeVisible();
  expect(testInfo.storefrontApi.stats.customerRmaCreateRequests).toBe(1);
  expect(testInfo.storefrontApi.stats.customerRmaPayloads[0]).toMatchObject({
    reason: 'Не подошёл оттенок',
    desiredResolution: 'Обмен',
    items: [{ orderItemId: 'order-item-1', quantity: 1 }],
  });
});

test('pickup redirects once, Back restores the unpaid order, closed orders never ask for money', async ({ page }) => {
  const paymentUrl = 'https://yoomoney.ru/checkout/payments/v2/contract?orderId=fixture';
  const retryUrl = 'https://yoomoney.ru/checkout/payments/v2/contract/sbp?orderId=fixture';
  const { stats } = await mockStorefrontApi(page, {
    checkoutResponse: {
      order: publicOrder,
      payment: { confirmationType: 'REDIRECT', confirmationUrl: paymentUrl }
    },
    payResponse: { confirmationType: 'REDIRECT', confirmationUrl: retryUrl }
  });
  await page.route('https://yoomoney.ru/**', (route) => route.fulfill({ body: 'Local provider' }));
  await page.goto('/product/prod-satin-sand/satin-sand');
  await expect(page.locator('main')).not.toContainText('Доставка бесплатно');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('link', { name: 'Открыть корзину' }).click();
  await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
  await page.locator('#checkout-email').fill('buyer@example.com');
  await page.locator('#checkout-customer-name').fill('Иван');
  await page.locator('#checkout-phone').fill('1');
  const pickup = page.getByRole('radio', { name: 'Пункт выдачи' });
  await pickup.check();
  await expect(pickup).toBeChecked();
  await page.locator('#checkout-city').fill('Москва');
  await page.locator('#checkout-city').press('Enter');
  await expect(page.locator('#checkout-phone-error')).toBeVisible();
  await page.locator('#checkout-phone').fill('8 (999) 000-00-00');
  await page.locator('#checkout-city').press('Enter');
  await expect(page.locator('#checkout-form')).toContainText('Доставка бесплатно');
  await page.locator('#checkout-form').getByRole('button', { name: /^Оплатить .*₽/ }).click();
  await expect(page).toHaveURL(paymentUrl);
  expect(stats.checkoutRequests).toBe(1);
  expect(stats.publicPayRequests).toBe(0);
  expect(stats.checkoutPayloads[0].phone).toBe('+79990000000');
  expect(stats.checkoutPayloads[0].homeAddress).toContain('Пункт выдачи');
  await page.goBack();
  await expect(page).toHaveURL(new RegExp('/order/' + publicOrder.publicToken + '$'));
  await expect(page.getByText('Заказ ожидает оплаты', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Оплатить/ }).first().click();
  await expect(page).toHaveURL(retryUrl);
  expect(stats.checkoutRequests).toBe(1);
  expect(stats.publicPayRequests).toBe(1);
  await page.goBack();
  await expect(page.getByText('Заказ ожидает оплаты', { exact: true })).toBeVisible();
  for (const [status, heading] of [['PAID', 'Оплата получена'], ['CANCELLED', 'Заказ отменён'], ['REFUNDED', 'Возврат выполнен']]) {
    await page.route('**/orders/public/' + publicOrder.publicToken, (route) => route.fulfill({
      json: { ...publicOrder, status, paymentSummary: { status: status === 'PAID' ? 'COMPLETED' : status } }
    }));
    await page.reload();
    await expect(page.getByText(heading, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Оплатить/ })).toHaveCount(0);
    if (status !== 'PAID') await expect(page.locator('main')).not.toContainText('Оплата получена');
  }
});

const methodConfig = {
  providerCode: 'YOOKASSA', providerName: 'YooKassa', methodSelection: true, confirmationMode: 'REDIRECT',
  methods: ['SBP', 'CARD', 'SBERPAY', 'YOOMONEY'], supportsEmbedded: false
};

for (const [code, path] of Object.entries({
  SBP: 'checkout/payments/sbp',
  CARD: 'payments/external/confirmation',
  SBERPAY: 'api-pages/v2/payment-confirm/epl',
  YOOMONEY: 'payments/internal/confirmation'
})) {
  test('direct method checkout ' + code, async ({ page }) => {
    const confirmationUrl = 'https://yoomoney.ru/' + path + '?orderId=fixture';
    const { stats } = await mockStorefrontApi(page, {
      paymentProvider: methodConfig,
      checkoutResponse: { order: publicOrder, payment: { confirmationType: 'REDIRECT', confirmationUrl } }
    });
    await page.route('https://yoomoney.ru/**', (route) => route.fulfill({ body: 'Local provider' }));
    await page.goto('/product/prod-satin-sand/satin-sand');
    await page.getByRole('button', { name: 'Добавить в корзину' }).click();
    await page.getByRole('link', { name: 'Открыть корзину' }).click();
    await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
    await completeCheckoutForm(page);
    const form = page.locator('#checkout-form');
    await expect(form.locator('[name="paymentMethod"]')).toHaveCount(4);
    await expect(form.locator('[value="SBP"]')).toBeChecked();
    const chosen = form.locator('[value="' + code + '"]');
    await chosen.check();
    await expect(chosen).toBeChecked();
    await expect(page.getByText('Сохранить карту для будущих покупок')).toHaveCount(0);
    await form.getByRole('button', { name: /^Оплатить/ }).click();
    await expect(page).toHaveURL(confirmationUrl);
    expect(stats.checkoutRequests).toBe(1);
    expect(stats.checkoutPayloads[0]).toMatchObject({ paymentMethod: code, savePaymentMethod: false });
    expect(stats.publicPayRequests).toBe(0);
  });
}

test('direct method for manager order, then resume only while payment is active', async ({ page }) => {
  const confirmationUrl = 'https://yoomoney.ru/payments/internal/confirmation?orderId=fixture';
  const { stats } = await mockStorefrontApi(page, {
    paymentProvider: methodConfig, payResponse: { confirmationType: 'REDIRECT', confirmationUrl }
  });
  await page.route('https://yoomoney.ru/**', (route) => route.fulfill({ body: 'Local provider' }));
  const orderPath = '/pay/' + publicOrder.publicToken;
  await page.goto(orderPath);
  await page.locator('[name="paymentMethod"][value="YOOMONEY"]').check();
  await page.getByRole('button', { name: /^Оплатить/ }).first().click();
  await expect(page).toHaveURL(confirmationUrl);
  expect(stats.publicPayPayloads[0].paymentMethod).toBe('YOOMONEY');
  await page.route('**/orders/public/' + publicOrder.publicToken, (route) => route.fulfill({
    json: { ...publicOrder, paymentSummary: { status: 'PENDING' } }
  }));
  await page.goto(orderPath);
  await expect(page.getByText('Заказ ожидает оплаты')).toBeVisible();
  await expect(page.locator('[name="paymentMethod"]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Оплатить/ }).first().click();
  await expect(page).toHaveURL(confirmationUrl);
  expect(stats.publicPayPayloads[1].paymentMethod).toBeUndefined();
});

const switchConfig = { ...methodConfig, supportsEmbedded: true };
const widgetPayment = { confirmationType: 'EMBEDDED', confirmationToken: 'fixture-token', paymentId: 'one-payment' };
const widgetOrder = { ...publicOrder, paymentId: widgetPayment.paymentId, paymentSummary: { status: 'PENDING', confirmationType: 'EMBEDDED' } };

test('standard YooKassa form is the only chooser on checkout and return', async ({ page }) => {
  const { stats } = await mockStorefrontApi(page, {
    paymentProvider: switchConfig, publicOrder: widgetOrder,
    checkoutResponse: { order: widgetOrder, payment: widgetPayment }, payResponse: widgetPayment
  });
  await page.goto('/product/prod-satin-sand/satin-sand');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('link', { name: 'Открыть корзину' }).click();
  await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
  await completeCheckoutForm(page);
  await expect(page.getByText(/На следующем шаге выберите СБП/)).toBeVisible();
  await expect(page.locator('[name="paymentMethod"]')).toHaveCount(0);
  await page.locator('#checkout-form').getByRole('button', { name: /^Оплатить/ }).click();
  const widget = page.getByTestId('mock-yookassa-widget');
  await expect(widget).toHaveAttribute('data-method', 'all');
  await expect(widget).toHaveAttribute('data-fixture-token', 'fixture-token');
  expect(stats.checkoutPayloads[0].confirmationMode).toBe('EMBEDDED');
  expect(stats.checkoutPayloads[0].paymentMethod).toBeUndefined();
  await expect(page.locator('[name="paymentMethod"]')).toHaveCount(0);
  await expect(page.locator('a[aria-label="Корзина"] span')).toHaveCount(0);
  await expect(page.getByText('Заказ ожидает оплаты', {exact:true})).toHaveCount(1);
  await expect(page.getByText(/Номер заказа:|Платёж #|Выберите доступный способ/)).toHaveCount(0);
  const panel = await page.locator('#embedded-payment-panel').boundingBox();
  const summary = await page.getByTestId('payment-summary').boundingBox();
  expect(panel.y).toBeLessThan(page.viewportSize().height / 2);
  if (page.viewportSize().width >= 768) {
    expect(Math.abs(panel.y - summary.y)).toBeLessThan(2);
    expect(panel.x + panel.width).toBeLessThan(summary.x);
  } else {
    expect(panel.y + panel.height).toBeLessThanOrEqual(summary.y);
  }
  expect(stats.publicPayRequests).toBe(0);
  expect(stats.checkoutRequests).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/cart');
  await page.goto('/order/' + publicOrder.publicToken);
  await expect(widget).toHaveCount(0);
  await expect(page.locator('[name="paymentMethod"]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Оплатить/ }).first().click();
  await expect(widget).toHaveAttribute('data-method', 'all');
  expect(stats.publicPayRequests).toBe(1);
  expect(stats.publicPayPayloads[0].confirmationMode).toBe('EMBEDDED');
  expect(stats.publicPayPayloads[0].paymentMethod).toBeUndefined();
});

test('a live redirect never starts a parallel payment, cancelled links can restore the basket', async ({ page }) => {
  const order = { ...publicOrder, paymentSummary: { status: 'PENDING', confirmationType: 'REDIRECT' } };
  const { stats } = await mockStorefrontApi(page, { paymentProvider: switchConfig, publicOrder: order });
  await page.goto('/order/' + order.publicToken);
  await page.getByRole('button', { name: 'Изменить способ оплаты' }).click();
  await expect(page.getByText(/ЮKassa ещё ждёт/)).toBeVisible();
  const retryMethod = page.getByLabel('Способ оплаты при новом оформлении');
  await expect(retryMethod).toHaveCount(0);
  expect(stats.publicPayRequests).toBe(0);
  await page.route('**/orders/public/*/refresh-payment', route => route.fulfill({
    json: { ...order, status: 'CANCELLED', paymentSummary: { status: 'CANCELLED' } }
  }));
  await page.getByRole('button', { name: 'Проверить статус оплаты' }).first().click();
  await expect(retryMethod).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуть товары в корзину' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', {name: 'Песочный сатиновый комплект'})).toBeVisible();
  expect(stats.publicPayRequests).toBe(0);
  expect(stats.checkoutRequests).toBe(0);
  await page.getByRole('button', { name: 'Оформить заказ', exact: true }).click();
  await completeCheckoutForm(page);
  await expect(page.locator('[name="paymentMethod"]')).toHaveCount(0);
  await expect(page.getByText(/На следующем шаге выберите СБП/)).toBeVisible();
});

test('the widget opens once without requesting restricted customization', async ({ page }) => {
  const { stats } = await mockStorefrontApi(page, {
    paymentProvider: switchConfig, publicOrder: widgetOrder, payResponse: widgetPayment
  });
  await page.route('https://yookassa.ru/checkout-widget/v1/checkout-widget.js', route => route.fulfill({
    contentType: 'application/javascript', body: `window.YooMoneyCheckoutWidget = function(config) {
      this.render = id => {
        window.widgetRenders = (window.widgetRenders || 0) + 1;
        if (config.customization) return config.error_callback({code:'no_payment_methods_to_display'});
        document.getElementById(id).textContent = 'Все способы ' + config.confirmation_token;
      };
    }`
  }));
  await page.goto('/pay/' + publicOrder.publicToken);
  await page.getByRole('button', {name:/^Оплатить/}).first().click();
  await expect(page.getByText('Все способы fixture-token')).toBeVisible();
  expect(await page.evaluate(() => window.widgetRenders)).toBe(1);
  expect(stats.publicPayRequests).toBe(1);
});

test('blocked widget script opens the hosted chooser without imposing a method', async ({ page }) => {
  const confirmationUrl = 'https://yoomoney.ru/checkout/payments/v2/contract?orderId=fixture';
  const { stats } = await mockStorefrontApi(page, {
    paymentProvider: switchConfig,
    payResponse: { confirmationType: 'REDIRECT', confirmationUrl }
  });
  await page.route('https://yookassa.ru/checkout-widget/v1/checkout-widget.js', route => route.abort());
  await page.route('https://yoomoney.ru/**', route => route.fulfill({ body: 'Mock hosted chooser' }));
  await page.goto('/pay/' + publicOrder.publicToken);
  await page.getByRole('button', { name: /^Оплатить/ }).first().click();
  await expect(page).toHaveURL(confirmationUrl);
  expect(stats.publicPayRequests).toBe(1);
  expect(stats.publicPayPayloads[0].confirmationMode).toBe('REDIRECT');
  expect(stats.publicPayPayloads[0].paymentMethod).toBeUndefined();
});
