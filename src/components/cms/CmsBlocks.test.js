import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import HeroBlock from './blocks/HeroBlock';
import RichTextBlock from './blocks/RichTextBlock';
import ImageBannerBlock from './blocks/ImageBannerBlock';
import FaqSectionBlock from './blocks/FaqSectionBlock';
import CtaSectionBlock from './blocks/CtaSectionBlock';
import CommerceReferenceBlock from './blocks/CommerceReferenceBlock';
import CampaignSlotBlock from './blocks/CampaignSlotBlock';
import LegalDocumentListBlock from './blocks/LegalDocumentListBlock';
import CategoryGrid from '../home/CategoryGrid';
import { CartContext } from '../../contexts/CartContext';
import { useProductDirectoryData } from '../../features/product-list/data';

vi.mock('../../features/product-list/data', () => ({
  useProductDirectoryData: vi.fn(),
}));

function renderWithRouter(ui) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const cartValue = {
    addItem: vi.fn().mockResolvedValue({ ok: true }),
  };

  act(() => {
    root.render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CartContext.Provider value={cartValue}>
          {ui}
        </CartContext.Provider>
      </MemoryRouter>
    );
  });

  return {
    container,
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('CMS blocks', () => {
  let originalActEnvironment;

  beforeEach(() => {
    originalActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalActEnvironment;
    vi.clearAllMocks();
  });

  it('renders HeroBlock with media, actions, and highlight cards', () => {
    const page = {
      title: 'Главная',
      navLabel: 'Главная',
    };
    const section = {
      anchorId: 'hero',
      eyebrow: 'Новая коллекция',
      title: 'Весенняя спальня',
      accent: 'натуральные ткани',
      body: '<p>Мягкие комплекты и акцентные пледы для сезонного обновления дома.</p>',
      image: {
        url: 'https://cdn.example.com/hero.jpg',
        alt: 'Уютная спальня',
        width: 1280,
        height: 960,
      },
      primaryCtaLabel: 'В каталог',
      primaryCtaUrl: '/catalog',
      secondaryCtaLabel: 'История бренда',
      secondaryCtaUrl: 'https://example.com/story',
      items: [
        { label: 'Доставка', title: '3-5 дней', description: 'По Москве и области' },
        { label: 'Состав', title: '100% хлопок', description: 'Без синтетики' },
      ],
    };

    const view = renderWithRouter(<HeroBlock page={page} section={section} index={0} />);

    expect(view.container.querySelector('section#hero')).not.toBeNull();
    expect(view.container.querySelector('h1')?.textContent).toContain('Весенняя спальня');
    expect(view.container.querySelector('h1')?.textContent).toContain('натуральные ткани');
    expect(view.container.textContent).toContain('3-5 дней');
    expect(view.container.textContent).toContain('100% хлопок');
    expect(view.container.querySelector('a[href="/catalog"]')?.textContent).toBe('В каталог');
    expect(view.container.querySelector('a[href="https://example.com/story"]')?.getAttribute('target')).toBe('_blank');
    expect(view.container.querySelector('img[alt="Уютная спальня"]')).not.toBeNull();
    expect(view.container.querySelector('img')?.getAttribute('loading')).toBe('eager');

    view.unmount();
  });

  it('renders hero product references and skips featured product links when stock is zero', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [],
      products: [
        {
          id: 'prod-1',
          slug: 'satin-set',
          name: 'Сатиновый комплект',
          stock: 5,
          price: 4200,
          images: [{ url: 'https://cdn.example.com/satin.jpg' }],
        },
      ],
    });

    const section = {
      anchorId: 'hero',
      title: 'Главная',
      primaryCtaLabel: 'Каталог',
      primaryCtaUrl: '/catalog',
      items: [
        {
          referenceKind: 'product_id',
          referenceKey: 'prod-1',
          label: 'Смотреть комплект',
        },
      ],
    };

    const inStockView = renderWithRouter(
      <HeroBlock page={{ template: 'home' }} section={section} index={0} />
    );
    const productLinks = [...inStockView.container.querySelectorAll('a[href="/product/prod-1/satin-set"]')];
    expect(productLinks.some((link) => link.textContent === 'Смотреть комплект')).toBe(true);
    expect(productLinks.some((link) => link.querySelector('img[src$="satin.jpg"]'))).toBe(true);
    inStockView.unmount();

    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [],
      products: [
        {
          id: 'prod-1',
          slug: 'satin-set',
          name: 'Сатиновый комплект',
          stock: 0,
          price: 4200,
          images: [{ url: 'https://cdn.example.com/satin.jpg' }],
        },
      ],
    });

    const outOfStockView = renderWithRouter(
      <HeroBlock page={{ template: 'home' }} section={section} index={0} />
    );
    expect(outOfStockView.container.querySelector('a[href="/catalog"]')?.textContent).toContain(
      'Каталог'
    );
    expect(outOfStockView.container.querySelector('a[href="/product/prod-1/satin-set"]')).toBeNull();
    outOfStockView.unmount();
  });

  it('prefers CMS item image over category media in home category_reference_list', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [
        {
          id: 'duvets',
          slug: 'duvets',
          name: 'Одеяла',
          description: 'Теплые одеяла для спальни.',
          imageUrl: 'https://cdn.example.com/category.jpg',
        },
      ],
      products: [],
    });

    const section = {
      sectionType: 'category_reference_list',
      items: [
        {
          referenceKind: 'category_slug',
          referenceKey: 'duvets',
          sort: 1,
          image: { url: 'https://cdn.example.com/cms-item.jpg' },
        },
      ],
    };

    const view = renderWithRouter(
      <CommerceReferenceBlock page={{ template: 'home' }} section={section} />
    );

    const img = view.container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toContain('cms-item.jpg');
    expect(img?.closest('.hidden')).toBeNull();
    expect(view.container.querySelector('a[href="/category/duvets"]')?.textContent).toContain(
      'Одеяла'
    );

    view.unmount();
  });

  it('renders RichTextBlock with HTML content and CTA actions', () => {
    const section = {
      anchorId: 'rich',
      eyebrow: 'Оплата',
      title: 'Как проходит оплата',
      body: '<p><strong>Оплачивайте</strong> заказ картой или через СБП.</p>',
      primaryCtaLabel: 'Условия доставки',
      primaryCtaUrl: '/info/delivery',
    };

    const view = renderWithRouter(<RichTextBlock section={section} />);

    expect(view.container.querySelector('section#rich')).not.toBeNull();
    expect(view.container.querySelector('h2')?.textContent).toBe('Как проходит оплата');
    expect(view.container.querySelector('.cms-rich-text strong')?.textContent).toBe('Оплачивайте');
    expect(view.container.querySelector('a[href="/info/delivery"]')?.textContent).toBe('Условия доставки');

    view.unmount();
  });

  it('renders ImageBannerBlock with media, cards, and actions', () => {
    const section = {
      anchorId: 'banner',
      eyebrow: 'Весна',
      title: 'Соберите уютный интерьер',
      body: '<p>Сочетайте постельное белье, пледы и декоративные подушки в одной палитре.</p>',
      image: {
        url: 'https://cdn.example.com/banner.jpg',
        alt: 'Набор текстиля в бежевых оттенках',
        width: 1200,
        height: 960,
      },
      primaryCtaLabel: 'Посмотреть подборку',
      primaryCtaUrl: '/catalog',
      items: [
        {
          title: 'Пледы',
          label: 'Открыть раздел',
          description: 'Мягкие текстуры для спальни и гостиной',
          url: '/catalog/plaids',
        },
      ],
    };

    const view = renderWithRouter(<ImageBannerBlock section={section} />);

    expect(view.container.querySelector('section#banner')).not.toBeNull();
    expect(view.container.querySelector('img[alt="Набор текстиля в бежевых оттенках"]')).not.toBeNull();
    expect(view.container.textContent).toContain('Пледы');
    expect(view.container.textContent).toContain('Мягкие текстуры для спальни и гостиной');
    expect(view.container.querySelector('a[href="/catalog"]')?.textContent).toBe('Посмотреть подборку');
    expect(view.container.querySelector('a[href="/catalog/plaids"]')?.textContent).toBe('Открыть раздел');

    view.unmount();
  });

  it('renders related banner creatives with responsive media and calls to action', () => {
    const section = {
      anchorId: 'campaign-banners',
      title: 'Предложения недели',
      banners: [
        {
          id: 'banner-1',
          title: 'Скидка на сатин',
          description: '<p>Выберите новый комплект до воскресенья.</p>',
          image: {
            url: 'https://cdn.example.com/banner-desktop.jpg',
            alt: 'Сатиновое белье на кровати',
          },
          mobileImage: {
            url: 'https://cdn.example.com/banner-mobile.jpg',
            alt: 'Сатиновое белье на мобильном',
          },
          primaryCtaLabel: 'Выбрать комплект',
          primaryCtaUrl: '/catalog?material=satin',
        },
      ],
    };

    const view = renderWithRouter(<ImageBannerBlock section={section} />);

    expect(view.container.querySelector('[data-testid="cms-banner-group"]')).not.toBeNull();
    expect(view.container.textContent).toContain('Скидка на сатин');
    expect(view.container.querySelector('a[href="/catalog?material=satin"]')?.textContent).toBe(
      'Выбрать комплект'
    );
    expect(view.container.querySelector('img[alt="Сатиновое белье на кровати"]')).not.toBeNull();

    view.unmount();
  });

  it('renders FaqSectionBlock with FAQ details and HTML answers', () => {
    const section = {
      anchorId: 'faq',
      eyebrow: 'FAQ',
      title: 'Частые вопросы',
      body: '<p>Ответы на вопросы по доставке и уходу за текстилем.</p>',
      items: [
        {
          title: 'Как быстро доставляете?',
          description: '<p>Отправляем заказ в течение <strong>24 часов</strong> после подтверждения.</p>',
        },
        {
          title: 'Можно ли стирать в машинке?',
          description: 'Да, при температуре до 40°C.',
        },
      ],
    };

    const view = renderWithRouter(<FaqSectionBlock section={section} />);

    expect(view.container.querySelector('section#faq')).not.toBeNull();
    expect(view.container.querySelectorAll('details')).toHaveLength(2);
    expect(view.container.querySelector('summary')?.textContent).toContain('Как быстро доставляете?');
    expect(view.container.querySelector('.cms-faq-answer strong')?.textContent).toBe('24 часов');
    expect(view.container.textContent).toContain('Можно ли стирать в машинке?');
    expect(view.container.textContent).toContain('Да, при температуре до 40°C.');

    view.unmount();
  });

  it('prefers related Directus FAQs over compatibility items', () => {
    const section = {
      title: 'Доставка',
      faqs: [
        {
          question: 'Когда отправите заказ?',
          answer: '<p>В течение <strong>одного рабочего дня</strong>.</p>',
        },
      ],
      items: [{ title: 'Старый вопрос', description: 'Старый ответ' }],
    };

    const view = renderWithRouter(<FaqSectionBlock section={section} />);

    expect(view.container.textContent).toContain('Когда отправите заказ?');
    expect(view.container.textContent).toContain('одного рабочего дня');
    expect(view.container.textContent).not.toContain('Старый вопрос');

    view.unmount();
  });

  it('renders campaign presentation with backend-owned promotion facts', () => {
    const section = {
      anchorId: 'campaigns',
      title: 'Актуальные акции',
      campaigns: [
        {
          id: 'campaign-1',
          slug: 'spring',
          internalName: 'Весенняя кампания',
          promotion: {
            discountPercent: 20,
            currency: 'RUB',
          },
          creatives: [
            {
              id: 'creative-1',
              title: 'Весеннее обновление',
              description: '<p>Текстиль в светлых оттенках.</p>',
              primaryCtaLabel: 'Подробнее',
            },
          ],
        },
      ],
    };

    const view = renderWithRouter(<CampaignSlotBlock section={section} />);

    expect(view.container.querySelector('[data-testid="cms-campaign-slot"]')).not.toBeNull();
    expect(view.container.textContent).toContain('Весеннее обновление');
    expect(view.container.textContent).toContain('Скидка 20%');
    expect(view.container.querySelector('a[href="/promo/spring"]')).not.toBeNull();

    view.unmount();
  });

  it('does not render an empty campaign slot', () => {
    const view = renderWithRouter(<CampaignSlotBlock section={{ campaigns: [] }} />);
    expect(view.container.innerHTML).toBe('');
    view.unmount();
  });

  it('renders related legal documents with canonical storefront routes', () => {
    const section = {
      anchorId: 'legal',
      title: 'Документы',
      legalDocuments: [
        {
          key: 'privacy-policy',
          slug: 'privacy-policy',
          path: '/konfidentsialnost-i-zashchita-informatsii',
          title: 'Политика обработки персональных данных',
          summary: 'Как мы обрабатываем и защищаем данные.',
        },
      ],
    };

    const view = renderWithRouter(<LegalDocumentListBlock section={section} />);

    expect(view.container.textContent).toContain('Политика обработки персональных данных');
    expect(
      view.container.querySelector(
        'a[href="/konfidentsialnost-i-zashchita-informatsii"]'
      )
    ).not.toBeNull();

    view.unmount();
  });

  it('renders CtaSectionBlock with chips and multiple calls to action', () => {
    const section = {
      anchorId: 'cta',
      eyebrow: 'Подписка',
      title: 'Получайте анонсы коллекций',
      body: '<p>Раз в неделю отправляем подборки новинок и полезные советы по уходу.</p>',
      primaryCtaLabel: 'Подписаться',
      primaryCtaUrl: '/subscribe',
      secondaryCtaLabel: 'Написать в WhatsApp',
      secondaryCtaUrl: 'https://wa.me/79990000000',
      items: [
        { title: 'Без спама' },
        { label: 'Новые коллекции' },
      ],
    };

    const view = renderWithRouter(<CtaSectionBlock section={section} />);

    expect(view.container.querySelector('section#cta')).not.toBeNull();
    expect(view.container.textContent).toContain('Без спама');
    expect(view.container.textContent).toContain('Новые коллекции');
    expect(view.container.querySelector('a[href="/subscribe"]')?.textContent).toBe('Подписаться');
    expect(view.container.querySelector('a[href="https://wa.me/79990000000"]')?.getAttribute('target')).toBe('_blank');

    view.unmount();
  });

  it('renders fallback home category cards with category names', () => {
    const view = renderWithRouter(
      <CategoryGrid
        categories={[
          {
            id: 'throws',
            slug: 'throws',
            name: 'Пледы',
            description: 'Мягкие пледы для спальни и гостиной.',
          },
        ]}
        products={[
          {
            id: 'product-1',
            category: 'throws',
            images: [{ url: 'https://cdn.example.com/throw.jpg' }],
          },
        ]}
      />
    );

    expect(view.container.textContent).toContain('Пледы');
    expect(view.container.querySelector('a[href="/category/throws"]')?.textContent).toContain('Пледы');

    view.unmount();
  });

  it('renders category reference cards with backend category names when CMS title is empty', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [
        {
          id: 'duvets',
          slug: 'duvets',
          name: 'Одеяла',
          description: 'Теплые одеяла для спальни.',
          imageUrl: 'https://cdn.example.com/duvets.jpg',
        },
      ],
      products: [],
    });

    const section = {
      sectionType: 'category_reference_list',
      items: [
        {
          referenceKind: 'category_slug',
          referenceKey: 'duvets',
          sort: 1,
        },
      ],
    };

    const view = renderWithRouter(
      <CommerceReferenceBlock page={{ template: 'home' }} section={section} />
    );

    expect(view.container.textContent).toContain('Одеяла');
    expect(view.container.querySelector('a[href="/category/duvets"]')).not.toBeNull();

    view.unmount();
  });

  it('renders product references as a shop-the-look block when requested by layout', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [],
      products: [
        {
          id: 'prod-1',
          slug: 'satin-set',
          name: 'Сатиновый комплект',
          description: 'Комплект для спокойной спальни.',
          price: 4200,
          images: [{ url: 'https://cdn.example.com/satin.jpg' }],
        },
        {
          id: 'prod-2',
          slug: 'throw',
          name: 'Плед Soft',
          description: 'Мягкий акцент для кровати.',
          price: 2600,
          images: [{ url: 'https://cdn.example.com/throw.jpg' }],
        },
      ],
    });

    const section = {
      sectionType: 'product_reference_list',
      layoutVariant: 'shop_the_look',
      title: 'Соберите спальню',
      body: '<p>Откройте товары прямо из композиции.</p>',
      image: { url: 'https://cdn.example.com/look.jpg' },
      items: [
        {
          referenceKind: 'product_slug',
          referenceKey: 'satin-set',
          sort: 1,
        },
        {
          referenceKind: 'product_slug',
          referenceKey: 'throw',
          sort: 2,
        },
      ],
    };

    const view = renderWithRouter(<CommerceReferenceBlock page={{ template: 'home' }} section={section} />);

    expect(view.container.textContent).toContain('Соберите спальню');
    expect(view.container.textContent).toContain('Откройте товары прямо из композиции.');
    expect(view.container.textContent).toContain('Точка внимания');
    expect(view.container.textContent).toContain('Сатиновый комплект');

    view.unmount();
  });

  it('renders product references as a horizontal rail when requested by layout', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [],
      products: [
        {
          id: 'prod-1',
          slug: 'satin-set',
          name: 'Сатиновый комплект',
          price: 4200,
          images: [{ url: 'https://cdn.example.com/satin.jpg' }],
        },
      ],
    });

    const section = {
      sectionType: 'product_reference_list',
      layoutVariant: 'rail',
      title: 'Товарная лента',
      items: [
        {
          referenceKind: 'product_slug',
          referenceKey: 'satin-set',
          sort: 1,
        },
      ],
    };

    const view = renderWithRouter(<CommerceReferenceBlock page={{ template: 'home' }} section={section} />);

    expect(view.container.textContent).toContain('Товарная лента');
    expect(view.container.querySelector('.overflow-x-auto')).not.toBeNull();
    expect(view.container.textContent).toContain('Сатиновый комплект');

    view.unmount();
  });

  it('renders fixed brand references using the backend directory', () => {
    useProductDirectoryData.mockReturnValue({
      loading: false,
      categories: [],
      brands: [
        {
          id: 'brand-cozy',
          slug: 'cozy-home',
          name: 'Cozy Home',
          description: 'Текстиль для спокойного дома.',
        },
      ],
      products: [],
    });

    const section = {
      sectionType: 'brand_reference_list',
      title: 'Любимые бренды',
      items: [
        {
          referenceKind: 'brand_slug',
          referenceKey: 'cozy-home',
        },
      ],
    };

    const view = renderWithRouter(
      <CommerceReferenceBlock page={{ template: 'home' }} section={section} />
    );

    expect(view.container.textContent).toContain('Cozy Home');
    expect(view.container.querySelector('a[href="/catalog?brand=cozy-home"]')).not.toBeNull();

    view.unmount();
  });
});
