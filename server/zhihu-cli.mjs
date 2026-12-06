/** Local zhihu-cli transport. Fixed argv, no shell expansion or credential output. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { classifyZhihuFailure, CLI_CODES, createZhidaQueue, upstreamFailure, zhidaCompletion } from './zhihu-status.mjs';

const MAX_STDOUT_BYTES = 4 * 1024 * 1024;

function resolveCliPath() {
  if (process.env.ZHIHU_CLI_PATH) {
    return existsSync(process.env.ZHIHU_CLI_PATH) ? process.env.ZHIHU_CLI_PATH : null;
  }
  const home = os.homedir();
  return [
    path.join(home, '.box-agent-kanshan', 'cli', 'zhihu', 'current', 'zhihu-cli.exe'),
    path.join(home, '.box-agent-kanshan', 'cli', 'zhihu', 'current', 'zhihu-cli'),
    path.join(home, '.zhihu-cli', 'current', 'zhihu-cli.exe'),
    path.join(home, '.zhihu-cli', 'current', 'zhihu-cli'),
    path.join(home, '.local', 'share', 'zhihu-cli', 'current', 'zhihu-cli'),
  ].find((candidate) => existsSync(candidate)) ?? null;
}

export const CLI_PATH = resolveCliPath();
export const EXIT_CODE_MAP = Object.fromEntries(
  Object.entries(CLI_CODES).map(([exit, code]) => [exit, upstreamFailure(code)]),
);

const useCredentialStore = () => process.env.ZHIHU_CLI_USE_KEYCHAIN === '1';

function cliEnvironment() {
  if (!useCredentialStore()) return process.env;
  // Windows process environments are case-insensitive, including inherited keys.
  return Object.fromEntries(Object.entries(process.env)
    .filter(([name]) => name.toUpperCase() !== 'ZHIHU_ACCESS_SECRET'));
}

export function runCli(args, { timeoutMs = 30_000, signal, capability } = {}) {
  const context = { transport: 'cli', capability };
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(upstreamFailure('REQUEST_CANCELLED', context));
    if (!CLI_PATH) return resolve(upstreamFailure('CLI_NOT_FOUND', context));
    let child;
    try {
      child = spawn(CLI_PATH, args, { windowsHide: true, shell: false, env: cliEnvironment() });
    } catch {
      return resolve(upstreamFailure('CLI_SPAWN_FAILED', context));
    }

    const chunks = [];
    let bytes = 0;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      resolve(result);
    };
    const stop = (code) => {
      try { child.kill(); } catch { /* Already closed. */ }
      finish(upstreamFailure(code, context));
    };
    const cancel = () => stop('REQUEST_CANCELLED');
    const timer = setTimeout(() => stop('TIMEOUT'), timeoutMs);
    signal?.addEventListener('abort', cancel, { once: true });

    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_STDOUT_BYTES) {
        stop('OUTPUT_TOO_LARGE');
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.resume();
    child.on('error', () => finish(upstreamFailure('CLI_SPAWN_FAILED', context)));
    child.on('close', (exitCode) => finish(interpretCliResult(
      exitCode, Buffer.concat(chunks).toString('utf8'), '', capability,
    )));
    if (signal?.aborted) cancel();
  });
}

export function interpretCliResult(exitCode, stdout, _stderr = '', capability) {
  let body;
  try { body = JSON.parse(stdout); } catch { /* Handle non-JSON with the exit code. */ }
  const context = { transport: 'cli', capability };
  return classifyZhihuFailure({ ...context, body, exitCode })
    ?? (body ? { ok: true, data: body, transport: 'cli' } : upstreamFailure('BAD_RESPONSE', context));
}

export async function probe() {
  if (!CLI_PATH) return {
    cliFound: false, cliVersion: null, authConfigured: false, credentialSource: 'none',
    error: upstreamFailure('CLI_NOT_FOUND', { transport: 'cli' }),
  };
  const auth = await runCli(['auth', 'status'], { timeoutMs: 10_000 });
  const authConfigured = Boolean(auth.ok && auth.data?.ok);
  const credentialSource = !useCredentialStore() && process.env.ZHIHU_ACCESS_SECRET
    ? 'environment'
    : (authConfigured ? 'credential_store' : 'none');
  return {
    cliFound: true, cliVersion: null, authConfigured, credentialSource,
    ...(!authConfigured && {
      error: auth.ok ? upstreamFailure('AUTH_REQUIRED', { transport: 'cli' }) : auth,
    }),
  };
}

export async function searchZhihu(query, count = 6, { signal } = {}) {
  const n = Math.max(1, Math.min(10, count));
  const result = await runCli(['search', 'zhihu', '--query', String(query), '--count', String(n)], {
    timeoutMs: 45_000, signal, capability: 'zhihuSearch',
  });
  if (!result.ok) return result;
  const items = result.data?.Data?.Items;
  return { ok: true, items: Array.isArray(items) ? items : [] };
}

const enqueueZhida = createZhidaQueue('cli');

export function askZhida(prompt, { model = 'zhida-fast-1p5', timeoutMs = 120_000, signal } = {}) {
  return enqueueZhida(async () => {
    const result = zhidaCompletion(await runCli(
      ['answer', '--query', String(prompt), '--model', model, '--output', 'json'],
      { timeoutMs, signal, capability: 'zhida' },
    ));
    return result.ok ? { ...result, model: result.model ?? model } : result;
  }, signal);
}
