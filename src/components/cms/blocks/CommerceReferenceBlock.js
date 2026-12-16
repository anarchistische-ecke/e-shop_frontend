import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../../ProductCard';
import ShopTheLook from '../../home/ShopTheLook';
import ResponsiveImage from '../../media/ResponsiveImage';
import CmsStorefrontCollectionRail from '../CmsStorefrontCollectionRail';
import FeatureListBlock from './FeatureListBlock';
import { Card } from '../../ui';
import {
  CmsAction,
  CmsRichText,
  CmsSectionHeading,
  getCmsLayoutVariant,
  resolveMediaUrl,
  getSurfaceToneClass,
} from '../cmsBlockShared';
import { useProductDirectoryData } from '../../../features/product-list/data';
import { resolveCategoryToken, sortCategories } from '../../../features/product-list/selectors';
import { buildCategoryListingHref } from '../../../features/product-list/url';
import { getPrimaryImageMedia, getPrimaryImageUrl, resolveImageUrl } from '../../../utils/product';
import { METRIKA_GOALS, trackGoal, trackProductList } from '../../../utils/metrika';

const COLLECTION_REFERENCE_KINDS = new Set([
  'collection',
  'collection_key',
  'cms_collection',
  'storefront_collection',
]);
const PRODUCT_REFERENCE_KINDS = new Set(['product', 'product_id', 'product_slug']);
const CATEGORY_REFERENCE_KINDS = new Set(['category', 'category_id', 'category_slug']);
const BRAND_REFERENCE_KINDS = new Set(['brand', 'brand_id', 'brand_slug']);

function normalizeReferenceKind(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_');
}

function readReferenceKind(item = {}) {
  return normalizeReferenceKind(item.referenceKind || item.reference_kind);
}

function readReferenceKey(item = {}) {
  return String(
    item.referenceKey ||
      item.reference_key ||
      item.collectionKey ||
      item.collection_key ||
      item.entityKey ||
      item.entity_key ||
      item.key ||
      ''
  ).trim();
}

function normalizeItems(section = {}) {
  return Array.isArray(section.items) ? section.items : [];
}

function readCollectionKeys(section = {}) {
  const keys = new Set();
  const addKey = (value) => {
    const key = String(value || '').trim();
    if (key) {
      keys.add(key);
    }
  };

  addKey(section.collectionKey || section.collection_key);
  addKey(section.storefrontCollectionKey || section.storefront_collection_key);
  if (Array.isArray(section.collectionKeys)) {
    section.collectionKeys.forEach(addKey);
  }
  if (Array.isArray(section.collection_keys)) {
    section.collection_keys.forEach(addKey);
  }

  normalizeItems(section).forEach((item) => {
    const kind = readReferenceKind(item);
    const key = readReferenceKey(item);
    if (COLLECTION_REFERENCE_KINDS.has(kind) || (!kind && key)) {
      addKey(key);
    }
  });

  return Array.from(keys);
}

function normalizeLookupValue(value = '') {
  return String(value || '').trim().toLowerCase();
}

function findProduct(products, referenceKey, referenceKind) {
  const normalizedKey = normalizeLookupValue(referenceKey);
  if (!normalizedKey) {
    return null;
  }

  return products.find((product) => {
    const productId = normalizeLookupValue(product?.id);
    const productSlug = normalizeLookupValue(product?.slug);

    if (referenceKind === 'product_id') {
      return productId === normalizedKey;
    }
    if (referenceKind === 'product_slug') {
      return productSlug === normalizedKey;
    }

    return productId === normalizedKey || productSlug === normalizedKey;
  }) || null;
}

function findCategory(categories, referenceKey, referenceKind) {
  const normalizedKey = normalizeLookupValue(referenceKey);
  if (!normalizedKey) {
    return null;
  }

  return categories.find((category) => {
    const categoryId = normalizeLookupValue(category?.id);
    const categorySlug = normalizeLookupValue(category?.slug);

    if (referenceKind === 'category_id') {
      return categoryId === normalizedKey;
    }
    if (referenceKind === 'category_slug') {
      return categorySlug === normalizedKey;
    }

    return categoryId === normalizedKey || categorySlug === normalizedKey;
  }) || null;
}

function findBrand(brands, referenceKey, referenceKind) {
  const normalizedKey = normalizeLookupValue(referenceKey);
  if (!normalizedKey) return null;
  return brands.find((brand) => {
    const brandId = normalizeLookupValue(brand?.id);
    const brandSlug = normalizeLookupValue(brand?.slug);
    if (referenceKind === 'brand_id') return brandId === normalizedKey;
    if (referenceKind === 'brand_slug') return brandSlug === normalizedKey;
    return brandId === normalizedKey || brandSlug === normalizedKey;
  }) || null;
}

function stripHtml(value = '') {
  if (!value || typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function CategoryReferenceCard({ category, products, item, compact = false }) {
  const title = item?.title || category?.name || 'Категория';
  const description = item?.description || category?.description || category?.summary || '';
  const categoryToken = resolveCategoryToken(category);
  const fallbackProduct = products.find((candidate) => candidate?.category === categoryToken);
  const configuredMedia = [item?.image, category?.media, category?.image, category?.coverImage]
    .find((media) => resolveMediaUrl(media));
  const configuredImage = resolveMediaUrl(configuredMedia) || resolveImageUrl(category?.imageUrl || category?.coverImageUrl);
  const imageUrl = configuredImage || getPrimaryImageUrl(fallbackProduct);
  const imageMedia = configuredImage ? configuredMedia : getPrimaryImageMedia(fallbackProduct);
  const href = item?.url || buildCategoryListingHref(categoryToken);

  if (compact) {
    return (
      <Link
        to={href}
        onClick={() => trackGoal(METRIKA_GOALS.CATEGORY_NAV_CLICK, { category: categoryToken, source: 'home_category_tiles' })}
        className="focus-ring-soft flex min-h-[4.5rem] min-w-0 items-center gap-2.5 overflow-hidden rounded-lg border border-ink/10 bg-white pr-2 text-sm font-semibold text-primary hover:border-primary/40 sm:min-h-[5.5rem]"
      >
        {imageUrl ? (
          <span aria-hidden="true" className="relative w-[34%] max-w-20 shrink-0 self-stretch overflow-hidden bg-sand/60">
            <ResponsiveImage media={imageMedia} src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" sizes="(min-width: 640px) 80px, 64px" loading="lazy" />
          </span>
        ) : null}
        <span className={imageUrl ? 'min-w-0 break-words' : 'min-w-0 break-words pl-3'}>{title}</span>
      </Link>
    );
  }

  return (
    <Card
      as={Link}
      to={href}
      variant="outline"
      padding="none"
      interactive
      className="group block h-full overflow-hidden rounded-[24px] border-0 bg-transparent shadow-none"
    >
      <div className="flex h-full flex-col">
        <div className="relative overflow-hidden border-b border-ink/10 bg-sand/45">
          <div className="relative pt-[68%]">
            {imageUrl ? (
              <ResponsiveImage
                media={imageMedia}
                src={imageUrl}
                alt={category?.image?.alt || title}
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                sizes="(min-width: 1024px) 22rem, (min-width: 640px) 46vw, 92vw"
                loading="lazy"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center px-3 text-center text-xs text-muted">
                Фото раздела появится позже
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 p-4">
          {item?.label ? (
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.18em] text-primary/85">
              {item.label}
            </p>
          ) : null}
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {description ? <p className="line-clamp-3 text-sm leading-6 text-muted">{description}</p> : null}
          <span className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary">
            Открыть раздел →
          </span>
        </div>
      </div>
    </Card>
  );
}

function BrandReferenceCard({ brand, products, item }) {
  const title = item?.title || brand?.name || 'Бренд';
  const brandKey = String(brand?.slug || brand?.id || '').trim();
  const product = products.find((candidate) => {
    const productBrand = candidate?.brand?.slug || candidate?.brand?.id || candidate?.brand;
    return normalizeLookupValue(productBrand) === normalizeLookupValue(brandKey);
  });
  const directMedia = brand?.media || brand?.image || null;
  const imageUrl = resolveImageUrl(
    directMedia?.url || brand?.imageUrl || getPrimaryImageUrl(product)
  );
  const imageMedia = directMedia || getPrimaryImageMedia(product);
  const href = item?.url || `/catalog?brand=${encodeURIComponent(brandKey)}`;

  return (
    <Card
      as={Link}
      to={href}
      variant="outline"
      padding="none"
      interactive
      className="group block h-full overflow-hidden rounded-[24px]"
    >
      {imageUrl ? (
        <div className="relative overflow-hidden bg-sand/45 pt-[58%]">
          <ResponsiveImage
            media={imageMedia}
            src={imageUrl}
            alt={directMedia?.alt || title}
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            sizes="(min-width: 1024px) 22rem, (min-width: 640px) 46vw, 92vw"
            loading="lazy"
          />
        </div>
      ) : null}
      <div className="space-y-2 p-5">
        <h3 className="text-lg font-semibold text-ink">{title}</h3>
        {(item?.description || brand?.description) ? (
          <p className="text-sm leading-6 text-muted">
            {item?.description || brand?.description}
          </p>
        ) : null}
        <span className="inline-flex min-h-11 items-center text-sm font-medium text-primary">
          Смотреть товары →
        </span>
      </div>
    </Card>
  );
}

function CommerceSectionShell({ section, children, testId, editorial = false }) {
  const hasHeading = section?.eyebrow || section?.title || section?.body;

  if (editorial) {
    return (
      <section id={section.anchorId || undefined} data-testid={testId} className="space-y-2 border-t border-ink/10 pt-3 sm:space-y-3 sm:pt-4">
        {hasHeading || section.primaryCtaLabel || section.secondaryCtaLabel ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              {section.title ? <h2 className="font-display text-[1.375rem] font-medium leading-tight sm:text-[1.8rem]">{section.title}</h2> : null}
              {section.body ? <CmsRichText html={section.body} className="mt-1 max-w-[64ch] text-sm text-muted" /> : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-3">
              <CmsAction label={section.primaryCtaLabel} url={section.primaryCtaUrl} variant="ghost" className="justify-start !px-0 text-primary underline decoration-primary/25 underline-offset-4" />
              <CmsAction label={section.secondaryCtaLabel} url={section.secondaryCtaUrl} variant="ghost" className="justify-start !px-0 text-primary underline decoration-primary/25 underline-offset-4" />
            </div>
          </div>
        ) : null}
        {children}
      </section>
    );
  }

  return (
    <section id={section.anchorId || undefined} data-testid={testId} className="space-y-4">
      {hasHeading ? (
        <div className={`rounded-[24px] p-5 sm:p-6 ${getSurfaceToneClass(section.styleVariant)}`}>
          <CmsSectionHeading
            eyebrow={section.eyebrow}
            title={section.title}
            description={section.body}
          />
          {(section.primaryCtaLabel || section.secondaryCtaLabel) ? (
            <div className="mt-5 flex flex-wrap gap-3">
              <CmsAction label={section.primaryCtaLabel} url={section.primaryCtaUrl} />
              <CmsAction
                label={section.secondaryCtaLabel}
                url={section.secondaryCtaUrl}
                variant="secondary"
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function getReferenceListClass(section, referenceType = 'generic') {
  const layoutVariant = getCmsLayoutVariant(section?.layoutVariant);
  if (layoutVariant === 'rail') {
    return 'flex gap-4 overflow-x-auto pb-2 pr-4 snap-x snap-mandatory';
  }
  if (referenceType === 'product') {
    if (layoutVariant === 'full') {
      return 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4';
    }
    return 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4';
  }
  if (layoutVariant === 'full') {
    return 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4';
  }
  return 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';
}

function getReferenceItemClass(section) {
  return getCmsLayoutVariant(section?.layoutVariant) === 'rail'
    ? 'w-[82vw] max-w-[20rem] flex-none snap-start sm:w-[18rem]'
    : '';
}

function ProductReferenceList({ section, page }) {
  const { products = [], loading } = useProductDirectoryData();
  const pageReferenceCards = page?.productReferenceCards;
  const isHome = page?.template === 'home';
  const resolvedProducts = useMemo(
    () =>
      normalizeItems(section).flatMap((item) => {
        const kind = readReferenceKind(item);
        const key = readReferenceKey(item);
        if (!key || (kind && !PRODUCT_REFERENCE_KINDS.has(kind))) return [];
        const product = findProduct(products, key, kind) ||
          (Array.isArray(pageReferenceCards) ? findProduct(pageReferenceCards, key, kind) : null);
        if (!product || (isHome && (product.isActive === false || Number(product.stock ?? product.stockQuantity) === 0))) return [];
        return [{ product, item }];
      }),
    [isHome, products, pageReferenceCards, section]
  );
  const listName = `cms_${String(section?.key || section?.slug || section?.anchorId || section?.title || page?.slug || 'products')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')}`;

  useEffect(() => {
    if (!resolvedProducts.length) return;
    trackProductList(resolvedProducts.map(({ product }) => product), {
      listName,
      pageType: page?.slug || 'cms'
    });
  }, [listName, page?.slug, resolvedProducts]);

  if (!resolvedProducts.length && !loading) {
    return isHome ? null : <FeatureListBlock section={section} />;
  }

  if (section?.layoutVariant === 'shop_the_look') {
    const imageUrl =
      resolveMediaUrl(section.image || section.imageUrl) ||
      getPrimaryImageUrl(resolvedProducts[0]?.product);

    return (
        <ShopTheLook
          title={section.title || 'Готовый образ'}
          description={stripHtml(section.body || section.description || '')}
          imageUrl={imageUrl}
          imageMedia={resolveMediaUrl(section.image || section.imageUrl) ? null : getPrimaryImageMedia(resolvedProducts[0]?.product)}
          products={resolvedProducts.map(({ product }) => product)}
        />
    );
  }

  return (
    <CommerceSectionShell section={section} editorial={page?.template === 'home'}>
      {resolvedProducts.length ? (
        <div className={page?.template === 'home' && section.layoutVariant !== 'rail' ? 'page-grid--catalog' : getReferenceListClass(section, 'product')}>
          {resolvedProducts.map(({ product, item }, index) => (
            <div key={product.id || product.slug} className={getReferenceItemClass(section)}>
              <ProductCard
                product={product}
                deferThumbnails={page?.template === 'home'}
                priority={page?.template === 'home' && index < 2}
                imageSizes="(max-width: 767px) 48vw, (min-width: 1024px) 22rem, 46vw"
                listName={listName}
                position={index + 1}
                merchandisingTitle={isHome ? item.title : undefined}
                merchandisingLine={isHome ? item.description : undefined}
              />
            </div>
          ))}
        </div>
      ) : (
        <Card padding="lg" className="rounded-[24px] border border-dashed border-ink/10 bg-white/66 text-sm text-muted">
          Загружаем товары…
        </Card>
      )}
    </CommerceSectionShell>
  );
}

function CategoryReferenceList({ section, page }) {
  const { categories = [], products = [], loading } = useProductDirectoryData();
  const isHome = page?.template === 'home';
  const references = normalizeItems(section)
    .map((item) => ({
      item,
      kind: readReferenceKind(item),
      key: readReferenceKey(item),
    }))
    .filter(({ kind, key }) => key && (!kind || CATEGORY_REFERENCE_KINDS.has(kind)));

  const resolvedCategories = useMemo(
    () =>
      references
        .map(({ item, key, kind }) => {
          const category = findCategory(categories, key, kind);
          return category ? { category, item } : null;
        })
        .filter(Boolean),
    [categories, references]
  );

  const featuredTokens = new Set(resolvedCategories.map(({ category }) => resolveCategoryToken(category)));
  const otherCategories = isHome
    ? sortCategories(categories.filter((category) => (
      !category.parentId && category.isActive !== false && !featuredTokens.has(resolveCategoryToken(category))
    )))
    : [];
  const hasCatalogAction = section.primaryCtaLabel && section.primaryCtaUrl;

  if (!resolvedCategories.length && !otherCategories.length && !loading) {
    return <FeatureListBlock section={section} />;
  }

  return (
    <CommerceSectionShell
      section={section}
      testId={isHome ? 'home-category-grid' : undefined}
      editorial={isHome}
    >
      {resolvedCategories.length ? (
        <div className={isHome
          ? 'grid grid-cols-2 gap-2.5 lg:grid-cols-4'
          : getReferenceListClass(section, 'category')
        }>
          {resolvedCategories.map(({ category, item }) => (
            <div key={category.id || category.slug} className={isHome ? 'min-w-0 max-w-full' : getReferenceItemClass(section)}>
              <CategoryReferenceCard
                category={category}
                products={products}
                item={item}
                compact={isHome}
              />
            </div>
          ))}
        </div>
      ) : loading ? (
        <Card padding="lg" className="rounded-[24px] border border-dashed border-ink/10 bg-white/66 text-sm text-muted">
          Загружаем разделы…
        </Card>
      ) : null}
      {otherCategories.length > 0 && (!resolvedCategories.length || !hasCatalogAction) && (
        <nav aria-label="Другие разделы каталога" className="mt-2 flex flex-wrap gap-x-4">
          {otherCategories.map((category) => {
            const token = resolveCategoryToken(category);
            return (
              <Link key={token} to={buildCategoryListingHref(token)} className="focus-ring-soft flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">
                {category.name}
              </Link>
            );
          })}
        </nav>
      )}
    </CommerceSectionShell>
  );
}

function BrandReferenceList({ section }) {
  const { brands = [], products = [], loading } = useProductDirectoryData();
  const references = normalizeItems(section)
    .map((item) => ({
      item,
      kind: readReferenceKind(item),
      key: readReferenceKey(item),
    }))
    .filter(({ kind, key }) => key && (!kind || BRAND_REFERENCE_KINDS.has(kind)));
  const resolvedBrands = useMemo(
    () =>
      references
        .map(({ item, key, kind }) => {
          const brand = findBrand(brands, key, kind);
          return brand ? { brand, item } : null;
        })
        .filter(Boolean),
    [brands, references]
  );
  if (!resolvedBrands.length && !loading) return <FeatureListBlock section={section} />;
  return (
    <CommerceSectionShell section={section}>
      {resolvedBrands.length ? (
        <div className={getReferenceListClass(section, 'brand')}>
          {resolvedBrands.map(({ brand, item }) => (
            <div key={brand.id || brand.slug} className={getReferenceItemClass(section)}>
              <BrandReferenceCard brand={brand} products={products} item={item} />
            </div>
          ))}
        </div>
      ) : (
        <Card padding="lg" className="rounded-[24px] border border-dashed border-ink/10 bg-white/66 text-sm text-muted">
          Загружаем бренды…
        </Card>
      )}
    </CommerceSectionShell>
  );
}

function CollectionTeaser({ section }) {
  const collectionKeys = readCollectionKeys(section);

  if (!collectionKeys.length) {
    return <FeatureListBlock section={section} />;
  }

  return (
    <CommerceSectionShell section={section}>
      <CmsStorefrontCollectionRail collectionKeys={collectionKeys} layoutVariant={section.layoutVariant} />
    </CommerceSectionShell>
  );
}

function CommerceReferenceBlock({ page, section }) {
  if (section?.sectionType === 'collection_teaser' || section?.sectionType === 'collection_rail') {
    return <CollectionTeaser section={section} />;
  }
  if (section?.sectionType === 'category_reference_list') {
    return <CategoryReferenceList page={page} section={section} />;
  }
  if (section?.sectionType === 'product_reference_list') {
    return <ProductReferenceList page={page} section={section} />;
  }
  if (section?.sectionType === 'brand_reference_list') {
    return <BrandReferenceList section={section} />;
  }

  return <FeatureListBlock section={section} />;
}

export default CommerceReferenceBlock;
