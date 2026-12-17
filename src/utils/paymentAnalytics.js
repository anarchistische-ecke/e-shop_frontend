import { METRIKA_GOALS, trackEcommerce, trackGoal } from './metrika';
import { moneyToNumber } from './product';
import { hasEmbeddedPaymentSession, hasRedirectPaymentSession } from './payment';

const intentKey = (id) => 'payment-intent:' + id;
const maxAge = 24 * 60 * 60 * 1000;

export function recordPaymentSession(order, session, source) {
  const usable = hasEmbeddedPaymentSession(session) || hasRedirectPaymentSession(session);
  if (usable && order?.id) {
    try {
      window.sessionStorage.setItem(intentKey(order.id), String(Date.now()));
    } catch { /* A browser with storage disabled can still pay. */ }
  }
  trackGoal(usable ? METRIKA_GOALS.PAYMENT_SESSION_SUCCESS : METRIKA_GOALS.PAYMENT_SESSION_FAILURE, {
    source, payment_mode: session?.confirmationType || 'unknown'
  });
  return usable;
}

// A receipt opened from history is not a new conversion. The server reports purchase_paid independently.
export function trackReturnedPurchase(order) {
  if (!order?.id || !['PAID', 'PROCESSING', 'SHIPPED', 'READY_FOR_PICKUP', 'DELIVERED', 'RECEIVED', 'COMPLETED'].includes(order.status)) return;
  if (order.status !== 'PAID' && order.paymentSummary?.status !== 'COMPLETED') return;
  try {
    const key = intentKey(order.id);
    const started = Number(window.sessionStorage.getItem(key));
    if (!started) return;
    window.sessionStorage.removeItem(key);
    if (Date.now() - started > maxAge) return;
    const sent = 'payment-recorded:' + order.id;
    if (window.localStorage.getItem(sent)) return;
    window.localStorage.setItem(sent, '1');
  } catch { return; }

  const orderItems = Array.isArray(order.items) ? order.items : [];
  trackEcommerce('purchase', {
    orderId: order.id,
    revenue: moneyToNumber(order.totalAmount || order.total),
    currencyCode: 'RUB',
    coupon: order.promoCode || order.discountCode || '',
    products: orderItems.map((item) => ({
      id: item.variantId || item.productId || item.id,
      name: item.productName || item.name,
      variantName: item.variantName || item.sku,
      price: item.unitPrice || item.unitPriceAmount,
      quantity: item.quantity,
      discount: item.discountAmount
    }))
  });
  trackGoal(METRIKA_GOALS.PURCHASE, {
    order_id: order.id,
    total: Math.round(moneyToNumber(order.totalAmount || order.total)),
    items: orderItems.length,
  });
}
