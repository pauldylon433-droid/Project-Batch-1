/**
 * 来源检索与缓存
 * ------------------------------------------------------------------
 * - 来源字段全部取自 CLI 实际返回，缺失即留空，绝不补造作者、点赞或时间。
 * - 摘要标注为 snippet，明确不是全文。
 * - 缓存命中时返回真实的首次获取时间（fetchedAt），不伪装成刚检索。
 */
import { searchZhihu } from './zhihu-provider.mjs';

const TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 200;
/** @type {Map<string,{at:number, items:any[]}>} */
const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) { cache.delete(key); return null; }
  return hit;
}

function cacheSet(key, items) {
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), items });
}

/** 把 CLI 原始条目映射为来源记录；只保留实际存在的字段。 */
function toSource(raw, no, query, fetchedAt, fromCache) {
  const num = (v) => {
    const n = parseInt(String(v ?? ''), 10);
    return Number.isFinite(n) ? n : null;
  };
  const ts = num(raw.CreateTime);
  return {
    no,
    title: String(raw.Title ?? '').slice(0, 200),
    // 作者缺失则留空，不猜测
    author: String(raw.AuthorName ?? '').slice(0, 80),
    url: String(raw.Url ?? '').slice(0, 500),
    // 实际返回的摘要，不是全文
    snippet: String(raw.ContentText ?? '').slice(0, 600),
    contentType: String(raw.ContentType ?? '').slice(0, 30),
    // 以下数值只在 CLI 真实返回时才带上
    voteUpCount: num(raw.VoteUpCount),
    commentCount: num(raw.CommentCount),
    publishedAt: ts ? new Date(ts * 1000).toISOString() : null,
    query,
    fetchedAt,
    fromCache,
    isSnippet: true,
  };
}

/**
 * 按查询检索来源：首次最多两个查询，去重并筛选少量结果。
 * @param {string[]} queries
 * @returns {Promise<{sources:any[], errors:any[], anyCacheHit:boolean, queriesUsed:string[]}>}
 */
export async function gatherSources(queries, { perQuery = 5, maxTotal = 6, signal } = {}) {
  const candidates = [...new Set(queries.map((q) => String(q).trim()).filter(Boolean))].slice(0, 2);
  const queriesUsed = [];
  const sources = [];
  const errors = [];
  const seenUrl = new Set();
  const seenTitle = new Set();
  let anyCacheHit = false;
  let searchBlocked = false;

  for (const q of candidates) {
    if (signal?.aborted || sources.length >= maxTotal) break;
    const key = `zhihu:${q}:${perQuery}`;
    const hit = cacheGet(key);
    if (!hit && searchBlocked) continue;
    queriesUsed.push(q);
    let items;
    let fetchedAt;
    let fromCache;

    if (hit) {
      items = hit.items;
      fetchedAt = new Date(hit.at).toISOString();
      fromCache = true;
      anyCacheHit = true;
    } else {
      const r = await searchZhihu(q, perQuery, { signal });
      if (!r.ok) {
        if (r.code === 'REQUEST_CANCELLED') break;
        const { code, message, action, capability, transport, upstreamStatus, upstreamCode, retryAt } = r;
        errors.push({ query: q, code, message, action, capability, transport, upstreamStatus, upstreamCode, retryAt });
        searchBlocked = ['QUOTA_LIMITED', 'RATE_LIMITED', 'LIMIT_TYPE_UNKNOWN', 'AUTH_REQUIRED', 'AUTH_FAILED'].includes(code);
        continue;
      }
      items = r.items;
      cacheSet(key, items);
      fetchedAt = new Date().toISOString();
      fromCache = false;
    }

    for (const raw of items) {
      if (sources.length >= maxTotal) break;
      const url = String(raw.Url ?? '');
      const title = String(raw.Title ?? '');
      if (!title && !url) continue;
      // 去重：同链接或同标题只保留一条
      if (url && seenUrl.has(url)) continue;
      if (title && seenTitle.has(title)) continue;
      if (url) seenUrl.add(url);
      if (title) seenTitle.add(title);
      sources.push(toSource(raw, sources.length + 1, q, fetchedAt, fromCache));
    }
  }

  return { sources, errors, anyCacheHit, queriesUsed };
}
