import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { Routes, Route } from 'react-router-dom';
import ProductPage from './ProductPage';
import { SsrDataProvider } from '../ssr/SsrDataContext';
import { CartContext } from '../contexts/CartContext';
import { CatalogueDataProvider } from '../features/product-list/data';

const PRODUCT_ID = 'fixture-product';
const GALLERY_URL = 'https://example.test/commerce.jpg';
const DESKTOP_URL = 'https://example.test/editorial.jpg';
const MOBILE_URL = 'https://example.test/editorial-mobile.jpg';
const EUR_VARIANT_ID = 'var-eur';
const EUR_PRICE_RUB = 2500;

const productFixture = (presentation) => ({
  id: PRODUCT_ID,
  slug: PRODUCT_ID,
  name: 'Fixture Commerce Product',
  isActive: true,
  images: [{ id: 'gal-1', url: GALLERY_URL, alt: 'Commerce gallery' }],
  variants: [{ id: 'var-1', name: 'Standard', price: 1990, stock: 5 }],
  presentation
});

const heroBlock = () => ({
  internalName: `product-hero:${PRODUCT_ID}`,
  anchorId: 'hero',
  sectionType: 'hero',
  title: 'Authored overlay hero',
  image: { url: DESKTOP_URL, alt: 'Editorial desktop' },
  mobileImage: { url: MOBILE_URL, alt: 'Editorial mobile' },
  layoutVariant: 'media_left'
});

const richTextBlock = () => ({
  sectionType: 'rich_text',
  anchorId: 'later-content',
  title: 'Authored block',
  body: '<p>Block copy</p>'
});

const renderPage = (presentation, { search = '', extraVariants = [], variants } = {}) => {
  const product = productFixture(presentation);
  product.variants = variants ?? [...product.variants, ...extraVariants];
  return renderToStaticMarkup(
    <HelmetProvider>
      <StaticRouter location={`/product/${PRODUCT_ID}/${PRODUCT_ID}${search}`}>
        <SsrDataProvider value={{ routeData: {
          kind: 'product', productId: PRODUCT_ID, product
        } }}>
          <CartContext.Provider value={{ addItem: () => {} }}>
            <CatalogueDataProvider>
              <Routes>
                <Route path="/product/:id/:slug" element={<ProductPage />} />
              </Routes>
            </CatalogueDataProvider>
          </CartContext.Provider>
        </SsrDataProvider>
      </StaticRouter>
    </HelmetProvider>
  );
};

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const gallerySelector = `[data-testid="product-gallery-card"] img[src="${GALLERY_URL}"]`;

describe('ProductPage SSR', () => {
  it('does not present an unpriced product as free or emit a synthetic offer', () => {
    const doc = parse(renderPage({}, { variants: [] }));
    expect(doc.body.textContent).toContain('Цена не указана');
    expect(doc.body.textContent).not.toContain('0 ₽');
    expect(doc.querySelector('[itemtype*="Offer"], [itemprop="price"]')).toBeNull();
  });

  it('renders authored hero, gallery and blocks in order with one H1', () => {
    const html = renderPage({
      source: { overlayApplied: true, overlayKey: PRODUCT_ID },
      hero: heroBlock(),
      blocks: [richTextBlock()]
    });
    const doc = parse(html);
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    const hero = doc.querySelector('#hero');
    expect(hero?.querySelector('h2')?.textContent.trim()).toBe('Authored overlay hero');
    const heroImg = hero?.querySelector(`img[src="${DESKTOP_URL}"]`);
    expect(heroImg?.getAttribute('alt')).toBe('Editorial desktop');
    expect(hero?.querySelector(`source[media][srcset="${MOBILE_URL}"]`)).toBeTruthy();
    expect(doc.querySelector(gallerySelector)?.getAttribute('alt')).toBe('Commerce gallery');
    const later = doc.querySelector('#later-content');
    expect(later).toBeTruthy();
    expect(hero.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ['backend-only', { overlayApplied: false }],
    ['SEO-only overlay', { overlayApplied: true, overlayKey: PRODUCT_ID }]
  ])('omits the synthesized hero for a %s product', (_label, source) => {
    const fallbackHero = {
      ...heroBlock(),
      internalName: `product-fallback-hero:${PRODUCT_ID}`,
      title: 'Fallback hero copy',
      image: null,
      mobileImage: null
    };
    const doc = parse(renderPage({ source, hero: fallbackHero, blocks: [] }));
    expect(doc.querySelector('#hero')).toBeNull();
    expect(doc.querySelector(gallerySelector)).toBeTruthy();
    expect(doc.querySelector('h1')?.textContent).toContain('Fixture Commerce Product');
  });

  it('renders the URL-selected non-default variant as pressed in the first HTML', () => {
    const html = renderPage(undefined, {
      search: `?variant=${EUR_VARIANT_ID}`,
      extraVariants: [{ id: EUR_VARIANT_ID, name: 'Euro test', price: EUR_PRICE_RUB, stock: 3 }]
    });
    const doc = parse(html);
    const card = doc.querySelector('[data-testid="product-purchase-card"]');
    expect(card).toBeTruthy();
    const sizeButtons = Array.from(card.querySelectorAll('button[aria-pressed]'));
    const euroButton = sizeButtons.find((button) => button.textContent.includes('Euro test'));
    const defaultButton = sizeButtons.find((button) => button.textContent.includes('Standard'));
    expect(euroButton?.getAttribute('aria-pressed')).toBe('true');
    expect(defaultButton?.getAttribute('aria-pressed')).toBe('false');
    expect(card.textContent.replace(/\s+/g, ' ')).toContain('2 500 ₽');
  });
});
