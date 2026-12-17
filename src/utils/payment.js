export const FALLBACK_PAYMENT_CONFIG = {
  enabled: true,
  providerCode: 'GENERIC',
  providerName: 'Онлайн-оплата',
  methodSummary: 'банковская карта',
  checkoutDescription:
    'Оплата на защищённой странице платёжного партнёра. Данные карты не хранятся в браузере магазина.',
  resumePaymentLabel: 'Продолжить оплату',
  confirmationMode: 'REDIRECT',
  supportsEmbedded: false,
  widgetScriptUrl: 'https://yookassa.ru/checkout-widget/v1/checkout-widget.js',
  methods: ['CARD', 'SBP'],
  methodSelection: false,
  fullPrepayment: true,
  splitPaymentsEnabled: false,
  cashOnDeliveryEnabled: false,
  fiscalConfig: null
};

function safeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeConfirmationMode(value) {
  return safeString(value).toUpperCase() === 'EMBEDDED' ? 'EMBEDDED' : 'REDIRECT';
}

export function normalizePaymentConfig(config = {}) {
  const providerName =
    safeString(config.providerName) || FALLBACK_PAYMENT_CONFIG.providerName;
  const methodSummary =
    safeString(config.methodSummary) || FALLBACK_PAYMENT_CONFIG.methodSummary;
  const providerCode =
    safeString(config.providerCode).toUpperCase() ||
    FALLBACK_PAYMENT_CONFIG.providerCode;
  const resumePaymentLabel =
    safeString(config.resumePaymentLabel) ||
    (normalizeConfirmationMode(config.confirmationMode) === 'EMBEDDED'
      ? providerName === FALLBACK_PAYMENT_CONFIG.providerName
        ? 'Открыть форму оплаты'
        : `Открыть форму оплаты через ${providerName}`
      : providerName === FALLBACK_PAYMENT_CONFIG.providerName
      ? FALLBACK_PAYMENT_CONFIG.resumePaymentLabel
      : `Продолжить оплату через ${providerName}`);
  const confirmationMode = normalizeConfirmationMode(config.confirmationMode);
  const supportsEmbedded =
    config.supportsEmbedded === true || confirmationMode === 'EMBEDDED';
  const widgetScriptUrl =
    safeString(config.widgetScriptUrl) || FALLBACK_PAYMENT_CONFIG.widgetScriptUrl;
  const methods = Array.isArray(config.methods) && config.methods.length
    ? config.methods.map((method) => safeString(method).toUpperCase()).filter(Boolean)
    : FALLBACK_PAYMENT_CONFIG.methods;
  const checkoutDescription =
    safeString(config.checkoutDescription) ||
    (confirmationMode === 'EMBEDDED'
      ? providerName === FALLBACK_PAYMENT_CONFIG.providerName
        ? 'Оплата во встроенной защищённой форме платёжного партнёра. Данные карты не хранятся в браузере магазина.'
        : `Оплата во встроенной защищённой форме ${providerName}. Данные карты не хранятся в браузере магазина.`
      : providerName === FALLBACK_PAYMENT_CONFIG.providerName
      ? FALLBACK_PAYMENT_CONFIG.checkoutDescription
      : `Оплата на защищённой странице ${providerName}. Данные карты не хранятся в браузере магазина.`);

  return {
    enabled: config.enabled !== false,
    providerCode,
    providerName,
    methodSummary,
    checkoutDescription,
    resumePaymentLabel,
    confirmationMode,
    supportsEmbedded,
    widgetScriptUrl,
    methods,
    methodSelection: config.methodSelection === true && confirmationMode === 'REDIRECT' && providerCode === 'YOOKASSA',
    fullPrepayment: config.fullPrepayment !== false,
    splitPaymentsEnabled: config.splitPaymentsEnabled === true,
    cashOnDeliveryEnabled: config.cashOnDeliveryEnabled === true,
    fiscalConfig: config.fiscalConfig || null
  };
}

export function normalizePaymentSession(session = {}, { returnUrl } = {}) {
  const safeSession = session && typeof session === 'object' ? session : {};
  return {
    paymentId:
      safeString(safeSession.paymentId) ||
      safeString(safeSession.id),
    confirmationUrl: paymentRedirect(safeSession.confirmationUrl),
    confirmationType: normalizeConfirmationMode(safeSession.confirmationType),
    confirmationToken: safeString(safeSession.confirmationToken),
    returnUrl: safeString(returnUrl) || safeString(safeSession.returnUrl)
  };
}

export function hasEmbeddedPaymentSession(session = {}) {
  const normalizedSession = normalizePaymentSession(session);
  return (
    normalizedSession.confirmationType === 'EMBEDDED' &&
    Boolean(normalizedSession.confirmationToken)
  );
}

export function hasRedirectPaymentSession(session = {}) {
  return Boolean(normalizePaymentSession(session).confirmationUrl);
}

export function isEmbeddedPaymentMode(config = FALLBACK_PAYMENT_CONFIG) {
  return normalizePaymentConfig(config).confirmationMode === 'EMBEDDED';
}

export function getPaymentSummaryLabel(config = FALLBACK_PAYMENT_CONFIG) {
  const paymentConfig = normalizePaymentConfig(config);
  return paymentConfig.methodSummary
    ? `${paymentConfig.providerName} (${paymentConfig.methodSummary})`
    : paymentConfig.providerName;
}

export function getCheckoutPaymentDescription(config = FALLBACK_PAYMENT_CONFIG) {
  return normalizePaymentConfig(config).checkoutDescription;
}

export function getConfirmationPaymentHint(config = FALLBACK_PAYMENT_CONFIG) {
  const paymentConfig = normalizePaymentConfig(config);
  if (paymentConfig.confirmationMode === 'EMBEDDED') {
    return paymentConfig.providerName === FALLBACK_PAYMENT_CONFIG.providerName
      ? 'После подтверждения заказа откроется встроенная защищённая форма оплаты.'
      : `После подтверждения заказа откроется встроенная защищённая форма ${paymentConfig.providerName}.`;
  }
  return `После подтверждения заказа откроется защищённая страница ${paymentConfig.providerName}.`;
}

export function getOrderPaymentNotice(config = FALLBACK_PAYMENT_CONFIG, orderStatus = 'PENDING') {
  const paymentConfig = normalizePaymentConfig(config);
  const resumeLabel = paymentConfig.resumePaymentLabel;

  if (orderStatus === 'PROCESSING') {
    return {
      type: 'warning',
      title: 'Платёж обрабатывается',
      message:
        `Мы автоматически проверяем ответ от ${paymentConfig.providerName}. ` +
        'Если банк уже подтвердил оплату, обновите статус вручную.',
      ctaLabel: resumeLabel
    };
  }

  return {
    type: 'info',
    title: 'Оплата ещё не подтверждена',
    message: paymentConfig.confirmationMode === 'EMBEDDED'
      ? `Для оплаты откроется встроенная форма ${paymentConfig.providerName}. Если деньги уже списаны, проверьте статус.`
      : `Оплатите заказ через ${paymentConfig.providerName}. Если деньги уже списаны, проверьте статус без повторной оплаты.`,
    ctaLabel: resumeLabel
  };
}

export function paymentStatusLabel(status) {
  return ({
    PENDING: 'Ожидает оплаты', COMPLETED: 'Оплачен', CANCELLED: 'Отменён',
    FAILED: 'Не прошёл', REFUNDED: 'Возвращён', PROCESSING: 'В обработке'
  })[status] || 'Уточняется';
}

export function canPayOrder(order) {
  return order?.status === 'PENDING' && !['COMPLETED', 'REFUNDED'].includes(order.paymentSummary?.status);
}

function paymentRedirect(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    const localTest = typeof window === 'undefined' || ['localhost', '127.0.0.1'].includes(window.location.hostname);
    // YooKassa also hosts its card and SBP confirmation pages on YooMoney.
    const provider = url.hostname === 'yookassa.ru' || url.hostname.endsWith('.yookassa.ru') ||
      (url.origin === 'https://yoomoney.ru' && [
        '/checkout/payments/', '/payments/external/', '/payments/internal/', '/api-pages/v2/payment-confirm/'
      ].some((prefix) => url.pathname.startsWith(prefix)));
    return provider || (localTest && url.hostname === 'payments.example.test') ? url.href : '';
  } catch {
    return '';
  }
}
