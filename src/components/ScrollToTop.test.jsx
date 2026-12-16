import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ScrollToTop from './ScrollToTop';

function renderScrollToTop(initialEntry) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter
        initialEntries={[initialEntry]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ScrollToTop />
      </MemoryRouter>
    );
  });
  return {
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('ScrollToTop', () => {
  let scrollTo;
  let scrollIntoView;
  let target;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    scrollTo = vi.fn();
    scrollIntoView = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    target = document.createElement('div');
    target.id = 'цель';
    target.scrollIntoView = scrollIntoView;
    document.body.appendChild(target);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    target.remove();
  });

  it('scrolls a known encoded Cyrillic target into view', () => {
    const view = renderScrollToTop(`/#${encodeURIComponent('цель')}`);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollTo).not.toHaveBeenCalled();
    view.unmount();
  });

  it('falls back to the raw ID when percent-decoding fails', () => {
    const rawId = '100%цель';
    const rawTarget = document.createElement('div');
    rawTarget.id = rawId;
    const rawScrollIntoView = vi.fn();
    rawTarget.scrollIntoView = rawScrollIntoView;
    document.body.appendChild(rawTarget);

    const view = renderScrollToTop(`/#${rawId}`);

    expect(rawScrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollTo).not.toHaveBeenCalled();
    view.unmount();
    rawTarget.remove();
  });

  it('scrolls to the top for an unknown hash target', () => {
    const view = renderScrollToTop('/#missing-target');

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    view.unmount();
  });
});
