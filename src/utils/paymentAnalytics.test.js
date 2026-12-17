// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordPaymentSession, trackReturnedPurchase, trackPaymentStart } from './paymentAnalytics';
import { trackEcommerce, trackGoal, trackParams } from './metrika';
import { canPayOrder, hasRedirectPaymentSession } from './payment';
import { getOrderTimeline, getOrderTrackingInfo } from './orderStatus';

vi.mock('./metrika', () => ({
  METRIKA_GOALS: {
    PAYMENT_SESSION_SUCCESS: 'payment_session_success',
    PAYMENT_SESSION_FAILURE: 'payment_session_failure',
    PAYMENT_METHOD_START: 'payment_method_start',
    PURCHASE: 'purchase'
  },
  trackParams: vi.fn(),
  trackGoal: vi.fn(),
  trackEcommerce: vi.fn()
}));

const order = { id: 'sample', status: 'PENDING', items: [] };
const redirect = { confirmationType: 'REDIRECT', confirmationUrl: 'https://yookassa.ru/checkout/example' };

describe('payment lifecycle', () => {
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('records one browser purchase only after an initiated payment returns paid', () => {
    const paid = { ...order, status: 'PAID' };
    trackReturnedPurchase(paid);
    expect(trackEcommerce).not.toHaveBeenCalled();
    expect(recordPaymentSession(order, redirect, 'checkout')).toBe(true);
    expect(trackGoal).toHaveBeenCalledWith('payment_session_success', expect.any(Object));
    trackReturnedPurchase(order);
    expect(trackEcommerce).not.toHaveBeenCalled();
    trackReturnedPurchase(paid);
    trackReturnedPurchase(paid);
    recordPaymentSession(order, redirect, 'order');
    trackReturnedPurchase(paid);
    expect(trackEcommerce).toHaveBeenCalledTimes(1);
    expect(trackGoal.mock.calls.filter(([name]) => name === 'purchase')).toHaveLength(1);
  });

  it('records the submitted choice and carries it through a browser return', () => {
    trackPaymentStart('SBERPAY', 'checkout');
    expect(trackParams).toHaveBeenCalledWith({ checkout_payment_method: 'sberpay' });
    expect(trackGoal).toHaveBeenCalledWith('payment_method_start', { source: 'checkout', payment_method: 'sberpay' });
    recordPaymentSession(order, redirect, 'checkout', 'SBERPAY');
    trackReturnedPurchase({ ...order, status: 'PAID' });
    expect(trackGoal).toHaveBeenCalledWith('purchase', expect.objectContaining({ payment_method: 'sberpay' }));
    expect(trackGoal).not.toHaveBeenCalledWith('purchase_paid', expect.anything());
  });

  it('does not carry an earlier SBP choice into a standard widget payment', () => {
    recordPaymentSession(order, redirect, 'checkout', 'SBP');
    recordPaymentSession(order, { confirmationType: 'EMBEDDED', confirmationToken: 'fixture' }, 'order');
    trackReturnedPurchase({ ...order, status: 'PAID' });
    expect(trackGoal).toHaveBeenCalledWith('purchase', expect.objectContaining({ payment_method: null }));
  });

  it('rejects unusable sessions and does not infer a payment from a receipt visit', () => {
    for (const confirmationUrl of ['', 'http://yookassa.ru/', 'https://yookassa.ru.example.test/']) {
      expect(hasRedirectPaymentSession({ confirmationUrl })).toBe(false);
    }
    expect(recordPaymentSession(order, {}, 'order')).toBe(false);
    expect(trackGoal).toHaveBeenCalledWith('payment_session_failure', expect.any(Object));
    trackReturnedPurchase({ ...order, status: 'PAID' });
    expect(trackEcommerce).not.toHaveBeenCalled();
  });

  it('keeps fulfilment, cancellation and refund states separate from payment', () => {
    expect(canPayOrder(order)).toBe(true);
    expect(canPayOrder({ ...order, paymentSummary: { status: 'COMPLETED' } })).toBe(false);
    for (const status of ['PROCESSING', 'PAID', 'SHIPPED', 'READY_FOR_PICKUP', 'RECEIVED', 'DELIVERED', 'REFUNDED', 'CANCELLED']) {
      expect(canPayOrder({ ...order, status })).toBe(false);
    }
    expect(getOrderTimeline({ status: 'PAID' }).map((step) => step.done)).toEqual([true, true, false, false]);
    expect(getOrderTimeline({ status: 'CANCELLED' }).map((step) => step.key)).toEqual(['created', 'cancelled']);
    expect(getOrderTrackingInfo({ trackingUrl: 'https://carrier.example.test/parcels/1' }).url).toContain('carrier.');
    expect(getOrderTrackingInfo({ trackingUrl: 'invalid' }).url).toBe('');
  });
});
