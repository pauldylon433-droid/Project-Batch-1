/** CloudBase and local HTTP transport. Access secrets remain in the server process. */
import { classifyZhihuFailure, createZhidaQueue, upstreamFailure, zhidaCompletion } from './zhihu-status.mjs';

const BASE = process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com';
const MAX_BYTES = 4 * 1024 * 1024;

async function request(path, { capability, method = 'GET', query, body, timeoutMs = 60_000, signal } = {}) {
  const context = { capability, transport: 'http' };
  if (signal?.aborted) return upstreamFailure('REQUEST_CANCELLED', context);
  const secret = process.env.ZHIHU_ACCESS_SECRET;
  if (!secret) return upstreamFailure('AUTH_REQUIRED', context);

  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const timeout = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: 'Bearer ' + secret,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: requestSignal,
    });
    const status = { ...context, upstreamStatus: response.status, retryAfter: response.headers.get('Retry-After') };
    const text = await response.text();
    if (text.length > MAX_BYTES) {
      return classifyZhihuFailure(status) ?? upstreamFailure('OUTPUT_TOO_LARGE', status);
    }
    let data;
    try { data = JSON.parse(text); } catch { /* Even non-JSON responses can carry useful HTTP status. */ }
    return classifyZhihuFailure({ ...status, body: data })
      ?? (data ? { ok: true, data, transport: 'http' } : upstreamFailure('BAD_RESPONSE', status));
  } catch {
    const code = signal?.aborted ? 'REQUEST_CANCELLED' : (timeout.aborted ? 'TIMEOUT' : 'NETWORK_ERROR');
    return upstreamFailure(code, context);
  }
}

export async function probe() {
  const result = await request('/api/v1/quota', { capability: 'quota', timeoutMs: 10_000 });
  return {
    cliFound: Boolean(process.env.ZHIHU_ACCESS_SECRET),
    cliVersion: 'http-direct',
    authConfigured: result.ok || ['RATE_LIMITED', 'QUOTA_LIMITED'].includes(result.code),
    credentialSource: process.env.ZHIHU_ACCESS_SECRET ? 'environment' : 'none',
    transport: 'http',
    ...(result.ok ? {} : { error: result }),
  };
}

export async function searchZhihu(query, count = 6, { signal } = {}) {
  const n = Math.max(1, Math.min(10, count));
  const result = await request('/api/v1/content/zhihu_search', {
    capability: 'zhihuSearch',
    query: { Query: query, Count: n },
    timeoutMs: 45_000,
    signal,
  });
  if (!result.ok) return result;
  const items = result.data?.Data?.Items;
  return { ok: true, items: Array.isArray(items) ? items : [] };
}

const enqueueZhida = createZhidaQueue('http');

export function askZhida(prompt, { model = 'zhida-fast-1p5', timeoutMs = 120_000, signal } = {}) {
  return enqueueZhida(async () => {
    const result = zhidaCompletion(await request('/v1/chat/completions', {
      capability: 'zhida',
      method: 'POST',
      body: { model, messages: [{ role: 'user', content: String(prompt) }], stream: false },
      timeoutMs,
      signal,
    }));
    return result.ok ? { ...result, model: result.model ?? model } : result;
  }, signal);
}
