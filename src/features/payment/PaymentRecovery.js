import React, { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { usePaymentConfig } from '../../contexts/PaymentConfigContext';
import { moneyToNumber } from '../../utils/product';
import { loadCheckoutDraft, saveCheckoutDraft } from '../checkout/draftStorage';
import { paymentOptions } from './PaymentMethods';
import { CartContext } from '../../contexts/CartContext';

// A previously issued hosted link is tied to its payment method. Going back
// does not invalidate that link. Never start another payment while it is live.
function useNextMethod(order) {
  const { paymentConfig } = usePaymentConfig();
  const options = paymentOptions(paymentConfig, moneyToNumber(order?.totalAmount || order?.total));
  const key = 'payment-retry:' + order.id;
  const [code, setCode] = useState(() => {
    try { return window.sessionStorage.getItem(key) || ''; } catch { return ''; }
  });
  const select = value => {
    setCode(value);
    try { window.sessionStorage.setItem(key, value); } catch { /* Optional preference. */ }
  };
  const selected = options.find(item => item.code === code)?.code || '';
  const picker = options.length > 0 ? (
    <label className="mt-2 block text-sm">Способ оплаты при новом оформлении
      <select className="mt-1 block w-full rounded-lg border border-line bg-white p-3" value={selected}
        onChange={event => select(event.target.value)}>
        <option value="">Выбрать при оформлении</option>
        {options.map(item => <option key={item.code} value={item.code}>{item.title}</option>)}
      </select>
    </label>
  ) : null;
  return { selected, picker };
}

export function HostedPaymentHelp({ order, refresh, disabled }) {
  const { selected, picker } = useNextMethod(order);
  const [open, setOpen] = useState(Boolean(selected));
  return (
    <div className="my-2">
      <Button block variant="secondary" type="button" disabled={disabled} aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open) refresh();
        }}>
        {open ? 'Скрыть варианты' : 'Изменить способ оплаты'}
      </Button>
      {open && <p role="status" className="mt-2 text-sm">
        ЮKassa ещё ждёт оплату по прежней ссылке. Пока она активна, способ изменить нельзя.
        Если деньги не списаны, дождитесь отмены платежа и нажмите «Вернуть товары в корзину».
        {picker ? 'Выбор ниже сохранится для нового оформления.' : 'При новом оформлении выберите другой способ в форме ЮKassa.'}
      </p>}
      {open && picker}
    </div>
  );
}

export function CancelledPaymentCart({ order }) {
  const { items, addVariantItem, cartId } = useContext(CartContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { selected, picker } = useNextMethod(order);
  if (order?.status !== 'CANCELLED' || order.paymentSummary?.status !== 'CANCELLED' ||
      !order.items?.length || !order.items.every(item => item.variantId)) return null;
  const restore = async () => {
    if (busy || !cartId) return;
    setBusy(true);
    setError('');
    try {
      const quantities = new Map();
      for (const item of order.items) {
        quantities.set(item.variantId, (quantities.get(item.variantId) || 0) + Number(item.quantity || 1));
      }
      for (const [id, count] of quantities) {
        const missing = count - Number(items.find(item => item.variantId === id)?.quantity || 0);
        if (missing > 0 && !(await addVariantItem(id, missing, { notifyOnError: false }))?.ok) {
          setError('Не все товары доступны. Проверьте состав корзины перед оформлением.');
          return;
        }
      }
      const draft = loadCheckoutDraft(cartId);
      if (selected && !draft?.attempt?.key) {
        const { savedAt, ...rest } = draft || {};
        saveCheckoutDraft(cartId, { ...rest, form: { ...draft?.form, paymentMethod: selected } });
      }
      navigate('/cart');
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2">
      <p className="text-sm">Платёж отменён. Проверьте наличие и цены в корзине, затем выберите другой способ оплаты.</p>
      {picker}
      <Button type="button" disabled={busy || !cartId} onClick={restore}>
        {busy ? 'Возвращаем товары…' : 'Вернуть товары в корзину'}
      </Button>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}
