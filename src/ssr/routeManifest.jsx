import React, { Suspense, lazy, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import Home from '../pages/Home';
import EditorialPage from '../pages/EditorialPage';
import {
  getAllStorefrontRouteConfigs,
  notFoundRouteConfig,
  storefrontRouteConfig
} from './routeConfig';

const AboutPage = lazy(() => import('../pages/AboutPage'));
const BeddingSizeGuide = lazy(() => import('../pages/BeddingSizeGuide'));
const KazanovaPage = lazy(() => import('../pages/KazanovaPage'));
const CataloguePage = lazy(() => import('../pages/CataloguePage'));
const CategoryPage = lazy(() => import('../pages/CategoryPage'));
const DeliveryInfoPage = lazy(() => import('../pages/DeliveryInfoPage'));
const LegalInfoPage = lazy(() => import('../pages/LegalInfoPage'));
const PaymentInfoPage = lazy(() => import('../pages/PaymentInfoPage'));
const ProductPage = lazy(() => import('../pages/ProductPage'));
const ProductionInfoPage = lazy(() => import('../pages/ProductionInfoPage'));
const AdsConsentPage = lazy(() => import('../pages/legal/AdsConsentPage'));
const CookiesPolicyPage = lazy(() => import('../pages/legal/CookiesPolicyPage'));
const PersonalDataConsentPage = lazy(() => import('../pages/legal/PersonalDataConsentPage'));
const PrivacyPolicyPage = lazy(() => import('../pages/legal/PrivacyPolicyPage'));
const SalesTermsPage = lazy(() => import('../pages/legal/SalesTermsPage'));
const UserAgreementPage = lazy(() => import('../pages/legal/UserAgreementPage'));
const AccountPage = lazy(() => import('../pages/AccountPage'));
const CartPage = lazy(() => import('../pages/CartPage'));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage'));
const FavoritesPage = lazy(() => import('../pages/FavoritesPage'));
const LoginPage = lazy(() => import('../pages/LoginPage'));
const ManagerLoginPage = lazy(() => import('../pages/ManagerLoginPage'));
const ManagerPaymentLinkPage = lazy(() => import('../pages/ManagerPaymentLinkPage'));
const OrderPage = lazy(() => import('../pages/OrderPage'));
const SearchPage = lazy(() => import('../pages/SearchPage'));
const SearchRedirectPage = lazy(() => import('../pages/SearchRedirectPage'));
const SubscriptionActionPage = lazy(() => import('../pages/SubscriptionActionPage'));
const CampaignLandingPage = lazy(() => import('../pages/CampaignLandingPage'));
const CmsPreviewPage = lazy(() => import('../pages/CmsPreviewPage'));

function RouteFallback({ isStandaloneRoute = false }) {
  return (
    <div
      className={
        isStandaloneRoute
          ? 'flex min-h-screen items-center justify-center px-4 py-10 text-sm text-muted'
          : 'page-shell page-section text-center text-sm text-muted'
      }
    >
      Загружаем страницу…
    </div>
  );
}

function CsrRoute(routeElement, options = {}) {
  return (
    <Suspense fallback={<RouteFallback isStandaloneRoute={options.isStandaloneRoute} />}>
      {routeElement}
    </Suspense>
  );
}

function SubscribeRoute() {
  useEffect(() => {
    window.location.replace('/#newsletter');
  }, []);

  return null;
}

const routeRenderers = {
  home: () => <Home />,
  'cms-preview': () => CsrRoute(<CmsPreviewPage />),
  promo: () => CsrRoute(<CampaignLandingPage />),
  'category-search': () => CsrRoute(<SearchRedirectPage />),
  search: () => CsrRoute(<SearchPage />),
  category: () => CsrRoute(<CategoryPage />),
  product: () => CsrRoute(<ProductPage />),
  cart: () => CsrRoute(<CartPage />),
  checkout: () => CsrRoute(<CheckoutPage />),
  login: () => CsrRoute(<LoginPage />),
  account: () => CsrRoute(<AccountPage />),
  favorites: () => CsrRoute(<FavoritesPage />),
  subscribe: () => <SubscribeRoute />,
  'subscribe-confirm': () => CsrRoute(<SubscriptionActionPage mode="confirm" />),
  'subscribe-unsubscribe': () => CsrRoute(<SubscriptionActionPage mode="unsubscribe" />),
  about: () => CsrRoute(<AboutPage />),
  order: () => CsrRoute(<OrderPage />),
  pay: () => CsrRoute(<OrderPage />),
  'payment-info': () => CsrRoute(<PaymentInfoPage />),
  'delivery-info': () => CsrRoute(<DeliveryInfoPage />),
  'production-info': () => CsrRoute(<ProductionInfoPage />),
  'bedding-sizes': () => CsrRoute(<BeddingSizeGuide />),
  kazanova: () => CsrRoute(<KazanovaPage />),
  catalog: () => CsrRoute(<CataloguePage />),
  'legal-info': () => CsrRoute(<LegalInfoPage />),
  'privacy-policy': () => CsrRoute(<PrivacyPolicyPage />),
  'user-agreement': () => CsrRoute(<UserAgreementPage />),
  'ads-consent': () => CsrRoute(<AdsConsentPage />),
  'sales-terms': () => CsrRoute(<SalesTermsPage />),
  'cookies-policy': () => CsrRoute(<CookiesPolicyPage />),
  'personal-data-consent': () => CsrRoute(<PersonalDataConsentPage />),
  'manager-login': () => CsrRoute(<ManagerLoginPage />, { isStandaloneRoute: true }),
  'manager-payment-link': () => CsrRoute(<ManagerPaymentLinkPage />),
  'legacy-admin-redirect': () => <Navigate to="/manager/login" replace />,
  'not-found': () => <EditorialPage />
};

export const storefrontRoutes = storefrontRouteConfig.map((route) => ({
  ...route,
  renderElement: routeRenderers[route.id]
}));

export const notFoundRoute = {
  ...notFoundRouteConfig,
  renderElement: routeRenderers['not-found']
};

export function getAllStorefrontRoutes() {
  return getAllStorefrontRouteConfigs().map((route) => ({
    ...route,
    renderElement: routeRenderers[route.id]
  }));
}
