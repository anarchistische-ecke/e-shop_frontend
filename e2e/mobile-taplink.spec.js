const { test, expect } = require('@playwright/test');
const { mockStorefrontApi } = require('./support/mockStorefrontApi');

test.beforeEach(async ({ page }) => {
  await mockStorefrontApi(page);
});

test('taplink utm shown in hero and second link works on mobile', async ({ page }) => {
  await page.goto('/?utm_source=taplink&utm_campaign=bedding');
  const hero = page.getByTestId('home-hero');
  const nav = hero.getByRole('navigation', { name: 'Подборки постельного белья' });
  await expect(nav).toBeVisible();
  const euro = nav.getByRole('link', { name: 'Евро' });
  const egyptian = nav.getByRole('link', { name: 'Египетский хлопок' });
  await expect(euro).toHaveAttribute('href', '/category/kpb?bedSize=euro');
  await expect(egyptian).toHaveAttribute('href', '/category/kpb?fabric=egyptian-cotton');
  await expect(egyptian).toBeInViewport();
  await egyptian.click();
  await expect(page).toHaveURL(/\/category\/kpb\?fabric=egyptian-cotton$/);
});

test('taplink referer shows same links', async ({ page }) => {
  await page.goto('/', { referer: 'https://taplink.cc/example' });
  const nav = page.getByTestId('home-hero').getByRole('navigation', { name: 'Подборки постельного белья' });
  await expect(nav.getByRole('link', { name: 'Евро' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Египетский хлопок' })).toBeVisible();
});

test('plain root without referer does not show taplink links', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByTestId('home-hero').getByRole('navigation', { name: 'Подборки постельного белья' });
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(nav).toHaveCount(0);
});

test('other utm with taplink referer does not show links', async ({ page }) => {
  await page.goto('/?utm_source=other', { referer: 'https://taplink.cc/example' });
  const nav = page.getByTestId('home-hero').getByRole('navigation', { name: 'Подборки постельного белья' });
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(nav).toHaveCount(0);
});
