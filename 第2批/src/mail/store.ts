import { useSyncExternalStore } from 'react';
import { publicPost, type PublicPost, type Letter } from '@shared/mail.mjs';
import { decodePacket, makePacket } from '@/services/linkPacket';

export type Scene = 'guangzhou' | 'foshan' | 'shenzhen';
export type Provenance = 'demo' | 'ai' | 'friend';
export const LABEL = { demo: '剧情模拟', ai: '知乎 AI 模拟', friend: '持链接人回信' };
export type Entry = Letter & { id: string; bucket: string; via: Provenance; post: PublicPost; at: string };
type Invite = { id: string; post: PublicPost };
type Reply = { invite: string; id: string; reply: string; quote?: string };
type Ledger = { invites: (Invite & { bucket: string })[]; entries: Entry[] };
const ROOT = 'mhg.mail.v1.';
const BOOK = 'letters';
const blank: Ledger = { invites: [], entries: [] };
const memory = new Map<string, string>();
const notices = 'mhg-mail-changed';
const uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
const isId = (v: unknown) => typeof v === 'string' && /^[\da-f]{32}$/.test(v);
function raw(key: string) {
  if (memory.has(key)) return memory.get(key)!;
  try { return localStorage.getItem(ROOT + key) ?? ''; } catch { return ''; }
}
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(raw(key)) ?? fallback; } catch { return fallback; }
}
function save<T>(key: string, value: T) {
  const valueText = JSON.stringify(value);
  try { localStorage.setItem(ROOT + key, valueText); memory.delete(key); }
  catch { memory.set(key, valueText); }
  window.dispatchEvent(new Event(notices));
}
function listen(cb: () => void) {
  const changed = (e: StorageEvent) => { if (!e.key || e.key.startsWith(ROOT)) cb(); };
  window.addEventListener(notices, cb); window.addEventListener('storage', changed);
  return () => { window.removeEventListener(notices, cb); window.removeEventListener('storage', changed); };
}
export function clearMail() {
  memory.clear();
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(ROOT)) localStorage.removeItem(k); } catch { /* Memory was cleared above. */ }
  window.dispatchEvent(new Event(notices));
}
export function hasMail() {
  try { return memory.size > 0 || Object.keys(localStorage).some(k => k.startsWith(ROOT)); } catch { return memory.size > 0; }
}
export const unsavedMail = () => memory.size > 0;
export function useMailDraft<T extends object>(key: string, defaults: T): [T, (patch: Partial<T>) => void] {
  const k = 'draft.' + key;
  useSyncExternalStore(listen, () => raw(k));
  return [{ ...defaults, ...read(k, defaults) }, patch => save(k, { ...read(k, defaults), ...patch })];
}
export function useEntries(bucket: string) {
  useSyncExternalStore(listen, () => raw(BOOK));
  return read(BOOK, blank).entries.filter(e => e.bucket === bucket);
}
async function transaction<T>(fn: (book: Ledger) => T) {
  const apply = () => { const book = read<Ledger>(BOOK, { invites: [], entries: [] }); const result = fn(book); save(BOOK, book); return result; };
  return navigator.locks ? navigator.locks.request(ROOT + BOOK, apply) : apply();
}
export function samePost(a: PublicPost, b: PublicPost) {
  return a.byline === b.byline && a.title === b.title && a.body === b.body && a.photo === b.photo;
}
export const postText = (p: PublicPost) => [p.byline, p.title, p.photo ? '[Photo: two pairs of chopsticks reaching for the last shrimp dumpling.]' : '', p.body].filter(Boolean).join('\n');
export function record(bucket: string, p: PublicPost, result: Letter, via: 'demo' | 'ai') {
  return transaction(book => {
    if (via === 'demo' && book.entries.some(e => e.bucket === bucket && e.via === via && samePost(e.post, p) && e.reply === result.reply)) return false;
    book.entries.push({ id: uuid(), bucket, post: p, via, reply:result.reply, quote:result.quote, at: new Date().toISOString() });
    return true;
  });
}
export function makeInvite(bucket: string, p: PublicPost) {
  return transaction(book => {
    const post = publicPost(p); if (!post) throw new Error('先填写读者看到的标题。');
    const prior = book.invites.find(i => i.bucket === bucket && samePost(i.post, post));
    const id = prior?.id ?? uuid();
    if (!prior) book.invites.push({ id, post, bucket });
    return makePacket('mail/read', { id, post });
  });
}
function packet<T>(url: string, role: string): T {
  const parts = (url.trim().split('#').pop() ?? '').split('/');
  if (parts.length !== 3 || parts[0] !== 'mail' || parts[1] !== role) throw new Error('链接类型不对，请复制完整链接。');
  try { return decodePacket(parts[2]) as T; } catch { throw new Error('链接没有带全，请重新复制。'); }
}
export function readInvite(url: string): Invite {
  const d = packet<Invite>(url, 'read'); const post = publicPost(d?.post);
  if (!post || !isId(d.id)) throw new Error('这封邀请缺少可见文案，请发件人重新生成。');
  return { id: d.id, post };
}
export function validQuote(post: PublicPost, phrase: string) {
  return !phrase || (phrase.length <= 180 && [post.byline,post.title,post.body].some(line => line.includes(phrase)));
}
export function returnLink(invite: string, reply: string, quote = '') {
  return makePacket('mail/return', { invite, id: uuid(), reply: reply.trim(), ...(quote.trim() ? {quote:quote.trim()} : {}) });
}
export async function importLetter(url: string, expectedBucket?: string) {
  const r = packet<Reply>(url, 'return');
  if (!r || !isId(r.id) || !isId(r.invite) || typeof r.reply !== 'string' || !r.reply.trim() || r.reply.length > 600) throw new Error('这份回信格式不完整。');
  return transaction(book => {
    const inv = book.invites.find(i => i.id === r.invite);
    if (!inv) throw new Error('请在发出邀请的原浏览器登记这封回信。');
    const quote = r.quote ?? '';
    if (typeof quote !== 'string' || !validQuote(inv.post,quote)) throw new Error('标注的词句与寄出的帖子不一致。');
    if (expectedBucket && expectedBucket !== inv.bucket) throw new Error('这封回信属于另一份原稿。请在本浏览器直接打开回复链接。');
    const existing = book.entries.find(e => e.id === r.id);
    if (existing && (existing.reply !== r.reply || existing.quote !== quote || existing.bucket !== inv.bucket || !samePost(existing.post, inv.post))) throw new Error('回信标识与已登记内容不符。');
    if (!existing) book.entries.push({ id: r.id, bucket: inv.bucket, post: inv.post, via: 'friend', quote, reply: r.reply.trim(), at: new Date().toISOString() });
    return inv.bucket;
  });
}
export const benchBucket = (source: string) => 'bench/' + source;
export function receiptText(entries: Entry[]) {
  return entries.map((e, i) => ['第 ' + (i + 1) + ' 封 · ' + LABEL[e.via], postText(e.post), e.reply, e.quote ? '触发原词 · ' + e.quote : ''].filter(Boolean).join('\n')).join('\n\n');
}
