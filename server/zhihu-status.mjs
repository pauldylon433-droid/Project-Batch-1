import { setTimeout as sleep } from 'node:timers/promises';

const MESSAGES = {
  AUTH_REQUIRED: ['服务端尚未配置知乎凭据。', '请在服务端配置凭据，再刷新服务状态。'],
  AUTH_FAILED: ['知乎开放平台鉴权未通过。', '请检查正在运行的服务使用的凭据，再刷新服务状态。'],
  RATE_LIMITED: ['知乎接口暂时限制请求频率。', '等待冷却结束后重试。已输入和已完成的内容仍可使用。'],
  QUOTA_LIMITED: ['知乎接口可用额度已耗尽。', '请在知乎数据开放平台查看这项能力的用量。已输入和已完成的内容仍可使用。'],
  LIMIT_TYPE_UNKNOWN: ['知乎接口返回调用限制，具体原因待确认。', '请查看对应能力的用量，确认是否需要等待频率恢复。'],
  BAD_ARGUMENT: ['请求参数有误。', '请检查输入后重试。'],
  UPSTREAM_ERROR: ['知乎开放平台暂时返回异常。', '稍后重试。'],
  NETWORK_ERROR: ['暂时无法连接知乎开放平台。', '请检查网络后重试。'],
  TIMEOUT: ['知乎接口响应超时。', '请稍后重试，已输入的内容仍可使用。'],
  REQUEST_CANCELLED: ['请求已取消。', '需要时可重新开始本次处理。'],
  BAD_RESPONSE: ['知乎接口返回了无法处理的内容。', '请稍后重试。'],
  OUTPUT_TOO_LARGE: ['知乎接口返回的数据过大。', '请缩短输入后重试。'],
  EMPTY_COMPLETION: ['模型没有返回有效内容。', '请稍后重试。'],
  CLI_ERROR: ['本地知乎 CLI 调用失败。', '请查看本地服务配置后重试。'],
  CLI_NOT_FOUND: ['服务端未找到 zhihu-cli。', '请在本地安装知乎 CLI 或配置 HTTP 通道。'],
  CLI_SPAWN_FAILED: ['无法启动本地知乎 CLI。', '请检查本地 CLI 安装后重试。'],
  KEYCHAIN_UNAVAILABLE: ['服务端凭据存储不可用。', '请在本机检查知乎 CLI 的凭据配置。'],
  CLI_INTEGRITY: ['知乎 CLI 安装或完整性校验失败。', '请重新安装知乎 CLI。'],
};

const BUSINESS_CODES = new Map([
  [10001, 'BAD_ARGUMENT'],
  [20001, 'AUTH_FAILED'],
  [30001, 'RATE_LIMITED'],
  [30002, 'QUOTA_LIMITED'],
  [90001, 'UPSTREAM_ERROR'],
]);

const NAMED_CODES = new Map([
  ['RATE_LIMITED', 'RATE_LIMITED'],
  ['RATE_LIMIT_EXCEEDED', 'RATE_LIMITED'],
  ['TOO_MANY_REQUESTS', 'LIMIT_TYPE_UNKNOWN'],
  ['QUOTA_EXHAUSTED', 'QUOTA_LIMITED'],
  ['QUOTA_LIMITED', 'QUOTA_LIMITED'],
  ['INSUFFICIENT_QUOTA', 'QUOTA_LIMITED'],
  ['QUOTA_EXCEEDED', 'QUOTA_LIMITED'],
  ['AUTH_INVALID', 'AUTH_FAILED'],
  ['AUTH_FAILED', 'AUTH_FAILED'],
  ['AUTH_REQUIRED', 'AUTH_REQUIRED'],
  ['INVALID_API_KEY', 'AUTH_FAILED'],
]);

export const CLI_CODES = {
  2: 'BAD_ARGUMENT',
  3: 'AUTH_FAILED',
  4: 'LIMIT_TYPE_UNKNOWN',
  5: 'NETWORK_ERROR',
  6: 'UPSTREAM_ERROR',
  7: 'KEYCHAIN_UNAVAILABLE',
  8: 'CLI_INTEGRITY',
};

export function parseRetryAfter(header, now = Date.now()) {
  if (typeof header !== 'string' || !header.trim()) return undefined;
  const value = header.trim();
  const time = /^\d+(?:\.\d+)?$/.test(value)
    ? now + Number(value) * 1000
    : (/^[a-z]{3}, /i.test(value) ? Date.parse(value) : NaN);
  if (!Number.isFinite(time) || time > 8.64e15) return undefined;
  return new Date(Math.max(now, time)).toISOString();
}

export function upstreamFailure(code, { capability, transport, upstreamStatus, upstreamCode, retryAt } = {}) {
  const [message, action] = MESSAGES[code] ?? MESSAGES.UPSTREAM_ERROR;
  const capabilityName = { zhihuSearch: '知乎搜索', zhida: '知乎直答', quota: '知乎用量查询' }[capability];
  return {
    ok: false, code, message: capabilityName ? message.replace('知乎接口', capabilityName) : message, action,
    ...(capability && { capability }), ...(transport && { transport }),
    ...(Number.isInteger(upstreamStatus) && { upstreamStatus }),
    ...(upstreamCode !== undefined && { upstreamCode }),
    ...(retryAt && { retryAt }),
  };
}

/** Only allow known symbolic codes or numeric business codes into diagnostics. */
function recognizedCode(value) {
  if (typeof value === 'number' || (typeof value === 'string' && /^\d{1,6}$/.test(value))) {
    const upstreamCode = Number(value);
    if (!Number.isSafeInteger(upstreamCode) || upstreamCode < 1 || upstreamCode > 999999) return null;
    return { upstreamCode, code: BUSINESS_CODES.get(upstreamCode) };
  }
  const upstreamCode = typeof value === 'string' ? value.toUpperCase() : '';
  const code = NAMED_CODES.get(upstreamCode);
  return code ? { code, upstreamCode } : null;
}

/** Structured quota errors survive both HTTP 429 and the CLI's combined exit code. */
export function classifyZhihuFailure({ body, upstreamStatus, exitCode, capability, transport, retryAfter }) {
  const codes = [body?.Code, body?.error?.business_code, body?.error?.api_code, body?.error?.code, body?.error?.type, body?.code]
    .map(recognizedCode).filter(Boolean);
  const mapped = codes.find((item) => item.code === 'QUOTA_LIMITED')
    ?? codes.find((item) => item.code && item.code !== 'LIMIT_TYPE_UNKNOWN');
  const hasBusinessError = body?.Code != null && String(body.Code) !== '0';
  const hasError = Boolean(body?.error) || body?.ok === false;
  const limited = upstreamStatus === 429 || exitCode === 4 || codes.some((item) => item.code === 'LIMIT_TYPE_UNKNOWN');
  let code = mapped?.code;
  if (!code && (upstreamStatus === 401 || upstreamStatus === 403)) code = 'AUTH_FAILED';
  if (!code && limited) code = 'LIMIT_TYPE_UNKNOWN';
  if (!code && exitCode !== undefined && exitCode !== 0) code = CLI_CODES[exitCode] ?? 'CLI_ERROR';
  if (!code && (hasError || hasBusinessError || upstreamStatus >= 400)) code = 'UPSTREAM_ERROR';
  if (!code) return null;

  const eligibleForCooldown = code === 'RATE_LIMITED' || code === 'LIMIT_TYPE_UNKNOWN';
  const delay = typeof body?.error?.retry_after === 'number' && body.error.retry_after >= 0
    ? String(body.error.retry_after) : undefined;
  return upstreamFailure(code, {
    capability, transport, upstreamStatus, upstreamCode: mapped?.upstreamCode ?? codes[0]?.upstreamCode,
    retryAt: eligibleForCooldown ? parseRetryAfter(retryAfter ?? delay) : undefined,
  });
}

export function zhidaCompletion(result) {
  if (!result.ok) return result;
  const content = result.data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    return upstreamFailure('EMPTY_COMPLETION', { capability: 'zhida', transport: result.transport });
  }
  return { ok: true, content, model: result.data?.model };
}

/** One retry for a confirmed short frequency limit, with abortable waiting. */
export function createZhidaQueue(transport) {
  let tail = Promise.resolve();
  let lastStartedAt = 0;
  let retryAt = 0;
  const maxRetryDelayMs = 10_000;
  const configuredGap = Number(process.env.MHG_ZHIDA_GAP_MS ?? 5000);
  const minGap = Number.isFinite(configuredGap) && configuredGap >= 0 ? configuredGap : 5000;

  return (request, signal) => {
    const task = tail.then(async () => {
      try {
        signal?.throwIfAborted();
        const wait = Math.max(0, lastStartedAt + minGap - Date.now());
        if (retryAt > Date.now()) {
          return upstreamFailure('RATE_LIMITED', { capability: 'zhida', transport, retryAt: new Date(retryAt).toISOString() });
        }
        if (wait) await sleep(wait, undefined, { signal });
        signal?.throwIfAborted();
        lastStartedAt = Date.now();

        const result = await request();
        if (result.code !== 'RATE_LIMITED') return result;
        const delay = result.retryAt ? Math.max(0, Date.parse(result.retryAt) - Date.now()) : 3000;
        retryAt = Date.now() + delay;
        if (delay > maxRetryDelayMs) return result;
        await sleep(Math.max(minGap - (Date.now() - lastStartedAt), delay), undefined, { signal });
        signal?.throwIfAborted();
        lastStartedAt = Date.now();
        const retried = await request();
        if (retried.code !== 'RATE_LIMITED') {
          retryAt = 0;
          return retried;
        }
        const nextRetryAt = retried.retryAt ?? new Date(Date.now() + 3000).toISOString();
        retryAt = Date.parse(nextRetryAt);
        return { ...retried, retryAt: nextRetryAt };
      } catch (error) {
        if (signal?.aborted) return upstreamFailure('REQUEST_CANCELLED', { capability: 'zhida', transport });
        throw error;
      }
    });
    tail = task.catch(() => undefined);
    return task;
  };
}
