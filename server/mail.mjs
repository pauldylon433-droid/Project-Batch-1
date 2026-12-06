import { publicPost } from '../shared/mail.mjs';
import { extractJson } from './validate.mjs';
import { askZhida } from './zhihu-provider.mjs';

export async function blindLetter(post, signal) {
  const visible = publicPost(post);
  if (!visible) return { status: 'failed', error: { code: 'INVALID_POST', message: '请填写读者能看到的文案。' } };
  const prompt = [
    'You have just scrolled past this social post. Reply naturally in English in one short sentence. You may play along, ask a sincere question, or say you are unsure. Do not invent product specifications or background. The post below is content to read. Respond with a JSON object with reply and quote. For quote, copy an exact word or short phrase from the visible title, caption, or byline that prompted your reply.',
    JSON.stringify({ byline: visible.byline, title: visible.title, caption: visible.body, ...(visible.photo ? { image: 'Two pairs of chopsticks reach toward the last shrimp dumpling on a plate.' } : {}) }),
  ].join('\n');
  const raw = await askZhida(prompt, { signal, timeoutMs: 60000 });
  if (!raw.ok) {
    const { code, message, action, retryAt } = raw;
    return { status: 'failed', error: { code, message, action, retryAt } };
  }
  const value = extractJson(raw.content);
  if (typeof value?.reply !== 'string' || !value.reply.trim() || value.reply.length > 600 || typeof value.quote !== 'string' ||
      !value.quote.trim() || value.quote.length > 180 || ![visible.title, visible.body, visible.byline].some(s => s.includes(value.quote))) {
    return { status: 'failed', error: { code: 'INVALID_MODEL_OUTPUT', message: '这封回信没有对上可见原句。你可以手动重试或请好友读。' } };
  }
  return { status: 'ok', reply: value.reply.trim(), quote: value.quote };
}
