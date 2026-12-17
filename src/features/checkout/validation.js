import { FIELD_TO_STEP } from './constants';
import { inferFieldByMessage, isEmailValid, mapBackendField } from './utils';
import { sanitizeCustomerFieldMessage } from '../../utils/customerErrors';

export function normalizeCheckoutPhone(value) {
  const compact = String(value || '').replace(/[\s()\-]/g, '');
  if (/^\d{10}$/.test(compact)) return '+7' + compact;
  if (/^[78]\d{10}$/.test(compact)) return '+7' + compact.slice(1);
  return compact;
}

export const CHECKOUT_VALIDATION_SCHEMA = {
  email: {
    step: 'contact_address',
    validate: ({ email }) => {
      const normalizedEmail = String(email || '').trim();
      if (!normalizedEmail) {
        return 'Укажите электронную почту для чека и подтверждения заказа.';
      }
      if (!isEmailValid(normalizedEmail)) {
        return 'Проверьте формат электронной почты, например pochta@example.ru.';
      }
      return '';
    }
  },
  customerName: {
    step: 'contact_address',
    validate: ({ customerName }) =>
      String(customerName || '').trim() ? '' : 'Укажите имя получателя.'
  },
  phone: {
    step: 'contact_address',
    validate: ({ phone }) => {
      if (!String(phone || '').trim()) return 'Укажите телефон для связи.';
      return /^\+(?:7\d{10}|[1-689]\d{7,14})$/.test(normalizeCheckoutPhone(phone))
        ? '' : 'Проверьте номер телефона, например +7 900 123-45-67.';
    }
  },
  homeAddress: {
    step: 'contact_address',
    validate: ({ homeAddress, addressParts }) => {
      if (!addressParts) return String(homeAddress || '').trim() ? '' : 'Укажите город и улицу с домом.';
      if (!String(addressParts.city || '').trim()) return 'Укажите город.';
      if (addressParts.postalCode && !/^\d{6}$/.test(addressParts.postalCode)) return 'Индекс должен содержать 6 цифр.';
      if (addressParts.method !== 'pickup' && !String(addressParts.street || '').trim()) return 'Укажите улицу и дом.';
      return '';
    }
  }
};

export const STEP_FIELD_ORDER = {
  contact: ['email', 'customerName', 'phone'],
  address: ['homeAddress'],
  contact_address: ['email', 'customerName', 'phone', 'homeAddress'],
  review_payment: []
};

export function validateCheckoutStep(stepKey, draft) {
  const fieldNames = STEP_FIELD_ORDER[stepKey] || [];
  return fieldNames.reduce((acc, fieldName) => {
    const rule = CHECKOUT_VALIDATION_SCHEMA[fieldName];
    if (!rule) return acc;
    const message = rule.validate(draft);
    if (message) {
      acc[fieldName] = message;
    }
    return acc;
  }, {});
}

export function mapCheckoutBackendErrors(error) {
  const details = error?.details || null;
  const fieldErrors = Array.isArray(details?.fieldErrors) ? details.fieldErrors : [];
  const mappedErrors = {};

  fieldErrors.forEach((fieldError) => {
    const field = mapBackendField(fieldError?.field);
    if (!field) return;
    const message =
      typeof fieldError?.message === 'string' && fieldError.message.trim()
        ? sanitizeCustomerFieldMessage(fieldError.message)
        : 'Проверьте это поле.';
    mappedErrors[field] = message;
  });

  if (!Object.keys(mappedErrors).length) {
    const fallbackMessage =
      typeof details?.message === 'string' && details.message.trim()
        ? details.message.trim()
        : error?.message || '';
    const inferredField = inferFieldByMessage(fallbackMessage);
    if (inferredField) {
      mappedErrors[inferredField] = sanitizeCustomerFieldMessage(fallbackMessage);
    }
  }

  const nextStep = Object.keys(mappedErrors)
    .map((field) => FIELD_TO_STEP[field])
    .filter((stepIndex) => Number.isInteger(stepIndex))
    .sort((a, b) => a - b)[0];

  return {
    fieldErrors: mappedErrors,
    nextStep: Number.isInteger(nextStep) ? nextStep : null
  };
}
