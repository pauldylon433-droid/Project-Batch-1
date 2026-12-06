import assert from 'node:assert/strict';

process.env.ZHIHU_ACCESS_SECRET = 'mock-only';
process.env.ZHIHU_API_BASE = 'https://test.invalid';
process.env.MHG_ZHIDA_GAP_MS = '0';
process.env.ZHIHU_TRANSPORT = 'http';

const { interpretCliResult } = await import('../server/zhihu-cli.mjs');
const { parseRetryAfter } = await import('../server/zhihu-status.mjs');
const { askZhida, availability, probe, searchZhihu } = await import('../server/zhihu-provider.mjs');
const { gatherSources } = await import('../server/sources.mjs');

const reply = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers });
const okCompletion = () => reply({ choices: [{ message: { content: 'test completion' } }] });
const modelPath = '/v1/chat/completions';
const calls = [];
const responses = [];
globalThis.fetch = async (url, options) => {
  const path = new URL(url).pathname;
  calls.push(path);
  options?.signal?.throwIfAborted();
  assert.ok(responses.length > 0, 'unexpected upstream request');
  return responses.shift()();
};

assert.equal(interpretCliResult(4, '').code, 'LIMIT_TYPE_UNKNOWN');
assert.equal(interpretCliResult(0, '{"Code":30002}').code, 'QUOTA_LIMITED');
assert.equal(interpretCliResult(4, '{"error":{"code":"QUOTA_EXHAUSTED"}}').code, 'QUOTA_LIMITED');
assert.equal(interpretCliResult(4, '{"error":{"code":"rate_limit_exceeded"}}').code, 'RATE_LIMITED');
assert.equal(interpretCliResult(3, '{"error":{"code":"AUTH_INVALID"}}').code, 'AUTH_FAILED');
const safeFailure = interpretCliResult(4, '{"error":{"code":"private-sentinel","message":"private-sentinel"}}');
assert.doesNotMatch(JSON.stringify(safeFailure), /private-sentinel/);
assert.equal(parseRetryAfter('1.5', 0), '1970-01-01T00:00:01.500Z');
assert.equal(parseRetryAfter('Thu, 01 Jan 1970 00:01:00 GMT', 0), '1970-01-01T00:01:00.000Z');

responses.push(() => reply({ Code: 30002 }, 429, { 'Retry-After': '120' }));
const quota = await askZhida('one');
assert.equal(quota.code, 'QUOTA_LIMITED');
assert.equal(quota.capability, 'zhida');
assert.equal(quota.upstreamStatus, 429);
assert.equal(quota.upstreamCode, 30002);
assert.equal(quota.retryAt, undefined, 'a quota response does not establish a reset time');
assert.deepEqual(calls.splice(0), [modelPath], 'quota does not retry');
assert.equal(availability().zhida.code, 'QUOTA_LIMITED');

responses.push(() => reply({ error: { code: 'too_many_requests' } }, 429));
const unknown = await askZhida('ambiguous');
assert.equal(unknown.code, 'LIMIT_TYPE_UNKNOWN');
assert.deepEqual(calls.splice(0), [modelPath], 'ambiguous 429 does not retry');

responses.push(() => reply({ Code: 30001 }, 429, { 'Retry-After': '0' }), okCompletion);
assert.equal((await askZhida('short cooldown')).ok, true);
assert.deepEqual(calls.splice(0), [modelPath, modelPath]);
assert.equal(availability().zhida, undefined, 'the next successful request clears the warning');

responses.push(() => reply({ Code: 30001 }, 429, { 'Retry-After': '60' }));
const rate = await askZhida('long cooldown');
assert.equal(rate.code, 'RATE_LIMITED');
assert.ok(Date.parse(rate.retryAt) > Date.now() + 50_000);
assert.equal((await askZhida('early click')).retryAt, rate.retryAt);
assert.deepEqual(calls.splice(0), [modelPath], 'long cooldown does not occupy the queue or trigger another request');

responses.push(() => reply({ Code: 20001 }, 403));
assert.equal((await searchZhihu('auth')).code, 'AUTH_FAILED');
assert.equal(calls.splice(0).length, 1);

responses.push(() => { throw new TypeError('network unavailable'); });
assert.equal((await probe({ refresh: true })).error.code, 'NETWORK_ERROR');
responses.push(() => reply({ Code: 0, Data: {} }));
const recovered = await probe({ refresh: true });
assert.equal(recovered.authConfigured, true);
assert.equal(recovered.credentialSource, 'environment');
assert.deepEqual(calls.splice(0), ['/api/v1/quota', '/api/v1/quota']);

responses.push(() => reply({ Code: 0, Data: { Items: [{ Title: 'test citation', Url: 'https://test.invalid/a' }] } }));
const first = await gatherSources(['cached sample']);
assert.equal(first.sources.length, 1);
responses.push(() => reply({ Code: 30002 }, 429));
const partial = await gatherSources(['unknown sample', 'cached sample']);
assert.equal(partial.errors[0].capability, 'zhihuSearch');
assert.equal(partial.errors[0].code, 'QUOTA_LIMITED');
assert.equal(partial.sources[0].title, 'test citation');
assert.equal(partial.sources[0].fromCache, true);
responses.push(() => reply({ Code: 30002 }, 429));
await gatherSources(['other sample', 'unneeded sample']);
assert.equal(calls.splice(0).length, 3, 'cached sources survive and quota failure skips another search');

const abort = AbortSignal.abort();
assert.equal((await searchZhihu('cancelled', 4, { signal: abort })).code, 'REQUEST_CANCELLED');
assert.equal((await askZhida('cancelled', { signal: abort })).code, 'REQUEST_CANCELLED');
assert.deepEqual(calls, [], 'a cancelled request never reaches the upstream service');
assert.equal(responses.length, 0);
console.log('Zhihu adapter checks passed: CLI codes, HTTP 429, retry, quota, health recovery, cached sources, cancellation.');
