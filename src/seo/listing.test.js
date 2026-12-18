import {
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
});
