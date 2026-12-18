import {
  getBeddingCollection,
  getListingCanonicalPath,
  getListingRobots,
  hasListingSeoVariant
} from './listing';

describe('listing seo policy', () => {
  it('keeps clean catalog and category URLs indexable', () => {
    expect(hasListingSeoVariant({ sort: 'bestMatch', page: 1 }, { source: 'catalog' })).toBe(false);
    expect(getListingRobots({ sort: 'bestMatch', page: 1 }, { source: 'catalog' })).toBeUndefined();
    expect(getListingCanonicalPath({ source: 'category', categorySlug: 'popular' })).toBe('/catalog');
    expect(hasListingSeoVariant({ sort: 'bestMatch', page: 2 }, { source: 'catalog' })).toBe(false);
    expect(getListingRobots({ sort: 'bestMatch', page: 2 }, { source: 'catalog' })).toBeUndefined();
  });

  it('marks filtered, searched, and sorted URLs as noindex follow', () => {
    expect(getListingRobots({ query: 'сатин', sort: 'bestMatch' }, { source: 'catalog' })).toBe('noindex,follow');
    expect(getListingRobots({ brand: 'cozy-home', sort: 'bestMatch' }, { source: 'catalog' })).toBe('noindex,follow');
    expect(getListingRobots({ sort: 'priceAsc' }, { source: 'catalog' })).toBe('noindex,follow');
    expect(getListingRobots({ page: 2, query: 'сатин' }, { source: 'catalog' })).toBe('noindex,follow');
    expect(getListingRobots({ page: 2, brand: 'cozy-home' }, { source: 'catalog' })).toBe('noindex,follow');
  });

  it('retains page for clean pagination canonicals', () => {
    expect(getListingCanonicalPath({ source: 'catalog', params: { page: 2 } })).toBe('/catalog?page=2');
    expect(getListingCanonicalPath({ source: 'category', categorySlug: 'new', params: { page: 3 } })).toBe('/category/new?page=3');
    expect(getListingCanonicalPath({ source: 'category', categorySlug: 'popular', params: { page: 4 } })).toBe('/catalog?page=4');
  });

  it('encodes category slugs and canonicalizes variants to the base without page', () => {
    const categorySlug = 'постельное бельё';
    expect(getListingCanonicalPath({ source: 'category', categorySlug })).toBe(
      `/category/${encodeURIComponent(categorySlug)}`
    );
    expect(getListingCanonicalPath({ source: 'category', categorySlug: 'new', params: { page: 2 } })).toBe('/category/new?page=2');
    expect(getListingCanonicalPath({ source: 'catalog', params: { query: 'сатин', page: 2 } })).toBe('/catalog');
    expect(getListingCanonicalPath({ source: 'category', categorySlug: 'new', params: { sort: 'priceAsc', page: 2 } })).toBe('/category/new');
  });

  it('returns curated bedding collections only for the kpb category with one exact filter', () => {
    const options = { source: 'category', categorySlug: 'kpb' };
    expect(getBeddingCollection({ fabric: 'sateen' }, options)).toMatchObject({ key: 'fabric', value: 'sateen' });
    expect(getBeddingCollection({ bedSize: 'euro' }, options)).toMatchObject({ key: 'bedSize', value: 'euro' });
    expect(getBeddingCollection({ bedSize: 'single-and-half' }, options)).toMatchObject({ key: 'bedSize', value: 'single-and-half' });
    expect(getBeddingCollection({ fabric: 'sateen' }, { source: 'catalog' })).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen' }, { source: 'category', categorySlug: 'new' })).toBeUndefined();
    expect(getBeddingCollection({}, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', bedSize: 'euro' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', minPrice: '1000' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', maxPrice: '5000' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', query: 'сатин' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', brand: 'cozy-home' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', sort: 'priceAsc' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', inStock: true }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'unknown' }, options)).toBeUndefined();
    expect(getBeddingCollection({ fabric: 'sateen', sort: 'bestMatch', page: 2 }, options)).toMatchObject({ key: 'fabric', value: 'sateen' });
  });

  it('uses curated collection paths for canonicals and keeps noindex on uncurated variants', () => {
    const options = { source: 'category', categorySlug: 'kpb' };
    expect(hasListingSeoVariant({ fabric: 'sateen' }, options)).toBe(false);
    expect(getListingRobots({ fabric: 'sateen' }, options)).toBeUndefined();
    expect(getListingCanonicalPath({ ...options, params: { fabric: 'sateen', page: 2 } })).toBe('/category/kpb?fabric=sateen&page=2');
    expect(getListingCanonicalPath({ ...options, params: { fabric: 'sateen' } })).toBe('/category/kpb?fabric=sateen');
    expect(hasListingSeoVariant({ fabric: 'sateen', bedSize: 'euro' }, options)).toBe(true);
    expect(getListingRobots({ fabric: 'sateen', bedSize: 'euro' }, options)).toBe('noindex,follow');
    expect(getListingRobots({ fabric: 'unknown' }, options)).toBe('noindex,follow');
    expect(getListingCanonicalPath({ ...options, params: { fabric: 'unknown', page: 2 } })).toBe('/category/kpb');
    expect(getListingCanonicalPath({ ...options, params: { fabric: 'sateen', minPrice: '1000', page: 2 } })).toBe('/category/kpb');
  });
});
