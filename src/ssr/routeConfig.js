import { matchPath } from 'react-router-dom';

export const routeSeoConfig = {
  home: {
    title: 'Домашний текстиль для уютного дома',
    description:
      'Постельное белье, пледы, полотенца и домашний текстиль с доставкой по России. Натуральные ткани, безопасная оплата и понятные условия покупки.',
    canonicalPath: '/'
  },
  'category-search': {
    title: 'Поиск',
    description: 'Поиск по каталогу домашнего текстиля.',
    canonicalPath: '/search',
    robots: 'noindex,follow'
  },
  search: {
    title: 'Поиск',
    description: 'Поиск по каталогу домашнего текстиля.',
    canonicalPath: '/search',
    robots: 'noindex,follow'
  },
  cart: {
    title: 'Корзина',
    description: 'Корзина покупателя интернет-магазина домашнего текстиля.',
    canonicalPath: '/cart',
    robots: 'noindex,nofollow'
  },
  checkout: {
    title: 'Оформление заказа',
    description: 'Оформление заказа в интернет-магазине домашнего текстиля.',
    canonicalPath: '/checkout',
    robots: 'noindex,nofollow'
  },
  login: {
    title: 'Вход',
    description: 'Вход в личный кабинет покупателя.',
    canonicalPath: '/login',
    robots: 'noindex,nofollow'
  },
  account: {
    title: 'Личный кабинет',
    description: 'Личный кабинет покупателя.',
    canonicalPath: '/account',
    robots: 'noindex,nofollow'
  },
  favorites: {
    title: 'Избранное',
    description: 'Избранные товары покупателя.',
    canonicalPath: '/favorites',
    robots: 'noindex,nofollow'
  },
  subscribe: {
    title: 'Подписка на рассылку',
    description: 'Форма подписки на новости и специальные предложения.',
    canonicalPath: '/',
    robots: 'noindex,follow'
  },
  'subscribe-confirm': {
    title: 'Подтверждение подписки',
    description: 'Подтверждение подписки на рассылку.',
    canonicalPath: '/subscribe/confirm',
    robots: 'noindex,nofollow'
  },
  'subscribe-unsubscribe': {
    title: 'Отказ от рассылки',
    description: 'Отключение рекламной рассылки.',
    canonicalPath: '/subscribe/unsubscribe',
    robots: 'noindex,nofollow'
  },
  order: {
    title: 'Статус заказа',
    description: 'Страница заказа покупателя.',
    canonicalPath: '/order',
    robots: 'noindex,nofollow'
  },
  pay: {
    title: 'Оплата заказа',
    description: 'Безопасная страница оплаты заказа.',
    canonicalPath: '/pay',
    robots: 'noindex,nofollow'
  },
  'manager-login': {
    title: 'Вход для менеджера',
    description: 'Вход в кабинет менеджера.',
    canonicalPath: '/manager/login',
    robots: 'noindex,nofollow'
  },
  'manager-payment-link': {
    title: 'Ссылка на оплату',
    description: 'Создание ссылки на оплату заказа менеджером.',
    canonicalPath: '/manager/payment-link',
    robots: 'noindex,nofollow'
  },
  'legacy-admin-redirect': {
    title: 'Администрирование',
    description: 'Служебный раздел сайта.',
    canonicalPath: '/manager/login',
    robots: 'noindex,nofollow'
  },
  'not-found': {
    title: '404',
    description: 'Страница не найдена.',
    canonicalPath: '/404',
    robots: 'noindex,nofollow'
  }
};

export const storefrontRouteConfig = [
  { id: 'home', path: '/', renderMode: 'ssr', seo: routeSeoConfig.home },
  { id: 'cms-preview', path: '/__cms-preview/view', renderMode: 'ssr' },
  { id: 'promo', path: '/promo/:slug', renderMode: 'ssr' },
  { id: 'category-search', path: '/category/search', renderMode: 'csr', seo: routeSeoConfig['category-search'] },
  { id: 'search', path: '/search', renderMode: 'csr', seo: routeSeoConfig.search },
  { id: 'category', path: '/category/:slug', renderMode: 'ssr' },
  { id: 'product', path: '/product/:id/:slug', renderMode: 'ssr' },
  { id: 'product', path: '/product/:id', renderMode: 'ssr' },
  { id: 'cart', path: '/cart', renderMode: 'csr', seo: routeSeoConfig.cart },
  { id: 'checkout', path: '/checkout', renderMode: 'csr', seo: routeSeoConfig.checkout },
  { id: 'login', path: '/login', renderMode: 'csr', seo: routeSeoConfig.login },
  { id: 'account', path: '/account', renderMode: 'csr', seo: routeSeoConfig.account },
  { id: 'favorites', path: '/favorites', renderMode: 'csr', seo: routeSeoConfig.favorites },
  { id: 'subscribe', path: '/subscribe', renderMode: 'csr', seo: routeSeoConfig.subscribe },
  { id: 'subscribe-confirm', path: '/subscribe/confirm', renderMode: 'csr', seo: routeSeoConfig['subscribe-confirm'] },
  { id: 'subscribe-unsubscribe', path: '/subscribe/unsubscribe', renderMode: 'csr', seo: routeSeoConfig['subscribe-unsubscribe'] },
  { id: 'about', path: '/about', renderMode: 'ssr' },
  { id: 'order', path: '/order/:token', renderMode: 'csr', seo: routeSeoConfig.order },
  { id: 'pay', path: '/pay/:token', renderMode: 'csr', seo: routeSeoConfig.pay },
  { id: 'payment-info', path: '/info/payment', renderMode: 'ssr' },
  { id: 'delivery-info', path: '/info/delivery', renderMode: 'ssr' },
  { id: 'production-info', path: '/info/production', renderMode: 'ssr' },
  { id: 'bedding-sizes', path: '/info/razmery-postelnogo-belya', renderMode: 'ssr' },
  { id: 'kazanova', path: '/brands/kazanova', renderMode: 'ssr' },
  { id: 'catalog', path: '/catalog', renderMode: 'ssr' },
  { id: 'legal-info', path: '/info/legal', renderMode: 'ssr' },
  { id: 'privacy-policy', path: '/konfidentsialnost-i-zashchita-informatsii', renderMode: 'ssr' },
  { id: 'user-agreement', path: '/polzovatelskoe-soglashenie', renderMode: 'ssr' },
  { id: 'ads-consent', path: '/soglasie-na-poluchenie-reklamy', renderMode: 'ssr' },
  { id: 'sales-terms', path: '/usloviya-prodazhi', renderMode: 'ssr' },
  { id: 'cookies-policy', path: '/kuki', renderMode: 'ssr' },
  { id: 'personal-data-consent', path: '/soglasie-na-obrabotku-pd', renderMode: 'ssr' },
  { id: 'manager-login', path: '/manager/login', renderMode: 'csr', seo: routeSeoConfig['manager-login'] },
  { id: 'manager-payment-link', path: '/manager/payment-link', renderMode: 'csr', seo: routeSeoConfig['manager-payment-link'] },
  { id: 'legacy-admin-redirect', path: '/admin/*', renderMode: 'csr', seo: routeSeoConfig['legacy-admin-redirect'] }
];

export const notFoundRouteConfig = {
  id: 'not-found',
  path: '*',
  renderMode: 'ssr',
  seo: routeSeoConfig['not-found']
};

const editorialPageRouteConfig = { id: 'editorial-page', path: '*', renderMode: 'ssr' };
const reservedEditorialSegments = new Set([
  ...storefrontRouteConfig
    .map(({ path }) => path.split('/')[1])
    .filter((segment) => segment && segment !== 'info'),
  'home', '404', 'api', 'assets', 'static', 'public', 'fonts', 'legal', 'legal-assets',
  'legal-docs', 'media', 'robots', 'sitemap',
  'health', 'healthz', 'actuator', 'metrics', 'internal', 'auth', 'directus', 'keycloak',
  'content', 'catalogue', 'products', 'categories', 'brands', 'carts', 'customers',
  'orders', 'payments', 'promotions', '_next', '_vite', '__vite_ping'
]);
const invalidEditorialSegmentCharacter = /[^\p{L}\p{M}\p{N}_~-]/u;

export function encodeEditorialPath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

export function resolveEditorialPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname === '/') return null;

  const trailingSlash = pathname.endsWith('/');
  let segments;
  try {
    segments = pathname.slice(1, trailingSlash ? -1 : undefined).split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments.some((segment) => !segment || invalidEditorialSegmentCharacter.test(segment))) return null;
  if (reservedEditorialSegments.has(segments[0].toLowerCase())) return null;

  const decoded = `/${segments.join('/')}${trailingSlash ? '/' : ''}`;
  if (decoded.length > 255 || storefrontRouteConfig.some(({ path }) => matchPath(path, decoded))) return null;
  return decoded;
}

export function getAllStorefrontRouteConfigs() {
  return [...storefrontRouteConfig, notFoundRouteConfig];
}

export function matchStorefrontRoute(pathname = '/') {
  for (const route of storefrontRouteConfig) {
    const match = matchPath(route.path, pathname);
    if (match) {
      if (route.id === 'category') {
        try {
          const slug = decodeURIComponent(match.params.slug);
          if (slug.includes('/') || slug.includes('\\')) break;
          return { route, params: { slug } };
        } catch {
          break;
        }
      }
      return {
        route,
        params: match.params || {}
      };
    }
  }

  const path = resolveEditorialPath(pathname);
  if (path) return { route: editorialPageRouteConfig, params: { path } };

  return {
    route: notFoundRouteConfig,
    params: {}
  };
}
