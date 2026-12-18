import CartPhoto from '../media/CartPhoto';
import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card } from '../ui';
import { CheckIcon, CloseIcon } from './icons';

function LastAddedCartNotice({ lastAddedItem, onDismiss }) {
  if (!lastAddedItem) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed left-1/2 z-[95] w-[min(calc(var(--viewport-inline,100vw)-1.5rem),390px)] -translate-x-1/2 translate-y-0 opacity-100 transition-all duration-200 sm:left-auto sm:right-4 sm:translate-x-0"
      style={{ top: 'calc(var(--site-header-height, 6.5rem) + 0.75rem)' }}
    >
      <Card
        variant="quiet"
        padding="sm"
        className="shadow-[0_10px_30px_rgba(38,43,37,0.16)]"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <CheckIcon className="h-4 w-4" />
              Добавлено в корзину
            </p>
            <p className="text-sm font-semibold text-ink">
              {lastAddedItem.name}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismiss}
            aria-label="Закрыть уведомление"
          >
            <CloseIcon />
          </Button>
        </div>

        <div className="mt-3 grid grid-cols-[56px_minmax(0,1fr)] gap-3">
          <div className="h-14 w-14 overflow-hidden rounded-xl border border-ink/10 bg-sand/60">
            <CartPhoto
              item={lastAddedItem}
              sizes="56px"
              alt={lastAddedItem.name}
              className="h-full w-full object-cover"
            >
              <div className="flex h-full w-full items-center justify-center text-[10px] text-muted">
                Фото
              </div>
            </CartPhoto>
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs text-muted">
              {lastAddedItem.variantName}
            </p>
            <p className="text-sm text-ink">
              {lastAddedItem.quantity} шт. ·{' '}
              <span className="font-semibold text-accent">
                {Number(lastAddedItem.unitPriceValue).toLocaleString('ru-RU')} ₽
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            as={Link}
            to="/cart"
            variant="secondary"
            size="sm"
            className="text-xs"
            onClick={onDismiss}
          >
            Открыть корзину
          </Button>
          <Button
            as={Link}
            to="/checkout"
            size="sm"
            className="text-xs"
            onClick={onDismiss}
          >
            К оформлению
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default LastAddedCartNotice;
