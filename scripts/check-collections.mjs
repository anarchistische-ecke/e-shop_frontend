// Run against the built server or the public storefront.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const origin = 'https://yug-postel.ru';
const base = process.argv[2] || origin;
const category = '/category/kpb';
const paths = ['fabric=sateen', 'fabric=egyptian-cotton', 'bedSize=family', 'bedSize=euro', 'bedSize=single-and-half']
  .map((filter) => `${category}?${filter}`);
paths.push('/brands/kazanova');

async function read(path) {
  const response = await fetch(new URL(path, base), {
    redirect: 'manual',
    headers: { 'X-Forwarded-Host': 'yug-postel.ru', 'X-Forwarded-Proto': 'https' }
  });
  assert.equal(response.status, 200, path);
  return response.text();
}

async function check(path, canonical = path, robots = 'index,follow') {
  const { window } = new JSDOM(await read(path), { url: origin + path });
  const { document } = window;
  assert.equal(document.querySelector('link[rel=canonical]')?.href, origin + canonical, path);
  assert.equal(document.querySelector('meta[name=robots]')?.content, robots, path);
  const data = {
    title: document.title,
    heading: document.querySelector('h1')?.textContent,
    description: document.querySelector('meta[name=description]')?.content,
    links: Array.from(document.querySelectorAll('main a[href]'), (link) => link.href),
    next: document.querySelector('a[rel=next]')?.href
  };
  window.close();
  return data;
}

const sitemap = await read('/sitemap.xml');
const parent = await check(category);
const pages = [parent];
for (const path of paths) {
  assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`), `Sitemap missing ${path}`);
  assert.ok(parent.links.includes(origin + path), `Parent missing ${path}`);
  const page = await check(path);
  assert.ok(page.links.some((href) => href.startsWith(origin + '/product/')), path);
  if (path.startsWith(category)) {
    assert.equal(page.next, origin + path + '&page=2');
    await check(path + '&page=2');
  }
  pages.push(page);
  console.log(page.heading, path);
}
for (const key of ['title', 'heading', 'description']) {
  const values = pages.map((page) => page[key]);
  assert.ok(values.every(Boolean) && new Set(values).size === pages.length, key);
}
await check(paths[0] + '&utm_source=yandex', paths[0]);
await check(paths[0] + '&bedSize=euro', category, 'noindex,follow');
