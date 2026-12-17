import React, { useEffect, useId, useRef, useState } from 'react';
import { METRIKA_GOALS, trackGoal } from '../../utils/metrika';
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

function EmbeddedPaymentPanel({
  source = 'order',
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

  const viewedToken = useRef(null);
  const providerName = paymentConfig?.providerName || 'платёжного партнёра';
  const canRenderWidget = Boolean(
    paymentSession?.confirmationToken &&
    paymentSession?.returnUrl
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
    let failed = false;
    let mountedWidget = null;
    const container = document.getElementById(containerId);
    if (container) {
      container.innerHTML = '';
    }

    setWidgetState('loading');
    setWidgetError(null);

    const handleError = (error) => {
      if (!active) return;
      failed = true;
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
          error_callback: handleError
        });
        widgetRef.current = mountedWidget;
        await mountedWidget.render(containerId);
        if (!active || failed) return;
        if (viewedToken.current !== paymentSession.confirmationToken) {
          viewedToken.current = paymentSession.confirmationToken;
          trackGoal(METRIKA_GOALS.PAYMENT_METHOD_VIEW, { source, payment_mode: 'EMBEDDED' });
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
    source,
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
      className={`min-w-0 border-primary/20 max-sm:!p-2 max-[355px]:-mx-3 sm:!p-5 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-2">
        <h2 className="text-xl font-semibold sm:text-2xl">{amountLabel || providerName}</h2>
        <span className="inline-flex items-center gap-1 text-xs text-primary">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
          </svg>
          Защищённая форма оплаты
        </span>
      </div>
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

      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-t border-ink/10 pt-2">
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
