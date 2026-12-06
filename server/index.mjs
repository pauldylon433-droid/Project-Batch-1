/**
 * 梗海关 Context Customs — 服务端
 * 零运行时依赖；静态托管 + 查验 API。
 * 所有外部调用都在服务端，凭据保存在服务端环境变量或本机 CLI 凭据库，不出现在任何响应中。
 */
import http from 'node:http';
import { serveMedia } from './media.mjs';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, availability, TRANSPORT } from './zhihu-provider.mjs';
import { CLI_PATH } from './zhihu-cli.mjs';
import { runInquiryCoach } from './inquiry.mjs';
import { blindLetter } from './mail.mjs';
import { relayReceipt } from './receipt-relay.mjs';
import { runInspect, runStrategies, runReading, runRevision, runRecheck, MAX_MAIN_CHARS } from './pipeline.mjs';
import { fixtureList, primaryFixtureList, legacyFixtureList, FAMILIARITY, SCENE } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 5178);
// 默认只监听回环地址；容器或云主机部署时显式设为 0.0.0.0
const HOST = process.env.HOST || '127.0.0.1';
const MAX_SOURCE_CHARS = 600;
/** V3：合法的发布身份与事实类别，非法值一律降级为默认，不信任前端 */
const PUBLISHERS = new Set(['brand', 'creator', 'consumer']);
const FACT_KINDS = new Set(['number', 'object', 'relation', 'other']);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limitBytes) { reject(new Error('PAYLOAD_TOO_LARGE')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('INVALID_JSON')); }
    });
    req.on('error', reject);
  });
}

/** 校验并规范化输入：用户文本只作为数据字段，不参与任何命令拼接。 */
function validateInput(body) {
  const sourceText = String(body?.sourceText ?? '').trim();
  if (!sourceText) return { error: { code: 'EMPTY_SOURCE', message: '请先填写要申报的原文。' } };
  if ([...sourceText].length > MAX_SOURCE_CHARS) {
    return { error: { code: 'SOURCE_TOO_LONG', message: `原文最多 ${MAX_SOURCE_CHARS} 个字，请精简后重试。` } };
  }

  const intentList = Array.isArray(body?.intentList)
    ? body.intentList
      .filter((i) => i && typeof i.id === 'string' && typeof i.label === 'string')
      .slice(0, 2)
      .map((i) => ({ id: i.id.slice(0, 40), label: i.label.trim().slice(0, 60) }))
      .filter((i) => i.label)
    : [];

  // 只接受用户确认采用的来源；服务端重新裁剪字段，不信任前端结构
  const acceptedSources = Array.isArray(body?.acceptedSources)
    ? body.acceptedSources
      .filter((s) => s && Number.isInteger(s.no))
      .slice(0, 8)
      .map((s) => ({
        no: s.no,
        title: String(s.title ?? '').slice(0, 200),
        snippet: String(s.snippet ?? '').slice(0, 600),
        url: String(s.url ?? '').slice(0, 500),
      }))
    : [];

  // V3：用户申报的必须保留的信息。只接受用户自己写的内容，服务端重新裁剪。
  const facts = Array.isArray(body?.facts)
    ? body.facts
      .filter((f) => f && typeof f.text === 'string' && f.text.trim())
      .slice(0, 6)
      .map((f, i) => ({
        id: typeof f.id === 'string' && f.id ? f.id.slice(0, 40) : `fact-${i}`,
        text: f.text.trim().slice(0, 200),
        kind: FACT_KINDS.has(f.kind) ? f.kind : 'other',
        demoPreset: Boolean(f.demoPreset),
      }))
    : [];

  // V3：允许调整的部分
  const adjustable = Array.isArray(body?.adjustable)
    ? body.adjustable
      .filter((a) => a && typeof a.label === 'string' && a.label.trim())
      .slice(0, 8)
      .map((a, i) => ({
        id: typeof a.id === 'string' && a.id ? a.id.slice(0, 40) : `adj-${i}`,
        label: a.label.trim().slice(0, 120),
        allowed: a.allowed !== false,
      }))
    : [];

  // V3：上一次试读中未传达好的项，仅用于生成修订建议，不进入读者请求
  const readingIssues = Array.isArray(body?.readingIssues)
    ? body.readingIssues
      .filter((i) => i && typeof i.intentId === 'string')
      .slice(0, 4)
      .map((i) => ({
        intentId: i.intentId.slice(0, 40),
        status: String(i.status ?? '').slice(0, 20),
        note: String(i.note ?? '').slice(0, 200),
      }))
    : [];

  return {
    input: {
      mode: body?.mode === 'demo' ? 'demo' : 'live',
      sourceText,
      background: String(body?.background ?? '').trim().slice(0, 600),
      familiarity: FAMILIARITY[body?.familiarity] ? body.familiarity : 'some',
      scene: SCENE[body?.scene] ? body.scene : 'social',
      // V3：发布身份，默认品牌官方
      publisher: PUBLISHERS.has(body?.publisher) ? body.publisher : 'brand',
      publisherLabel: typeof body?.publisherLabel === 'string' ? body.publisherLabel.slice(0, 80) : null,
      showPublisherToReader: Boolean(body?.showPublisherToReader),
      // V3：读者说明（补充的简短可编辑说明）
      audienceNote: String(body?.audienceNote ?? '').trim().slice(0, 300),
      // V3：必须保留的信息
      facts,
      // V3：允许调整的部分
      adjustable,
      // V3：已有英文初稿
      draftEnglish: typeof body?.draftEnglish === 'string' ? body.draftEnglish.slice(0, 1200) : null,
      // V3：上一次试读中未传达好的项，仅用于生成修订建议
      readingIssues,
      intents: intentList,
      intentList,
      acceptedSources,
      strategyKey: typeof body?.strategyKey === 'string' ? body.strategyKey.slice(0, 20) : null,
      finalEnglish: typeof body?.finalEnglish === 'string' ? body.finalEnglish.slice(0, 1200) : null,
      visibleGloss: typeof body?.visibleGloss === 'string' ? body.visibleGloss.slice(0, 400) : null,
      includeGlossForReader: Boolean(body?.includeGlossForReader),
      issue: body?.issue && ['sourceText', 'background', 'english'].includes(body.issue.field)
        ? {
          id: String(body.issue.id ?? '').slice(0, 40), field: body.issue.field,
          span: String(body.issue.span ?? '').slice(0, 160),
          question: String(body.issue.question ?? '').slice(0, 240),
          note: String(body.issue.note ?? '').slice(0, 400),
        } : null,
      originalSourceText: String(body?.originalSourceText ?? '').slice(0, 600),
      beforeText: String(body?.beforeText ?? '').slice(0, 1200),
    },
  };
}

function handler(fn) {
  return async (req, res) => {
    let body;
    try { body = await readBody(req); }
    catch (err) {
      sendJson(res, 400, { ok: false, error: { code: err.message, message: '请求格式有误。' } });
      return;
    }
    const { error, input } = validateInput(body);
    if (error) { sendJson(res, 400, { ok: false, requestId: body?.requestId ?? null, error }); return; }
    const controller = new AbortController();
    const cancel = () => { if (!res.writableEnded) controller.abort(); };
    res.once('close', cancel);
    try {
      const result = await fn({ ...input, signal: controller.signal });
      if (!controller.signal.aborted) sendJson(res, 200, { ok: true, requestId: body?.requestId ?? null, result });
    } catch {
      if (controller.signal.aborted) return;
      console.error('[pipeline] Request failed');
      sendJson(res, 500, {
        ok: false, requestId: body?.requestId ?? null,
        error: { code: 'PIPELINE_FAILED', message: '查验过程出错，可以重试。已生成的内容仍然保留。' },
      });
    } finally { res.off('close', cancel); }
  };
}

function relayHandler(action) {
  return async (req, res) => {
    try {
      const body = await readBody(req, 4096);
      const { status, ...response } = relayReceipt(action, body);
      sendJson(res, status, response);
    } catch { if (!res.destroyed) sendJson(res, 400, { ok: false }); }
  };
}

const routes = {
  'GET /api/health': async (req, res) => {
    const refresh = new URL(req.url || '/', 'http://localhost').searchParams.get('refresh') === '1';
    const p = await probe({ refresh });
    const live = p.cliFound && p.authConfigured;
    sendJson(res, 200, {
      ok: true,
      service: 'meng-hai-guan',
      release: '5.0',
      submission: 's3-final-1',
      // 真实接通状态由实际探测决定
      livePipeline: live,
      transport: TRANSPORT,
      credentialSource: p.credentialSource ?? 'none',
      diagnostic: p.error,
      availability: availability(),
      cli: {
        found: p.cliFound,
        version: p.cliVersion,
        authConfigured: p.authConfigured,
        path: TRANSPORT === 'cli' && CLI_PATH ? path.basename(CLI_PATH) : null,
      },
      capabilities: {
        zhihuSearch: live ? 'live' : 'unavailable',
        rewrite: live ? 'live' : 'unavailable',
        readerSimulation: live ? 'live' : 'unavailable',
        blindMail: live ? 'live' : 'unavailable',
        demoFixtures: 'available',
        inquiryRelay: 'temporary',
      },
      maxMainChars: MAX_MAIN_CHARS,
    });
  },

  'GET /api/fixtures': async (_req, res) => {
    sendJson(res, 200, {
      ok: true,
      fixtures: fixtureList,
      // V3：三个大湾区品牌场景为主关卡，旧关卡作为附加案例
      primaryFixtures: primaryFixtureList,
      legacyFixtures: legacyFixtureList,
      familiarity: Object.values(FAMILIARITY),
      scenes: Object.values(SCENE),
      publishers: [
        { id: 'brand', label: '品牌官方', short: '品牌' },
        { id: 'creator', label: '创作者个人', short: '创作者' },
        { id: 'consumer', label: '消费者分享', short: '消费者' },
      ],
      maxSourceChars: MAX_SOURCE_CHARS,
      maxMainChars: MAX_MAIN_CHARS,
    });
  },

  'POST /api/inspect': handler(runInspect),
  'POST /api/strategies': handler(runStrategies),
  'POST /api/reading': handler(runReading),
  'POST /api/revision': handler(runRevision),
  'POST /api/recheck': handler(runRecheck),
  'POST /api/inquiry-coach': handler(runInquiryCoach),
  'POST /api/mail-read': async (req, res) => {
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
      const body = await readBody(req, 12000);
      const result = await blindLetter(body?.post, controller.signal);
      if (!res.destroyed) sendJson(res, result.error?.code === 'INVALID_POST' ? 400 : 200, { ok: true, result });
    } catch {
      if (!res.destroyed) sendJson(res, 400, { ok: false, error: { message: '未能读取来稿，请重新试一次。' } });
    }
  },
  'POST /api/sample/drop': relayHandler('drop'),
  'POST /api/sample/collect': relayHandler('collect'),
};

async function serveStatic(req, res) {
  let urlPath;
  try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); }
  catch { res.writeHead(400).end(); return; }
  if (urlPath.includes('\0')) { res.writeHead(400).end(); return; }
  if (await serveMedia(req,res,DIST,urlPath)) return;
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  let filePath = path.join(DIST, rel);
  if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) filePath = path.join(filePath, 'index.html');
  } catch {
    filePath = path.join(DIST, 'index.html');
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': path.extname(filePath) === '.html' ? 'no-store' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch {
    // 常见情形：解压源码包后直接启动，还没执行 npm run build。
    // 给出可直接照做的指引，而不是一句无从下手的「未找到页面」。
    const hint = [
      '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">',
      '<title>梗海关 · 还需构建前端</title>',
      '<style>',
      'body{background:#F5EEDC;color:#173D3A;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;',
      'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}',
      '.card{max-width:560px;background:#fff;border:1px solid #DDD0B4;border-radius:10px;padding:28px 32px}',
      'h1{font-size:19px;margin:0 0 6px}.sub{color:#6B8582;font-size:13px;margin:0 0 18px}',
      'pre{background:#173D3A;color:#F5EEDC;padding:14px 16px;border-radius:6px;font-size:13.5px;overflow-x:auto}',
      'p{font-size:14px;line-height:1.7}code{background:#F0E8D4;padding:1px 5px;border-radius:3px;font-size:13px}',
      '.note{color:#6B8582;font-size:12.5px;border-top:1px solid #DDD0B4;margin-top:18px;padding-top:14px}',
      '</style></head><body><div class="card">',
      '<h1>前端还没有构建</h1>',
      '<p class="sub">服务已正常启动，但 dist/ 目录不存在，所以没有页面可以显示。</p>',
      '<p>在项目根目录依次执行：</p>',
      '<pre>npm ci\nnpm run build</pre>',
      '<p>完成后重启服务，再刷新本页即可。</p>',
      '<p class="note">源码部署包按云托管要求不含构建产物，首次本地运行需要自行构建。',
      '接口无需构建即可使用，可访问 <code>/api/health</code> 确认服务状态。</p>',
      '</div></body></html>',
    ].join('');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(hint);
  }
}

const server = http.createServer(async (req, res) => {
  const key = `${req.method} ${(req.url || '').split('?')[0]}`;
  const route = routes[key];
  if (route) { await route(req, res); return; }
  if ((req.url || '').startsWith('/api/')) {
    sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '接口不存在。' } });
    return;
  }
  await serveStatic(req, res);
});

server.listen(PORT, HOST, async () => {
  const p = await probe();
  const live = p.cliFound && p.authConfigured;

  // 本地访问地址：0.0.0.0 对使用者不可点击，统一换成 127.0.0.1
  const displayHost = (HOST === '0.0.0.0' || HOST === '::') ? '127.0.0.1' : HOST;
  const url = `http://${displayHost}:${PORT}`;

  // 前端产物是否已生成。缺失时不能只打印地址，否则用户点进去只有 404。
  const built = existsSync(path.join(DIST, 'index.html'));

  console.log('');
  console.log('  梗海关 Context Customs');
  console.log('  ─────────────────────────────────────────────');
  if (built) {
    console.log(`  本地访问地址   ${url}`);
    console.log(`  健康检查       ${url}/api/health`);
  } else {
    console.log('  页面尚不可访问   前端产物 dist/ 不存在');
    console.log('');
    console.log('  请先构建，然后重启本服务：');
    console.log('      npm ci');
    console.log('      npm run build');
    console.log('');
    console.log(`  构建完成后访问   ${url}`);
    console.log(`  （接口已可用     ${url}/api/health）`);
  }
  console.log(`  监听           ${HOST}:${PORT}`);
  console.log(`  知乎通道       ${TRANSPORT === 'http' ? 'HTTP 直连开放平台' : `zhihu-cli${p.cliVersion ? ` v${p.cliVersion}` : ''}`}`);
  console.log(`  服务端凭据     ${p.authConfigured ? '已配置' : '未配置'}`);
  console.log(`  真实处理       ${live ? '已接通（知乎搜索 + 知乎直答）' : '不可用，仅演示场景可体验'}`);
  if (!live) {
    console.log('                 需设置 ZHIHU_ACCESS_SECRET 与 ZHIHU_TRANSPORT=http');
  }
  console.log('  ─────────────────────────────────────────────');
  console.log('');
});

// 端口被占用是本地最常见的启动失败原因，给出可操作提示而不是抛栈
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('');
    console.error(`  启动失败：端口 ${PORT} 已被占用。`);
    console.error('');
    console.error('  可选处理：');
    console.error(`    1) 换一个端口：PORT=5179 node server/index.mjs`);
    console.error(`    2) 或先结束占用该端口的进程`);
    console.error(`       Windows: netstat -ano | findstr :${PORT}  然后 taskkill /PID <pid> /F`);
    console.error(`       macOS/Linux: lsof -ti:${PORT} | xargs kill`);
    console.error('');
    process.exit(1);
  }
  if (err.code === 'EACCES') {
    console.error('');
    console.error(`  启动失败：没有权限绑定端口 ${PORT}。`);
    console.error('  1024 以下的端口通常需要管理员权限，建议改用 PORT=5178。');
    console.error('');
    process.exit(1);
  }
  console.error(`  启动失败：${err.message}`);
  process.exit(1);
});
