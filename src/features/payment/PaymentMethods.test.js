import { paymentOptions } from './PaymentMethods';
import { normalizePaymentConfig, normalizePaymentSession } from '../../utils/payment';

const config = normalizePaymentConfig({
  enabled: true, methodSelection: true, providerCode: 'YOOKASSA', confirmationMode: 'REDIRECT',
  methods: ['CARD', 'SBERPAY', 'YOOMONEY', 'SBP']
});

describe('storefront payment methods', () => {
  it('offers the configured choices in display order within supported limits', () => {
    const codes = (total) => paymentOptions(config, total).map((entry) => entry.code);
    expect(codes(15000)).toEqual(['SBP', 'CARD', 'SBERPAY', 'YOOMONEY']);
    expect(codes(250001)).toEqual(['SBP', 'CARD', 'SBERPAY']);
    expect(codes(350001)).toEqual(['SBP', 'SBERPAY']);
    expect(paymentOptions({ ...config, methods: ['CARD'] }, 100)).toHaveLength(1);
    expect(paymentOptions({ ...config, confirmationMode: 'EMBEDDED' }, 100)).toEqual([]);
    expect(paymentOptions({ ...config, methodSelection: false }, 100)).toEqual([]);
  });

  it('leaves method choice to the standard widget for embedded-capable stores', () => {
    expect(paymentOptions({ ...config, supportsEmbedded: true }, 12000)).toEqual([]);
  });

  it.each(['payments/internal/confirmation', 'payments/external/confirmation',
    'api-pages/v2/payment-confirm/epl', 'checkout/payments/sbp'])('accepts YooKassa redirect %s on the exact HTTPS origin', (path) => {
    const confirmationUrl = 'https://yoomoney.ru/' + path + '?orderId=fixture';
    expect(normalizePaymentSession({ confirmationUrl }).confirmationUrl).toBe(confirmationUrl);
    expect(normalizePaymentSession({ confirmationUrl: confirmationUrl.replace('.ru/', '.ru.example.org/') }).confirmationUrl).toBe('');
  });
});
