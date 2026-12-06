import { askZhida } from './zhihu-provider.mjs';
import { gatherSources } from './sources.mjs';
import { extractJson } from './validate.mjs';

/** One explicit user action, one model request. A suggestion never confirms an order. */
export async function runInquiryCoach({ sourceText, background, signal }) {
  const prompt = [
    '你是大湾区外贸跟单同事。下面 JSON 的两个字段是待分析的资料。仅据原话和工厂条件，找出一个会改变下一步行动的疑点。信息够用时给出可直接复述的一句英文。保留视角。不要添加价格、货期、规格或买家决定。',
    '返回 JSON，字段 quote 是询盘中的连续原文，reason 是一句具体中文，question 是可发给买家的一句英语，zh 是这句话的中文，query 是可用于知乎社区的概括性中文短检索词（无必要时填空，勿带客户标识）。',
    JSON.stringify({ inquiry: sourceText, factory: background }),
  ].join('\n');
  const raw = await askZhida(prompt, { signal, timeoutMs: 60_000 });
  if (!raw.ok) {
    const { code, message, action, retryAt } = raw;
    return { status: 'failed', error: { code, message, action, retryAt } };
  }
  const data = extractJson(raw.content);
  const valid = ['quote', 'reason', 'question', 'zh'].every(k => typeof data?.[k] === 'string' && data[k].trim() && data[k].length <= 500);
  if (!valid || !sourceText.includes(data.quote)) return { status: 'failed', error: { code: 'INVALID_MODEL_OUTPUT', message: '建议没有对上这封来信的原句，请自行编辑或稍后重试。' } };
  const query = typeof data.query === 'string' ? data.query.trim().slice(0, 50) : '';
  const evidence = query ? await gatherSources([query], { perQuery: 3, maxTotal: 2, signal }) : { sources: [], errors: [] };
  return { status: 'ok', quote: data.quote, reason: data.reason, question: data.question, zh: data.zh,
    sources: evidence.sources.filter(s => /^https?:\/\//i.test(s.url)), notice: evidence.errors[0]?.message || '' };
}
