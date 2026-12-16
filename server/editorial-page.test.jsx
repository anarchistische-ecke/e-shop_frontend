// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createStorefrontServer } from './index.mjs';
import { render } from '../src/entry-server.jsx';

const indexTemplate = await readFile(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');
const authored = '/Info/Лён/';
const encoded = encodedPath(authored);

function encodedPath(path) {
  return path.split('/').map((segment) => encodeURIComponent(segment)).join('/');
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function mockJava(handler) {
  return vi.fn(async (url, options) => {
    const target = new URL(String(url));
    if (handler) {
      const result = await handler(target, options);
      if (result !== undefined) return result;
    }
    if (target.pathname === '/content/editorial-page') {
      return jsonResponse({}, 404);
    }
    if (target.pathname === '/content/pages/delivery') {
      return jsonResponse({}, 404);
    }
    return jsonResponse({});
  });
}

const editorialPage = {
  id: 1, slug: 'editorial-linen', path: authored, status: 'published', title: 'Лён',
  sections: [
    { sectionType: 'rich_text', anchorId: 'material', title: 'Материал', body: '<p>Real block</p>' },
    { sectionType: 'product_reference_list', anchorId: 'products', items: [{ referenceKind: 'product_slug', referenceKey: 'linen' }] },
    { sectionType: 'collection_teaser', anchorId: 'collection', storefrontCollectionKey: 'test-editorial-linen' },
  ]
};

async function createApp(javaFetch) {
  vi.stubGlobal('fetch', javaFetch);
  const { app } = await createStorefrontServer({
    mode: 'test',
    template: indexTemplate,
    renderModule: { render },
  });
  return app;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('editorial page', () => {
  it('renders an authored mixed Unicode path once-encoded', async () => {
    const javaFetch = mockJava((target, options) => {
      if (target.pathname === '/content/editorial-page') {
        expect(target.searchParams.get('path')).toBe(authored);
        expect(options.cache).toBe('no-store');
        return jsonResponse(editorialPage);
      }
      if (target.pathname === '/catalogue/cards') {
        expect(target.searchParams.get('productKeys')).toBe('linen');
        return jsonResponse({ products: [{ id: 'p-1', slug: 'linen', name: 'Льняная простыня' }] });
      }
      if (target.pathname === '/content/collections/test-editorial-linen') {
        return jsonResponse({
          key: 'test-editorial-linen', title: 'Льняная подборка',
          items: [{ entityKind: 'product', entityKey: 'p-2', href: '/product/p-2/linen-set', title: 'Льняной набор', price: 100 }]
        });
      }
    });
    const app = await createApp(javaFetch);
    const response = await request(app).get(encoded).expect(200);
    expect(response.headers['cache-control']).toMatch(/no-store/);
    expect(response.text).toContain('<p>Real block</p>');
    expect(response.text).toContain(`href="https://yug-postel.ru${encoded}"`);
    expect(response.text).toContain('href="/product/p-1/linen"');
    expect(response.text).toContain('href="/product/p-2/linen-set"');
    expect(response.text).toContain('"kind":"editorial-page","path":"/Info/Лён/"');
  });

  it.each([['/info/%D0%9B%D1%91%D0%BD/'], [encoded.replace(/\/$/, '')], [encoded + 'extra/']])(
    'returns 404 for case/slash variant %s',
    async (path) => {
      const javaFetch = mockJava();
      const app = await createApp(javaFetch);
      const response = await request(app).get(path).expect(404);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.text).toContain('Страница не найдена');
      const editorialRequest = javaFetch.mock.calls.find(([url]) => new URL(url).pathname === '/content/editorial-page');
      expect(new URL(editorialRequest[0]).searchParams.get('path')).toBe(decodeURIComponent(path));
    }
  );

  it.each(['missing', 'draft', 'duplicate'])('renders 404 when Java reports an editorial page as %s', async (caseName) => {
    const javaFetch = mockJava((target) => {
      if (target.pathname === '/content/editorial-page') return jsonResponse({ message: caseName }, 404);
    });
    const app = await createApp(javaFetch);
    const response = await request(app).get(encoded).expect(404);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).toContain('Страница не найдена');
  });

  it.each(['503', 'exception', 'wrong path'])('maps upstream %s to 503 unavailable', async (kind) => {
    const javaFetch = mockJava((target) => {
      if (target.pathname === '/content/editorial-page') {
        if (kind === '503') return jsonResponse({}, 503);
        if (kind === 'wrong path') return jsonResponse({ ...editorialPage, path: '/unexpected' });
        throw new Error('upstream boom');
      }
    });
    const app = await createApp(javaFetch);
    const response = await request(app).get(encoded).expect(503);
    expect(response.headers['cache-control']).toMatch(/no-store/);
    expect(response.text).toContain('noindex');
    expect(response.text).toContain('Страница временно недоступна');
  });
});

describe('non-editorial routes preserve behavior without editorial lookup', () => {
  it.each([
    ['/admin', 200], ['/account/unknown', 404], ['/info/delivery', 200], ['/home/', 301],
    ['/healthz', 200], ['/assets/no-existing-file', 404], ['/checkout/', 301],
  ])('%s', async (path, status) => {
    const javaFetch = mockJava((target) => {
      if (target.pathname === '/content/editorial-page') throw new Error('unexpected editorial lookup');
    });
    const app = await createApp(javaFetch);
    await request(app).get(path).expect(status);
    expect(javaFetch.mock.calls.map(([url]) => new URL(url).pathname)).not.toContain('/content/editorial-page');
  });
});
