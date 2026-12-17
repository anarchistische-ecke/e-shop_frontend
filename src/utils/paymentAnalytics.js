import { METRIKA_GOALS, trackEcommerce, trackGoal, trackParams } from './metrika';
import { moneyToNumber } from './product';
import { hasEmbeddedPaymentSession, hasRedirectPaymentSession } from './payment';

const intentKey = (id) => 'payment-intent:' + id;
const maxAge = 24 * 60 * 60 * 1000;

export function trackPaymentStart(method, source) {
  if (!method) return;
  const payment_method = method.toLowerCase();
  trackParams({ checkout_payment_method: payment_method });
  trackGoal(METRIKA_GOALS.PAYMENT_METHOD_START, { payment_method, source });
}

export function lastPaymentMethod(orderId) {
  try {
    return orderId ? window.sessionStorage.getItem(intentKey(orderId) + ':method')?.toUpperCase() : '';
  } catch { return ''; }
}

export function rememberPaymentMethod(orderId, method) {
  try {
    if (orderId && method) window.sessionStorage.setItem(intentKey(orderId) + ':method', method.toLowerCase());
  } catch { /* Payment also works without browser storage. */ }
}

export function recordPaymentSession(order, session, source, method) {
  const usable = hasEmbeddedPaymentSession(session) || hasRedirectPaymentSession(session);
  if (usable && order?.id) {
    try {
      if (hasEmbeddedPaymentSession(session)) window.sessionStorage.removeItem(intentKey(order.id) + ':method');
      else rememberPaymentMethod(order.id, method);
      window.sessionStorage.setItem(intentKey(order.id), String(Date.now()));
    } catch { /* A browser with storage disabled can still pay. */ }
  }
  trackGoal(usable ? METRIKA_GOALS.PAYMENT_SESSION_SUCCESS : METRIKA_GOALS.PAYMENT_SESSION_FAILURE, {
    source, payment_method: method?.toLowerCase(), payment_mode: session?.confirmationType || 'unknown'
  });
  return usable;
}

// A receipt opened from history is not a new conversion. The server reports purchase_paid independently.
export function trackReturnedPurchase(order) {
  if (!order?.id || !['PAID', 'PROCESSING', 'SHIPPED', 'READY_FOR_PICKUP', 'DELIVERED', 'RECEIVED', 'COMPLETED'].includes(order.status)) return;
  if (order.status !== 'PAID' && order.paymentSummary?.status !== 'COMPLETED') return;
  let paymentMethod;
  try {
    const key = intentKey(order.id);
    const started = Number(window.sessionStorage.getItem(key));
    if (!started) return;
    paymentMethod = window.sessionStorage.getItem(key + ':method');
    window.sessionStorage.removeItem(key + ':method');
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
    payment_method: paymentMethod,
    total: Math.round(moneyToNumber(order.totalAmount || order.total)),
    items: orderItems.length,
  });
}
