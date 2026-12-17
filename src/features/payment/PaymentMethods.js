import React, { useEffect, useState } from 'react';
import { canPayOrder, hasEmbeddedPaymentSession } from '../../utils/payment';
import { lastPaymentMethod } from '../../utils/paymentAnalytics';
import { METRIKA_GOALS, trackGoal } from '../../utils/metrika';

const options = [
  { code: 'SBP', title: 'СБП', hint: 'Через приложение банка или по QR-коду', limit: 700000 },
  { code: 'CARD', title: 'Банковская карта', hint: 'Ввести данные карты на странице ЮKassa', limit: 350000 },
  { code: 'SBERPAY', title: 'SberPay', hint: 'Для клиентов Сбера', limit: 700000 },
  { code: 'YOOMONEY', title: 'ЮMoney', hint: 'Кошелёк или привязанная карта', limit: 250000 }
];

export function usesProviderChooser(config) {
  return Boolean(config?.enabled && config.methodSelection && config.supportsEmbedded);
}

export function paymentOptions(config, amount) {
  if (usesProviderChooser(config) || !config?.enabled || !config.methodSelection || config.confirmationMode !== 'REDIRECT') return [];
  return options.filter(({ code, limit }) => config.methods.includes(code) && amount >= 1 && amount <= limit);
}

export function usePaymentChoice(config, amount, source, initial = '', active = true) {
  const [choice, setChoice] = useState('');
  const methods = active ? paymentOptions(config, amount) : [];
  const selected = methods.find((method) => method.code === (choice || initial)) || methods[0];
  const select = (code) => {
    setChoice(code);
    trackGoal(METRIKA_GOALS.PAYMENT_METHOD_SELECTED, { payment_method: code.toLowerCase(), source });
  };
  return { methods, selected, select, source };
}

export function useOrderPaymentChoice(config, amount, source, order, session, initial) {
  const embedded = hasEmbeddedPaymentSession(session);
  const pending = Boolean(order?.paymentSummary || order?.paymentId);
  const switchable = embedded || order?.paymentSummary?.confirmationType === 'EMBEDDED';
  const choice = usePaymentChoice(config, amount, source, lastPaymentMethod(order?.id) || initial,
    canPayOrder(order) && !pending && !switchable);
  return {
    ...choice,
    legacy: Boolean(config.methodSelection && pending && !switchable && canPayOrder(order))
  };
}

export default function PaymentMethods({ choice, disabled, saveCard, onSaveCard }) {
  const { methods, selected, select, source } = choice;
  const visible = Boolean(selected);
  useEffect(() => {
    if (visible) trackGoal(METRIKA_GOALS.PAYMENT_METHOD_VIEW, { source });
  }, [source, visible]);
  if (!selected) return null;
  return (
    <fieldset disabled={disabled} className="min-w-0 py-2">
      <legend className="text-base font-semibold text-ink">Способ оплаты</legend>
      <div className="grid gap-2">
        {methods.map(({ code, title, hint }) => (
          <label key={code} className={`flex min-h-14 gap-3 px-3 cursor-pointer items-center rounded-lg border py-2 transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${selected.code === code ? 'border-primary bg-sky/50' : 'border-line bg-white hover:border-primary/50'}`}>
            <input type="radio" className="h-4 w-4 shrink-0 accent-primary" name="paymentMethod"
              value={code} checked={selected.code === code} onChange={() => select(code)} />
            <span>
              <span className="block text-sm font-semibold text-ink">{title}</span>
              <span className="block text-xs leading-5 text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {selected.code === 'CARD' && onSaveCard ? (
        <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={saveCard} onChange={(event) => onSaveCard(event.target.checked)} />
          Сохранить карту для будущих покупок
        </label>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-muted">После нажатия «Оплатить» откроется защищённая форма ЮKassa.</p>
    </fieldset>
  );
}
