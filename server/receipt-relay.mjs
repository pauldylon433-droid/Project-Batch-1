import { validStamp, validReply } from '../shared/sample-receipt.mjs';

// Temporary delivery aid. The buyer also gets a portable receipt if instances change.
const lifetime = 30 * 60_000;
const maxItems = 1000;
const pending = new Map();
export function relayReceipt(action, body, now = Date.now()) {
  if (!validStamp(body) || (action === 'drop' && !validReply(body))) return { status: 400, ok: false };
  const slot = [body.id, body.rev, body.key].join('/');
  for (const [id, entry] of pending) {
    if (now - entry.at >= lifetime) pending.delete(id);
    else break;
  }
  const found = pending.get(slot);
  if (action === 'collect') return { status: 200, ok: true, reply: found?.reply ?? null };
  const { id, rev, key, choice, shade, note, time } = body;
  const reply = { id, rev, key, choice, shade, note, time };
  if (found) return JSON.stringify(found.reply) === JSON.stringify(reply)
    ? { status: 200, ok: true } : { status: 409, ok: false };
  if (pending.size >= maxItems) return { status: 503, ok: false };
  pending.set(slot, { at: now, reply });
  return { status: 200, ok: true };
}
