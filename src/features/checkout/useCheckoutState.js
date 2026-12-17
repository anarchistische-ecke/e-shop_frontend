import { paymentRequestOptions } from '../payment/widget';
import { usePaymentChoice, usesProviderChooser } from '../payment/PaymentMethods';
import { recordPaymentSession, trackPaymentStart } from '../../utils/paymentAnalytics';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CartContext } from '../../contexts/CartContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePaymentConfig } from '../../contexts/PaymentConfigContext';
import {
  checkoutCart,
  isApiRequestError
} from '../../api';
import { buildAbsoluteAppUrl } from '../../utils/url';
import { getCustomerSafeErrorMessage } from '../../utils/customerErrors';
import { createNotification } from '../../utils/notifications';
import { moneyToNumber } from '../../utils/product';
import {
  getAttributionSnapshot,
  METRIKA_GOALS,
  trackCheckoutStep,
  trackGoal
} from '../../utils/metrika';
import {
  hasEmbeddedPaymentSession,
  isEmbeddedPaymentMode,
  normalizePaymentSession
} from '../../utils/payment';
import {
  ACCOUNT_ORDERS_SECTION,
  buildAccountSectionPath,
  savePostCheckoutAccountBootstrap
} from '../../utils/account';
import { CHECKOUT_REQUEST_TIMEOUT_MS, CHECKOUT_STEPS } from './constants';
import { clearCheckoutDraft, loadCheckoutDraft, saveCheckoutDraft } from './draftStorage';
import {
  createInitialAttempt,
  createInitialCompletedSteps,
  createInitialSafeRetryState,
  createSafeRetryState,
  createTimeoutController,
  getStoredCartId
} from './state';
import {
  mapCheckoutBackendErrors,
  normalizeCheckoutPhone,
  STEP_FIELD_ORDER,
  validateCheckoutStep
} from './validation';
import {
  buildCheckoutAttemptSignature,
  formatRub,
  isAbortError,
  isEmailValid,
  resolveCheckoutAttempt
} from './utils';
import { readEnv } from '../../config/runtime';
import {
  ORDER_DELIVERY_LABEL,
  DELIVERY_SHORT_DISCLOSURE
} from '../../utils/delivery';

export const MANUAL_DELIVERY_NOTICE = DELIVERY_SHORT_DISCLOSURE;

function clampStep(step, max = CHECKOUT_STEPS.length - 1) {
  if (!Number.isInteger(step)) return 0;
  return Math.max(0, Math.min(step, max));
}

function resolveNameFromToken(tokenParsed) {
  const fullName = [tokenParsed?.given_name, tokenParsed?.family_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  return fullName || tokenParsed?.name || '';
}

function deliveryAddress(parts) {
  const pickup = parts.method === 'pickup';
  return {
    postalCode: parts.postalCode || '',
    city: parts.city || '',
    street: pickup ? 'Пункт выдачи — ' + (parts.pickupPoint?.trim() || 'согласовать с менеджером') : parts.street || '',
    address2: (pickup ? parts.pickupComment : parts.address2) || ''
  };
}

function composeHomeAddress(draft = {}) {
  const parts = deliveryAddress(draft);
  return [
    parts.postalCode ? `Индекс ${parts.postalCode}` : '',
    parts.city,
    parts.street,
    parts.address2
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(', ');
}

function splitHomeAddress(value = '') {
  const parts = String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const postalMatch = parts[0]?.match(/^Индекс\s+(.+)$/i);
  return {
    postalCode: postalMatch ? postalMatch[1] : '',
    city: postalMatch ? parts[1] || '' : parts[0] || '',
    street: postalMatch ? parts[2] || '' : parts[1] || '',
    address2: postalMatch ? parts.slice(3).join(', ') : parts.slice(2).join(', ')
  };
}

export function useCheckoutState() {
  const navigate = useNavigate();
  const { items: liveItems, cartId, pricing, refreshPricing, dismissLastAddedItem } = useContext(CartContext);
  const { tokenParsed, isAuthenticated, hasRole } = useAuth();
  const { paymentConfig, isPaymentConfigLoaded } = usePaymentConfig();
  const managerRole = readEnv('REACT_APP_KEYCLOAK_MANAGER_ROLE', 'manager') || 'manager';
  const isManager = isAuthenticated && hasRole(managerRole);

  const initialCartIdRef = useRef(cartId || getStoredCartId());
  const initialDraftRef = useRef(loadCheckoutDraft(initialCartIdRef.current) || {});
  const initialDraft = initialDraftRef.current;
  const initialAttemptRef = useRef(createInitialAttempt(initialDraft));
  const initialAttempt = initialAttemptRef.current;
  const formDraft = initialDraft.form || {};

  const [activeStep, setActiveStep] = useState(
    initialAttempt.key ? CHECKOUT_STEPS.length - 1 : clampStep(formDraft.activeStep)
  );
  const [completedSteps, setCompletedSteps] = useState(createInitialCompletedSteps(formDraft));
  const [fieldErrors, setFieldErrors] = useState(formDraft.fieldErrors || {});

  const [email, setEmail] = useState(formDraft.email || '');
  const [customerName, setCustomerName] = useState(formDraft.customerName || '');
  const [phone, setPhone] = useState(formDraft.phone || '');
  const [homeAddress, setHomeAddress] = useState(formDraft.homeAddress || '');
  const [addressParts, setAddressParts] = useState(
    formDraft.addressParts || splitHomeAddress(formDraft.homeAddress || '')
  );

  const [status, setStatus] = useState(formDraft.status || null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savePaymentMethod, setSavePaymentMethod] = useState(Boolean(formDraft.savePaymentMethod));
  const [expressMessage, setExpressMessage] = useState(formDraft.expressMessage || '');
  const [submitPhase, setSubmitPhase] = useState('idle');
  const [safeRetryState, setSafeRetryState] = useState(
    createInitialSafeRetryState(initialDraft, initialAttempt)
  );
  const [attempt, setAttempt] = useState(initialAttempt);
  const [itemSnapshot, setItemSnapshot] = useState(
    Array.isArray(initialDraft.itemSnapshot) ? initialDraft.itemSnapshot : []
  );

  const beginCheckoutTrackedRef = useRef(false);
  const paymentStepTrackedRef = useRef(false);

  const effectiveCartId = cartId || initialCartIdRef.current || getStoredCartId() || null;
  const items = liveItems.length ? liveItems : itemSnapshot;

  useEffect(() => {
    if (!liveItems.length) {
      if (!attempt.key && !safeRetryState && itemSnapshot.length) {
        setItemSnapshot([]);
      }
      return;
    }
    setItemSnapshot(liveItems);
  }, [attempt.key, itemSnapshot.length, liveItems, safeRetryState]);

  useEffect(() => {
    if (!email) {
      const fallbackEmail =
        tokenParsed?.email ||
        tokenParsed?.preferred_username ||
        tokenParsed?.username ||
        '';
      if (fallbackEmail) {
        setEmail(fallbackEmail);
      }
    }
    if (!customerName) {
      const fallbackName = resolveNameFromToken(tokenParsed);
      if (fallbackName) {
        setCustomerName(fallbackName);
      }
    }
    if (!phone) {
      const fallbackPhone =
        tokenParsed?.phone_number ||
        tokenParsed?.phone ||
        tokenParsed?.phoneNumber ||
        '';
      if (fallbackPhone) {
        setPhone(fallbackPhone);
      }
    }
  }, [customerName, email, phone, tokenParsed]);

  const itemsCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const total = useMemo(
    () => pricing ? moneyToNumber(pricing.finalTotal) : items.reduce(
      (sum, item) => sum + (item.unitPriceValue || moneyToNumber(item.unitPrice)) * item.quantity,
      0
    ),
    [items, pricing]
  );

  const payableTotal = total;
  const providerChooser = usesProviderChooser(paymentConfig);
  const paymentChoice = usePaymentChoice(paymentConfig, payableTotal, 'checkout', formDraft.paymentMethod,
    !(safeRetryState && initialAttempt.key && !formDraft.paymentMethod));
  // Preserve the original payload while restoring a timed-out attempt or loading config.
  const paymentMethod = safeRetryState && initialAttempt.key === attempt.key
    ? formDraft.paymentMethod
    : providerChooser && isAuthenticated && savePaymentMethod ? 'CARD'
    : paymentChoice.selected?.code || (!isPaymentConfigLoaded ? formDraft.paymentMethod : undefined);
  const saveCard = isAuthenticated && savePaymentMethod && (!paymentMethod || paymentMethod === 'CARD');
  const deliveryLabel = ORDER_DELIVERY_LABEL;
  const confirmationDeliveryLabel = homeAddress.trim() || 'Адрес не указан';

  const processingNotice = isSubmitting
    ? createNotification({
        type: 'info',
        title: submitPhase === 'redirecting' ? 'Открываем оплату' : 'Оформляем заказ',
        message:
          submitPhase === 'redirecting'
            ? isEmbeddedPaymentMode(paymentConfig)
              ? 'Сейчас откроется встроенная защищённая форма оплаты.'
              : 'Сейчас откроется защищённая страница оплаты.'
            : 'Не закрывайте страницу. Если связь прервётся, можно безопасно повторить попытку с тем же заказом.'
      })
    : null;

  const topNotification = processingNotice || status;

  const completedOrder = useRef(false);
  const draftPayload = useMemo(
    () => ({
      cartId: effectiveCartId,
      form: {
        activeStep,
        completedSteps,
        email,
        customerName,
        phone,
        homeAddress,
        addressParts,
        fieldErrors,
        paymentMethod,
        savePaymentMethod,
        expressMessage
      },
      itemSnapshot: liveItems.length ? liveItems : attempt.key || safeRetryState ? itemSnapshot : [],
      attempt,
      safeRetryState
    }),
    [
      activeStep,
      addressParts,
      attempt,
      completedSteps,
      customerName,
      effectiveCartId,
      email,
      expressMessage,
      fieldErrors,
      homeAddress,
      itemSnapshot,
      liveItems,
      phone,
      safeRetryState,
      paymentMethod,
      savePaymentMethod
    ]
  );

  useEffect(() => {
    if (!effectiveCartId || completedOrder.current) return;
    const hasContent = Boolean(
      draftPayload.itemSnapshot.length ||
      email.trim() ||
      customerName.trim() ||
      phone.trim() ||
      homeAddress.trim() ||
      attempt.key ||
      safeRetryState
    );
    if (!hasContent) {
      clearCheckoutDraft(effectiveCartId);
      return;
    }
    saveCheckoutDraft(effectiveCartId, draftPayload);
  }, [
    attempt.key,
    customerName,
    draftPayload,
    effectiveCartId,
    email,
    homeAddress,
    phone,
    safeRetryState
  ]);

  const updateAddressPart = useCallback((field, value) => {
    setAddressParts((current) => {
      const next = { ...current, [field]: value };
      setHomeAddress(composeHomeAddress(next));
      return next;
    });
  }, []);

  useEffect(() => {
    if (!itemsCount || beginCheckoutTrackedRef.current) return;
    trackGoal(METRIKA_GOALS.BEGIN_CHECKOUT, {
      cart_items: itemsCount,
      cart_total: Math.round(total)
    });
    beginCheckoutTrackedRef.current = true;
  }, [itemsCount, total]);

  useEffect(() => {
    const step = CHECKOUT_STEPS[activeStep];
    if (!step) return;
    trackCheckoutStep(activeStep + 1, {
      step: step.key,
      cart_items: itemsCount,
      cart_total: Math.round(payableTotal)
    }, items);
  }, [activeStep, items, itemsCount, payableTotal]);

  useEffect(() => {
    if (activeStep !== CHECKOUT_STEPS.length - 1 || paymentStepTrackedRef.current) return;
    trackGoal(METRIKA_GOALS.ADD_PAYMENT_INFO, {
      delivery_type: addressParts.method === 'pickup' ? 'PICKUP' : 'COURIER',
      cart_total: Math.round(payableTotal)
    });
    paymentStepTrackedRef.current = true;
  }, [activeStep, payableTotal, addressParts.method]);

  useEffect(() => {
    if (activeStep !== CHECKOUT_STEPS.length - 1 && expressMessage) {
      setExpressMessage('');
    }
  }, [activeStep, expressMessage]);

  const currentAttemptSignature = useMemo(() => {
    return buildCheckoutAttemptSignature({
      cartId: effectiveCartId,
      receiptEmail: email.trim().toLowerCase(),
      customerName: customerName.trim(),
      phone: normalizeCheckoutPhone(phone),
      homeAddress: homeAddress.trim(),
      returnUrl: buildAbsoluteAppUrl('/order/{token}'),
      orderPageUrl: buildAbsoluteAppUrl('/order/{token}'),
      confirmationMode: isPaymentConfigLoaded ? paymentConfig.confirmationMode : undefined,
      paymentMethod,
      savePaymentMethod: saveCard
    });
  }, [
    customerName,
    effectiveCartId,
    email,
    homeAddress,
    isAuthenticated,
    isPaymentConfigLoaded,
    paymentConfig.confirmationMode,
    paymentMethod,
    saveCard,
    phone,
    savePaymentMethod
  ]);

  useEffect(() => {
    if (!isPaymentConfigLoaded || !safeRetryState || !attempt.signature) return;
    if (currentAttemptSignature !== attempt.signature) {
      setSafeRetryState(null);
    }
  }, [attempt.signature, currentAttemptSignature, isPaymentConfigLoaded, safeRetryState]);

  const clearFieldError = useCallback((field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      return { ...prev, [field]: '' };
    });
  }, []);

  const applyStepFieldErrors = useCallback((keys, errors) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      keys.forEach((key) => {
        next[key] = errors[key] || '';
      });
      return next;
    });
  }, []);

  const markCompleted = useCallback((stepKey) => {
    setCompletedSteps((prev) => ({ ...prev, [stepKey]: true }));
  }, []);

  const validateStep = useCallback((stepKey) => {
    const errors = validateCheckoutStep(stepKey, {
      email,
      customerName,
      phone,
      homeAddress,
      addressParts
    });
    const fields = STEP_FIELD_ORDER[stepKey] || [];
    applyStepFieldErrors(fields, errors);
    const firstErrorField = fields.find((field) => Boolean(errors[field]));
    if (firstErrorField) {
      trackGoal(METRIKA_GOALS.CHECKOUT_FIELD_ERROR, {
        step: stepKey,
        field: firstErrorField
      });
    }
    return { valid: Object.keys(errors).length === 0, errors };
  }, [
    applyStepFieldErrors,
    addressParts,
    customerName,
    email,
    homeAddress,
    phone
  ]);

  const applyBackendErrors = useCallback((error) => {
    const mapped = mapCheckoutBackendErrors({
      details: isApiRequestError(error) ? error.details : null,
      message: error?.message || ''
    });
    if (!Object.keys(mapped.fieldErrors).length) {
      return false;
    }
    setFieldErrors((prev) => ({ ...prev, ...mapped.fieldErrors }));
    if (Number.isInteger(mapped.nextStep)) {
      setActiveStep(mapped.nextStep);
    }
    return true;
  }, []);

  const clearRecoveryState = useCallback(() => {
    setSafeRetryState(null);
  }, []);

  const clearStatus = useCallback(() => {
    setStatus(null);
  }, []);

  const handleEmailBlur = useCallback(() => {
    applyStepFieldErrors(['email'], validateCheckoutStep('contact', { email }));
  }, [applyStepFieldErrors, email]);

  const handleContactAddressNext = useCallback(() => {
    setStatus(null);
    const result = validateStep('contact_address');
    if (!result.valid) {
      trackGoal(METRIKA_GOALS.CHECKOUT_STEP_SUBMIT, {
        step: 'contact_address',
        outcome: 'fail'
      });
      setActiveStep(0);
      return;
    }

    trackGoal(METRIKA_GOALS.CHECKOUT_STEP_SUBMIT, {
      step: 'contact_address',
      outcome: 'success'
    });
    markCompleted('contact_address');
    setActiveStep(1);
  }, [markCompleted, validateStep]);

  const handleExpressCheckout = useCallback((providerLabel) => {
    setExpressMessage(
      isEmbeddedPaymentMode(paymentConfig)
        ? `${providerLabel} будет доступен во встроенной защищённой форме оплаты, если поддерживается вашим устройством и банком.`
        : `${providerLabel} будет доступен на защищённой платёжной странице, если поддерживается вашим устройством и банком.`
    );
  }, [paymentConfig]);

  const submitting = useRef(false);
  const submitCheckout = useCallback(async ({ retrying = false } = {}) => {
    if (submitting.current) return;
    setStatus(null);

    if (!items.length) {
      setStatus(createNotification({
        type: 'error',
        title: 'Корзина пуста',
        message: 'Добавьте товары перед оформлением заказа.'
      }));
      return;
    }

    if (!retrying) {
      if (!validateStep('contact_address').valid) {
        setActiveStep(0);
        return;
      }
    }

    const payload = {
      cartId: effectiveCartId || getStoredCartId(),
      receiptEmail: email.trim().toLowerCase(),
      customerName: customerName.trim(),
      phone: normalizeCheckoutPhone(phone),
      homeAddress: homeAddress.trim(),
      returnUrl: buildAbsoluteAppUrl('/order/{token}'),
      orderPageUrl: buildAbsoluteAppUrl('/order/{token}'),
      accountRedirectUrl: buildAbsoluteAppUrl('/account?order={orderId}#orders'),
      confirmationMode: isPaymentConfigLoaded ? paymentConfig.confirmationMode : undefined,
      paymentMethod,
      savePaymentMethod: saveCard,
      addressParts: deliveryAddress(addressParts),
      analyticsAttribution: getAttributionSnapshot()
    };

    const signature = buildCheckoutAttemptSignature(payload);
    const nextAttempt = resolveCheckoutAttempt({
      cartId: payload.cartId,
      signature,
      existingAttempt: attempt.key ? attempt : null
    });

    submitting.current = true;
    setAttempt(nextAttempt);
    setSafeRetryState(null);
    setSubmitPhase('submitting');
    setIsSubmitting(true);
    trackPaymentStart(paymentMethod, 'checkout');
    trackGoal(METRIKA_GOALS.CHECKOUT_SUBMIT, {
      payment_method: paymentMethod?.toLowerCase(),
      cart_items: itemsCount,
      cart_total: Math.round(payableTotal),
      retrying
    });

    const timeoutController = createTimeoutController(CHECKOUT_REQUEST_TIMEOUT_MS);

    try {
      // Keep the exact same provider mode when retrying an interrupted request,
      // including redirect attempts created before widget support.
      const options = await paymentRequestOptions(isPaymentConfigLoaded ? paymentConfig : null, paymentMethod, {
        saveCard,
        existingMode: nextAttempt === attempt ? attempt.paymentMode || payload.confirmationMode : undefined
      });
      setAttempt(prev => ({ ...prev, paymentMode: options.confirmationMode }));
      const response = await checkoutCart({
        ...payload,
        ...options,
        idempotencyKey: nextAttempt.key,
        signal: timeoutController.signal
      });

      const orderToken = response?.order?.publicToken || nextAttempt.orderToken || '';
      if (orderToken) {
        setAttempt((prev) => ({ ...prev, orderToken }));
      }

      const order = response?.order || null;
      const orderId = order?.id || '';
      const accountRedirectPath =
        response?.account?.redirectPath ||
        (orderId
          ? buildAccountSectionPath(ACCOUNT_ORDERS_SECTION, { orderId })
          : '/account#orders');
      const recoveryPath = orderToken ? '/order/' + encodeURIComponent(orderToken) : accountRedirectPath;
      const paymentSession = normalizePaymentSession(response?.payment, {
        returnUrl: buildAbsoluteAppUrl(recoveryPath)
      });
      const savedBootstrap = savePostCheckoutAccountBootstrap({
        order,
        orderId,
        publicToken: orderToken,
        email: response?.account?.email || payload.receiptEmail,
        accountStatus: response?.account?.status || '',
        redirectPath: accountRedirectPath,
        payment: response?.payment || null,
        paymentSession
      });

      const ready = recordPaymentSession(order, paymentSession, 'checkout', paymentMethod);
      trackGoal(METRIKA_GOALS.CHECKOUT_PAYMENT_RESULT, {
        outcome: ready ? 'success' : 'missing_session',
        payment_method: paymentMethod?.toLowerCase(),
        delivery_type: addressParts.method === 'pickup' ? 'PICKUP' : 'COURIER',
        cart_total: Math.round(payableTotal),
        account_status: response?.account?.status || ''
      });
      completedOrder.current = true;
      clearCheckoutDraft(payload.cartId);
      // The server consumed this cart. Re-read it without deleting any newer items.
      if (orderId && cartId === payload.cartId) {
        dismissLastAddedItem();
        void refreshPricing();
      }
      setSubmitPhase('redirecting');
      // Replace checkout before leaving so Back resumes the existing order.
      navigate(recoveryPath, {
        replace: true,
        state: {
          postCheckout: true,
          bootstrapSaved: Boolean(savedBootstrap),
          openEmbeddedPayment: hasEmbeddedPaymentSession(paymentSession),
          paymentMethod,
          paymentSession
        }
      });
      if (paymentSession.confirmationUrl && !hasEmbeddedPaymentSession(paymentSession)
          && (!order?.status || order.status === 'PENDING')) {
        try {
          window.location.assign(paymentSession.confirmationUrl);
        } catch { /* The order page already provides a retry action. */ }
      }
      return;
    } catch (err) {
      if (!completedOrder.current && (!isApiRequestError(err) || err?.status >= 500)) {
        recordPaymentSession(null, null, 'checkout', paymentMethod);
      }
      console.error('Checkout failed:', err);
      trackGoal(METRIKA_GOALS.CHECKOUT_PAYMENT_RESULT, {
        outcome: 'fail',
        reason: isApiRequestError(err) ? `http_${err.status}` : isAbortError(err) ? 'timeout' : 'client_error'
      });

      const handled = applyBackendErrors(err);
      if (handled) {
        setStatus(createNotification({
          type: 'error',
          title: 'Проверьте форму',
          message: 'Исправьте отмеченные поля и попробуйте снова.'
        }));
        setSafeRetryState(null);
      } else if (
        isApiRequestError(err) &&
        (err.details?.code === 'CHECKOUT_CART_CHANGED' ||
          err.details?.code === 'CHECKOUT_PROMO_LIMIT_REACHED')
      ) {
        const isPromoLimitReached = err.details?.code === 'CHECKOUT_PROMO_LIMIT_REACHED';
        const updatedPricing = await refreshPricing();
        if (updatedPricing) {
          setAttempt(createInitialAttempt());
        } else {
          setSafeRetryState(createSafeRetryState('conflict', {
            message: 'Не удалось обновить корзину. Попробуйте проверить её ещё раз.'
          }));
        }
        setStatus(createNotification({
          type: 'warning',
          title: isPromoLimitReached ? 'Лимит промокода исчерпан' : 'Корзина изменилась',
          message: isPromoLimitReached
            ? 'Вернитесь в корзину, чтобы удалить промокод и проверить сумму заказа.'
            : updatedPricing
              ? 'Проверьте товары и сумму заказа, затем снова перейдите к оплате.'
              : 'Обновите корзину перед оплатой.'
        }));
      } else if (isApiRequestError(err) && err.status === 409) {
        setActiveStep(CHECKOUT_STEPS.length - 1);
        setSafeRetryState(createSafeRetryState('conflict', {
          orderToken: nextAttempt.orderToken || attempt.orderToken || '',
          message: getCustomerSafeErrorMessage(err, {
            context: 'checkout',
            fallbackMessage: 'Подождите немного и выполните безопасную проверку ещё раз.'
          })
        }));
        setStatus(createNotification({
          type: 'warning',
          title: 'Заказ уже обрабатывается',
          message: 'Подождите немного и выполните безопасную проверку ещё раз.'
        }));
      } else if (
        isAbortError(err) ||
        !isApiRequestError(err) ||
        (isApiRequestError(err) && err.status >= 500 && err.details?.recoverable !== false)
      ) {
        setActiveStep(CHECKOUT_STEPS.length - 1);
        setSafeRetryState(createSafeRetryState('timeout', {
          orderToken: nextAttempt.orderToken || attempt.orderToken || ''
        }));
        setStatus(createNotification({
          type: 'warning',
          title: 'Связь нестабильна',
          message: 'Мы сохранили попытку оформления. Повторная проверка не создаст дубль заказа.'
        }));
      } else {
        setStatus(createNotification({
          type: 'error',
          title: 'Не удалось оформить заказ',
          message: getCustomerSafeErrorMessage(err, {
            context: 'checkout',
            fallbackMessage: 'Попробуйте ещё раз.'
          })
        }));
      }
    } finally {
      timeoutController.cancel();
      submitting.current = completedOrder.current;
      setSubmitPhase('idle');
      setIsSubmitting(false);
    }
  }, [
    applyBackendErrors,
    addressParts,
    attempt,
    customerName,
    effectiveCartId,
    email,
    homeAddress,
    isAuthenticated,
    isPaymentConfigLoaded,
    items.length,
    cartId,
    dismissLastAddedItem,
    navigate,
    payableTotal,
    paymentConfig,
    paymentMethod,
    saveCard,
    phone,
    refreshPricing,
    savePaymentMethod,
    validateStep
  ]);

  const handleSubmit = useCallback(async (event) => {
    if (event?.preventDefault) {
      event.preventDefault();
    }
    await submitCheckout({ retrying: false });
  }, [submitCheckout]);

  const handleSafeRetry = useCallback(async () => {
    await submitCheckout({ retrying: true });
  }, [submitCheckout]);

  const submitLabel = activeStep === 0
    ? 'Проверить заказ'
    : isSubmitting
      ? 'Оформляем заказ…'
      : safeRetryState
        ? safeRetryState.retryLabel || 'Проверить ещё раз'
        : `Оплатить ${formatRub(payableTotal)}`;

  return {
    isManager,
    activeStep,
    setActiveStep,
    completedSteps,
    fieldErrors,
    clearFieldError,
    email,
    setEmail,
    customerName,
    setCustomerName,
    phone,
    setPhone,
    homeAddress,
    setHomeAddress,
    addressParts,
    updateAddressPart,
    topNotification,
    isSubmitting,
    paymentChoice,
    providerChooser,
    savePaymentMethod,
    setSavePaymentMethod,
    expressMessage,
    submitLabel,
    processingNotice,
    safeRetryState,
    handleSafeRetry,
    items,
    itemsCount,
    pricing,
    total,
    deliveryLabel,
    payableTotal,
    confirmationDeliveryLabel,
    deliveryNotice: MANUAL_DELIVERY_NOTICE,
    handleExpressCheckout,
    handleContactAddressNext,
    handleSubmit,
    formatRub,
    moneyToNumber,
    isAuthenticated,
    clearStatus,
    clearRecoveryState,
    handleEmailBlur
  };
}
