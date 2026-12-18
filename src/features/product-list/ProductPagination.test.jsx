import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import ProductPagination from './ProductPagination';

const render = (safePage, totalPages) =>
  new DOMParser().parseFromString(
    renderToStaticMarkup(
      <StaticRouter location={`/catalog?fabric=satin&inStock=1&page=${safePage}`}>
        <ProductPagination safePage={safePage} totalPages={totalPages} />
      </StaticRouter>,
    ),
    'text/html',
  );
const links = (doc) => Object.fromEntries(
  [...doc.querySelectorAll('a[rel]')].map((a) => [a.getAttribute('rel'), a.getAttribute('href')]),
);

describe('ProductPagination', () => {
  it('renders links to all other pages, keeps filters, drops page on first, marks only current', () => {
    const markup = render(5, 16).body.innerHTML;
    expect(markup).toContain('Страницы товаров');

    for (let page = 1; page <= 16; page++) {
      if (page === 5) {
        expect(markup).not.toMatch(new RegExp(`href="[^"]*page=${page}"`));
        continue;
      }
      expect(markup).toContain(page === 1 ? 'href="/catalog?fabric=satin&amp;inStock=1"' : `href="/catalog?fabric=satin&amp;inStock=1&amp;page=${page}"`);
    }

    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="page"[^>]*>5</);
  });

  it('bounds links in long lists and keeps first and last', () => {
    const markup = render(1500, 3000).body.innerHTML;
    expect(markup).toContain('href="/catalog?fabric=satin&amp;inStock=1"');
    expect(markup).toContain('href="/catalog?fabric=satin&amp;inStock=1&amp;page=3000"');
    const pages = [...markup.matchAll(/page=(\d+)/g)].map((m) => Number(m[1]));
    expect(pages.length).toBeLessThan(12);
    expect(Math.max(...pages)).toBeLessThanOrEqual(3000);
  });

  it('preserves filters and drops page for the first page', () => {
    expect(links(render(2, 3))).toEqual({ prev: '/catalog?fabric=satin&inStock=1', next: '/catalog?fabric=satin&inStock=1&page=3' });
  });
  it('renders only prev on the last page', () => {
    expect(links(render(3, 3))).toEqual({ prev: '/catalog?fabric=satin&inStock=1&page=2' });
  });
  it('renders null for a single page', () => {
    expect(render(1, 1).body.innerHTML).toBe('');
  });
});
