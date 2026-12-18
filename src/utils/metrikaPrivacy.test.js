import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initAnalytics, trackPageView, getAttributionSnapshot } from './metrika';

const STORAGE_KEY = 'cozyhome.analytics.attribution.v1';

function ymCalls() {
  return window.ym.mock.calls;
}

function serializedYmCalls() {
  return JSON.stringify(ymCalls());
}

describe('Metrika privacy', () => {
  beforeEach(() => {
    window.__APP_CONFIG__ = { metrikaCounterId: '1234' };
    window.ym = vi.fn();
    document.getElementById('yandex-metrika-tag')?.remove();
    delete window.__cozyhomeMetrikaReady;
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    delete window.ym;
    delete window.__APP_CONFIG__;
    document.getElementById('yandex-metrika-tag')?.remove();
    delete window.__cozyhomeMetrikaReady;
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('initializes with defer true', () => {
    initAnalytics();
    expect(window.ym).toHaveBeenCalledWith(1234, 'init', expect.objectContaining({ defer: true }));
    expect(document.querySelector('#yandex-metrika-tag')).toBeTruthy();
  });

  it('sanitizes order, pay, and subscribe confirm page views', () => {
    initAnalytics();
    window.ym.mockClear();

    window.history.replaceState({}, '', '/order/secretABC?token=hiddenXYZ#abc');
    trackPageView(window.location.pathname + window.location.search, 'secretABC', { canonical_path: '/order/secretABC' });
    trackPageView('/pay/secretABC');
    trackPageView('/subscribe/confirm?token=hiddenXYZ');

    const calls = serializedYmCalls();
    expect(calls).toContain('/order');
    expect(calls).toContain('/pay');
    expect(calls).toContain('/subscribe/confirm');
    expect(calls).not.toContain('secretABC');
    expect(calls).not.toContain('hiddenXYZ');
    expect(calls).not.toContain('token');
  });

  it('does not leak legacy pay path with query into subsequent hit referer or attribution storage', () => {
    window.history.replaceState({}, '', '/pay/privateXYZ?token=secretXYZ');
    initAnalytics();
    trackPageView(window.location.pathname, 'Private pay');

    window.history.replaceState({}, '', '/catalog');
    trackPageView(window.location.pathname, 'Catalog');

    const hits = window.ym.mock.calls.filter(([, method]) => method === 'hit');
    expect(hits).toHaveLength(2);
    expect(hits[1][3].referer).toBe(window.location.origin + '/pay');

    const serialized = serializedYmCalls();
    expect(serialized).not.toContain('privateXYZ');
    expect(serialized).not.toContain('secretXYZ');

    const stored = localStorage.getItem('cozyhome.analytics.attribution.v1') ?? '';
    expect(stored).not.toContain('privateXYZ');
    expect(stored).not.toContain('secretXYZ');
  });

  it('scrubs legacy attribution in localStorage', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        landingPage: '/order/secretABC',
        referrer: 'https://example.org/pay/secretABC?token=hiddenXYZ',
      }),
    );

    const snapshot = getAttributionSnapshot();
    const serialized = JSON.stringify(snapshot) + localStorage.getItem(STORAGE_KEY);
    expect(serialized).not.toContain('secretABC');
    expect(serialized).not.toContain('hiddenXYZ');
    expect(serialized).not.toContain('token');
  });

  it('preserves catalog campaign params but drops sensitive ones', () => {
    initAnalytics();
    window.ym.mockClear();
    trackPageView('/catalog?utm_source=direct&yclid=12345&page=2&email=person@example.org#frag');
    const calls = serializedYmCalls();
    expect(calls).toContain('utm_source');
    expect(calls).toContain('direct');
    expect(calls).toContain('page');
    expect(calls).toContain('yclid');
    expect(calls).not.toContain('person@example.org');
    expect(calls).not.toContain('email');
    expect(calls).not.toContain('frag');
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain('person@example.org');
  });

  it('replaces campaign attribution and clears stale yclid', () => {
    initAnalytics();
    window.ym.mockClear();
    for (const path of ['/catalog?utm_source=old&utm_content=oldcamp&yclid=12345', '/catalog?utm_source=new&utm_campaign=newcamp', '/checkout']) {
      window.history.replaceState({}, '', path);
      trackPageView(path);
    }
    const snapshot = getAttributionSnapshot();
    expect(snapshot.utm).toEqual({ utm_source: 'new', utm_campaign: 'newcamp' });
    expect(snapshot).not.toHaveProperty('yclid');
  });
});
