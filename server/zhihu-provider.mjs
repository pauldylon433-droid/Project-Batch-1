/**
 * 知乎能力通道选择
 * ------------------------------------------------------------------
 * 两种实现，对外签名一致：
 *   - cli  : 通过本地 zhihu-cli 可执行文件（桌面 / 自托管，凭据由 CLI 自管）
 *   - http : 直接 HTTPS 调用开放平台（容器 / CloudBase 云托管，凭据走环境变量）
 *
 * 选择规则（可用 ZHIHU_TRANSPORT 显式指定 cli | http）：
 *   1. 显式指定则遵从；
 *   2. 否则：设置了 ZHIHU_ACCESS_SECRET 且找不到 CLI  -> http
 *   3. 否则：找得到 CLI -> cli
 *   4. 都不满足 -> http（由其给出「未配置凭据」的明确提示）
 *
 * 这样同一份 pipeline 既能在你本机跑，也能在 CloudBase 容器里跑。
 */
import * as cliImpl from './zhihu-cli.mjs';
import * as httpImpl from './zhihu-http.mjs';
import { upstreamFailure } from './zhihu-status.mjs';

function pick() {
  const explicit = String(process.env.ZHIHU_TRANSPORT || '').toLowerCase();
  if (explicit === 'http') return { name: 'http', impl: httpImpl };
  if (explicit === 'cli') return { name: 'cli', impl: cliImpl };

  const hasSecret = Boolean(process.env.ZHIHU_ACCESS_SECRET);
  const hasCli = Boolean(cliImpl.CLI_PATH);

  if (hasSecret && !hasCli) return { name: 'http', impl: httpImpl };
  if (hasCli) return { name: 'cli', impl: cliImpl };
  return { name: 'http', impl: httpImpl };
}

const selected = pick();

export const TRANSPORT = selected.name;

let healthPending;
let healthCache;
let healthCheckedAt = 0;
const HEALTH_CACHE_MS = 6_000;

export function probe({ refresh = false } = {}) {
  if (healthPending) return healthPending;
  if (!refresh && healthCache && Date.now() - healthCheckedAt < HEALTH_CACHE_MS) {
    return Promise.resolve(healthCache);
  }
  healthPending = selected.impl.probe().then((report) => {
    healthCache = report;
    healthCheckedAt = Date.now();
    return report;
  }).finally(() => { healthPending = undefined; });
  return healthPending;
}

const limitCodes = new Set(['RATE_LIMITED', 'QUOTA_LIMITED', 'LIMIT_TYPE_UNKNOWN']);
const warnings = new Map();

function activeWarning(capability) {
  const warning = warnings.get(capability);
  if (!warning) return undefined;
  if (warning.code === 'RATE_LIMITED' && Date.parse(warning.retryAt) <= Date.now()) {
    warnings.delete(capability);
    return undefined;
  }
  return warning;
}

export function availability() {
  return Object.fromEntries(['zhihuSearch', 'zhida'].flatMap((capability) => {
    const warning = activeWarning(capability);
    return warning ? [[capability, warning]] : [];
  }));
}

async function trackCall(capability, signal, execute) {
  if (signal?.aborted) return upstreamFailure('REQUEST_CANCELLED', { capability, transport: TRANSPORT });
  const previous = activeWarning(capability);
  if (previous && Date.parse(previous.retryAt) > Date.now()) return previous;
  const result = await execute();
  if (result.ok) {
    warnings.delete(capability);
  } else if (limitCodes.has(result.code)) {
    // Rate confirmation without an upstream duration receives a brief local cooldown.
    const retryAt = result.retryAt ?? (result.code === 'RATE_LIMITED'
      ? new Date(Date.now() + 3_000).toISOString() : undefined);
    const warning = { ...result, ...(retryAt && { retryAt }) };
    warnings.set(capability, warning);
    return warning;
  }
  return result;
}

export function searchZhihu(query, count, options = {}) {
  return trackCall('zhihuSearch', options.signal, () => selected.impl.searchZhihu(query, count, options));
}

export function askZhida(prompt, options = {}) {
  return trackCall('zhida', options.signal, () => selected.impl.askZhida(prompt, options));
}
