import React from 'react';
import { Helmet } from 'react-helmet-async';
import { legalTokens } from '../data/legal/constants';
import { useCmsSiteSettings } from '../contexts/CmsContentContext';
import { pruneStructuredData } from '../seo/schema';
import { getCanonicalUrl } from '../utils/url';

const DEFAULT_DESCRIPTION =
  'Постельное белье, пледы, полотенца и домашний текстиль с доставкой по России. Натуральные ткани, безопасная оплата и понятные условия покупки.';
const DEFAULT_ROBOTS = 'index,follow';
const JSON_LD_SCRIPT_ID = 'cozyhome-seo-jsonld';

function normalizeText(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function buildTitle(title, titleSuffix) {
  const pageTitle = normalizeText(title);
  const suffix = normalizeText(titleSuffix, legalTokens.SITE_NAME);
  return pageTitle ? `${pageTitle} | ${suffix}` : suffix;
}

function escapeJsonLdString(value) {
  return value
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function stringifyJsonLd(payload) {
  return escapeJsonLdString(JSON.stringify(payload));
}

function normalizeImageUrl(image) {
  const rawImageUrl = normalizeText(image);
  if (!rawImageUrl) {
    return '';
  }

  if (/^https?:\/\//i.test(rawImageUrl) || rawImageUrl.startsWith('data:')) {
    return rawImageUrl;
  }

  return getCanonicalUrl(rawImageUrl, { origin: legalTokens.SITE_URL }) || rawImageUrl;
}

function buildJsonLdNodes(jsonLd) {
  const payload = (Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [])
    .map(pruneStructuredData)
    .filter((item) => item && Object.keys(item).length > 0);
  if (payload.length === 0) {
    return null;
  }

  const serializedPayload = stringifyJsonLd(payload.length === 1 ? payload[0] : payload);

  return (
    <script id={JSON_LD_SCRIPT_ID} type="application/ld+json">
      {serializedPayload}
    </script>
  );
}

function Seo({
  title = '',
  description = '',
  canonicalPath = '/',
  image = '',
  imageAlt = '',
  type = 'website',
  robots = DEFAULT_ROBOTS,
  jsonLd = null
}) {
  const { siteSettings, isFallbackActive } = useCmsSiteSettings();
  const pageTitle = buildTitle(title, siteSettings?.defaultSeoTitleSuffix);
  const siteName = normalizeText(siteSettings?.siteName, legalTokens.SITE_NAME);
  const configuredDescription = isFallbackActive
    ? ''
    : normalizeText(siteSettings?.defaultSeoDescription);
  const pageDescription = normalizeText(
    description,
    configuredDescription || DEFAULT_DESCRIPTION
  );
  const canonicalUrl = getCanonicalUrl(canonicalPath, { origin: legalTokens.SITE_URL });
  const explicitImageUrl = normalizeImageUrl(image);
  const configuredImage = isFallbackActive ? null : siteSettings?.defaultOgImage;
  const fallbackImage = configuredImage?.url || type === 'product'
    ? configuredImage
    : { url: '/media/linen-bedroom.jpg', alt: 'Спальня с постельным бельём' };
  const imageUrl = explicitImageUrl || normalizeImageUrl(fallbackImage?.url);
  const resolvedImageAlt = explicitImageUrl
    ? normalizeText(imageAlt)
    : normalizeText(fallbackImage?.alt);
  const twitterCard = imageUrl ? 'summary_large_image' : 'summary';

  return (
    <Helmet htmlAttributes={{ lang: 'ru' }}>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta name="robots" content={normalizeText(robots, DEFAULT_ROBOTS)} />
      <meta property="og:site_name" content={siteName} />
      <meta property="og:locale" content="ru_RU" />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      {canonicalUrl ? <meta property="og:url" content={canonicalUrl} /> : null}
      <meta property="og:type" content={normalizeText(type, 'website')} />
      <meta name="twitter:card" content={twitterCard} />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      {imageUrl ? <meta property="og:image" content={imageUrl} /> : null}
      {imageUrl && resolvedImageAlt ? <meta property="og:image:alt" content={resolvedImageAlt} /> : null}
      {imageUrl ? <meta name="twitter:image" content={imageUrl} /> : null}
      {imageUrl && resolvedImageAlt ? <meta name="twitter:image:alt" content={resolvedImageAlt} /> : null}
      {canonicalUrl ? <link rel="canonical" href={canonicalUrl} /> : null}
      {buildJsonLdNodes(jsonLd)}
    </Helmet>
  );
}

export default Seo;
