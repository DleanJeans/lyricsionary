import { isGoogleUrl, isWiktionaryUrl } from './darkWeb';

// Parameters the app adds so a page can be framed or darkened; not part of the address a person copies
const APP_PARAMS = /^(igu=1|minervanightmode=1)$/;

export function shownAddress(url: string): string {
  const [beforeHash, ...hash] = url.split('#');
  const [base, query] = beforeHash.split('?');
  const kept = (query ?? '').split('&').filter((part) => part && !APP_PARAMS.test(part)).join('&');
  return base + (kept ? `?${kept}` : '') + (hash.length ? `#${hash.join('#')}` : '');
}

// A typed address ready to load: with a scheme, and with the app's parameter put back
export function loadableAddress(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = shownAddress(url);
  const param = isWiktionaryUrl(url) ? 'minervanightmode=1' : isGoogleUrl(url) && url.includes('/search?') ? 'igu=1' : '';
  if (!param) return url;
  const [beforeHash, ...hash] = url.split('#');
  const withParam = beforeHash.includes('?') ? beforeHash.replace('?', `?${param}&`) : `${beforeHash}?${param}`;
  return withParam + (hash.length ? `#${hash.join('#')}` : '');
}
