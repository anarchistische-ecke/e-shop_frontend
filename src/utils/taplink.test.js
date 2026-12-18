import { describe, it, expect } from 'vitest';
import { isTaplinkLanding } from './taplink.js';

describe('isTaplinkLanding', () => {
  it('accepts trimmed lowercase taplink utm_source', () => {
    expect(isTaplinkLanding('?utm_source=%20Taplink%20', '')).toBe(true);
  });
  it('lets other explicit utm_source override referrer', () => {
    expect(isTaplinkLanding('?utm_source=google', 'https://taplink.cc/x')).toBe(false);
    expect(isTaplinkLanding('?utm_source=taplink', 'https://google.com')).toBe(true);
  });
  it('never shows when yclid is present', () => {
    expect(isTaplinkLanding('?utm_source=taplink&yclid=1', 'https://taplink.cc')).toBe(false);
  });
  it('allows https taplink.cc and subdomains', () => {
    expect(isTaplinkLanding('', 'https://taplink.cc/a')).toBe(true);
    expect(isTaplinkLanding('', 'https://shop.taplink.cc/a')).toBe(true);
  });
  it('rejects lookalikes, userinfo, http and invalid referrers', () => {
    expect(isTaplinkLanding('', 'https://taplink.cc.evil.com')).toBe(false);
    expect(isTaplinkLanding('', 'https://eviltaplink.cc')).toBe(false);
    expect(isTaplinkLanding('', 'https://taplink.cc@evil.com')).toBe(false);
    expect(isTaplinkLanding('', 'http://taplink.cc')).toBe(false);
    expect(isTaplinkLanding('', 'not a url')).toBe(false);
    expect(isTaplinkLanding('', undefined)).toBe(false);
  });
});
