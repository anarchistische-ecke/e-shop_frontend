import React from 'react';
import { Button, FieldError, Input } from '../../components/ui';
import DeliveryQuoteLink from '../../components/commerce/DeliveryQuoteLink';

function AddressStep({
  addressParts = {},
  fieldErrors,
  onAddressPartChange,
  submitLabel,
  primaryActionRef,
  disabled = false
}) {
  const handlePartChange = (field) => (event) => onAddressPartChange(field, event.target.value);
  const pickup = addressParts.method === 'pickup';
  const hasAddressError = Boolean(fieldErrors.homeAddress);
  const cityError = hasAddressError && !addressParts.city?.trim();
  const postalError = hasAddressError && !cityError && Boolean(addressParts.postalCode && !/^[0-9]{6}$/.test(addressParts.postalCode));
  const streetError = hasAddressError && !cityError && !postalError;
  const addressErrorId = hasAddressError ? 'checkout-home-address-error' : undefined;

  return (
    <section className="mt-6 border-t border-ink/10 pt-6 sm:mt-8 sm:pt-7" aria-labelledby="checkout-address-title">
      <h2 id="checkout-address-title" tabIndex={-1} className="mb-4 text-2xl font-semibold">Адрес доставки</h2>
      <fieldset className="mb-4" disabled={disabled}>
        <legend className="text-sm font-medium">Как вам удобнее получить заказ?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {['courier', 'pickup'].map((method) => (
            <label key={method} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-sky/50">
              <input type="radio" name="deliveryPreference" value={method} checked={(addressParts.method || 'courier') === method} onChange={handlePartChange('method')} />
              {method === 'courier' ? 'Курьером' : 'Пункт выдачи'}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Доставка бесплатно. Менеджер подтвердит доступность выбранного способа и сроки до отправки.</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="checkout-city">Город</label>
          <Input
            id="checkout-city"
            value={addressParts.city || ''}
            onChange={handlePartChange('city')}
            placeholder="Краснодар"
            autoComplete="shipping address-level2"
            invalid={cityError}
            aria-invalid={cityError}
            aria-errormessage={addressErrorId}
            required
            disabled={disabled}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="checkout-postal-code">
            Индекс <span className="font-normal text-muted">(необязательно)</span>
          </label>
          <Input
            id="checkout-postal-code"
            value={addressParts.postalCode || ''}
            onChange={handlePartChange('postalCode')}
            placeholder="350000"
            inputMode="numeric"
            maxLength={6}
            invalid={postalError}
            aria-invalid={postalError}
            aria-errormessage={addressErrorId}
            autoComplete="shipping postal-code"
            disabled={disabled}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="checkout-home-address">{pickup ? 'Адрес пункта выдачи (необязательно)' : 'Улица, дом'}</label>
          <Input
            id="checkout-home-address"
            value={(pickup ? addressParts.pickupPoint : addressParts.street) || ''}
            onChange={handlePartChange(pickup ? 'pickupPoint' : 'street')}
            placeholder={pickup ? 'Подберём вместе с менеджером' : 'ул. Красная, 1'}
            autoComplete={pickup ? 'off' : 'shipping address-line1'}
            invalid={streetError}
            aria-invalid={streetError}
            aria-errormessage={addressErrorId}
            required={!pickup}
            disabled={disabled}
          />
          <FieldError id="checkout-home-address-error">{fieldErrors.homeAddress}</FieldError>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="checkout-address-extra">
            {pickup ? 'Комментарий' : 'Квартира, подъезд, комментарий'} <span className="font-normal text-muted">(необязательно)</span>
          </label>
          <Input
            id="checkout-address-extra"
            value={(pickup ? addressParts.pickupComment : addressParts.address2) || ''}
            onChange={handlePartChange(pickup ? 'pickupComment' : 'address2')}
            placeholder={pickup ? 'Удобный район' : 'кв. 12, подъезд 3'}
            autoComplete={pickup ? 'off' : 'shipping address-line2'}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="mt-4 text-sm leading-relaxed text-muted">
        <DeliveryQuoteLink disabled={disabled} />
      </div>
      <Button ref={primaryActionRef} type="submit" className="mt-2 w-full sm:w-auto" disabled={disabled}>
        {submitLabel}
      </Button>
    </section>
  );
}

export default AddressStep;
