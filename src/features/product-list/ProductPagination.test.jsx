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
