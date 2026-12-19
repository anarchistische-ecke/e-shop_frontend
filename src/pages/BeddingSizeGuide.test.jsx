import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { describe, expect, it } from 'vitest';
import BeddingSizeGuide from './BeddingSizeGuide';
import { matchStorefrontRoute } from '../ssr/routeConfig';

const guidePath = '/info/razmery-postelnogo-belya';

function renderPage() {
  return renderToStaticMarkup(
    <HelmetProvider>
      <StaticRouter location={guidePath}>
        <BeddingSizeGuide />
      </StaticRouter>
    </HelmetProvider>
  );
}

function parse(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('BeddingSizeGuide', () => {
  it('matches the storefront route as an SSR route', () => {
    const { route } = matchStorefrontRoute(guidePath);

    expect(route).toBeTruthy();
    expect(route.id).toBe('bedding-sizes');
    expect(route.renderMode).toBe('ssr');
  });

  it('renders static markup with one h1 and size content', () => {
    const html = renderPage();
    const doc = parse(html);

    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('output').textContent).toContain('220 × 260 см');
  });

  it('renders ordinary category links for beds and blankets', () => {
    const doc = parse(renderPage());
    const hrefs = Array.from(doc.querySelectorAll('a')).map((a) => a.getAttribute('href'));

    expect(hrefs).toContain('/category/kpb?bedSize=euro');
    expect(hrefs).toContain('/category/kpb?bedSize=family');
    expect(hrefs).toContain('/category/kpb?bedSize=single-and-half');
    expect(hrefs).toContain('/category/blankets');
  });
});
