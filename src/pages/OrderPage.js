import { CancelledPaymentCart, HostedPaymentHelp } from '../features/payment/PaymentRecovery';
import { paymentRequestOptions } from '../features/payment/widget';
import PaymentMethods, { useOrderPaymentChoice } from '../features/payment/PaymentMethods';
import { formatOrderStatus, getOrderTimeline, getOrderTrackingInfo } from '../utils/orderStatus';
import { recordPaymentSession, trackReturnedPurchase, trackPaymentStart } from '../utils/paymentAnalytics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { getPublicOrder, payPublicOrder, refreshPublicOrderPayment, requestMagicLink } from '../api';
import NotificationBanner from '../components/NotificationBanner';
import Seo from '../components/Seo';
import { Button, Card, Input } from '../components/ui';
import { usePaymentConfig } from '../contexts/PaymentConfigContext';
import EmbeddedPaymentPanel from '../features/payment/EmbeddedPaymentPanel';
import { moneyToNumber } from '../utils/product';
import { useAuth } from '../contexts/AuthContext';
import {
  getAttributionSnapshot,
  METRIKA_GOALS,
  trackGoal
} from '../utils/metrika';
import { createNotification } from '../utils/notifications';
import {
  hasEmbeddedPaymentSession,
  canPayOrder,
  paymentStatusLabel,
  getPaymentSummaryLabel,
  normalizePaymentSession
} from '../utils/payment';
import { buildAbsoluteAppUrl } from '../utils/url';

function SuccessIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.6 2.6L16 9.7" />
    </svg>
  );
}

function detectInAppBrowser() {
  if (typeof navigator === 'undefined') return false;
  return /Instagram|FBAN|FBAV|Telegram|VK|MicroMessenger|Line/i.test(navigator.userAgent || '');
}

function maskEmail(email = '') {
  const normalized = String(email || '').trim();
  const [name = '', domain = ''] = normalized.split('@');
  if (!name || !domain) return normalized;
  return `${name.slice(0, Math.min(2, name.length))}${name.length > 2 ? '***' : '*'}@${domain}`;
}

function OrderPage() {
  const location = useLocation();
  const isPaymentRoute = location.pathname.startsWith('/pay/');
  const { token } = useParams();
  const { tokenParsed } = useAuth();
  const { paymentConfig, isPaymentConfigLoaded } = usePaymentConfig();
  const initialPaymentSessionRef = useRef(
    normalizePaymentSession(location.state?.paymentSession, {
      returnUrl: token ? buildAbsoluteAppUrl(isPaymentRoute ? `/pay/${token}` : `/order/${token}`) : ''
    })
  );

  const [order, setOrder] = useState(null);
  const [receiptEmail, setReceiptEmail] = useState('');
  const [status, setStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [paymentSession, setPaymentSession] = useState(() =>
    hasEmbeddedPaymentSession(initialPaymentSessionRef.current)
      ? initialPaymentSessionRef.current
      : null
  );

  const refreshTimerRef = useRef(null);
  const inlinePayRef = useRef(null);
  const [payVisible, setPayVisible] = useState(false);
  const paymentInFlight = useRef(false);

  useEffect(() => {
    const action = inlinePayRef.current;
    if (!action || !window.IntersectionObserver) return undefined;
    const observer = new window.IntersectionObserver(([entry]) => {
      setPayVisible(entry.intersectionRatio >= 0.99);
    }, { threshold: 0.99, rootMargin: '-80px 0px -90px 0px' });
    observer.observe(action);
    return () => observer.disconnect();
  }, [order?.id, order?.status, isLoading, paymentSession]);
  const managerLinkOpenedTrackedRef = useRef(false);

  useEffect(() => {
    setIsInAppBrowser(detectInAppBrowser());
  }, []);

  useEffect(() => {
    let mounted = true;
    setOrder(null);
    setIsLoading(true);
    setStatus(null);

    getPublicOrder(token)
      .then((data) => {
        if (!mounted) return;
        setOrder(data);

        const fallbackEmail =
          data?.receiptEmail ||
          tokenParsed?.email ||
          tokenParsed?.preferred_username ||
          tokenParsed?.username ||
          '';
        setReceiptEmail(fallbackEmail);
      })
      .catch((err) => {
        console.error('Failed to load order:', err);
        if (!mounted) return;
        setStatus(createNotification({
          type: 'error',
          title: 'Не удалось загрузить заказ',
          message: 'Проверьте ссылку и попробуйте ещё раз.'
        }));
      })
      .finally(() => {
        if (!mounted) return;
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [token, tokenParsed]);

  const refreshPaymentStatus = async ({ silent = false } = {}) => {
    if (!silent) {
      setIsRefreshing(true);
      setStatus(null);
    }

    try {
      const updated = await refreshPublicOrderPayment(token);
      if (updated) {
        setOrder(updated);
      }
    } catch (err) {
      if (!silent) {
        console.error('Failed to refresh payment status:', err);
        setStatus(createNotification({
          type: 'warning',
          title: 'Не удалось обновить статус оплаты',
          message: 'Попробуйте ещё раз или вернитесь к оплате позже.'
        }));
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const shouldPoll = canPayOrder(order);
    if (!shouldPoll) return undefined;

    let active = true;
    let attempts = 0;
    const maxAttempts = 18;

    const tick = async () => {
      if (!active) return;
      attempts += 1;
      await refreshPaymentStatus({ silent: true });
      if (!active || attempts >= maxAttempts) {
        active = false;
        return;
      }
      refreshTimerRef.current = window.setTimeout(tick, 10000);
    };

    refreshTimerRef.current = window.setTimeout(tick, 6000);

    return () => {
      active = false;
      if (refreshTimerRef.current) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, [order?.id, order?.status, order?.paymentSummary?.status, token]);

  useEffect(() => {
    if (!order || managerLinkOpenedTrackedRef.current) return;
    if (!order.managerSubject && !order.managerName && !order.createdByManager) return;
    trackGoal(METRIKA_GOALS.MANAGER_LINK_OPENED, {
      order_id: order.id,
      order_status: order.status || 'PENDING'
    });
    managerLinkOpenedTrackedRef.current = true;
  }, [order]);

  const total = useMemo(() => {
    if (!order) return 0;
    return moneyToNumber(order.totalAmount || order.total);
  }, [order]);
  const orderReturnUrl = useMemo(
    () => buildAbsoluteAppUrl(isPaymentRoute ? `/pay/${token}` : `/order/${token}`),
    [isPaymentRoute, token]
  );

  useEffect(() => {
    trackReturnedPurchase(order);
  }, [order]);

  useEffect(() => {
    if (!order) {
      return;
    }
    const nextStatus = order.status || 'PENDING';
    if (nextStatus !== 'PENDING' && nextStatus !== 'PROCESSING') {
      setPaymentSession(null);
    }
  }, [order]);

  const paymentChoice = useOrderPaymentChoice(paymentConfig, total, 'order', order, paymentSession,
    location.state?.paymentMethod);
  const paymentMethod = paymentChoice.selected?.code;

  const handlePay = async () => {
    if (!canPayOrder(order) || paymentInFlight.current) return;
    if (!receiptEmail.trim()) {
      document.getElementById('order-receipt-email')?.focus();
      setStatus(createNotification({
        type: 'error',
        title: 'Укажите электронную почту для чека',
        message: 'Перед повторной оплатой нужен адрес для отправки чека.'
      }));
      return;
    }

    paymentInFlight.current = true;
    setIsPaying(true);
    setStatus(null);
    try {
      trackPaymentStart(paymentMethod, 'order');
      const response = await payPublicOrder({
        ...await paymentRequestOptions(isPaymentConfigLoaded ? paymentConfig : null, paymentMethod, {
          existingMode: order?.paymentSummary?.confirmationType
        }),
        token,
        receiptEmail: receiptEmail.trim(),
        returnUrl: orderReturnUrl,
        analyticsAttribution: getAttributionSnapshot()
      });
      const nextPaymentSession = normalizePaymentSession(response, {
        returnUrl: orderReturnUrl
      });
      const ready = recordPaymentSession(order, nextPaymentSession, 'order', paymentMethod);
      if (ready && (order.managerSubject || order.managerName || order.createdByManager)) {
        trackGoal(METRIKA_GOALS.MANAGER_LINK_PAYMENT_STARTED, {
          order_id: order.id,
          payment_mode: paymentConfig.confirmationMode || ''
        });
      }
      if (hasEmbeddedPaymentSession(nextPaymentSession)) {
        setPaymentSession(nextPaymentSession);
        return;
      }

      if (nextPaymentSession.confirmationUrl) {
        setPaymentSession(null);
        window.location.href = nextPaymentSession.confirmationUrl;
        return;
      }

      setPaymentSession(null);
      setStatus(createNotification({
        type: 'warning',
        title: 'Платёжная ссылка не получена',
        message: 'Проверьте статус заказа или безопасно повторите попытку ещё раз.',
        action: {
          label: 'Проверить статус оплаты',
          onClick: () => refreshPaymentStatus()
        }
      }));
    } catch (err) {
      recordPaymentSession(order, null, 'order', paymentMethod);
      console.error('Payment creation failed:', err);
      setPaymentSession(null);
      setStatus(createNotification({
        type: 'error',
        title: 'Не удалось открыть оплату',
        message: 'Попробуйте ещё раз или сначала обновите статус заказа.',
        action: {
          label: 'Проверить статус оплаты',
          onClick: () => refreshPaymentStatus()
        }
      }));
    } finally {
      paymentInFlight.current = false;
      setIsPaying(false);
    }
  };

  const handleSaveOrder = async () => {
    const targetEmail = (order?.receiptEmail || receiptEmail || '').trim();
    if (!targetEmail) {
      setStatus(createNotification({
        type: 'error',
        title: 'Укажите электронную почту',
        message: 'Чтобы сохранить заказ в кабинете, нужна почта для входа.'
      }));
      return;
    }
    setIsSavingOrder(true);
    setStatus(null);
    try {
      await requestMagicLink({
        email: targetEmail,
        redirectUri: buildAbsoluteAppUrl('/account?section=orders')
      });
      setStatus(createNotification({
        type: 'success',
        title: 'Ссылка для входа отправлена',
        message: `Проверьте почту ${maskEmail(targetEmail)}. После входа откроется история заказов.`
      }));
    } catch (err) {
      console.error('Failed to send order magic link:', err);
      setStatus(createNotification({
        type: 'error',
        title: 'Не удалось отправить ссылку',
        message: err?.message || 'Попробуйте ещё раз позже.'
      }));
    } finally {
      setIsSavingOrder(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page-shell page-section text-center text-muted">
        <Seo
          title={isPaymentRoute ? 'Оплата заказа' : 'Страница заказа'}
          description="Загружаем актуальный статус заказа и оплату."
          canonicalPath={token ? (isPaymentRoute ? `/pay/${token}` : `/order/${token}`) : '/order'}
          robots="noindex,nofollow"
        />
        Загружаем заказ…
      </div>
    );
  }

  if (!order) {
    return (
      <div className="page-shell page-section text-center">
        <Seo
          title={isPaymentRoute ? 'Оплата недоступна' : 'Заказ не найден'}
          description="Проверьте ссылку на страницу заказа и попробуйте открыть её ещё раз."
          canonicalPath={token ? (isPaymentRoute ? `/pay/${token}` : `/order/${token}`) : '/order'}
          robots="noindex,nofollow"
        />
        <p className="text-muted mb-4">
          Заказ не найден или ссылка уже недоступна. Напишите в поддержку: postel-yug@yandex.ru.
        </p>
        <Button as={Link} to="/" variant="ghost">Вернуться на главную</Button>
      </div>
    );
  }

  const orderStatus = order.status || 'PENDING';
  const statusLabel = formatOrderStatus(orderStatus);
  const canPay = canPayOrder(order);
  const paymentSummaryLabel = getPaymentSummaryLabel(paymentConfig);
  const paymentSummary = order.paymentSummary || null;
  const receiptUrl = paymentSummary?.receiptUrl || '';
  const refundedAmount = moneyToNumber(paymentSummary?.refundedAmount);
  const showEmbeddedPayment = canPay && hasEmbeddedPaymentSession(paymentSession);
  const tracking = getOrderTrackingInfo(order);
  const timelineSteps = getOrderTimeline(order);
  const closed = ['CANCELLED', 'REFUNDED'].includes(orderStatus);
  const isConfirmed = !closed && (paymentSummary?.status === 'COMPLETED' || orderStatus === 'PAID');
  const heading = ({
    PENDING: isConfirmed ? 'Оплата получена' : 'Заказ ожидает оплаты',
    PAID: 'Оплата получена', CANCELLED: 'Заказ отменён', REFUNDED: 'Возврат выполнен'
  })[orderStatus] || statusLabel;
  const nextStep = ({
    PENDING: canPay ? 'Завершите оплату, чтобы мы могли подготовить заказ.' : 'Повторная оплата не требуется.',
    PAID: 'Менеджер свяжется с вами для согласования доставки.',
    PROCESSING: 'Заказ в обработке. Повторная оплата не требуется.',
    CANCELLED: 'Этот заказ больше нельзя оплатить. Для покупки оформите новый заказ.',
    REFUNDED: 'Средства возвращены. Срок зачисления зависит от банка.',
    SHIPPED: 'Заказ передан службе доставки.',
    READY_FOR_PICKUP: 'Заказ можно забрать в согласованном пункте выдачи.'
  })[orderStatus] || '';
  const shipping = order.delivery || {};
  const contactName = order.contactName || order.customerName || '';
  const contactPhone = order.contactPhone || order.phone || '';
  const contactEmail = order.receiptEmail || receiptEmail || '';

  const deliveryAddress =
    order.homeAddress ||
    shipping.address ||
    shipping.pickupPointName ||
    order.deliveryAddress ||
    order.address ||
    'Адрес уточняется';

  const managerDeliveryNotice = 'Способ и сроки согласуем с вами до отправки.';
  const managerContext = [
    order.managerName,
    order.createdByManager ? 'заказ подготовил менеджер' : ''
  ].filter(Boolean).join(' · ');
  const payButtonLabel = paymentChoice.legacy
    ? `Оплатить по прежней ссылке · ${total.toLocaleString('ru-RU')} ₽`
    : `Оплатить ${total.toLocaleString('ru-RU')} ₽`;

  return (
    <div className="order-page page-section pb-28 lg:pb-12">
      <Seo
        title={isPaymentRoute ? `Оплата заказа ${String(order.id).slice(0, 8)}...` : `Заказ ${String(order.id).slice(0, 8)}...`}
        description={`Статус заказа: ${statusLabel}. Здесь можно проверить оплату, доставку и состав заказа.`}
        canonicalPath={token ? (isPaymentRoute ? `/pay/${token}` : `/order/${token}`) : '/order'}
        robots="noindex,nofollow"
      />
      <div className="page-shell">
        {!canPay && <>
        <div className="section-header mb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-muted">Заказ</p>
            <h1 className="text-2xl sm:text-3xl font-semibold">
              {isPaymentRoute ? 'Оплата заказа' : `Заказ №${String(order.id).slice(0, 8)}`}
            </h1>
            <p className="text-sm text-muted mt-1">{statusLabel}</p>
          </div>
          <Button as={Link} to="/" variant="ghost" size="sm">
            Продолжить покупки →
          </Button>
        </div>

        <Card variant="soft" padding="md" className="mb-6 border-primary/25">
          <div className="flex items-start gap-3">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${isConfirmed ? 'bg-emerald-100 text-emerald-700' : 'bg-secondary text-ink/75'}`}>
              {isConfirmed ? <SuccessIcon /> : closed ? '–' : 'i'}
            </span>
            <div>
              <p className="text-lg font-semibold">
                {heading}
              </p>
              <p className="text-sm text-muted mt-1">
                Номер заказа: <span className="font-semibold text-ink">{String(order.id).slice(0, 12)}</span>
              </p>
              {contactEmail && !closed ? (
                <p className="text-sm text-muted mt-1">
                  Чек 54-ФЗ и обновления отправим на {maskEmail(contactEmail)}.
                </p>
              ) : null}
              <p className="text-sm text-muted mt-1">
                {nextStep}
              </p>
            </div>
          </div>

          {closed && <CancelledPaymentCart order={order} />}
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {closed ? <Button as={Link} to="/catalog">Выбрать товары заново</Button> : null}
            {!closed && tracking.url ? (
              <Button as="a" href={tracking.url} target="_blank" rel="noreferrer" variant="secondary">{tracking.label}</Button>
            ) : !closed && tracking.number ? <p>{tracking.carrier} · {tracking.label}</p> : null}
            <Button type="button" block variant="secondary" onClick={handleSaveOrder} disabled={isSavingOrder}>
              {isSavingOrder ? 'Отправляем...' : 'Сохранить заказ'}
            </Button>
            {['PAID', 'DELIVERED', 'RECEIVED', 'COMPLETED'].includes(orderStatus) ? <Button as={Link} to="/usloviya-prodazhi#return" block variant="secondary">Условия возврата</Button> : null}
            <Button as={Link} to="/info/delivery#delivery-contact" block variant="ghost">Связаться с поддержкой</Button>
          </div>
        </Card>

        </>}
        {status ? <NotificationBanner notification={status} className="mb-6" /> : null}

        {isPaymentRoute && isInAppBrowser ? (
          <NotificationBanner
            notification={{
              type: 'warning',
              title: 'Откройте оплату во внешнем браузере',
              message: 'Встроенные браузеры Instagram, Telegram и VK иногда блокируют банковскую форму. Откройте ссылку в Safari, Chrome или Яндекс Браузере.'
            }}
            className="mb-6"
          />
        ) : null}

        {isPaymentRoute && managerContext ? (
          <Card variant="quiet" padding="sm" className="mb-6 text-sm">
            <p className="font-semibold">Заказ от менеджера</p>
            <p className="mt-1 text-muted">{managerContext}</p>
          </Card>
        ) : null}

        {canPay ? (
          <div className="mx-auto max-w-5xl" data-testid="payment-layout">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-semibold sm:text-3xl">
                {isPaymentRoute ? 'Оплата заказа' : `Заказ №${String(order.id).slice(0, 8)}`}
              </h1>
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
                Заказ ожидает оплаты
              </span>
            </div>
            <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:gap-6">
              {showEmbeddedPayment ? (
                <EmbeddedPaymentPanel
                  amountLabel={`К оплате ${total.toLocaleString('ru-RU')} ₽`}
                  key={paymentSession.paymentId}
                  paymentConfig={paymentConfig}
                  paymentSession={paymentSession}
                  isStarting={isPaying}
                  onRefreshStatus={() => refreshPaymentStatus()}
                />
              ) : (
                <Card as="section" className="min-w-0 space-y-3">
                  <h2 className="text-xl font-semibold">Оплата через {paymentConfig.providerName}</h2>
                  {!order.receiptEmail && (
                    <label className="block text-sm">
                      Электронная почта для чека
                      <Input id="order-receipt-email" type="email" value={receiptEmail}
                        onChange={event => setReceiptEmail(event.target.value)} placeholder="pochta@example.ru" className="mt-2" />
                    </label>
                  )}
                  <PaymentMethods choice={paymentChoice} disabled={isPaying} />
                  <Button ref={inlinePayRef} block onClick={handlePay} disabled={isPaying}>
                    {isPaying ? `Открываем ${paymentConfig.providerName}…` : payButtonLabel}
                  </Button>
                  {paymentChoice.legacy && (
                    <HostedPaymentHelp order={order} disabled={isPaying || isRefreshing} refresh={() => refreshPaymentStatus()} />
                  )}
                  <p className="text-sm text-muted">Если деньги уже списаны, проверьте статус оплаты.</p>
                  <Button type="button" block variant="secondary" onClick={() => refreshPaymentStatus()} disabled={isRefreshing}>
                    {isRefreshing ? 'Проверяем оплату…' : 'Проверить статус оплаты'}
                  </Button>
                </Card>
              )}
              <Card as="aside" className="min-w-0 space-y-4 text-sm" data-testid="payment-summary">
                <h2 className="text-xl font-semibold">Ваш заказ</h2>
                <ul className="space-y-3">
                  {(order.items || []).map(item => (
                    <li key={item.id || item.variantId} className="flex items-start justify-between gap-3">
                      <div className="min-w-0 break-words">
                        <p className="font-semibold">{item.productName || 'Товар'}</p>
                        <p className="mt-1 text-muted">{[item.variantName || item.size, `${item.quantity} шт.`].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className="whitespace-nowrap font-medium">
                        {(typeof item.payableTotalAmount === 'number'
                          ? item.payableTotalAmount / 100
                          : moneyToNumber(item.unitPrice ?? item.unit_price) * item.quantity).toLocaleString('ru-RU')} ₽
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-2 border-y border-ink/10 py-4">
                  <div className="flex justify-between gap-3"><span>Доставка</span><span>Бесплатно</span></div>
                  <div className="flex justify-between gap-3 text-lg font-semibold"><span>Итого</span><span>{total.toLocaleString('ru-RU')} ₽</span></div>
                </div>
                <div className="space-y-1 break-words">
                  <p className="font-semibold">Доставка и связь</p>
                  <p>{deliveryAddress}</p>
                  <p className="text-muted">{[contactName, contactPhone].filter(Boolean).join(' · ')}</p>
                  {contactEmail && <p className="text-muted">Чек отправим на {maskEmail(contactEmail)}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
                  <button type="button" className="min-h-11 font-medium text-primary underline underline-offset-4" onClick={handleSaveOrder} disabled={isSavingOrder}>
                    {isSavingOrder ? 'Отправляем…' : 'Сохранить заказ'}
                  </button>
                  <Link to="/info/delivery#delivery-contact" className="py-3 text-primary underline underline-offset-4">Связаться с поддержкой</Link>
                </div>
              </Card>
            </div>
          </div>
        ) : (
        <div className="page-grid--sidebar gap-8">
          <div className="space-y-6">
            <Card as="section" padding="lg">
              <h2 className="text-xl font-semibold mb-4">Доставка и связь</h2>
              <ol className="space-y-3">
                {timelineSteps.map((step, index) => {
                  const isDone = step.done;
                  return (
                    <li key={step.key} className="grid grid-cols-[26px_minmax(0,1fr)] items-center gap-3">
                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isDone ? 'bg-primary text-white' : 'bg-secondary text-muted'}`}>
                        {isDone ? '✓' : index + 1}
                      </span>
                      <span className={isDone ? 'text-ink font-medium' : 'text-muted'}>{step.title}</span>
                    </li>
                  );
                })}
              </ol>

              <Card variant="quiet" padding="sm" className="mt-5 text-sm space-y-1">
                {contactName ? <p><span className="text-muted">Имя:</span> {contactName}</p> : null}
                {contactPhone ? <p><span className="text-muted">Телефон:</span> {contactPhone}</p> : null}
                {contactEmail ? <p><span className="text-muted">Электронная почта:</span> {contactEmail}</p> : null}
                <p><span className="text-muted">Адрес:</span> {deliveryAddress}</p>

              </Card>
            </Card>

            <Card as="section" padding="lg">
              <h2 className="text-xl font-semibold mb-4">Товары в заказе</h2>
              <div className="space-y-3">
                {(order.items || []).map((item) => {
                  const unitPrice = moneyToNumber(item.unitPrice || item.unit_price);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white/90 px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold">{item.productName || 'Товар'}</div>
                        <div className="text-xs text-muted">{item.variantName || item.size || ''}</div>
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right">
                        <div className="font-semibold">{unitPrice.toLocaleString('ru-RU')} ₽</div>
                        <div className="text-xs text-muted">× {item.quantity}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[calc(var(--site-header-height)+1rem)] self-start">
            <Card padding="md">
              <h3 className="text-xl font-semibold mb-4">Итоги заказа</h3>
              <div className="flex justify-between mb-2 text-sm">
                <span>Товары ({order.items?.length || 0})</span>
                <span>{total.toLocaleString('ru-RU')} ₽</span>
              </div>
              <div className="flex justify-between mb-2 text-sm">
                <span>Доставка</span>
                <span>Бесплатно · 0 ₽</span>
              </div>
              <div className="flex justify-between mb-2 text-sm text-muted">
                <span>Оплата</span>
                <span>{paymentSummaryLabel}</span>
              </div>
              {paymentSummary ? (
                <div className="rounded-2xl border border-ink/10 bg-white/80 px-3 py-3 text-xs text-muted space-y-1">
                  <div className="flex justify-between gap-3">
                    <span>Статус платежа</span>
                    <span className="font-semibold text-ink">{paymentStatusLabel(paymentSummary.status)}</span>
                  </div>
                  {receiptUrl ? (
                    <div className="flex justify-between gap-3">
                      <span>Чек 54-ФЗ</span>
                      <a className="font-semibold text-primary" href={receiptUrl} target="_blank" rel="noreferrer">
                        Открыть
                      </a>
                    </div>
                  ) : null}
                  {refundedAmount > 0 ? (
                    <div className="flex justify-between gap-3">
                      <span>Возвращено</span>
                      <span className="font-semibold text-ink">{refundedAmount.toLocaleString('ru-RU')} ₽</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <hr className="my-3 border-ink/10" />
              <div className="flex justify-between font-semibold text-base mb-4">
                <span>Итого</span>
                <span>{total.toLocaleString('ru-RU')} ₽</span>
              </div>

              {isPaymentRoute && (
                <Button as={Link} to="/login" variant="secondary" block>
                  Войти и видеть историю заказов
                </Button>
              )}
            </Card>

            {['PENDING', 'PAID'].includes(orderStatus) ? (
              <Card padding="sm" className="text-sm space-y-2">
                <p className="text-muted">{managerDeliveryNotice}</p>
              </Card>
            ) : null}
          </aside>
        </div>
        )}
      </div>
      {canPay && order.receiptEmail && !paymentMethod && !showEmbeddedPayment && !payVisible ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/80 bg-white/92 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-18px_36px_rgba(43,39,34,0.12)] backdrop-blur lg:hidden">
          <div className="page-shell py-2.5">
            <Button block onClick={handlePay} disabled={isPaying}>
              {isPaying ? `Открываем ${paymentConfig.providerName}…` : payButtonLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function OrderRoute() {
  const { token } = useParams();
  return <OrderPage key={token} />;
}
