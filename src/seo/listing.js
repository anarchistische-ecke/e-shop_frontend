import { BEDDING_COLLECTIONS } from './collections.js';
import { getDefaultProductListSort } from '../features/product-list/url.js';

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePositiveInteger(value, fallback = 1) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : fallback;
}

function isFiltered(params = {}, { source = 'catalog', categorySlug = '' } = {}) {
  const defaultSort = getDefaultProductListSort({ source, categorySlug });
  return Boolean(
    normalizeText(params.query) ||
      normalizeText(params.scope) ||
      normalizeText(params.brand) ||
      normalizeText(params.bedSize) ||
      normalizeText(params.fabric) ||
      normalizeText(params.minPrice) ||
      normalizeText(params.maxPrice) ||
      normalizeText(params.original) ||
      params.inStock ||
      params.sale ||
      (normalizeText(params.sort) && normalizeText(params.sort) !== defaultSort)
  );
}

export function getBeddingCollection(params = {}, options = {}) {
  if (options.source !== 'category' || options.categorySlug !== 'kpb') return undefined;
  return BEDDING_COLLECTIONS.find(({ key, value }) =>
    params[key] === value && !isFiltered({ ...params, [key]: '' }, options)
  );
}

export function hasListingSeoVariant(params = {}, options = {}) {
  return isFiltered(params, options) && !getBeddingCollection(params, options);
}

export function getListingCanonicalPath({ source = 'catalog', categorySlug = '', params = {} } = {}) {
  const slug = normalizeText(categorySlug);
  const path = source === 'category' && slug && slug !== 'popular'
    ? `/category/${encodeURIComponent(slug)}`
    : '/catalog';
  const page = normalizePositiveInteger(params.page, 1);
  const collection = getBeddingCollection(params, { source, categorySlug });
  if (collection) return page > 1 ? `${collection.path}&page=${page}` : collection.path;
  return page > 1 && !hasListingSeoVariant(params, { source, categorySlug })
    ? `${path}?page=${page}`
    : path;
}

export function getListingRobots(params = {}, options = {}) {
  return hasListingSeoVariant(params, options) ? 'noindex,follow' : undefined;
}
