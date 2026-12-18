import request from 'supertest';
import express from 'express';
import { describe, it, expect } from 'vitest';
import { renderYandexFeed, createYandexFeedHandler } from './yandex-feed.mjs';

const origin = 'https://shop.example';
const now = new Date('2024-05-06T12:00:00Z');
const image = { url: 'https://example.org/x.jpg?a=1&b=2' };
const variant = { id: 'size', price: { amount: 1250050, currency: 'RUB' }, stock: 2 };
const base = {
  id: 'p-1', slug: 'satin', name: 'Satin & Silk', brand: 'Classic', category: 'kpb',
  categories: [{ slug: 'kpb', name: 'Bed & Linen' }], images: [image], isActive: true, variants: [variant],
};
const xml = (products) => renderYandexFeed(products, origin, now);
const offers = (s) => (s.match(/<offer /g) || []).length;

function appWith(loadProducts) {
  const app = express();
  app.get('/feed.xml', createYandexFeedHandler({ origin, loadProducts }));
  return app;
}

describe('renderYandexFeed', () => {
  it('escapes fields and emits valid offer', () => {
    const s = xml([base]);
    expect(s).toContain('Satin &amp; Silk');
    expect(s).toContain(`${origin}/product/p-1/satin`);
    expect(s).toContain('<offer id="size"');
    expect(s).toContain('<price>12500.50</price>');
    expect(s).toContain('<currencyId>RUB</currencyId>');
    const categoryId = s.match(/<categoryId>(\d+)<\/categoryId>/)?.[1];
    expect(categoryId).toBeTruthy();
    expect(s).toContain(`<category id="${categoryId}">Bed &amp; Linen</category>`);
    expect(s).toContain('x.jpg?a=1&amp;b=2');
    expect(s).toContain('2024-05-06');
  });

  it('strips XML control characters', () => {
    const p = { ...base, name: 'A\u0000\u0008B' };
    const s = xml([p]);
    expect(s).not.toMatch(/[\u0000-\u0008]/);
    expect(s).toContain('AB');
  });

  it('omits invalid products', () => {
    const dead = { ...base, variants: [
      { ...variant, stock: 0 },
      { ...variant, price: { amount: 0, currency: 'RUB' } },
      { ...variant, price: { amount: 100, currency: 'USD' } }
    ] };
    expect(offers(xml([dead]))).toBe(0);
    expect(offers(xml([{ ...base, isActive: false }]))).toBe(0);
    expect(offers(xml([{ ...base, images: [] }]))).toBe(0);
    expect(offers(xml([{ ...base, images: [{ url: 'http://insecure' }] }]))).toBe(0);
  });

  it('links each available size to its own price and selection', () => {
    const products = xml([{ ...base, variants: [
      { ...variant, id: 'v1', sizeLabel: 'Евро' },
      { ...variant, id: 'v2', sizeLabel: 'Семейный', price: { amount: 1390000, currency: 'RUB' } },
      { ...variant, id: 'v3', stock: 0 }
    ] }]);
    expect(offers(products)).toBe(2);
    const [first, second] = products.split('<offer ').slice(1);
    expect(first).toContain('id="v1"');
    expect(first).toContain('/product/p-1/satin?variant=v1');
    expect(first).toContain('<price>12500.50</price>');
    expect(first).toContain('Евро');
    expect(second).toContain('id="v2"');
    expect(second).toContain('/product/p-1/satin?variant=v2');
    expect(second).toContain('<price>13900.00</price>');
    expect(second).toContain('Семейный');
  });

  it('emits size param only for named size variants', () => {
    const out = xml([{ ...base, name: 'Cotton', variants: [{ ...variant, name: 'Cotton Евро', sizeLabel: null }] }]);
    expect(out).toContain('<param name="Размер">Евро</param>');
    const withoutSize = xml([{ ...base, name: 'Cotton', variants: [{ ...variant, name: 'Cotton' }] }]);
    expect(withoutSize).not.toContain('<param name="Размер">');
  });

  it('emits single offer per variant id', () => {
    expect(offers(xml([base, { ...base, slug: 'satin-2' }]))).toBe(1);
  });
});

describe('HTTP handler', () => {
  it('dedupes concurrent loads and recovers after failure', async () => {
    let calls = 0;
    const app = appWith(async () => { calls++; await new Promise((r) => setTimeout(r, 20)); return [base]; });
    const [a, b] = await Promise.all([request(app).get('/feed.xml'), request(app).get('/feed.xml')]);
    expect(calls).toBe(1);
    expect(a.status).toBe(200);
    expect(a.headers['content-type']).toContain('xml');
    expect(b.status).toBe(200);
    await request(app).get('/feed.xml').expect(200);
    expect(calls).toBe(1);

    let fail = true;
    const app2 = appWith(async () => { if (fail) throw new Error('secret'); return [base]; });
    const bad = await request(app2).get('/feed.xml');
    expect(bad.status).toBe(503);
    expect(bad.text).not.toContain('secret');

    fail = false;
    expect((await request(app2).get('/feed.xml')).status).toBe(200);
  });

  it('returns 503 on empty', async () => {
    const res = await request(appWith(async () => [])).get('/feed.xml');
    expect(res.status).toBe(503);
  });
});
