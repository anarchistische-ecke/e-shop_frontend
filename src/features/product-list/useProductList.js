import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { getCatalogueListing } from '../../api';
import { formatProductCount } from '../../utils/product';
import { normalizeSearchText } from '../../utils/search';
import { buildListingRequest, numberOrNull } from './url';
import { PRODUCT_LIST_PAGE_SIZE } from './constants';
import { useProductDirectoryData } from './data';
import {
  buildCategoryCollections,
  resolveBrandToken,
  resolveCategoryToken,
  sortCategories
} from './selectors';

export function useProductList({ source = 'catalog', categorySlug = '', params = {} } = {}) {
  const directory = useProductDirectoryData();
  const deferredParams = useDeferredValue(params);
  const initialListing = directory.listing || null;
  const [listing, setListing] = useState(initialListing);
  const [listingLoading, setListingLoading] = useState(!initialListing);
  const [listingError, setListingError] = useState(null);
  const requestSequence = useRef(0);

  const requestParams = useMemo(
    () => buildListingRequest({ source, categorySlug, params: deferredParams }),
    [categorySlug, deferredParams, source]
  );
  const requestKey = useMemo(() => JSON.stringify(requestParams), [requestParams]);

  useEffect(() => {
    let active = true;
    const sequence = requestSequence.current + 1;
    requestSequence.current = sequence;
    setListingLoading(true);
    setListingError(null);

    getCatalogueListing(requestParams)
      .then((payload) => {
        if (!active || requestSequence.current !== sequence) return;
        setListing(payload || null);
        setListingLoading(false);
      })
      .catch((error) => {
        if (!active || requestSequence.current !== sequence) return;
        setListingError(error);
        setListingLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestKey]);

  const categories = directory.categories || [];
  const brands = listing?.facets?.brands ?? directory.brands ?? [];
  const bedSizes = listing?.facets?.bedSizes ?? [];
  const fabrics = listing?.facets?.fabrics ?? [];
  const products = Array.isArray(listing?.items) ? listing.items : [];
  const normalizedQuery = normalizeSearchText(deferredParams.query || '');
  const normalizedScope = normalizeSearchText(deferredParams.scope || '');
  const normalizedOriginal = normalizeSearchText(deferredParams.original || '');

  const {
    navCategories,
    categoryByToken,
    categoryByNormalizedToken
  } = useMemo(() => buildCategoryCollections(categories), [categories]);

  const activeCategory = useMemo(() => {
    if (source !== 'category') return null;
    return categories.find(
      (category) =>
        resolveCategoryToken(category) === categorySlug ||
        String(category.id) === categorySlug
    ) || null;
  }, [categories, categorySlug, source]);

  const activeBrand = useMemo(
    () => brands.find((brand) => String(brand.slug || brand.id) === deferredParams.brand) || null,
    [brands, deferredParams.brand]
  );

  const childCategories = useMemo(() => {
    if (!activeCategory) return [];
    return sortCategories(
      categories.filter(
        (category) => String(category.parentId || category.parent?.id || '') === String(activeCategory.id || '')
      )
    );
  }, [activeCategory, categories]);

  const childCategoryCounts = useMemo(
    () => Object.fromEntries(
      (listing?.facets?.childCategories || []).flatMap((facet) => {
        const keys = [facet.slug, facet.id]
          .map((value) => normalizeSearchText(String(value || '')))
          .filter(Boolean);
        return keys.map((key) => [key, facet.count || 0]);
      })
    ),
    [listing?.facets?.childCategories]
  );

  const minPrice = numberOrNull(deferredParams.minPrice);
  const maxPrice = numberOrNull(deferredParams.maxPrice);
  const priceFilter = minPrice !== null && maxPrice !== null && minPrice > maxPrice
    ? { min: maxPrice, max: minPrice }
    : { min: minPrice, max: maxPrice };
  const priceBounds = {
    min: Math.round(Number(listing?.facets?.price?.minMinor || 0) / 100),
    max: Math.round(Number(listing?.facets?.price?.maxMinor || 0) / 100)
  };

  const totalItems = Number(listing?.totalItems || 0);
  const totalPages = Math.max(1, Number(listing?.totalPages || 0));
  const safePage = Math.min(Math.max(1, Number(listing?.page || 0) + 1), totalPages);
  const scopeCategoryLabel = normalizedScope
    ? categoryByNormalizedToken[normalizedScope]?.name || normalizedScope
    : '';
  const searchResults = {
    list: products,
    appliedQuery: listing?.appliedQuery || normalizedQuery,
    correctionApplied: Boolean(listing?.correction)
  };
  const searchCorrectionNote = (() => {
    if (!normalizedQuery) return '';
    if (normalizedOriginal && normalizedOriginal !== normalizedQuery) {
      return `Показываем результаты для “${deferredParams.query}”. Ваш запрос: “${deferredParams.original}”.`;
    }
    if (listing?.correction) {
      return `Показываем результаты для “${listing.correction}”. Ваш запрос: “${deferredParams.query}”.`;
    }
    return '';
  })();

  const activeFilters = [];
  if (deferredParams.brand) {
    activeFilters.push({ key: 'brand', label: `Бренд: ${activeBrand?.name || deferredParams.brand}` });
  }
  if (deferredParams.bedSize) {
    activeFilters.push({ key: 'bedSize', label: bedSizes.find(({ key }) => key === deferredParams.bedSize)?.label || 'Размер' });
  }
  if (deferredParams.fabric) {
    activeFilters.push({ key: 'fabric', label: fabrics.find(({ key }) => key === deferredParams.fabric)?.label || 'Ткань' });
  }
  if (normalizedScope) {
    activeFilters.push({ key: 'scope', label: `Категория: ${scopeCategoryLabel}` });
  }
  if (priceFilter.min !== null || priceFilter.max !== null) {
    const parts = [];
    if (priceFilter.min !== null) parts.push(`от ${priceFilter.min.toLocaleString('ru-RU')} ₽`);
    if (priceFilter.max !== null) parts.push(`до ${priceFilter.max.toLocaleString('ru-RU')} ₽`);
    activeFilters.push({ key: 'price', label: `Цена ${parts.join(' ')}` });
  }
  if (deferredParams.inStock) activeFilters.push({ key: 'inStock', label: 'Только в наличии' });
  if (deferredParams.sale) activeFilters.push({ key: 'sale', label: 'Со скидкой' });

  const heading = source === 'category'
    ? activeCategory?.name || 'Каталог'
    : 'Каталог';
  const headingNote = source === 'category'
    ? activeCategory?.description || ''
    : normalizedQuery
    ? 'Подбираем товары по запросу и фильтрам. Сохраняйте ссылку: параметры уже в URL.'
    : 'Сначала оцените ассортимент, затем уточняйте фильтрами.';

  return {
    loading: directory.loading || listingLoading,
    error: listingError || directory.error,
    categories,
    brands,
    bedSizes,
    fabrics,
    saleAvailable: Number(listing?.facets?.saleCount || 0) > 0,
    products,
    navCategories,
    activeCategory,
    activeBrand,
    childCategories,
    childCategoryCounts,
    categoryByToken,
    categoryByNormalizedToken,
    params: deferredParams,
    scopeCategoryLabel,
    searchResults,
    baseProducts: products,
    filteredProducts: products,
    sortedProducts: products,
    pagedProducts: products,
    totalItems,
    totalPages,
    safePage,
    priceBounds,
    activeFilters,
    heading,
    headingNote,
    searchCorrectionNote,
    pageSize: PRODUCT_LIST_PAGE_SIZE,
    itemsLabel: formatProductCount(totalItems)
  };
}
