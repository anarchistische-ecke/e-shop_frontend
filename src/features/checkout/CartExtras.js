import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCatalogueListing, getPublicOrder } from '../../api';
import ProductCard from '../../components/ProductCard';
import { loadPostCheckoutAccountBootstrap } from '../../utils/account';
import { canPayOrder } from '../../utils/payment';
import { moneyToNumber } from '../../utils/product';
import { trackProductList } from '../../utils/metrika';
import { formatRub } from './utils';

export function PendingOrderLink() {
  const [order, setOrder] = useState(null);
  useEffect(() => {
    const saved = loadPostCheckoutAccountBootstrap();
    if (!saved) return undefined;
    let active = true;
    getPublicOrder(saved.publicToken).then((updated) => {
      if (active && saved.orderId === updated?.id && canPayOrder(updated)) {
        setOrder({ ...updated, publicToken: saved.publicToken });
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!order) return null;
  return (
    <Link to={'/order/' + encodeURIComponent(order.publicToken)} className="mb-4 block rounded-lg border border-primary/30 bg-sky/50 p-4 text-sm font-semibold text-primary">
      Продолжить оплату заказа №{String(order.id).slice(0, 8)} · {formatRub(moneyToNumber(order.totalAmount || order.total))} →
    </Link>
  );
}

// PromotionPricingService applies thresholds to saleSubtotal and discounts eligible items only.
export function nextDiscount(pricing) {
  if (pricing?.promoCode || !pricing?.saleSubtotal || moneyToNumber(pricing.eligibleDiscountSubtotal) <= 0) return null;
  const total = moneyToNumber(pricing.saleSubtotal);
  const next = [[50000, 5], [65000, 7], [100000, 10]].find(([threshold]) => threshold > total);
  if (!next || total < next[0] * 0.6) return null;
  return { remaining: next[0] - total, percent: next[1] };
}

export function CartSuggestions({ items }) {
  const [products, setProducts] = useState([]);
  const category = items.some((item) => /плед|покрывало/i.test(item.productInfo?.name)) ? 'kpb' : 'rugs';
  const excluded = items.map((item) => item.productInfo?.id || item.productId).join(',');
  useEffect(() => {
    let active = true;
    const ids = new Set(excluded.split(','));
    getCatalogueListing({ category, inStock: true, page: 0, size: 8 })
      .then((data) => {
        if (!active) return;
        const picks = (data?.items || []).filter((product) => product?.id && !ids.has(String(product.id))).slice(0, 4);
        setProducts(picks);
        if (picks.length) trackProductList(picks, { listName: 'cart_complements' });
      })
      .catch(() => { if (active) setProducts([]); });
    return () => { active = false; };
  }, [category, excluded]);
  if (!products.length) return null;
  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="mb-4 text-2xl font-semibold">Дополните заказ</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {products.map((product, index) => (
          <ProductCard key={product.id} product={product} listName="cart_complements" position={index + 1} />
        ))}
      </div>
    </section>
  );
}
