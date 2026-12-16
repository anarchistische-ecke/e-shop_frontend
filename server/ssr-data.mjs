import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getBrands,
  getCategories,
  getCatalogueCards,
  getCatalogueListing,
  getCmsCollection,
  getCmsCampaign,
  getCmsCampaigns,
  getCmsEditorialPage,
  getCmsLegalDocument,
  getCmsNavigation,
  getCmsPage,
  getCmsPreviewSession,
  getCmsSiteSettings,
  getProduct
} from '../src/api/index.js';
import { readEnv } from '../src/config/runtime.js';
import { legalTokens } from '../src/data/legal/constants.js';
import {
  applyLegalTokens,
  buildLegalRuntimeTokens
} from '../src/pages/legal/legalDocuments.js';

const DIRECTORY_ROUTE_IDS = new Set(['catalog', 'category', 'product']);
const HOME_PRODUCT_REFERENCE_KINDS = new Set(['product', 'product_id', 'product_slug']);
const HOME_CATEGORY_REFERENCE_KINDS = new Set(['category', 'category_id', 'category_slug']);
const CATALOGUE_CARD_BATCH_SIZE = 48;
const CMS_PAGE_SLUG_BY_ROUTE_ID = {
  home: 'home',
  'payment-info': 'payment',
  'delivery-info': 'delivery',
  'bonuses-info': 'bonuses',
  'production-info': 'production'
};
const LEGAL_FILE_BY_ROUTE_ID = {
  'privacy-policy': 'privacy.html',
  'user-agreement': 'user-agreement.html',
  'ads-consent': 'ads-consent.html',
  'sales-terms': 'sales-terms.html',
  'cookies-policy': 'cookies.html',
  'personal-data-consent': 'pd-consent.html'
};
const LEGAL_KEY_BY_ROUTE_ID = {
  'privacy-policy': 'privacy-policy',
  'user-agreement': 'user-agreement',
  'ads-consent': 'ads-consent',
  'sales-terms': 'sales-terms',
  'cookies-policy': 'cookies-policy',
  'personal-data-consent': 'personal-data-consent'
};
const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const publicDir = path.join(projectRoot, 'public');
const sharedCache = new Map();
const DEFAULT_CACHE_TTL_MS = parsePositiveNumber(
  readEnv('SSR_SHARED_CACHE_TTL_MS', '60000'),
  60000
);

function parsePositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function resolveCanonicalOrigin(requestOrigin = '') {
  return (
    String(
      readEnv('REACT_APP_SITE_URL') ||
        readEnv('REACT_APP_CANONICAL_ORIGIN') ||
        requestOrigin ||
        legalTokens.SITE_URL
    )
      .trim()
      .replace(/\/$/, '') || legalTokens.SITE_URL
  );
}

function getCachedValue(key) {
  const cached = sharedCache.get(key);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    sharedCache.delete(key);
    return null;
  }

  return cached;
}

async function readThroughCache(key, loader, ttlMs = DEFAULT_CACHE_TTL_MS, cacheWhen = () => true) {
  const cached = getCachedValue(key);
  if (cached?.promise) {
    return cached.promise;
  }
  if (cached && Object.prototype.hasOwnProperty.call(cached, 'value')) {
    return cached.value;
  }

  const promise = loader()
    .then((value) => {
      if (cacheWhen(value)) {
        sharedCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      } else {
        sharedCache.delete(key);
      }
      return value;
    })
    .catch((error) => {
      sharedCache.delete(key);
      throw error;
    });

  sharedCache.set(key, {
    promise,
    expiresAt: Date.now() + ttlMs
  });

  return promise;
}

async function loadSharedCmsData() {
  const [siteSettingsResult, footerNavigationResult, headerNavigationResult] = await Promise.allSettled([
    readThroughCache('cms:site-settings', () => getCmsSiteSettings()),
    readThroughCache(
      'cms:navigation:footer',
      () => getCmsNavigation({ placement: 'footer' })
    ),
    readThroughCache(
      'cms:navigation:header',
      () => getCmsNavigation({ placement: 'header' })
    )
  ]);

  return {
    siteSettings:
      siteSettingsResult.status === 'fulfilled'
        ? siteSettingsResult.value
        : null,
    footerNavigation:
      footerNavigationResult.status === 'fulfilled'
        ? footerNavigationResult.value
        : null,
    headerNavigation:
      headerNavigationResult.status === 'fulfilled'
        ? headerNavigationResult.value
        : null
  };
}

function normalizeQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function listingParamsForRoute(routeId, params, requestQuery) {
  const categorySlug = routeId === 'category' ? params?.slug : '';
  const page = Math.max(0, (Number(normalizeQueryValue(requestQuery?.page)) || 1) - 1);
  const rublesToMinor = (value) => {
    const parsed = Number(normalizeQueryValue(value));
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : undefined;
  };
  return {
    category: categorySlug && !['new', 'popular'].includes(categorySlug) ? categorySlug : '',
    scope: routeId === 'catalog' ? normalizeQueryValue(requestQuery?.scope) : '',
    q: normalizeQueryValue(requestQuery?.query),
    brand: normalizeQueryValue(requestQuery?.brand),
    bedSize: normalizeQueryValue(requestQuery?.bedSize),
    fabric: normalizeQueryValue(requestQuery?.fabric),
    minPriceMinor: rublesToMinor(requestQuery?.minPrice),
    maxPriceMinor: rublesToMinor(requestQuery?.maxPrice),
    inStock: ['1', 'true', 'yes'].includes(String(normalizeQueryValue(requestQuery?.inStock) || '').toLowerCase()),
    sale: ['1', 'true', 'yes'].includes(String(normalizeQueryValue(requestQuery?.sale) || '').toLowerCase()),
    sort: categorySlug === 'new' ? 'newest' : normalizeQueryValue(requestQuery?.sort) || 'bestMatch',
    page,
    size: 12
  };
}

async function loadDirectoryData({ routeId, params, requestQuery }) {
  try {
    const listingParams = listingParamsForRoute(routeId, params, requestQuery);
    const cacheKey = `catalogue:directory:${routeId}:${JSON.stringify(listingParams)}`;
    return await readThroughCache(cacheKey, async () => {
      const shouldLoadListing = routeId === 'catalog' || routeId === 'category';
      const [categories, brands, listing] = await Promise.all([
        getCategories(),
        getBrands(),
        shouldLoadListing ? getCatalogueListing(listingParams) : Promise.resolve(null)
      ]);

      return {
        categories: Array.isArray(categories) ? categories : [],
        brands: Array.isArray(brands) ? brands : [],
        products: Array.isArray(listing?.items)
          ? listing.items.filter((product) => product?.isActive !== false)
          : [],
        listing,
        compact: true
      };
    });
  } catch (error) {
    return null;
  }
}

function normalizeReferenceKind(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_');
}

function readReferenceKey(source = {}) {
  return String(
    source.referenceKey ||
      source.reference_key ||
      source.collectionKey ||
      source.collection_key ||
      source.key ||
      ''
  ).trim();
}

function collectHomeCardKeys(page) {
  const productKeys = new Set();
  const categoryKeys = new Set();

  (Array.isArray(page?.sections) ? page.sections : []).forEach((section) => {
    (Array.isArray(section?.items) ? section.items : []).forEach((item) => {
      const kind = normalizeReferenceKind(item?.referenceKind || item?.reference_kind);
      const key = readReferenceKey(item);
      if (!key) {
        return;
      }
      if (HOME_PRODUCT_REFERENCE_KINDS.has(kind)) {
        productKeys.add(key);
      }
      if (HOME_CATEGORY_REFERENCE_KINDS.has(kind)) {
        categoryKeys.add(key);
      }
    });
  });

  return {
    productKeys: Array.from(productKeys),
    categoryKeys: Array.from(categoryKeys)
  };
}

async function loadHomeDirectoryData(page, directory) {
  try {
    const { productKeys, categoryKeys } = collectHomeCardKeys(page);
    const shouldUseFallbackLimits = productKeys.length === 0 && categoryKeys.length === 0;
    const payload = await getCatalogueCards({
      productKeys,
      categoryKeys,
      productLimit: shouldUseFallbackLimits ? 8 : productKeys.length,
      categoryLimit: shouldUseFallbackLimits ? 6 : categoryKeys.length
    });

    return {
      categories: directory?.categories ?? (Array.isArray(payload?.categories) ? payload.categories : []),
      brands: directory?.brands ?? [],
      products: Array.isArray(payload?.products)
        ? payload.products.filter((product) => product?.isActive !== false)
        : [],
      compact: true
    };
  } catch (error) {
    return directory;
  }
}

async function loadCmsPageSeed(slug) {
  try {
    const page = await readThroughCache(
      `cms:page:${slug}`,
      () => getCmsPage(slug),
      DEFAULT_CACHE_TTL_MS,
      (value) => !value?.sections?.some((section) => section?.sectionType === 'campaign_slot')
    );
    return { slug, page, shouldUseFallback: false };
  } catch (error) {
    return {
      slug,
      page: null,
      shouldUseFallback: error?.status === 404,
      error
    };
  }
}

async function loadEditorialPageSeed(path, cmsSlug) {
  try {
    const options = { signal: AbortSignal.timeout(6000) };
    const page = cmsSlug ? await getCmsPage(cmsSlug, options) : await getCmsEditorialPage(path, options);
    return { page, statusCode: 200 };
  } catch (error) {
    return { page: null, statusCode: error?.status === 404 ? 404 : 503 };
  }
}

async function loadCmsProductReferenceCards(page) {
  const productKeys = new Set();
  for (const section of Array.isArray(page?.sections) ? page.sections : []) {
    if (section?.sectionType !== 'product_reference_list' || !Array.isArray(section.items)) {
      continue;
    }

    for (const item of section.items) {
      const kind = normalizeReferenceKind(item?.referenceKind || item?.reference_kind);
      const key = readReferenceKey(item || {});
      if (key && (!kind || HOME_PRODUCT_REFERENCE_KINDS.has(kind))) {
        productKeys.add(key);
      }
    }
  }

  const keys = Array.from(productKeys);
  const requests = [];
  for (let index = 0; index < keys.length; index += CATALOGUE_CARD_BATCH_SIZE) {
    const batch = keys.slice(index, index + CATALOGUE_CARD_BATCH_SIZE);
    // A positive productLimit would return unrelated products if the keys no longer resolve.
    requests.push(getCatalogueCards({ productKeys: batch }));
  }

  const results = await Promise.allSettled(requests);
  return results.flatMap((result) => {
    const products = result.status === 'fulfilled' ? result.value?.products : null;
    return Array.isArray(products) ? products.filter((product) => product?.isActive !== false) : [];
  });
}

function collectCmsCollectionKeysFromPage(page) {
  const keys = new Set();

  if (!page || !Array.isArray(page.sections)) {
    return [];
  }

  page.sections.forEach((section) => {
    const sectionType = normalizeReferenceKind(section?.sectionType);
    const addKey = (key) => {
      const normalizedKey = String(key || '').trim();
      if (normalizedKey) {
        keys.add(normalizedKey);
      }
    };

    addKey(section?.collectionKey || section?.collection_key);
    if (sectionType === 'collection_teaser' || sectionType === 'collection_rail') {
      addKey(section?.storefrontCollectionKey || section?.storefront_collection_key);
    }
    if (Array.isArray(section?.collectionKeys)) {
      section.collectionKeys.forEach(addKey);
    }
    if (Array.isArray(section?.collection_keys)) {
      section.collection_keys.forEach(addKey);
    }

    const sectionReferenceKind = normalizeReferenceKind(
      section?.referenceKind || section?.reference_kind
    );
    if (
      ['collection', 'storefront_collection', 'collection_key', 'cms_collection'].includes(
        sectionReferenceKind
      )
    ) {
      addKey(readReferenceKey(section));
    }

    (Array.isArray(section?.items) ? section.items : []).forEach((item) => {
      const referenceKind = normalizeReferenceKind(item?.referenceKind || item?.reference_kind);
      const referenceKey = readReferenceKey(item);
      const isCollectionReference = [
        'collection',
        'storefront_collection',
        'collection_key',
        'cms_collection'
      ].includes(referenceKind);

      if (isCollectionReference || (sectionType === 'collection_teaser' && !referenceKind)) {
        addKey(referenceKey);
      }
    });
  });

  return Array.from(keys);
}

async function loadCmsCollectionsSeed(page) {
  const collectionKeys = collectCmsCollectionKeysFromPage(page);
  if (!collectionKeys.length) {
    return null;
  }

  const results = await Promise.allSettled(
    collectionKeys.map((key) =>
      readThroughCache(`cms:collection:${key}`, () => getCmsCollection(key))
        .then((collection) => ({ key, collection }))
    )
  );

  return results.reduce(
    (acc, result, index) => {
      const key = collectionKeys[index];
      if (result.status === 'fulfilled' && result.value?.collection) {
        acc.collectionsByKey[result.value.key] = result.value.collection;
        return acc;
      }

      const error = result.reason;
      if (error?.status === 404) {
        acc.missingCollectionKeys.push(key);
      }
      return acc;
    },
    { collectionsByKey: {}, missingCollectionKeys: [] }
  );
}

async function loadProductSeed(productId) {
  try {
    const product = await readThroughCache(
      `product:${productId}`,
      () => getProduct(productId)
    );

    if (!product || product?.isActive === false) {
      return {
        product: null,
        productId,
        notFound: true
      };
    }

    return {
      product,
      productId,
      notFound: false
    };
  } catch (error) {
    return {
      product: null,
      productId,
      notFound: error?.status === 404,
      error
    };
  }
}

async function loadLegalDocumentSeed(key, fileName, requestOrigin) {
  try {
    const document = await getCmsLegalDocument(key);
    if (document?.bodyHtml) {
      return {
        key,
        fileName,
        content: document.bodyHtml,
        document,
        source: 'directus',
        notFound: false
      };
    }
  } catch (error) {
    // Static legal content remains the rollback and outage fallback.
  }

  try {
    const rawHtml = await readThroughCache(
      `legal:${fileName}`,
      () => fs.readFile(path.join(publicDir, 'legal', fileName), 'utf8'),
      parsePositiveNumber(readEnv('SSR_LEGAL_CACHE_TTL_MS', '300000'), 300000)
    );
    const content = applyLegalTokens(
      rawHtml,
      buildLegalRuntimeTokens({
        publicUrl: '',
        siteUrl: resolveCanonicalOrigin(requestOrigin)
      })
    );

    return {
      fileName,
      content,
      source: 'static-fallback',
      notFound: false
    };
  } catch (error) {
    return {
      fileName,
      content: '',
      error: 'Не удалось загрузить документ.',
      notFound: true
    };
  }
}

function mergeCmsSeed(currentCms, sharedCms, pageSeed, collectionsSeed) {
  const cms = currentCms ? { ...currentCms } : {};

  if (sharedCms?.siteSettings) {
    cms.siteSettings = sharedCms.siteSettings;
  }
  if (sharedCms?.footerNavigation) {
    cms.footerNavigation = sharedCms.footerNavigation;
  }
  if (Array.isArray(sharedCms?.headerNavigation)) {
    cms.headerNavigation = sharedCms.headerNavigation;
  }

  if (pageSeed?.page) {
    cms.pages = {
      ...(cms.pages || {}),
      [pageSeed.slug]: pageSeed.page
    };
  }

  if (pageSeed?.shouldUseFallback) {
    cms.missingPageSlugs = Array.from(
      new Set([...(cms.missingPageSlugs || []), pageSeed.slug])
    );
  }

  if (collectionsSeed?.collectionsByKey && Object.keys(collectionsSeed.collectionsByKey).length > 0) {
    cms.collectionsByKey = {
      ...(cms.collectionsByKey || {}),
      ...collectionsSeed.collectionsByKey
    };
  }

  if (Array.isArray(collectionsSeed?.missingCollectionKeys) && collectionsSeed.missingCollectionKeys.length > 0) {
    cms.missingCollectionKeys = Array.from(
      new Set([...(cms.missingCollectionKeys || []), ...collectionsSeed.missingCollectionKeys])
    );
  }

  return Object.keys(cms).length > 0 ? cms : null;
}

export function buildClientRuntimeConfig({ requestOrigin = '' } = {}) {
  return {
    basePath: '',
    publicUrl: '',
    siteUrl: resolveCanonicalOrigin(requestOrigin),
    apiBase: readEnv('REACT_APP_API_BASE'),
    imageBase:
      readEnv('REACT_APP_IMAGE_BASE') ||
      readEnv('REACT_APP_STORAGE_BASE_URL') ||
      readEnv('REACT_APP_ASSET_BASE_URL'),
    imageCdnBase: readEnv('REACT_APP_IMAGE_CDN_BASE', 'https://img.yug-postel.ru'),
    keycloakUrl: readEnv('REACT_APP_KEYCLOAK_URL'),
    keycloakRealm: readEnv('REACT_APP_KEYCLOAK_REALM'),
    keycloakClientId: readEnv('REACT_APP_KEYCLOAK_CLIENT_ID'),
    metrikaCounterId: readEnv('REACT_APP_YANDEX_METRIKA_ID'),
    metrikaEcommerce: readEnv('REACT_APP_YANDEX_METRIKA_ECOMMERCE', 'dataLayer'),
    metrikaClickmap: readEnv('REACT_APP_YANDEX_METRIKA_CLICKMAP'),
    metrikaTrackLinks: readEnv('REACT_APP_YANDEX_METRIKA_TRACK_LINKS'),
    metrikaAccurateTrackBounce: readEnv('REACT_APP_YANDEX_METRIKA_ACCURATE_BOUNCE'),
    metrikaWebvisor: readEnv('REACT_APP_YANDEX_METRIKA_WEBVISOR'),
    metrikaDebug: readEnv('REACT_APP_YANDEX_METRIKA_DEBUG')
  };
}

function imageSourceSet(media, format = 'webp') {
  const variants = Array.isArray(media?.sources?.[format]) ? media.sources[format] : [];
  return variants
    .filter((variant) => variant?.url && variant?.width)
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(', ');
}

function firstDirectoryMedia(directory) {
  const productMedia = (Array.isArray(directory?.products) ? directory.products : [])
    .map((product) => product?.primaryMedia || product?.images?.[0]?.media)
    .find((media) => media?.url);
  if (productMedia) {
    return productMedia;
  }

  return (Array.isArray(directory?.categories) ? directory.categories : [])
    .map((category) => category?.media)
    .find((media) => media?.url) || null;
}

function buildPerformanceHints({ directory, runtimeConfig }) {
  const imageOrigins = [runtimeConfig.imageCdnBase]
    .filter(Boolean)
    .map((value) => {
      try {
        return new URL(value).origin;
      } catch (error) {
        return '';
      }
    })
    .filter(Boolean);
  const lcpImage = firstDirectoryMedia(directory);

  return {
    imagePreconnectOrigins: Array.from(new Set(imageOrigins)),
    lcpImage: lcpImage?.url
      ? {
          href: lcpImage.url,
          imagesrcset: imageSourceSet(lcpImage, 'webp') || imageSourceSet(lcpImage, 'jpeg'),
          imagesizes: '(min-width: 1024px) 24rem, (min-width: 640px) 42vw, 92vw'
        }
      : null
  };
}

export async function loadSsrRequestData({
  route,
  params = {},
  requestQuery = {},
  requestOrigin = '',
  previewToken = ''
} = {}) {
  const ssrData = {
    routeId: route?.id || 'not-found',
    renderMode: route?.renderMode || 'csr',
    routeParams: params,
    routeData: null
  };
  let statusCode = route?.id === 'not-found' ? 404 : 200;

  if (route?.renderMode !== 'ssr') {
    return { ssrData, statusCode };
  }

  const cmsPageSlug = CMS_PAGE_SLUG_BY_ROUTE_ID[route.id];
  const isAboutPage = route.id === 'about';
  const isEditorialPage = route.id === 'editorial-page' || isAboutPage;
  const editorialPath = isAboutPage ? route.path : params.path;
  const legalFileName = LEGAL_FILE_BY_ROUTE_ID[route.id];
  const legalKey = LEGAL_KEY_BY_ROUTE_ID[route.id];
  const [
    sharedCms,
    directory,
    cmsPageSeed,
    productSeed,
    legalSeed,
    homeCampaigns,
    promoCampaign,
    previewTarget
  ] =
    await Promise.all([
      loadSharedCmsData(),
      route.id === 'home' || DIRECTORY_ROUTE_IDS.has(route.id)
        ? loadDirectoryData({ routeId: route.id, params, requestQuery })
        : Promise.resolve(null),
      isEditorialPage
        ? loadEditorialPageSeed(editorialPath, isAboutPage ? 'about' : undefined)
        : cmsPageSlug ? loadCmsPageSeed(cmsPageSlug) : Promise.resolve(null),
      route.id === 'product' && params.id
        ? loadProductSeed(params.id)
        : Promise.resolve(null),
      legalFileName
        ? loadLegalDocumentSeed(legalKey, legalFileName, requestOrigin)
        : Promise.resolve(null),
      route.id === 'home'
        ? getCmsCampaigns({ placement: 'home_promo', limit: 2, includeResponseMetadata: true }).catch(() => null)
        : Promise.resolve(null),
      route.id === 'promo' && params.slug
        ? getCmsCampaign(params.slug).catch((error) => ({ error }))
        : Promise.resolve(null),
      route.id === 'cms-preview' && previewToken
        ? getCmsPreviewSession(previewToken).catch((error) => ({ error }))
        : Promise.resolve(null)
    ]);

  const cmsPage = cmsPageSeed?.page;
  const [cmsCollectionsSeed, productReferenceCards] = await Promise.all([
    cmsPage ? loadCmsCollectionsSeed(cmsPage) : null,
    cmsPage && route.id !== 'home' ? loadCmsProductReferenceCards(cmsPage) : []
  ]);
  const resolvedPageSeed = productReferenceCards.length
    ? { ...cmsPageSeed, page: { ...cmsPage, productReferenceCards } }
    : cmsPageSeed;
  const cmsSeed = mergeCmsSeed(null, sharedCms, isEditorialPage ? null : resolvedPageSeed, cmsCollectionsSeed);
  if (cmsSeed) {
    ssrData.cms = cmsSeed;
  }

  const runtimeConfig = buildClientRuntimeConfig({ requestOrigin });
  const resolvedDirectory = route.id === 'home'
    ? await loadHomeDirectoryData(cmsPageSeed?.page, directory)
    : directory;

  if (resolvedDirectory) {
    ssrData.directory = resolvedDirectory;
  }

  if (isEditorialPage) {
    statusCode = resolvedPageSeed.statusCode;
    ssrData.routeData = {
      kind: 'editorial-page',
      path: editorialPath,
      page: resolvedPageSeed.page,
      statusCode
    };
  }

  if (productSeed) {
    ssrData.routeData = {
      kind: 'product',
      productId: productSeed.productId,
      product: productSeed.product,
      notFound: productSeed.notFound
    };
    if (!productSeed.product && productSeed.notFound) {
      statusCode = 404;
    }
  }

  if (legalSeed) {
    ssrData.routeData = {
      kind: 'legal-document',
      fileName: legalSeed.fileName,
      content: legalSeed.content,
      document: legalSeed.document || null,
      source: legalSeed.source || '',
      error: legalSeed.error || ''
    };
    if (!legalSeed.content) {
      statusCode = 404;
    }
  }

  if (route.id === 'home') {
    ssrData.routeData = {
      kind: 'home-marketing',
      campaigns: Array.isArray(homeCampaigns?.data) ? homeCampaigns.data : [],
      nextCampaignBoundary: homeCampaigns?.headers?.get('x-cms-campaign-next-boundary') ?? null
    };
  }

  if (route.id === 'promo') {
    const campaign = promoCampaign && !promoCampaign.error ? promoCampaign : null;
    ssrData.routeData = {
      kind: 'campaign',
      slug: params.slug,
      campaign,
      notFound: !campaign
    };
    if (!campaign) statusCode = 404;
  }

  if (route.id === 'cms-preview') {
    const target = previewTarget && !previewTarget.error ? previewTarget : null;
    ssrData.routeData = {
      kind: 'cms-preview',
      target,
      unauthorized: !target
    };
    statusCode = target ? 200 : 401;
  }

  ssrData.performance = buildPerformanceHints({
    directory: resolvedDirectory,
    runtimeConfig
  });

  return { ssrData, statusCode };
}
