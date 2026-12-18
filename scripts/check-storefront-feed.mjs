// Read-only release checks against a local production build or the public storefront.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const target = new URL(process.argv[2]);
const site = 'https://yug-postel.ru';
const local = ['localhost', '127.0.0.1'].includes(target.hostname);
assert(local || target.origin === site);

async function get(path, contentType = 'text/html') {
  const response = await fetch(new URL(path, target), {
    headers: local ? { 'X-Forwarded-Host': 'yug-postel.ru', 'X-Forwarded-Proto': 'https' } : {},
    redirect: 'manual',
    signal: AbortSignal.timeout(30000)
  });
  assert.equal(response.status, 200, path);
  assert(response.headers.get('content-type')?.includes(contentType), path);
  return new JSDOM(await response.text(), { contentType }).window.document;
}

const home = await get('/');
const copy = home.querySelector('main').textContent;
assert.match(copy, /Бесплатная доставка по России|Бесплатно доставляем по России/i);
assert.doesNotMatch(copy, /сроки и стоимость\./i);
const catalog = await get('/catalog');
assert(catalog.querySelector('a[href="/catalog?page=4"]'));
const category = await get('/category/kpb?page=2');
assert.equal(category.querySelector('[aria-current="page"]')?.textContent, '2');
assert(category.querySelector('a[href="/category/kpb?page=3"]'));

const feed = await get('/yandex-market.xml', 'application/xml');
const ids = new Set();
const products = new Set();
for (const offer of feed.querySelectorAll('yml_catalog > shop > offers > offer')) {
  const id = offer.getAttribute('id');
  assert(id && !ids.has(id), 'Missing or duplicate offer ID');
  ids.add(id);
  assert.equal(offer.getAttribute('available'), 'true');
  const price = Number(offer.querySelector('price')?.textContent);
  assert(Number.isFinite(price) && price > 0);
  assert.equal(offer.querySelector('currencyId')?.textContent, 'RUB');
  assert.equal(new URL(offer.querySelector('picture')?.textContent).protocol, 'https:');
  const url = new URL(offer.querySelector('url')?.textContent);
  assert.equal(url.origin, site);
  assert(url.pathname.startsWith('/product/'));
  assert.equal(url.searchParams.get('variant'), id);
  products.add(url.pathname);
}
assert(ids.size > 0);
console.log('Delivery and pagination verified. YML offers', ids.size, 'for products', products.size);
