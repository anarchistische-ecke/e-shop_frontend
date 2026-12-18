// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCategories, getCmsEditorialIndexPaths, getCmsPage, getProducts } from '../src/api/index.js';
import {
  buildRobotsTxt,
  buildSitemapEntries,
  createSeoAssetsHandlers,
  renderSitemapXml
} from './seo-assets.mjs';

vi.mock('../src/api/index.js', () => ({
  getCategories: vi.fn(),
  getCmsEditorialIndexPaths: vi.fn(),
  getCmsPage: vi.fn(),
  getProducts: vi.fn()
}));

beforeEach(() => {
  getCmsPage.mockResolvedValue(null);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe('seo assets', () => {
  it('builds sitemap entries from public canonical URLs only', () => {
    const entries = buildSitemapEntries({
      origin: 'https://yug-postel.ru',
      categories: [{ id: 'popular', slug: 'popular', name: 'Популярное' }],
      products: [
        { id: 'prod-1', slug: 'linen-soft', name: 'Linen Soft', isActive: true },
        { id: 'prod-2', slug: 'hidden', name: 'Hidden', isActive: false }
      ]
    });
    const urls = entries.map((entry) => entry.loc);

    expect(urls).toContain('https://yug-postel.ru/');
    expect(urls).toContain('https://yug-postel.ru/catalog');
    expect(urls).not.toContain('https://yug-postel.ru/category/popular');
    expect(urls).toContain('https://yug-postel.ru/product/prod-1/linen-soft');
    expect(urls.some((url) => url.includes('/search'))).toBe(false);
    expect(urls.some((url) => url.includes('/checkout'))).toBe(false);
    expect(urls.some((url) => url.includes('/admin'))).toBe(false);
    expect(urls.some((url) => url.includes('hidden'))).toBe(false);
  });

  it('renders valid XML with escaped canonical locations', () => {
    const xml = renderSitemapXml([{ loc: 'https://example.com/catalog?x=1&y=2' }]);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('https://example.com/catalog?x=1&amp;y=2');
  });

  it('encodes only routable editorial URLs and preserves case and trailing slashes', () => {
    const origin = 'https://example.test';
    const coreEntries = buildSitemapEntries({ origin });
    const entries = buildSitemapEntries({
      origin,
      editorialPaths: ['/Info/Лён/', '/Info/Лён/', '/info/delivery', '/manager/private', '/bad%2Fpath', '/caf%C3%A9', null]
    });

    expect(entries.filter((entry) => !coreEntries.some(({ loc }) => loc === entry.loc))).toEqual([
      { loc: 'https://example.test/Info/%D0%9B%D1%91%D0%BD/' }
    ]);
  });

  it('refreshes editorial paths independently of the catalogue cache and drops them on failure', async () => {
    vi.stubEnv('SEO_ASSET_CACHE_TTL_MS', '600000');
    getProducts.mockResolvedValue([{ id: 'item-1', slug: 'linen' }]);
    getCategories.mockResolvedValue([{ slug: 'linen' }]);
    getCmsEditorialIndexPaths
      .mockResolvedValueOnce(['/Info/Лён/'])
      .mockRejectedValueOnce(new Error('Editorial index unavailable'))
      .mockResolvedValueOnce(['/New/']);
    const { getSitemapXml } = createSeoAssetsHandlers({ origin: 'https://example.test' });

    const first = await getSitemapXml();
    expect(first).toContain('https://example.test/Info/%D0%9B%D1%91%D0%BD/');
    const unavailable = await getSitemapXml();
    expect(unavailable).not.toContain('/Info/');
    expect(unavailable).toContain('/product/item-1/linen');
    expect(unavailable).toContain('/category/linen');
    expect(unavailable).toContain('<loc>https://example.test/catalog</loc>');
    const refreshed = await getSitemapXml();
    expect(refreshed).toContain('<loc>https://example.test/New/</loc>');
    expect(refreshed).not.toContain('/Info/');
    expect(getProducts).toHaveBeenCalledTimes(1);
    expect(getCategories).toHaveBeenCalledTimes(1);
    expect(getCmsEditorialIndexPaths).toHaveBeenCalledTimes(3);
  });

  it('includes /about in the sitemap only when the about page is published and indexable', async () => {
    vi.stubEnv('SEO_ASSET_CACHE_TTL_MS', '0');
    getProducts.mockResolvedValue([{ id: 'item-1', slug: 'linen' }]);
    getCategories.mockResolvedValue([{ slug: 'linen' }]);
    getCmsEditorialIndexPaths.mockResolvedValue([]);
    const { getSitemapXml } = createSeoAssetsHandlers({ origin: 'https://example.test' });

    getCmsPage.mockResolvedValueOnce({
      path: '/about',
      robots: 'index,follow'
    });
    const indexed = await getSitemapXml();
    expect(indexed).toContain('<loc>https://example.test/about</loc>');
    expect(getCmsPage).toHaveBeenCalledWith('about', { signal: expect.any(AbortSignal) });

    getCmsPage.mockRejectedValueOnce(new Error('Not found'));
    const missing = await getSitemapXml();
    expect(missing).not.toContain('/about');

    getCmsPage.mockResolvedValueOnce({
      path: '/about',
      robots: 'noindex,follow'
    });
    const noindex = await getSitemapXml();
    expect(noindex).not.toContain('/about');
    expect(getCmsPage).toHaveBeenCalledTimes(3);
  });

  it.each(['products', 'categories'])('keeps a complete snapshot during a %s outage and recovers', async (failed) => {
    vi.stubEnv('SEO_ASSET_CACHE_TTL_MS', '0');
    getCmsEditorialIndexPaths.mockResolvedValue([]);
    getProducts.mockResolvedValue([{ id: 'item-1', slug: 'linen' }]);
    getCategories.mockResolvedValue([{ slug: 'linen' }]);
    const { getSitemapXml } = createSeoAssetsHandlers({ origin: 'https://example.test' });
    const first = await getSitemapXml();
    expect(first).toContain('/product/item-1/linen');
    expect(first).toContain('/category/linen');

    getProducts.mockResolvedValue([{ id: 'item-2', slug: 'wool' }]);
    getCategories.mockResolvedValue([{ slug: 'wool' }]);
    const failingRequest = failed === 'products' ? getProducts : getCategories;
    failingRequest.mockRejectedValueOnce(new Error('Unavailable'));
    expect(await getSitemapXml()).toBe(first);

    const recovered = await getSitemapXml();
    expect(recovered).toContain('/product/item-2/wool');
    expect(recovered).toContain('/category/wool');
    expect(recovered).not.toContain('linen');
  });

  it('returns a retryable error before any complete snapshot', async () => {
    getCmsEditorialIndexPaths.mockResolvedValue([]);
    getProducts.mockRejectedValue(new Error('Unavailable'));
    getCategories.mockResolvedValue([]);
    const res = { status: vi.fn().mockReturnThis(), setHeader: vi.fn().mockReturnThis(), end: vi.fn() };
    await createSeoAssetsHandlers().sitemapHandler({}, res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '60');
    expect(res.end).toHaveBeenCalledWith();
  });

  it('builds robots.txt with Yandex Clean-param and sitemap rules', () => {
    const robots = buildRobotsTxt({ origin: 'https://yug-postel.ru' });

    expect(robots).toContain('User-agent: Yandex');
    expect(robots).toContain('Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&ymclid&gclid&fbclid&ref');
    expect(robots).toContain('Sitemap: https://yug-postel.ru/sitemap.xml');
    expect(robots).toContain('Disallow: /admin');
    expect(robots).not.toContain('Disallow: /search');
    expect(robots).not.toContain('Disallow: /cart');
  });
});
