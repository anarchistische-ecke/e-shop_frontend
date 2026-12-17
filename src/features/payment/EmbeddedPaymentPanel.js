import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import PaymentMethods from './PaymentMethods';
import NotificationBanner from '../../components/NotificationBanner';
import { Button, Card } from '../../components/ui';
import { createNotification } from '../../utils/notifications';
import { getCustomerSafeErrorMessage } from '../../utils/customerErrors';
import { loadPaymentWidgetScript } from './widget';

function createWidgetNotification(error, providerName) {
  const message = getCustomerSafeErrorMessage(error, {
    context: 'paymentWidget',
    fallbackMessage: 'Не удалось подготовить форму оплаты. Можно безопасно запросить её ещё раз.'
  });

  return createNotification({
    type: 'error',
    title: `Не удалось открыть форму ${providerName}`,
    message
  });
}

const widgetMethods = { SBP: 'sbp', CARD: 'bank_card', SBERPAY: 'sberbank', YOOMONEY: 'yoo_money' };

function EmbeddedPaymentPanel({
  paymentChoice,
  amountLabel,
  paymentConfig,
  paymentSession,
  isStarting = false,
  onRequestNewSession,
  onRefreshStatus,
  onOpenOrder,
  className = ''
}) {
  const containerId = useId().replace(/[:]/g, '-');
  const widgetRef = useRef(null);
  const [renderNonce, setRenderNonce] = useState(0);
  const [widgetState, setWidgetState] = useState('idle');
  const [widgetError, setWidgetError] = useState(null);

  const [useStandardForm, setUseStandardForm] = useState(false);
  const method = useStandardForm ? undefined : widgetMethods[paymentChoice?.selected?.code];
  const providerName = paymentConfig?.providerName || 'платёжного партнёра';
  const canRenderWidget = Boolean(
    paymentSession?.confirmationToken &&
    paymentSession?.returnUrl
  );

  const secureNote = useMemo(
    () =>
      providerName === 'Онлайн-оплата'
        ? 'Номер карты, срок действия и CVC обрабатываются платёжным провайдером в отдельной защищённой форме.'
        : `Номер карты, срок действия и CVC обрабатываются ${providerName} в отдельной защищённой форме.`,
    [providerName]
  );

  useEffect(() => {
    if (!canRenderWidget) {
      setWidgetState('error');
      setWidgetError(
        createNotification({
          type: 'warning',
          title: 'Платёжная сессия ещё не готова',
          message: 'Заказ уже создан. Запросите форму оплаты ещё раз или откройте страницу заказа.'
        })
      );
      return undefined;
    }

    let active = true;
    let mountedWidget = null;
    const container = document.getElementById(containerId);
    if (container) {
      container.innerHTML = '';
    }

    setWidgetState('loading');
    setWidgetError(null);

    const handleError = (error) => {
      if (!active) return;
      // Some shops/devices have no individual widget for the requested method.
      // Keep the same token and let YooKassa display its full form in that case.
      if (method) {
        setUseStandardForm(true);
        return;
      }
      setWidgetState('error');
      setWidgetError(createWidgetNotification(error, providerName));
    };

    loadPaymentWidgetScript(paymentConfig?.widgetScriptUrl)
      .then(async (WidgetConstructor) => {
        if (!active) {
          return;
        }
        setWidgetState('rendering');
        mountedWidget = new WidgetConstructor({
          confirmation_token: paymentSession.confirmationToken,
          return_url: paymentSession.returnUrl,
          ...(method ? { customization: { payment_methods: [method] } } : {}),
          error_callback: handleError
        });
        widgetRef.current = mountedWidget;
        await mountedWidget.render(containerId);
        if (!active) {
          return;
        }
        setWidgetState('ready');
      })
      .catch(handleError);

    return () => {
      active = false;
      const currentWidget = mountedWidget || widgetRef.current;
      widgetRef.current = null;
      if (currentWidget && typeof currentWidget.destroy === 'function') {
        currentWidget.destroy();
      } else if (currentWidget && typeof currentWidget.unmount === 'function') {
        currentWidget.unmount();
      }
      const cleanupContainer = document.getElementById(containerId);
      if (cleanupContainer) {
        cleanupContainer.innerHTML = '';
      }
    };
  }, [
    canRenderWidget,
    method,
    containerId,
    paymentConfig?.widgetScriptUrl,
    paymentSession?.confirmationToken,
    paymentSession?.returnUrl,
    providerName,
    renderNonce
  ]);

  return (
    <Card
      id="embedded-payment-panel"
      variant="soft"
      padding="sm"
      className={`min-w-0 scroll-mt-[calc(var(--site-header-height)+1rem)] border-primary/20 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Защищённая форма оплаты</p>
          <h3 className="mt-1 text-xl font-semibold">{amountLabel || providerName}</h3>
        </div>
        {paymentSession?.paymentId ? (
          <span className="rounded-full border border-ink/10 bg-white/85 px-3 py-1 text-xs text-muted">
            Платёж #{String(paymentSession.paymentId).slice(0, 8)}
          </span>
        ) : null}
      </div>

      {method ? (
        <PaymentMethods compact choice={paymentChoice} disabled={isStarting} />
      ) : useStandardForm ? (
        <p role="status" className="mt-2 text-sm">Выберите доступный способ в форме ЮKassa ниже.</p>
      ) : null}
      {widgetError ? (
        <NotificationBanner notification={widgetError} className="mt-4" />
      ) : null}

      <div className="mt-2 min-w-0 rounded-xl bg-white sm:p-2">
        {(widgetState === 'loading' || widgetState === 'rendering' || isStarting) ? (
          <div className="mb-4 rounded-2xl border border-dashed border-primary/25 bg-primary/5 px-4 py-3 text-sm text-ink/80">
            {isStarting
              ? 'Готовим платёжную сессию…'
              : 'Загружаем защищённую форму оплаты…'}
          </div>
        ) : null}

        <div
          id={containerId}
          aria-live="polite"
          aria-busy={widgetState === 'loading' || widgetState === 'rendering'}
          className={widgetError ? 'hidden' : 'min-h-[220px]'}
        />

        <div className="mt-4 space-y-2 text-xs text-muted">
          <p>{secureNote}</p>
          <p>После подтверждения банк или дополнительная проверка при необходимости вернут вас на страницу заказа.</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {widgetError && <Button
          variant="secondary"
          onClick={() => {
            setWidgetError(null);
            setRenderNonce((value) => value + 1);
          }}
          disabled={isStarting}
        >
          Попробовать форму ещё раз
        </Button>}
        {widgetError && typeof onRequestNewSession === 'function' ? (
          <Button variant="ghost" onClick={onRequestNewSession} disabled={isStarting}>
            Проверить доступность формы
          </Button>
        ) : null}
        {typeof onRefreshStatus === 'function' ? (
          <Button variant="ghost" onClick={onRefreshStatus} disabled={isStarting}>
            Проверить статус оплаты
          </Button>
        ) : null}
        {typeof onOpenOrder === 'function' ? (
          <Button variant="ghost" onClick={onOpenOrder} disabled={isStarting}>
            Открыть страницу заказа
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export default EmbeddedPaymentPanel;
