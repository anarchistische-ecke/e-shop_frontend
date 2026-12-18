// Run after npm run build. Use the published API or a seeded test API.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import request from 'supertest';
import { createStorefrontServer } from '../server/index.mjs';

const origin = new URL(process.env.REACT_APP_SITE_URL || 'https://yug-postel.ru');
const { app } = await createStorefrontServer({ mode: 'production' });

async function get(path, contentType = 'text/html') {
  const response = await request(app).get(path)
    .set('Host', origin.host)
    .set('X-Forwarded-Proto', origin.protocol.slice(0, -1))
    .expect(200);
  return new JSDOM(response.text, { url: new URL(path, origin).href, contentType }).window;
}

const sitemap = await get('/sitemap.xml', 'text/xml');
const expected = new Set();
for (const loc of sitemap.document.querySelectorAll('loc')) {
  const url = new URL(loc.textContent);
  assert.equal(url.origin, origin.origin);
  if (url.pathname.startsWith('/product/')) expected.add(url.pathname);
}
sitemap.close();
assert.ok(expected.size, 'No products found in sitemap');

const pages = new Set();
const found = new Set();
let next = new URL('/catalog', origin);
while (next) {
  assert.equal(next.origin, origin.origin);
  assert.equal(next.pathname, '/catalog');
  const path = next.pathname + next.search;
  assert.ok(!pages.has(path) && pages.size < expected.size, `Unexpected pagination at ${path}`);
  pages.add(path);
  const window = await get(path);
  const { document } = window;
  assert.equal(document.querySelector('link[rel="canonical"]')?.href, next.href);
  assert.equal(document.querySelector('meta[name="robots"]')?.content, 'index,follow');
  for (const link of document.querySelectorAll('main a[href]')) {
    if (link.origin === origin.origin && link.pathname.startsWith('/product/')) found.add(link.pathname);
  }
  const href = document.querySelector('a[rel="next"]')?.href;
  next = href ? new URL(href) : null;
  window.close();
}

console.log(`Sitemap products: ${expected.size}, discovered: ${found.size}, pages: ${pages.size}`);
assert.deepEqual(found, expected, 'Catalog links and sitemap product URLs differ');
