// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildEcommerceProduct,
  getAttributionSnapshot,
  sanitizeAnalyticsParams,
  trackProductList
} from './metrika';

describe('metrika analytics helpers', () => {
  afterEach(() => {
    delete window.dataLayer;
    delete window.__cozyhomeMetrikaWarningShown;
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('preserves numeric Yandex IDs across navigation while filtering contact data', () => {
    const metrikaClientId = '1786560123456789012';
    const yclid = '12345678901234567890';
    window.localStorage.setItem('cozyhome.analytics.metrikaClientId', metrikaClientId);
    window.history.replaceState(null, '', `/catalog?yclid=${yclid}&utm_campaign=bedding&utm_term=%2B79990000000`);

    expect(getAttributionSnapshot()).toMatchObject({ metrikaClientId, yclid, utm: { utm_campaign: 'bedding' } });
    expect(getAttributionSnapshot().utm).not.toHaveProperty('utm_term');

    window.history.replaceState(null, '', '/checkout');
    expect(getAttributionSnapshot()).toMatchObject({ metrikaClientId, yclid });
    expect(sanitizeAnalyticsParams({ phone: metrikaClientId, search_query: yclid })).toEqual({});
  });

  it('drops malformed dedicated attribution values but keeps UTM campaign data', () => {
    window.localStorage.setItem('cozyhome.analytics.metrikaClientId', '+7 (999) 000-00-00');
    window.history.replaceState(null, '', '/catalog?yclid=buyer%40example.test&utm_campaign=bedding');

    const snapshot = getAttributionSnapshot();

    expect(snapshot).not.toHaveProperty('metrikaClientId');
    expect(snapshot).not.toHaveProperty('yclid');
    expect(snapshot.utm).toMatchObject({ utm_campaign: 'bedding' });

    window.history.replaceState(null, '', '/catalog?yclid=123456789012345678901&utm_campaign=bedding');
    expect(getAttributionSnapshot()).not.toHaveProperty('yclid');
    expect(getAttributionSnapshot().utm).toMatchObject({ utm_campaign: 'bedding' });
  });

  it('drops contact and credential-like values but keeps marketing dimensions', () => {
    const payload = sanitizeAnalyticsParams({
      route_id: 'product',
      list_name: 'catalog_results',
      customer_name: 'Jane Customer',
      receiptEmail: 'buyer@example.test',
      phone: '+79990000000',
      public_token: 'abc',
      nested: {
        utm_source: 'direct',
        address: 'private'
      }
    });

    expect(payload).toEqual({
      route_id: 'product',
      list_name: 'catalog_results',
      nested: {
        utm_source: 'direct'
      }
    });
  });

  it('builds ecommerce product fields without customer PII', () => {
    const product = buildEcommerceProduct(
      {
        id: 'product-1',
        name: 'Комплект сатин',
        brand: { name: 'Cozyhome' },
        category: { name: 'Постельное белье' },
        selectedVariant: { id: 'variant-1', name: 'Евро', price: '3990.00' }
      },
      {
        quantity: 2,
        listName: 'catalog_results',
        position: 3
      }
    );

    expect(product).toMatchObject({
      id: 'product-1',
      name: 'Комплект сатин',
      brand: 'Cozyhome',
      category: 'Постельное белье',
      variant: 'Евро',
      price: 3990,
      quantity: 2,
      list: 'catalog_results',
      position: 3
    });
  });

  it('pushes product impressions into dataLayer', () => {
    trackProductList(
      [
        { id: 'p1', name: 'Product 1', price: 1000 },
        { id: 'p2', name: 'Product 2', price: 2000 }
      ],
      { listName: 'home_featured', pageType: 'home' }
    );

    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0]).toEqual({
      ecommerce: {
        currencyCode: 'RUB',
        impressions: [
          expect.objectContaining({ id: 'p1', name: 'Product 1', list: 'home_featured', position: 1 }),
          expect.objectContaining({ id: 'p2', name: 'Product 2', list: 'home_featured', position: 2 })
        ]
      }
    });
  });
});
