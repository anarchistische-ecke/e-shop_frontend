import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import CartPhoto from './CartPhoto';

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));
afterEach(() => vi.unstubAllGlobals());

function render(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  return {
    container,
    rerender: (next) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    }
  };
}

const media = {
  sources: {
    jpeg: [{ url: 'https://cdn.example.com/w.jpg', width: 800 }],
    webp: [{ url: 'https://cdn.example.com/w.webp', width: 800 }]
  }
};

test('retries original on error and shows children when both fail, then recovers', () => {
  const photo = (originalUrl) => (
    <CartPhoto item={{ imageMedia: { ...media, originalUrl }, imageUrl: 'https://cdn.example.com/w.webp' }} sizes="56px">
      <span>Fallback</span>
    </CartPhoto>
  );
  const view = render(photo('https://cdn.example.com/o.jpg'));
  const source = view.container.querySelector('source[type="image/webp"]');
  expect(source?.getAttribute('sizes')).toBe('56px');
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example.com/w.jpg');

  act(() => { view.container.querySelector('img').dispatchEvent(new Event('error')); });
  expect(view.container.querySelectorAll('source')).toHaveLength(0);
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example.com/o.jpg');

  act(() => { view.container.querySelector('img').dispatchEvent(new Event('error')); });
  expect(view.container.querySelector('img')).toBeNull();
  expect(view.container.textContent).toBe('Fallback');

  view.rerender(photo('https://cdn.example.com/new.jpg'));
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example.com/w.jpg');
  view.unmount();
});

test('renders children when item or media is missing', () => {
  const view = render(<CartPhoto item={undefined}><span>No image</span></CartPhoto>);
  expect(view.container.textContent).toBe('No image');
  expect(view.container.querySelector('img')).toBeNull();
  view.unmount();
});

test('supports legacy single URL and falls back when it fails', () => {
  const view = render(<CartPhoto item={{ imageUrl: 'https://cdn.example.com/legacy.jpg' }}><span>Legacy fallback</span></CartPhoto>);
  expect(view.container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example.com/legacy.jpg');
  act(() => { view.container.querySelector('img').dispatchEvent(new Event('error')); });
  expect(view.container.querySelector('img')).toBeNull();
  expect(view.container.textContent).toBe('Legacy fallback');
  view.unmount();
});
