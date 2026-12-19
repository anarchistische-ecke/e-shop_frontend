import { BEDDING_COLLECTIONS } from '../src/seo/collections.js';
import { getCatalogueListing, getCategories, getCmsEditorialIndexPaths, getCmsPage, getProducts } from '../src/api/index.js';
import { legalTokens } from '../src/data/legal/constants.js';
import { readEnv } from '../src/config/runtime.js';
import { buildProductPath } from '../src/utils/url.js';
import { encodeEditorialPath, resolveEditorialPath } from '../src/ssr/routeConfig.js';

const DEFAULT_CACHE_TTL_MS = 0;
const TRACKING_CLEAN_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'yclid',
  'ymclid',
  'gclid',
  'fbclid',
  'ref'
];

const CORE_PUBLIC_PATHS = [
  '/',
  '/catalog',
  '/info/razmery-postelnogo-belya',
  '/brands/kazanova',
  '/category/new',
  '/info/delivery',
  '/info/payment',
  '/info/production',
  '/info/legal',
  '/konfidentsialnost-i-zashchita-informatsii',
  '/polzovatelskoe-soglashenie',
  '/soglasie-na-poluchenie-reklamy',
  '/usloviya-prodazhi',
  '/kuki',
  '/soglasie-na-obrabotku-pd'
];

function normalizeText(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function parsePositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function normalizeOrigin(origin = '') {
  const fallbackOrigin = legalTokens.SITE_URL;
  try {
    return new URL(origin || fallbackOrigin).origin.replace(/\/$/, '');
  } catch (error) {
    return fallbackOrigin;
  }
}

function normalizePath(path = '/') {
  const rawPath = normalizeText(path, '/');
  if (rawPath === '/') return '/';
  const withoutQuery = rawPath.split('?')[0].split('#')[0];
  const normalizedPath = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return normalizedPath.replace(/\/+$/, '') || '/';
}

function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveCategoryToken(category) {
  return normalizeText(category?.slug || category?.id || category?.name);
}

function buildAbsoluteUrl(path, origin) {
  return `${normalizeOrigin(origin)}${normalizePath(path)}`;
}

function addEditorialUrls(urls, paths, origin) {
  const canonicalOrigin = normalizeOrigin(origin);
  for (const path of Array.isArray(paths) ? paths : []) {
    if (typeof path === 'string' && resolveEditorialPath(path) === path) {
      urls.add(`${canonicalOrigin}${encodeEditorialPath(path)}`);
    }
  }
}

function sortSitemapEntries(urls) {
  return Array.from(urls)
    .sort((left, right) => left.localeCompare(right))
    .map((loc) => ({ loc }));
}

export function buildSitemapEntries({
  products = [],
  categories = [],
  beddingFacets = {},
  editorialPaths = [],
  origin = legalTokens.SITE_URL
} = {}) {
  const urls = new Set();
  CORE_PUBLIC_PATHS.forEach((path) => urls.add(buildAbsoluteUrl(path, origin)));
  addEditorialUrls(urls, editorialPaths, origin);

  (Array.isArray(categories) ? categories : [])
    .filter((category) => category && category.isActive !== false)
    .forEach((category) => {
      const token = resolveCategoryToken(category);
      if (token === 'kpb') {
        for (const entry of BEDDING_COLLECTIONS) {
          const facets = entry.key === 'bedSize' ? beddingFacets.bedSizes : beddingFacets.fabrics;
          if (facets?.some((facet) => facet.key === entry.value && facet.count > 0)) {
            urls.add(`${normalizeOrigin(origin)}${entry.path}`);
          }
        }
      }
      if (token && token !== 'popular' && token !== 'search') {
        urls.add(buildAbsoluteUrl(`/category/${encodeURIComponent(token)}`, origin));
      }
    });

  (Array.isArray(products) ? products : [])
    .filter((product) => product && product.isActive !== false)
    .forEach((product) => {
      const path = buildProductPath(product);
      if (path && path !== '/catalog') {
        urls.add(buildAbsoluteUrl(path, origin));
      }
    });

  return sortSitemapEntries(urls);
}

export function renderSitemapXml(entries = []) {
  const urls = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry?.loc)
    .map((entry) => `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n  </url>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function buildRobotsTxt({ origin = legalTokens.SITE_URL } = {}) {
  const sitemapUrl = `${normalizeOrigin(origin)}/sitemap.xml`;
  const cleanParamRule = TRACKING_CLEAN_PARAMS.join('&');

  return [
    'User-agent: Yandex',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /manager',
    'Disallow: /manager/',
    `Clean-param: ${cleanParamRule}`,
    `Sitemap: ${sitemapUrl}`,
    '',
    'User-agent: *',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /manager',
    'Disallow: /manager/',
    `Sitemap: ${sitemapUrl}`,
    ''
  ].join('\n');
}

async function loadCatalogueEntries(origin) {
  const signal = AbortSignal.timeout(15000);
  const [products, categories] = await Promise.all([getProducts({ signal }), getCategories({ signal })]);
  if (!Array.isArray(products) || !Array.isArray(categories)) {
    throw new Error('Invalid catalogue response');
  }
  let beddingFacets;
  if (categories.some((category) => category?.slug === 'kpb' && category.isActive !== false)) {
    try {
      const listing = await getCatalogueListing({ category: 'kpb', page: 0, size: 1, signal });
      beddingFacets = listing?.facets;
    } catch (error) {
      console.warn('Sitemap bedding facets unavailable', error.message);
    }
  }
  return buildSitemapEntries({ origin, products, categories, beddingFacets });
}

export function createSeoAssetsHandlers({ origin = legalTokens.SITE_URL } = {}) {
  const canonicalOrigin = normalizeOrigin(origin);
  const ttlMs = parsePositiveNumber(readEnv('SEO_ASSET_CACHE_TTL_MS'), DEFAULT_CACHE_TTL_MS);
  let catalogueCache = null;
  let refresh = null;

  async function getCatalogueEntries() {
    if (catalogueCache && catalogueCache.expiresAt > Date.now()) return catalogueCache.entries;
    if (!refresh) {
      refresh = loadCatalogueEntries(canonicalOrigin)
        .then((entries) => {
          if (catalogueCache && entries.length < catalogueCache.entries.length) {
            console.warn('Sitemap catalogue URL count decreased', catalogueCache.entries.length, entries.length);
          }
          catalogueCache = { entries, expiresAt: Date.now() + ttlMs };
          return entries;
        })
        .catch((error) => {
          console.warn('Sitemap catalogue refresh failed', error.message);
          if (catalogueCache) return catalogueCache.entries;
          throw error;
        })
        .finally(() => { refresh = null; });
    }
    return refresh;
  }

  async function getSitemapXml() {
    const [catalogueEntries, editorialPaths, aboutPage] = await Promise.all([
      getCatalogueEntries(),
      getCmsEditorialIndexPaths({ signal: AbortSignal.timeout(6000) }).catch(() => []),
      getCmsPage('about', { signal: AbortSignal.timeout(6000) }).catch(() => null)
    ]);
    const urls = new Set(catalogueEntries.map(({ loc }) => loc));
    addEditorialUrls(urls, editorialPaths, canonicalOrigin);
    if (aboutPage?.path === '/about' && !/(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(aboutPage.robots || '')) {
      urls.add(buildAbsoluteUrl('/about', canonicalOrigin));
    }
    return renderSitemapXml(sortSitemapEntries(urls));
  }

  async function sitemapHandler(_req, res) {
    try {
      const xml = await getSitemapXml();
      res
        .status(200)
        .setHeader('Content-Type', 'application/xml; charset=utf-8')
        .setHeader('Cache-Control', 'no-store')
        .end(xml);
    } catch (error) {
      res.status(503)
        .setHeader('Cache-Control', 'no-store')
        .setHeader('Retry-After', '60')
        .end();
    }
  }

  function robotsHandler(_req, res) {
    res
      .status(200)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .end(buildRobotsTxt({ origin: canonicalOrigin }));
  }

  function indexNowKeyHandler(req, res, next) {
    const key = normalizeText(readEnv('INDEXNOW_KEY'));
    if (!key || req.path !== `/${key}.txt`) {
      next();
      return;
    }
    res
      .status(200)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .end(key);
  }

  return {
    sitemapHandler,
    robotsHandler,
    indexNowKeyHandler,
    getSitemapXml
  };
}
