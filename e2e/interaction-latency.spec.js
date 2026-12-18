const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');
const { products } = require('./fixtures/storefront');

// Run against a local production preview using PLAYWRIGHT_BASE_URL and PLAYWRIGHT_USE_WEBSERVER=false.
// Use --project=mobile-chromium --workers=1 --repeat-each=5. This measures events, not field INP.
test.skip(process.env.RUN_INP !== '1', 'Set RUN_INP=1 to run interaction latency diagnostics');

const WAIT_AFTER_ACTION_MS = 400;

test.use({ viewport: { width: 390, height: 844 }, video: 'off' });

test('interaction latency on mobile CPU throttle', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  expect(new URL(testInfo.project.use.baseURL).hostname).toBe('127.0.0.1');

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const list = Array.from({ length: 24 }, (_, i) => ({
    ...products[0],
    id: `${products[0].id}-${i + 1}`,
    slug: `${products[0].slug}-${i + 1}`,
    name: `${products[0].name} ${i + 1}`,
  }));

  await mockStorefrontApi(page, { products: list });
  await page.route('**/*', (route) => (
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.fallback() : route.abort()
  ));

  await page.addInitScript(() => {
    window.__interactionEvents = [];
    const supported = PerformanceObserver.supportedEntryTypes || [];
    if (!supported.includes('event')) return;
    const observer = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries()) {
        if (typeof entry.interactionId === 'number' && entry.interactionId > 0) {
          window.__interactionEvents.push({
            name: entry.name,
            startTime: entry.startTime,
            duration: entry.duration,
            interactionId: entry.interactionId,
            inputDelay: entry.processingStart - entry.startTime,
            processingDuration: entry.processingEnd - entry.processingStart,
          });
        }
      }
    });
    observer.observe({ type: 'event', buffered: true, durationThreshold: 16 });
  });

  const actionLog = [];
  async function measure(label, action) {
    const start = await page.evaluate(() => performance.now());
    await action();
    // Event Timing reports asynchronously after the next paint. Ignore earlier events.
    await page.waitForTimeout(WAIT_AFTER_ACTION_MS);
    const events = await page.evaluate(
      (since) => window.__interactionEvents.filter((event) => event.startTime >= since),
      start
    );
    const maximum = (key) => events.length ? Math.max(...events.map((event) => event[key])) : null;
    actionLog.push({
      label,
      maxDuration: maximum('duration'),
      maxInputDelay: maximum('inputDelay'),
      maxProcessingDuration: maximum('processingDuration'),
      events
    });
  }

  await page.goto('/catalog');
  await expect(page.getByRole('button', { name: 'Добавить в избранное' })).toHaveCount(12);

  await page.locator('#catalog-search').click();
  await page.waitForTimeout(WAIT_AFTER_ACTION_MS);
  await measure('catalog-search', async () => {
    const search = page.locator('#catalog-search');
    await search.scrollIntoViewIfNeeded();
    await search.pressSequentially('abcdefg', { delay: 120 });
  });

  await measure('favorite-first-after-search', async () => {
    const first = page.getByRole('button', { name: 'Добавить в избранное' }).first();
    await first.scrollIntoViewIfNeeded();
    await first.click();
  });

  await measure('open-filters', async () => {
    await page.getByRole('button', { name: 'Все фильтры' }).click();
  });

  await measure('in-stock-filter', async () => {
    await page.getByRole('button', { name: 'Только в наличии' }).click();
  });

  await measure('show-products', async () => {
    await page.getByRole('button', { name: 'Показать товары' }).click();
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Меню' })).toBeVisible();
  await measure('open-menu', async () => {
    await page.getByRole('button', { name: 'Меню' }).click();
  });
  await expect(page.getByRole('dialog', { name: 'Меню каталога' })).toBeVisible();

  const summary = actionLog.map(({ label, maxDuration, maxInputDelay, maxProcessingDuration }) => (
    [label, maxDuration, maxInputDelay, maxProcessingDuration]
  ));
  console.log('INP_DIAGNOSTIC', JSON.stringify(summary));
  await testInfo.attach('interaction-latency.json', {
    body: JSON.stringify(actionLog, null, 2),
    contentType: 'application/json'
  });
  expect(actionLog.some(({ events }) => events.length)).toBe(true);
});
