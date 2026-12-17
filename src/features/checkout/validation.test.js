import {
  mapCheckoutBackendErrors,
  validateCheckoutStep
} from './validation';

describe('checkout validation', () => {
  it('requires a reachable phone and a complete courier address, but accepts city-only pickup', () => {
    for (const phone of ['1', '12345x67890', '+7999123456']) {
      expect(validateCheckoutStep('contact', { phone }).phone).toBeTruthy();
    }
    for (const phone of ['8 (999) 123-45-67', '9991234567', '+79991234567', '+375291234567']) {
      expect(validateCheckoutStep('contact', { phone }).phone).toBeUndefined();
    }
    const addressParts = { city: 'Москва', method: 'pickup' };
    expect(validateCheckoutStep('address', { addressParts })).toEqual({});
    expect(validateCheckoutStep('address', { addressParts: { ...addressParts, method: 'courier' } }).homeAddress).toBeTruthy();
    expect(validateCheckoutStep('address', { addressParts: { ...addressParts, postalCode: '123' } }).homeAddress).toBeTruthy();
  });
  it('validates manual checkout contact fields', () => {
    expect(
      validateCheckoutStep('contact', {
        email: '',
        customerName: '',
        phone: ''
      })
    ).toEqual({
      email: 'Укажите электронную почту для чека и подтверждения заказа.',
      customerName: 'Укажите имя получателя.',
      phone: 'Укажите телефон для связи.'
    });
  });

  it('validates the manual home address step', () => {
    expect(validateCheckoutStep('address', { homeAddress: '' })).toEqual({
      homeAddress: 'Укажите город и улицу с домом.'
    });
  });

  it('maps backend field errors to checkout fields and steps', () => {
    expect(
      mapCheckoutBackendErrors({
        details: {
          fieldErrors: [
            { field: 'customerName', message: 'Customer name is required' },
            { field: 'homeAddress', message: 'Home address is required' }
          ]
        }
      })
    ).toEqual({
      fieldErrors: {
        customerName: 'Проверьте это поле.',
        homeAddress: 'Проверьте это поле.'
      },
      nextStep: 0
    });
  });

  it('maps receipt email errors back to the contact step', () => {
    expect(
      mapCheckoutBackendErrors({
        details: {
          fieldErrors: [
            { field: 'receiptEmail', message: 'Email is required' }
          ]
        }
      })
    ).toEqual({
      fieldErrors: {
        email: 'Проверьте это поле.'
      },
      nextStep: 0
    });
  });

  it('sanitizes sensitive backend field messages before showing them to customers', () => {
    expect(
      mapCheckoutBackendErrors({
        details: {
          fieldErrors: [
            {
              field: 'homeAddress',
              message: 'org.springframework.dao.DataIntegrityViolationException: duplicate key value violates unique constraint'
            }
          ]
        }
      })
    ).toEqual({
      fieldErrors: {
        homeAddress: 'Проверьте это поле.'
      },
      nextStep: 0
    });
  });

  it('infers a checkout field from a plain backend message', () => {
    expect(
      mapCheckoutBackendErrors({
        message: 'Delivery address is required'
      })
    ).toEqual({
      fieldErrors: {
        homeAddress: 'Проверьте это поле.'
      },
      nextStep: 0
    });
  });
});
