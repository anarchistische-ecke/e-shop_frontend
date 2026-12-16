import React, { act } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Link, Routes, Route } from 'react-router-dom';
import { StaticRouter } from 'react-router-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCmsEditorialPage } from '../api';
import { SsrDataProvider } from '../ssr/SsrDataContext';
import EditorialPage from './EditorialPage';

vi.mock('../api', async (importOriginal) => ({
  ...await importOriginal(),
  getCmsEditorialPage: vi.fn(),
}));

const firstPath = '/StoryA';
const secondPath = '/История/';
const encodedSecondPath = secondPath.split('/').map(encodeURIComponent).join('/');
const pagePayload = (path, title) => ({ path, title, sections: [] });

function deferred() {
  let resolve;
  const promise = new Promise((setValue) => { resolve = setValue; });
  return { promise, resolve };
}

function fixture(seed) {
  return (
    <HelmetProvider>
      <SsrDataProvider value={{ routeData: seed }}>
        <nav><Link to={firstPath}>Story A</Link><Link to={encodedSecondPath}>Story B</Link></nav>
        <Routes><Route path="*" element={<EditorialPage />} /></Routes>
      </SsrDataProvider>
    </HelmetProvider>
  );
}

let container;
let root;

async function mount(path = firstPath, seed) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[path]}>{fixture(seed)}</MemoryRouter>);
  });
}

async function navigate(label) {
  const link = [...container.querySelectorAll('nav a')].find((item) => item.textContent === label);
  await act(async () => {
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  });
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  getCmsEditorialPage.mockReset();
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

describe('editorial path navigation', () => {
  it('hydrates with the matching seed and requests fresh content when returning via links', async () => {
    const seed = { kind: 'editorial-page', path: firstPath, page: pagePayload(firstPath, 'Initial story'), statusCode: 200 };
    const exact = renderToString(<StaticRouter location={firstPath}>{fixture(seed)}</StaticRouter>);
    const other = renderToString(<StaticRouter location={encodedSecondPath}>{fixture(seed)}</StaticRouter>);
    expect(exact).toContain('Initial story');
    expect(other).not.toContain('Initial story');

    container = document.createElement('div');
    container.innerHTML = exact;
    document.body.appendChild(container);
    const recover = vi.fn();
    await act(async () => {
      root = hydrateRoot(container, <MemoryRouter initialEntries={[firstPath]}>{fixture(seed)}</MemoryRouter>, {
        onRecoverableError: recover,
      });
    });
    expect(container.textContent).toContain('Initial story');
    expect(recover).not.toHaveBeenCalled();
    expect(getCmsEditorialPage).not.toHaveBeenCalled();

    getCmsEditorialPage.mockResolvedValueOnce(pagePayload(secondPath, 'Second story'))
      .mockResolvedValueOnce(pagePayload(firstPath, 'Updated first story'));
    await navigate('Story B');
    await navigate('Story A');
    expect(container.textContent).toContain('Updated first story');
    expect(container.textContent).not.toContain('Initial story');
  });

  it('looks up the exact decoded pathname and clears the old page while loading', async () => {
    const second = deferred();
    getCmsEditorialPage.mockResolvedValueOnce(pagePayload(firstPath, 'First story'))
      .mockImplementationOnce(() => second.promise);
    await mount();
    expect(container.textContent).toContain('First story');

    await navigate('Story B');
    expect(getCmsEditorialPage).toHaveBeenLastCalledWith(secondPath, { signal: expect.any(AbortSignal) });
    expect(container.querySelector('[role="status"]')).toBeTruthy();
    expect(container.textContent).not.toContain('First story');

    await act(async () => second.resolve(pagePayload(secondPath, 'Second story')));
    expect(container.textContent).toContain('Second story');
  });

  it('aborts an old request and ignores its late success after navigation', async () => {
    const first = deferred();
    getCmsEditorialPage.mockImplementationOnce(() => first.promise)
      .mockResolvedValueOnce(pagePayload(secondPath, 'Current story'));
    await mount();
    const { signal } = getCmsEditorialPage.mock.calls[0][1];
    await navigate('Story B');
    expect(signal.aborted).toBe(true);
    await act(async () => first.resolve(pagePayload(firstPath, 'Late story')));
    expect(container.textContent).toContain('Current story');
    expect(container.textContent).not.toContain('Late story');
  });

  it.each([
    [404, 'Страница не найдена'],
    [503, 'Страница временно недоступна'],
  ])('renders the corresponding UI for Java %s', async (status, heading) => {
    getCmsEditorialPage.mockRejectedValueOnce(Object.assign(new Error('Internal status'), { status }));
    await mount();
    expect(container.querySelector('h1')?.textContent).toContain(heading);
  });

  it('never sends a request for a reserved unmatched path', async () => {
    await mount('/manager/private');
    expect(container.querySelector('h1')?.textContent).toContain('Страница не найдена');
    expect(getCmsEditorialPage).not.toHaveBeenCalled();
  });
});
