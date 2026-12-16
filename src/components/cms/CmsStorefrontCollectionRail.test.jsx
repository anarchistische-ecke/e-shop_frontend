import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import CmsStorefrontCollectionRail from './CmsStorefrontCollectionRail';
import { useCmsCollection } from '../../contexts/CmsContentContext';

vi.mock('../../contexts/CmsContentContext', () => ({ useCmsCollection: vi.fn() }));

const COLLECTION_KEY = 'storefront-collection-rail';
const DESKTOP_URL = 'https://cms.example.test/storefront-ops-bridge/published-media/desktop';
const MOBILE_URL = 'https://cms.example.test/storefront-ops-bridge/published-media/mobile';
const CATEGORY_URL = 'https://images.example.test/cat.jpg';

const renderRail = () =>
  renderToStaticMarkup(
    <StaticRouter location="/">
      <CmsStorefrontCollectionRail collectionKeys={[COLLECTION_KEY]} layoutVariant="cards" />
    </StaticRouter>
  );

const baseCollection = () => ({
  key: COLLECTION_KEY,
  items: [
    {
      entityKind: 'category',
      entityKey: 'popular',
      title: 'Популярное',
      href: '/category/popular',
      image: { url: CATEGORY_URL }
    }
  ]
});

describe('CmsStorefrontCollectionRail SSR', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders desktop and mobile hero media with responsive source', () => {
    useCmsCollection.mockReturnValue({
      collection: {
        ...baseCollection(),
        hero: {
          title: 'Витрина',
          image: {
            url: DESKTOP_URL,
            alt: 'Авторское описание',
            width: 1200,
          },
          mobileImage: { url: MOBILE_URL, width: 400 }
        }
      },
      isCollectionLoading: false,
      collectionError: null
    });

    const html = renderRail();

    expect(useCmsCollection).toHaveBeenCalledWith(COLLECTION_KEY);
    expect(html).toContain(`src="${DESKTOP_URL}"`);
    expect(html).toContain('alt="Авторское описание"');
    expect(html).toContain(`srcSet="${MOBILE_URL}"`);
    expect(html).toContain('(max-width: 767px)');
    expect(html).toMatch(/<img[^>]*alt="Авторское описание"[^>]*loading="lazy"/);
    expect(html).toContain(`src="${CATEGORY_URL}"`);
    expect(html).toContain('Популярное');
    expect(html).toContain('href="/category/popular"');
  });

  it('omits intro when no hero media but keeps category card', () => {
    useCmsCollection.mockReturnValue({
      collection: baseCollection(),
      isCollectionLoading: false,
      collectionError: null
    });

    const html = renderRail();

    expect(html).not.toContain(DESKTOP_URL);
    expect(html).toContain(CATEGORY_URL);
  });

  it('renders no rail image or title when items are empty', () => {
    useCmsCollection.mockReturnValue({
      collection: {
        key: COLLECTION_KEY,
        items: [],
        hero: { title: 'Витрина', image: { url: DESKTOP_URL } }
      },
      isCollectionLoading: false,
      collectionError: null
    });

    const html = renderRail();

    expect(html).not.toContain(DESKTOP_URL);
    expect(html).not.toContain('Витрина');
  });
});
