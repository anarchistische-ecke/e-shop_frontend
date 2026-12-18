// @vitest-environment node

import React from 'react';
import { renderToString } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { CmsContentProvider } from '../contexts/CmsContentContext';
import Seo from './Seo';

describe('Seo', () => {
  const originalSiteUrl = process.env.REACT_APP_SITE_URL;

  afterEach(() => {
    if (typeof originalSiteUrl === 'undefined') {
      delete process.env.REACT_APP_SITE_URL;
      return;
    }

    process.env.REACT_APP_SITE_URL = originalSiteUrl;
  });

  it('writes canonical metadata and escapes JSON-LD payloads safely', () => {
    process.env.REACT_APP_SITE_URL = 'http://localhost';
    const helmetContext = {};

    renderToString(
      <HelmetProvider context={helmetContext}>
        <Seo
          title="Тестовая карточка"
          description="Описание товара"
          canonicalPath="/product/prod-1/linen-soft"
          image="/media/product.jpg"
          imageAlt="Фото товара"
          jsonLd={{
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: 'Комплект </script> Linen',
            emptyField: '',
          }}
        />
      </HelmetProvider>
    );

    expect(helmetContext.helmet.title.toString()).toContain(
      'Тестовая карточка | Постельное Белье-ЮГ'
    );
    expect(helmetContext.helmet.link.toString()).toContain(
      'http://localhost/product/prod-1/linen-soft'
    );
    expect(helmetContext.helmet.meta.toString()).toContain(
      'index,follow'
    );
    expect(helmetContext.helmet.meta.toString()).toContain('Фото товара');
    expect(helmetContext.helmet.script.toString()).not.toContain('emptyField');
    expect(helmetContext.helmet.script.toString()).toContain('\\u003c/script\\u003e');
  });

  it.each(['website', 'product'])('limits the generic share photo to website pages (%s)', (type) => {
    const helmetContext = {};
    renderToString(
      <HelmetProvider context={helmetContext}>
        <Seo type={type} />
      </HelmetProvider>
    );
    const meta = helmetContext.helmet.meta.toString();
    expect(meta.includes('/media/linen-bedroom.jpg')).toBe(type === 'website');
  });

  it('uses configured CMS title suffix and description defaults', () => {
    process.env.REACT_APP_SITE_URL = 'http://localhost';
    const helmetContext = {};

    renderToString(
      <HelmetProvider context={helmetContext}>
        <CmsContentProvider
          initialData={{
            siteSettings: {
              defaultSeoTitleSuffix: 'Configured title suffix',
              defaultSeoDescription: 'Configured SEO description',
              siteName: '  Configured site name  ',
            },
          }}
        >
          <Seo />
        </CmsContentProvider>
      </HelmetProvider>
    );

    expect(helmetContext.helmet.title.toString()).toContain('Configured title suffix');
    expect(helmetContext.helmet.title.toString()).not.toContain('Постельное Белье-ЮГ');
    expect(helmetContext.helmet.meta.toString()).toContain('Configured SEO description');
    expect(helmetContext.helmet.meta.toString()).toContain(
      'property="og:site_name" content="Configured site name"'
    );
  });

  it('prefers an explicit page description over the configured default', () => {
    process.env.REACT_APP_SITE_URL = 'http://localhost';
    const helmetContext = {};

    renderToString(
      <HelmetProvider context={helmetContext}>
        <CmsContentProvider
          initialData={{
            siteSettings: {
              defaultSeoTitleSuffix: 'Configured title suffix',
              defaultSeoDescription: 'Configured SEO description',
            },
          }}
        >
          <Seo title="Page title" description="Page description" />
        </CmsContentProvider>
      </HelmetProvider>
    );

    expect(helmetContext.helmet.title.toString()).toContain(
      'Page title | Configured title suffix'
    );
    expect(helmetContext.helmet.meta.toString()).toContain('Page description');
    expect(helmetContext.helmet.meta.toString()).not.toContain('Configured SEO description');
  });

  it('falls back to the configured default OG image for shared Seo without an image', () => {
    process.env.REACT_APP_SITE_URL = 'http://localhost';
    const helmetContext = {};

    renderToString(
      <HelmetProvider context={helmetContext}>
        <CmsContentProvider
          initialData={{
            siteSettings: {
              siteName: '   ',
              defaultOgImage: {
                url: 'https://cdn.example.com/default.png',
                alt: 'Default share image',
              },
            },
          }}
        >
          <Seo imageAlt="Unrelated page alt" />
        </CmsContentProvider>
      </HelmetProvider>
    );

    const meta = helmetContext.helmet.meta.toString();
    expect(meta).toContain('property="og:image"');
    expect(meta).toContain('https://cdn.example.com/default.png');
    expect(meta).toContain('name="twitter:image"');
    expect(meta).toContain('https://cdn.example.com/default.png');
    expect(meta).toContain('content="summary_large_image"');
    expect(meta).toContain('Default share image');
    expect(meta).not.toContain('Unrelated page alt');
    expect(meta).toContain('property="og:site_name" content="Постельное Белье-ЮГ"');
  });

  it('prefers an explicit page image over the configured default OG image', () => {
    process.env.REACT_APP_SITE_URL = 'http://localhost';
    const helmetContext = {};

    renderToString(
      <HelmetProvider context={helmetContext}>
        <CmsContentProvider
          initialData={{
            siteSettings: {
              defaultOgImage: {
                url: 'https://cdn.example.com/default.png',
                alt: 'Default share image',
              },
            },
          }}
        >
          <Seo image="/media/product.jpg" imageAlt="Фото товара" />
        </CmsContentProvider>
      </HelmetProvider>
    );

    const meta = helmetContext.helmet.meta.toString();
    expect(meta).toContain('http://localhost/media/product.jpg');
    expect(meta).toContain('Фото товара');
    expect(meta).toContain('content="summary_large_image"');
    expect(meta).not.toContain('https://cdn.example.com/default.png');
    expect(meta).not.toContain('Default share image');
  });
});
