import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordPaymentSession, trackReturnedPurchase } from './paymentAnalytics';

const order = {
  id: 'sample-order-id',
  totalAmount: { amount: 1050000, currency: 'RUB' },
  items: [
    {
      productId: 'p1',
      variantId: 'v1',
      unitPrice: { amount: 1050000, currency: 'RUB' },
      quantity: 1,
      productName: 'Cotton',
    },
  ],
};

const paid = { ...order, status: 'PAID' };

const purchases = () =>
  (window.dataLayer || []).filter((e) => e?.ecommerce?.purchase);

describe('payment conversion analytics', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.dataLayer = [];
  });

  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.dataLayer = [];
  });

  it('emits a single purchase when a paid order returns', () => {
    recordPaymentSession(
      { ...order, status: 'PENDING' },
      { confirmationType: 'REDIRECT', confirmationUrl: 'https://yookassa.ru/checkout/example' },
      'checkout',
    );

    trackReturnedPurchase(paid);
    trackReturnedPurchase(paid);

    const found = purchases();
    expect(found).toHaveLength(1);

    const purchase = found[0].ecommerce.purchase;
    expect(purchase.actionField.revenue).toBe(10500);
    expect(purchase.products).toHaveLength(1);
    expect(purchase.products[0].id).toBe('v1');
    expect(purchase.products[0].price).toBe(10500);
    expect(purchase.products[0].quantity).toBe(1);
    expect(found[0].ecommerce.currencyCode).toBe('RUB');
  });

  it('never emits a purchase when only a historical paid order is opened', () => {
    trackReturnedPurchase(paid);

    expect(purchases()).toHaveLength(0);
  });
});
