export const ORDER_STATUS_LABELS = {
  PENDING: 'Ожидает оплаты',
  PROCESSING: 'В обработке',
  SHIPPED: 'Передан в доставку',
  READY_FOR_PICKUP: 'Готов к выдаче',
  RECEIVED: 'Получен',
  COMPLETED: 'Получен',
  PAID: 'Оплачен',
  DELIVERED: 'Доставлен',
  CANCELLED: 'Отменён',
  REFUNDED: 'Возврат выполнен',
};

const ORDER_STATUS_META = {
  PENDING: {
    label: 'Ожидает оплаты',
    businessLabel: 'Нужно оплатить',
    tone: 'amber',
    progress: 0
  },
  PROCESSING: {
    label: 'В обработке',
    businessLabel: 'В обработке',
    tone: 'sky',
    progress: 1
  },
  PAID: {
    label: 'Оплачен',
    businessLabel: 'Оплата получена',
    tone: 'emerald',
    progress: 2
  },
  SHIPPED: { label: 'Передан в доставку', businessLabel: 'В пути', tone: 'sky', progress: 3 },
  READY_FOR_PICKUP: { label: 'Готов к выдаче', businessLabel: 'Готов к выдаче', tone: 'sky', progress: 3 },
  COMPLETED: { label: 'Получен', businessLabel: 'Получен', tone: 'emerald', progress: 4 },
  RECEIVED: { label: 'Получен', businessLabel: 'Получен', tone: 'emerald', progress: 4 },
  DELIVERED: {
    label: 'Доставлен',
    businessLabel: 'Получен',
    tone: 'emerald',
    progress: 4
  },
  CANCELLED: {
    label: 'Отменён',
    businessLabel: 'Заказ отменён',
    tone: 'neutral',
    progress: 0
  },
  REFUNDED: {
    label: 'Возврат выполнен',
    businessLabel: 'Возврат закрыт',
    tone: 'rose',
    progress: 4
  }
};

export function getOrderStatusMeta(status) {
  const normalized = status || 'PROCESSING';
  return (
    ORDER_STATUS_META[normalized] || {
      label: ORDER_STATUS_LABELS[normalized] || 'Уточняется',
      businessLabel: 'Статус уточняется',
      tone: 'neutral',
      progress: 1
    }
  );
}

export const formatOrderStatus = (status) => {
  return getOrderStatusMeta(status).label;
};

export function getOrderTrackingInfo(order) {
  if (!order) {
    return { url: '', number: '', carrier: '', label: '' };
  }

  const delivery = order.delivery || {};
  const shipping = order.shipping || {};
  const number =
    order.trackingNumber ||
    order.tracking_number ||
    order.deliveryTrackingNumber ||
    delivery.trackingNumber ||
    delivery.tracking_number ||
    shipping.trackingNumber ||
    '';
  const url =
    order.trackingUrl ||
    order.tracking_url ||
    order.deliveryTrackingUrl ||
    delivery.trackingUrl ||
    delivery.tracking_url ||
    shipping.trackingUrl ||
    '';
  const carrier =
    order.carrierName ||
    order.deliveryCarrier ||
    delivery.carrier ||
    shipping.carrier ||
    '';

  return {
    url: /^https?:\/\//i.test(url) ? url : '',
    number,
    carrier,
    label: number ? `Трек ${number}` : 'Отследить доставку'
  };
}

export function getOrderTimeline(order) {
  const status = order?.status || 'PROCESSING';
  const meta = getOrderStatusMeta(status);

  if (status === 'CANCELLED') {
    return [
      { key: 'created', title: 'Создан', done: true },
      { key: 'cancelled', title: 'Отменён', done: true }
    ];
  }

  if (status === 'REFUNDED') {
    return [
      { key: 'created', title: 'Создан', done: true },
      { key: 'paid', title: 'Оплата', done: true },
      { key: 'return', title: 'Возврат', done: true }
    ];
  }

  return [
    { key: 'created', title: 'Создан', done: true },
    { key: 'paid', title: 'Оплата', done: meta.progress >= 2 || order?.paymentSummary?.status === 'COMPLETED' },
    { key: 'manager', title: status === 'READY_FOR_PICKUP' ? 'Готов к выдаче' : 'Передача в доставку', done: meta.progress >= 3 },
    { key: 'delivery', title: 'Получение', done: meta.progress >= 4 }
  ];
}
