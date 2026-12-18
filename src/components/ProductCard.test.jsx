import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import ProductCard from './ProductCard';
import { WishlistContext } from '../contexts/WishlistContext';
import { CartContext } from '../contexts/CartContext';
import { getProduct } from '../api';
import QuickViewSheet from './commerce/QuickViewSheet';

vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal()),
  getProduct: vi.fn()
}));
vi.mock('./commerce/QuickViewSheet', () => ({
  default: vi.fn(() => null)
}));

const baseProduct = {
  id: 'product-1',
  slug: 'cassette',
  name: 'CASSETTE — коллекция премиальных подушек',
  stock: 8,
  variants: [
    {
      id: 'variant-1',
      name: '50 × 70',
      stock: 8,
      price: { amount: 450000 }
    }
  ],
  images: []
};

const compactProduct = {
  id: 'compact-1',
  slug: 'compact-cassette',
  name: 'COMPACT — подушка',
  stock: 12,
  images: []
};

function renderCard(product, { onQuickView, addItem = vi.fn(async () => ({ ok: true })) } = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  const cart = { addItem };
  const toggle = vi.fn();

  function render(currentProduct, wishlisted = false) {
    act(() => {
      root.render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <WishlistContext.Provider value={{ isWishlisted: () => wishlisted, toggle }}>
            <CartContext.Provider value={cart}>
              <ProductCard product={currentProduct} onQuickView={onQuickView} />
            </CartContext.Provider>
          </WishlistContext.Provider>
        </MemoryRouter>
      );
    });
  }

  render(product);
  return {
    container,
    addItem,
    toggle,
    render,
    unmount() {
      act(() => root.unmount());
      container.remove();
    }
  };
}

describe('ProductCard', () => {
  let originalActEnvironment;

  beforeEach(() => {
    originalActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.resetAllMocks();
  });

  afterEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalActEnvironment;
  });

  it('updates the heart without rendering the full card until its product changes', () => {
    const availableSizes = vi.fn(() => ['50 × 70']);
    const product = {
      ...baseProduct,
      get availableSizes() { return availableSizes(); }
    };
    const view = renderCard(product);
    try {
      expect(availableSizes).toHaveBeenCalled();
      const heart = view.container.querySelector('button[aria-pressed="false"]');
      expect(heart).not.toBeNull();

      availableSizes.mockClear();
      view.render(product, true);
      expect(availableSizes).not.toHaveBeenCalled();
      expect(heart.getAttribute('aria-pressed')).toBe('true');

      act(() => heart.click());
      expect(view.toggle).toHaveBeenCalledTimes(1);
      expect(view.toggle).toHaveBeenCalledWith(product);

      view.render(compactProduct, true);
      expect(view.container.textContent).toContain(compactProduct.name);
    } finally {
      view.unmount();
    }
  });

  it('shows "Цена не указана" for a card with variants:[], price:null, stock:0', () => {
    const view = renderCard({
      ...baseProduct,
      stock: 0,
      variants: [],
      price: null
    });

    expect(view.container.textContent).toContain('Цена не указана');
    expect(view.container.textContent).not.toContain('0 ₽');
    view.unmount();
  });

  it('renders availability once even when the feed repeats it as product copy', () => {
    const view = renderCard({
      ...baseProduct,
      attributes: ['В наличии'],
      summary: 'В наличии'
    });

    const availabilityLabels = Array.from(view.container.querySelectorAll('p, span'))
      .filter((element) => element.textContent.trim() === 'В наличии');

    expect(availabilityLabels).toHaveLength(1);
    view.unmount();
  });

  it('does not reserve a blank thumbnail row for a product without alternate images', () => {
    const view = renderCard({ ...baseProduct, material: 'Хлопок' });

    expect(view.container.querySelector('[aria-label^="Показать изображение"]')).toBeNull();
    expect([...view.container.querySelectorAll('p')].map((element) => element.textContent)).toContain('Хлопок');
    view.unmount();
  });
  it('compact single purchasable variant adds after one lookup', async () => {
    getProduct.mockResolvedValueOnce({
      ...compactProduct,
      variants: [{ id: 'v-single', stock: 4 }]
    });
    const view = renderCard(compactProduct);
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('В корзину'));

    await act(async () => {
      button.click();
    });

    expect(getProduct).toHaveBeenCalledTimes(1);
    expect(getProduct).toHaveBeenCalledWith('compact-1');
    expect(view.addItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'compact-1' }), 'v-single', 1);
    view.unmount();
  });

  it('compact multiple variants open selection sheet and do not add', async () => {
    getProduct.mockResolvedValueOnce({
      ...compactProduct,
      variants: [
        { id: 'v-small', stock: 3 },
        { id: 'v-large', stock: 5 }
      ]
    });
    const view = renderCard(compactProduct);
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('В корзину'));

    await act(async () => {
      button.click();
    });

    expect(getProduct).toHaveBeenCalledTimes(1);
    expect(view.addItem).not.toHaveBeenCalled();
    expect(QuickViewSheet.mock.calls[0]?.[0]?.product?.variants.map(({ id }) => id))
      .toEqual(['v-small', 'v-large']);
    view.unmount();
  });

  it('compact stale aggregate stock with all unavailable shows message and does not add', async () => {
    getProduct.mockResolvedValueOnce({
      ...compactProduct,
      variants: [
        { id: 'v-off', stock: 0 },
        { id: 'v-inactive', stock: 3, isActive: false }
      ]
    });
    const view = renderCard(compactProduct);
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('В корзину'));

    await act(async () => {
      button.click();
    });

    expect(view.addItem).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain('Товар временно недоступен');
    view.unmount();
  });

  it('full card with known single variant bypasses fetch', async () => {
    const view = renderCard(baseProduct);
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('В корзину'));

    await act(async () => {
      button.click();
    });

    expect(getProduct).not.toHaveBeenCalled();
    expect(view.addItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'product-1' }), 'variant-1', 1);
    view.unmount();
  });

  it('stock-only compact quick view fetches detail and delivers real variant ids without adding', async () => {
    getProduct.mockResolvedValueOnce({
      ...compactProduct,
      variants: [
        { id: 'v-real-1', stock: 2 },
        { id: 'v-real-2', stock: 5 }
      ]
    });
    const onQuickView = vi.fn();
    const view = renderCard(compactProduct, { onQuickView });
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('Быстрый просмотр'));

    await act(async () => {
      button.click();
    });

    expect(getProduct).toHaveBeenCalledWith('compact-1');
    expect(onQuickView).toHaveBeenCalledTimes(1);
    expect(onQuickView.mock.calls[0]?.[0]?.variants.map(({ id }) => id)).toEqual(['v-real-1', 'v-real-2']);
    expect(view.addItem).not.toHaveBeenCalled();
    view.unmount();
  });

  it('lazy detail failure shows inline alert, retryable, and never adds undefined variant', async () => {
    getProduct.mockRejectedValueOnce(new Error('Network error'));
    const view = renderCard(compactProduct);
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('В корзину'));

    await act(async () => {
      button.click();
    });

    const alert = view.container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert.textContent.trim().length).toBeGreaterThan(0);
    expect(view.addItem).not.toHaveBeenCalled();

    expect(button.disabled).toBe(false);
    getProduct.mockResolvedValueOnce({ ...compactProduct, variants: [{ id: 'v-after-retry', stock: 1 }] });
    await act(async () => { button.click(); });
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
    expect(view.addItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'compact-1' }), 'v-after-retry', 1);
    view.unmount();
  });

  it('legacy compact product listing primaryVariant also in variants fetches detail and never adds default', async () => {
    const primaryVariant = { id: 'v-primary', name: '50 × 70', stock: 6, price: { amount: 450000 } };
    const legacyProduct = {
      ...compactProduct,
      stock: 12,
      primaryVariant,
      variants: [primaryVariant]
    };
    getProduct.mockResolvedValueOnce({
      ...compactProduct,
      variants: [
        { id: 'v-real-1', name: '50 × 70', stock: 6 },
        { id: 'v-real-2', name: '70 × 70', stock: 4 }
      ]
    });
    const onQuickView = vi.fn();
    const view = renderCard(legacyProduct, { onQuickView });
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('Быстрый просмотр'));

    await act(async () => {
      button.click();
    });

    expect(getProduct).toHaveBeenCalledTimes(1);
    expect(getProduct).toHaveBeenCalledWith('compact-1');
    expect(onQuickView).toHaveBeenCalledTimes(1);
    expect(onQuickView.mock.calls[0]?.[0]?.variants.map(({ id }) => id)).toEqual(['v-real-1', 'v-real-2']);
    expect(view.addItem).not.toHaveBeenCalled();
    view.unmount();
  });

  it('listingVariantScoped product preserves filter-matched variants and shows selection for multiple', async () => {
    const scopedProduct = {
      ...baseProduct,
      variants: [
        { id: 'v-match-1', name: '50 × 70', stock: 2, price: { amount: 450000 } },
        { id: 'v-match-2', name: '70 × 70', stock: 3, price: { amount: 550000 } }
      ],
      listingVariantsScoped: true
    };
    const onQuickView = vi.fn();
    const view = renderCard(scopedProduct, { onQuickView });
    const button = [...view.container.querySelectorAll('button')].find((el) => el.textContent.includes('Выбрать вариант'));

    expect(button).toBeTruthy();
    await act(async () => {
      button.click();
    });

    expect(getProduct).not.toHaveBeenCalled();
    expect(onQuickView).toHaveBeenCalledTimes(1);
    expect(onQuickView.mock.calls[0]?.[0]?.variants.map(({ id }) => id)).toEqual(['v-match-1', 'v-match-2']);
    expect(view.addItem).not.toHaveBeenCalled();
    view.unmount();
  });
});
