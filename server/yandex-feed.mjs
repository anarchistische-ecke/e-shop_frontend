import { createHash } from 'node:crypto';
import { getProducts } from '../src/api/index.js';
import { buildProductPath } from '../src/utils/url.js';

const TTL_MS = 5 * 60 * 1000;
const shopName = 'Постельное Белье-ЮГ';

function clean(value) {
  return String(value ?? '').replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\s+/g, ' ').trim();
}

function xml(value) {
  return clean(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function pictureFor(images, id) {
  const relevant = images.filter((image) => image?.variantId === id || !image?.variantId);
  const ordered = [...relevant.filter((image) => image?.variantId), ...relevant.filter((image) => !image?.variantId)];
  for (const image of ordered) {
    for (const value of [image?.media?.url, image?.url]) {
      if (!value || !URL.canParse(value)) continue;
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    }
  }
  return '';
}

function categoryFor(product) {
  const categories = product.categories || [];
  const category = categories.find((entry) => entry.slug === product.category) || categories[0];
  if (!category?.name) return null;
  // YML needs numeric IDs. Keep them stable even when catalogue order changes.
  const key = String(category.id || category.slug || category.name);
  const id = createHash('sha256').update(key).digest().readUInt32BE() % 999999999 + 1;
  return { id, label: clean(category.name) };
}

// Legacy SKUs often carry the actual size only at the end of the variant name.
function offerSize(variant, title) {
  if (variant.sizeLabel) return clean(variant.sizeLabel);
  const label = clean(variant.name);
  if (label.toLowerCase() === title.toLowerCase()) return '';
  return label.match(/(?:^|\s)(евро(?: макси)?|семейный|1[.,]5|двуспальный|\d{2,3}\s*[xх×/]\s*\d{2,3}(?:\s*см)?)$/i)?.[1] || '';
}

function offerFor(product, variant, category, origin) {
  const id = clean(variant?.id);
  const price = variant?.price;
  if (!id || id.length > 100 || variant.isActive === false || !(variant.stock > 0) ||
      price?.currency !== 'RUB' || !Number.isSafeInteger(price.amount) || price.amount <= 0) return null;
  const picture = pictureFor(product.images, id);
  if (!picture) return null;
  const url = new URL(buildProductPath(product), origin);
  url.searchParams.set('variant', id);
  const brand = clean(product.brand?.name || product.brand);
  const title = clean(product.name);
  const size = offerSize(variant, title);
  const description = clean(product.description).replace(/<[^>]*>/g, '').slice(0, 3000);
  const tags = [
    '<url>' + xml(url.href) + '</url>',
    '<price>' + (price.amount / 100).toFixed(2) + '</price>',
    '<currencyId>RUB</currencyId>',
    '<categoryId>' + category.id + '</categoryId>',
    '<picture>' + xml(picture) + '</picture>',
    '<name>' + xml(title) + '</name>',
    brand && '<vendor>' + xml(brand) + '</vendor>',
    description && '<description>' + xml(description) + '</description>',
    size && '<param name="Размер">' + xml(size) + '</param>'
  ];
  return { id, body: '<offer id="' + xml(id) + '" available="true">' + tags.filter(Boolean).join('') + '</offer>' };
}

export function renderYandexFeed(products, origin, now = new Date()) {
  const categories = new Map();
  const offers = new Map();
  for (const product of products) {
    if (!product?.id || product.isActive === false || !clean(product.name) || !product.images?.length) continue;
    const category = categoryFor(product);
    if (!category?.label) continue;
    for (const variant of product.variants || []) {
      const offer = offerFor(product, variant, category, origin);
      if (!offer || offers.has(offer.id)) continue;
      offers.set(offer.id, offer.body);
      categories.set(category.id, category.label);
    }
  }

  // Use the shop’s Moscow time in the YML date field.
  const date = new Date(now.getTime() + 3 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<yml_catalog date="' + date + '"><shop>',
    '<name>' + xml(shopName) + '</name><company>' + xml(shopName) + '</company><url>' + xml(origin) + '</url>',
    '<currencies><currency id="RUB" rate="1"/></currencies>',
    '<categories>',
    ...Array.from(categories, ([id, label]) => '<category id="' + id + '">' + xml(label) + '</category>'),
    '</categories><offers>',
    ...offers.values(),
    '</offers></shop></yml_catalog>'
  ].join('\n');
}

export function createYandexFeedHandler({ origin, loadProducts = getProducts }) {
  let cached;
  let pending;
  async function refresh() {
    const products = await loadProducts({ signal: AbortSignal.timeout(15000) });
    const body = renderYandexFeed(products, origin);
    if (!body.includes('<offer ')) throw new Error('No eligible offers');
    cached = { body, expires: Date.now() + TTL_MS };
    return cached;
  }
  return async (_req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    try {
      if (!cached || cached.expires <= Date.now()) {
        pending ??= refresh().finally(() => { pending = null; });
        await pending;
      }
      const remaining = Math.max(0, Math.floor((cached.expires - Date.now()) / 1000));
      res.set('Cache-Control', 'public, max-age=' + remaining).type('application/xml').send(cached.body);
    } catch {
      // An empty feed would withdraw the entire catalogue on transient upstream failure.
      res.status(503).set('Cache-Control', 'no-store').set('Retry-After', '60').end();
    }
  };
}
