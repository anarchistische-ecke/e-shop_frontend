const TAPLINK_HOST = 'taplink.cc';

function isTaplinkReferrer(referrer) {
  if (typeof referrer !== 'string' || referrer === '') return false;
  let url;
  try {
    url = new URL(referrer);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username !== '' || url.password !== '') return false;
  const host = url.hostname.toLowerCase();
  return host === TAPLINK_HOST || host.endsWith(`.${TAPLINK_HOST}`);
}

export function isTaplinkLanding(search, referrer) {
  const params = new URLSearchParams(search || '');
  if (params.has('yclid')) return false;
  const source = (params.get('utm_source') || '').trim().toLowerCase();
  if (source !== '') return source === 'taplink';
  return isTaplinkReferrer(referrer);
}
