import React, { useEffect, useState } from 'react';
import { METRIKA_GOALS, trackGoal } from '../../utils/metrika';

const options = [
  { code: 'SBP', title: 'СБП', hint: 'Через приложение банка или по QR-коду', limit: 700000 },
  { code: 'CARD', title: 'Банковская карта', hint: 'Ввести данные карты на странице ЮKassa', limit: 350000 },
  { code: 'SBERPAY', title: 'SberPay', hint: 'Для клиентов Сбера', limit: 700000 },
  { code: 'YOOMONEY', title: 'ЮMoney', hint: 'Кошелёк или привязанная карта', limit: 250000 }
];

export function paymentOptions(config, amount) {
  if (!config?.enabled || !config.methodSelection || config.confirmationMode !== 'REDIRECT') return [];
  return options.filter(({ code, limit }) => config.methods.includes(code) && amount >= 1 && amount <= limit);
}

export function usePaymentChoice(config, amount, source, initial = '', active = true) {
  const [choice, setChoice] = useState(initial);
  const methods = active ? paymentOptions(config, amount) : [];
  const selected = methods.find((method) => method.code === choice) || methods[0];
  const select = (code) => {
    setChoice(code);
    trackGoal(METRIKA_GOALS.PAYMENT_METHOD_SELECTED, { payment_method: code.toLowerCase(), source });
  };
  return { methods, selected, select, source };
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
          <label key={code} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${selected.code === code ? 'border-primary bg-sky/50' : 'border-line bg-white hover:border-primary/50'}`}>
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
      <p className="mt-2 text-xs leading-5 text-muted">После нажатия «Оплатить» откроется защищённая страница ЮKassa.</p>
    </fieldset>
  );
}
