import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShopTheLook from './ShopTheLook';

const products = [
  { id: 1, name: 'Alpha', slug: 'alpha', price: 100 },
  { id: 2, name: 'Beta', slug: 'beta', price: 200 },
  { id: 3, name: 'Gamma', slug: 'gamma', price: 300 },
];

function renderComponent(nextProducts = products) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (list) => {
    act(() => {
      root.render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ShopTheLook title="Shop" products={list} />
        </MemoryRouter>
      );
    });
  };

  render(nextProducts);

  return {
    container,
    render,
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('ShopTheLook', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retains the selected hotspot across refreshed product objects, then falls back after removal', () => {
    const { container, render, unmount } = renderComponent();
    try {
      const hotspot = (name) => container.querySelector(`button[aria-label$=": ${name}"]`);
      const productHref = () => [...container.querySelectorAll('a')]
        .find((link) => link.textContent.trim() === 'Смотреть товар')
        ?.getAttribute('href');
      act(() => hotspot('Beta').click());
      expect(hotspot('Beta').getAttribute('aria-pressed')).toBe('true');

      render(products.map((product) => ({ ...product })));
      expect(hotspot('Beta').getAttribute('aria-pressed')).toBe('true');
      expect(productHref()).toBe('/product/2/beta');

      render([products[2], products[0]]);
      expect(hotspot('Gamma').getAttribute('aria-pressed')).toBe('true');
      expect(productHref()).toBe('/product/3/gamma');

      render(products.map((product) => ({ ...product })));
      expect(hotspot('Gamma').getAttribute('aria-pressed')).toBe('true');
    } finally {
      unmount();
    }
  });
});
