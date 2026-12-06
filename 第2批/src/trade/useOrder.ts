import { useSyncExternalStore } from 'react';
import { amend, COLORS, current, isInvite, invitation, newOrder, ORDER_KEY, questionFor, replaceCurrent, type MailOrigin, type Order } from './order';
import { readInquiry, SAMPLE_INQUIRY } from '@shared/inquiry.mjs';

let memo: Order | undefined;
let memoryOnly = false;
const eventName = 'mhg-sample-change';
function save(o: Order) {
  memo = o;
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(o)); memoryOnly = false; }
  catch { memoryOnly = true; }
}
function getOrder() {
  if (!memoryOnly) {
    try {
      const raw = localStorage.getItem(ORDER_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as Order;
        if (Array.isArray(stored.versions) && stored.versions.length && isInvite(invitation(stored, current(stored)))) return stored;
      }
    } catch { /* Private windows can still use the in-memory desk. */ }
  }
  if (!memo) save(newOrder());
  return memo!;
}
function snapshot() { return JSON.stringify(getOrder()); }
function subscribe(fn: () => void) {
  const changed = (event: StorageEvent) => {
    if (event.key === ORDER_KEY || !event.key) { memo = undefined; fn(); }
  };
  window.addEventListener('storage', changed);
  window.addEventListener(eventName, fn);
  return () => { window.removeEventListener('storage', changed); window.removeEventListener(eventName, fn); };
}
export function useOrder(): Order { return JSON.parse(useSyncExternalStore(subscribe, snapshot)); }
export const isMemoryOnly = () => memoryOnly;
export async function openFromMail(origin: MailOrigin) {
  if (readInquiry(origin.reply).kind === 'open') throw new Error('这封信还没有提出长座朝向。');
  const order = getOrder();
  return editOrder({ id:order.id, rev:current(order).rev }, o => {
    const v = current(o);
    if (v.origin?.letterId === origin.letterId) return o;
    const pristine = v.rev === 1 && !v.pick && !v.sent && !v.origin && !v.basis && !v.reviewed && !v.demo && !v.actual && v.text === SAMPLE_INQUIRY && v.build === 'fixed' && v.color === COLORS[0];
    const material = { text:origin.reply, build:'fixed' as const, color:COLORS[0], ...questionFor(origin.reply,'fixed') };
    const next = pristine ? o : amend(o, material);
    return replaceCurrent(next, { ...current(next), ...material, origin, pick:null, sent:false, reviewed:false,
      inherited:undefined, swatchQuestion:false, basis:undefined, changes:['从佛山文案转入询盘 / From Foshan post'] });
  });
}
export function forgetOrder() { memo = undefined; memoryOnly = false; localStorage.removeItem(ORDER_KEY); }
export async function editOrder(stamp: {id: string; rev: number}, change: (o: Order) => Order) {
  const apply = () => {
    const o = getOrder();
    if (o.id !== stamp.id || current(o).rev !== stamp.rev) throw new Error('样单已在另一页更新，请按当前版本再操作。');
    const next = change(o);
    if (next !== o) { save(next); window.dispatchEvent(new Event(eventName)); }
    return next;
  };
  return navigator.locks ? navigator.locks.request(ORDER_KEY, apply) : apply();
}
