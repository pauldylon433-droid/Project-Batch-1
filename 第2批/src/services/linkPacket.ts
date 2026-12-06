export function makePacket(route: string, data: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const encoded = btoa(Array.from(bytes, n => String.fromCharCode(n)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL(window.location.href);
  url.search = ''; url.hash = route + '/' + encoded;
  return url.href;
}
export function decodePacket(encoded: string) {
  if (!/^[A-Za-z0-9_-]{1,100000}$/.test(encoded)) throw new Error('链接没有带全。');
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
