import {
  getAllStorefrontRouteConfigs,
  matchStorefrontRoute
} from './routeConfig';

describe('storefront route config', () => {
  it('matches public SSR routes and extracts params', () => {
    expect(matchStorefrontRoute('/')).toMatchObject({
      route: { id: 'home', renderMode: 'ssr' },
      params: {}
    });

    expect(matchStorefrontRoute('/category/popular')).toMatchObject({
      route: { id: 'category', renderMode: 'ssr' },
      params: { slug: 'popular' }
    });

    expect(matchStorefrontRoute('/product/prod-1/linen-soft')).toMatchObject({
      route: { id: 'product', renderMode: 'ssr' },
      params: { id: 'prod-1', slug: 'linen-soft' }
    });

    expect(matchStorefrontRoute('/product/prod-1')).toMatchObject({
      route: { id: 'product', renderMode: 'ssr' },
      params: { id: 'prod-1' }
    });
  });

  it('marks private and transactional routes as csr-only', () => {
    expect(matchStorefrontRoute('/search').route).toMatchObject({
      id: 'search',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/checkout').route).toMatchObject({
      id: 'checkout',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/favorites').route).toMatchObject({
      id: 'favorites',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/subscribe').route).toMatchObject({
      id: 'subscribe',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/pay/public-token').route).toMatchObject({
      id: 'pay',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/manager/payment-link').route).toMatchObject({
      id: 'manager-payment-link',
      renderMode: 'csr'
    });
    expect(matchStorefrontRoute('/admin/products').route).toMatchObject({
      id: 'legacy-admin-redirect',
      renderMode: 'csr'
    });
  });

  it('routes eligible unmatched paths to the exact editorial lookup', () => {
    expect(matchStorefrontRoute('/info/%D0%9B%D1%91%D0%BD/')).toMatchObject({
      route: { id: 'editorial-page', renderMode: 'ssr' },
      params: { path: '/info/Лён/' }
    });
    expect(matchStorefrontRoute('/Info/Article').params.path).toBe('/Info/Article');
    expect(matchStorefrontRoute(`/${'x'.repeat(254)}`).route.id).toBe('editorial-page');
  });

  it.each([
    '/manager/unknown', '/HOME/unknown', '/api/unknown', '/assets/unknown', '/legal-assets/unknown',
    '/legal-docs/unknown', '/fonts/unknown', '/media/unknown', '/404',
    '/info/a%2Fb', '/info/a%5Cb', '/info/%252f', '/info/%2e%2e', '/info/a%0A',
    '/info/%ef', '/info//new', '//unknown', `/${'x'.repeat(255)}`
  ])('falls back to the 404 route without editorial lookup for %s', (path) => {
    expect(matchStorefrontRoute(path)).toMatchObject({
      route: { id: 'not-found', renderMode: 'ssr' },
      params: {}
    });
  });

  it('retains the wildcard renderer at the end of the route manifest', () => {
    expect(getAllStorefrontRouteConfigs().at(-1)).toMatchObject({
      id: 'not-found',
      path: '*',
      renderMode: 'ssr'
    });
  });
});
