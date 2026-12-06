/**
 * 前端服务接入层
 * ------------------------------------------------------------------
 * 界面只依赖这里的函数签名。外部服务全部在服务端调用，
 * 前端不持有任何凭据，也不直接访问知乎接口。
 */
import type {
  InspectResult, StrategyResult, ReadingResult, RevisionResult,
  RunMode, FamiliarityId, SceneId, StrategyKey, PublisherId, FactItem, AdjustableItem,
  PipelineError,
} from '@/types';
// 演示模式与服务端共用同一份实现（shared/），静态托管无后端时也能完整运行
import { demoInspect, demoStrategies, demoReading, demoRevision } from '@shared/demo-pipeline.mjs';
import { FAMILIARITY, SCENE, fixtureList, primaryFixtureList, legacyFixtureList } from '@shared/fixtures.mjs';

/** Briefly remember a 404 so multiple components don't repeat a static hosting probe. */
let staticUntil = 0;
let healthPending: Promise<HealthInfo> | undefined;

export function isBackendKnownUnavailable(): boolean {
  return (typeof window !== 'undefined' && window.location.protocol === 'file:') || Date.now() < staticUntil;
}

const MAX_SOURCE_CHARS = 600;
const MAX_MAIN_CHARS = 280;

export interface PipelinePayload {
  mode: RunMode;
  sourceText: string;
  background: string;
  familiarity: FamiliarityId;
  scene: SceneId;
  /** V3：发布身份 */
  publisher: PublisherId;
  /** V3：读者侧实际可见的发布者描述 */
  publisherLabel: string | null;
  showPublisherToReader: boolean;
  /** V3：面向谁的简短补充说明 */
  audienceNote: string;
  /** V3：必须保留的信息 */
  facts: FactItem[];
  /** V3：允许调整的部分 */
  adjustable: AdjustableItem[];
  /** V3：已有英文初稿（选填） */
  draftEnglish: string | null;
  /** V3：上一次试读中未传达好的项，只用于生成修订建议 */
  readingIssues: { intentId: string; status: string; note: string }[];
  intentList: { id: string; label: string }[];
  acceptedSources: { no: number; title: string; snippet: string; url: string }[];
  strategyKey: StrategyKey | null;
  finalEnglish: string | null;
  visibleGloss: string | null;
  includeGlossForReader: boolean;
}

export interface ApiFailure extends Error {
  code?: string;
  action?: string;
  capability?: PipelineError['capability'];
  transport?: PipelineError['transport'];
  upstreamStatus?: number;
  upstreamCode?: number | string;
  retryAt?: string;
}

export interface HealthInfo {
  ok: boolean;
  livePipeline: boolean;
  /** true 表示当前是纯静态部署，没有后端 */
  staticOnly?: boolean;
  state?: 'ready' | 'static' | 'offline';
  /** 服务端实际使用的知乎能力通道：cli（本地可执行文件）| http（容器直连） */
  transport?: 'cli' | 'http';
  credentialSource?: 'environment' | 'credential_store' | 'none';
  diagnostic?: PipelineError;
  availability?: Partial<Record<'zhihuSearch' | 'zhida', PipelineError>>;
  release?: string;
  cli: { found: boolean; version: string | null; authConfigured: boolean; path: string | null };
  capabilities: Record<string, string>;
  maxMainChars: number;
}

export interface FixtureBundle {
  fixtures: import('@/types').FixtureSummary[];
  /** V3：三个大湾区品牌场景（主关卡） */
  primaryFixtures: import('@/types').FixtureSummary[];
  /** V3：旧关卡，作为附加案例 */
  legacyFixtures: import('@/types').FixtureSummary[];
  familiarity: import('@/types').Option[];
  scenes: import('@/types').Option[];
  publishers: import('@/types').Option[];
  maxSourceChars: number;
  maxMainChars: number;
}

/** V3：发布身份选项，静态模式下的本地同源数据 */
const PUBLISHER_OPTIONS: import('@/types').Option[] = [
  { id: 'brand', label: '品牌官方', short: '品牌' },
  { id: 'creator', label: '创作者个人', short: '创作者' },
  { id: 'consumer', label: '消费者分享', short: '消费者' },
];

function fail(message: string, code?: string, action?: string): ApiFailure {
  const e = new Error(message) as ApiFailure;
  e.code = code;
  e.action = action;
  return e;
}

export async function postPipeline<T>(path: string, payload: PipelinePayload, requestId: number, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestId }),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw fail('无法连接查验服务，请确认服务已启动后重试。', 'NETWORK_UNREACHABLE', '检查服务是否运行，然后重试。');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const error = fail(
      json?.error?.message ?? `查验服务返回异常（${res.status}）。`,
      json?.error?.code,
      json?.error?.action ?? '可以点击重试。',
    );
    const diagnostic = json?.error;
    error.capability = diagnostic?.capability;
    error.transport = diagnostic?.transport;
    error.upstreamStatus = diagnostic?.upstreamStatus;
    error.upstreamCode = diagnostic?.upstreamCode;
    error.retryAt = diagnostic?.retryAt;
    throw error;
  }
  return json.result as T;
}

/** 纯静态部署下的能力描述：演示关卡可用，实时处理不可用。 */
function serviceUnavailable(state: 'static' | 'offline'): HealthInfo {
  return {
    ok: state === 'static',
    livePipeline: false,
    staticOnly: state === 'static',
    state,
    cli: { found: false, version: null, authConfigured: false, path: null },
    capabilities: {
      zhihuSearch: 'unavailable',
      rewrite: 'unavailable',
      readerSimulation: 'unavailable',
      demoFixtures: 'available',
    },
    maxMainChars: MAX_MAIN_CHARS,
  };
}

export function fetchHealth({ refresh = false } = {}): Promise<HealthInfo> {
  if (window.location.protocol === 'file:') return Promise.resolve(serviceUnavailable('static'));
  if (healthPending) return healthPending;
  if (!refresh && isBackendKnownUnavailable()) return Promise.resolve(serviceUnavailable('static'));
  healthPending = (async () => {
    try {
      const res = await fetch(refresh ? '/api/health?refresh=1' : '/api/health', { cache: 'no-store', signal:AbortSignal.timeout(12000) });
      if (res.status === 404) {
        staticUntil = Date.now() + 10_000;
        return serviceUnavailable('static');
      }
      if (!res.ok) return serviceUnavailable('offline');
      const json = await res.json();
      if (json?.ok !== true || typeof json.livePipeline !== 'boolean' || !json.cli) {
        return serviceUnavailable('offline');
      }
      staticUntil = 0;
      return { ...json, staticOnly: false, state: 'ready' };
    } catch {
      return serviceUnavailable('offline');
    }
  })().finally(() => { healthPending = undefined; });
  return healthPending;
}

/** 本地兜底的样例清单：数据来自 shared/，与服务端同源。 */
export function localFixtureBundle(): FixtureBundle {
  return {
    fixtures: fixtureList as FixtureBundle['fixtures'],
    primaryFixtures: primaryFixtureList as FixtureBundle['primaryFixtures'],
    legacyFixtures: legacyFixtureList as FixtureBundle['legacyFixtures'],
    familiarity: Object.values(FAMILIARITY) as FixtureBundle['familiarity'],
    scenes: Object.values(SCENE) as FixtureBundle['scenes'],
    publishers: PUBLISHER_OPTIONS,
    maxSourceChars: MAX_SOURCE_CHARS,
    maxMainChars: MAX_MAIN_CHARS,
  };
}

export async function fetchFixtures(): Promise<FixtureBundle> {
  if (isBackendKnownUnavailable()) return localFixtureBundle();
  try {
    const res = await fetch('/api/fixtures');
    if (!res.ok) return localFixtureBundle();
    const json = await res.json();
    if (!Array.isArray(json?.fixtures)) return localFixtureBundle();
    return {
      fixtures: json.fixtures,
      primaryFixtures: json.primaryFixtures ?? json.fixtures,
      legacyFixtures: json.legacyFixtures ?? [],
      familiarity: json.familiarity,
      scenes: json.scenes,
      publishers: json.publishers ?? PUBLISHER_OPTIONS,
      maxSourceChars: json.maxSourceChars, maxMainChars: json.maxMainChars,
    };
  } catch {
    // 无后端时使用本地同源数据，保证关卡可用
    return localFixtureBundle();
  }
}

/** 实时模式在无后端环境下的统一失败结果（不伪装成功）。 */
function demoOutOfScope(stage: string) {
  return {
    status: 'failed' as const, stage,
    error: { code: 'DEMO_OUT_OF_SCOPE', message: '当前内容超出了预设演示。', action: '差异已保留，语义复查需使用实时处理。' },
  };
}

function liveUnavailable(stage: string) {
  return {
    status: 'failed' as const,
    stage,
    error: {
      code: 'BACKEND_UNAVAILABLE',
      message: '当前为静态部署，实时处理（真实检索与模型）不可用。',
      action: '三个内置演示关卡可以完整体验；需要实时处理请改用云托管部署。',
    },
  };
}

/**
 * 演示模式一律在本地执行：不依赖后端，静态托管下同样可用。
 * 实时模式走服务端；若已探明无后端，直接返回明确的不可用结果。
 */
export async function inspectContext(p: PipelinePayload, id: number, s?: AbortSignal): Promise<InspectResult> {
  if (p.mode === 'demo') {
    const demo = demoInspect(p);
    return (demo ?? demoOutOfScope('understand')) as InspectResult;
  }
  if (isBackendKnownUnavailable()) return liveUnavailable('understand') as InspectResult;
  return postPipeline<InspectResult>('/api/inspect', p, id, s);
}

export async function fetchStrategies(p: PipelinePayload, id: number, s?: AbortSignal): Promise<StrategyResult> {
  if (p.mode === 'demo') {
    const demo = demoStrategies(p);
    return (demo ?? demoOutOfScope('strategies')) as StrategyResult;
  }
  if (isBackendKnownUnavailable()) return liveUnavailable('strategies') as StrategyResult;
  return postPipeline<StrategyResult>('/api/strategies', p, id, s);
}

export async function simulateReading(p: PipelinePayload, id: number, s?: AbortSignal): Promise<ReadingResult> {
  if (p.mode === 'demo') {
    const demo = demoReading(p);
    return (demo ?? demoOutOfScope('reading')) as ReadingResult;
  }
  if (isBackendKnownUnavailable()) return liveUnavailable('reading') as ReadingResult;
  return postPipeline<ReadingResult>('/api/reading', p, id, s);
}

/** V3 · E：请求针对当前文本的修订建议。失败不影响已有试读结果。 */
export async function fetchRevision(p: PipelinePayload, id: number, s?: AbortSignal): Promise<RevisionResult> {
  if (p.mode === 'demo') {
    const demo = demoRevision(p);
    return (demo ?? demoOutOfScope('revision')) as RevisionResult;
  }
  if (isBackendKnownUnavailable()) return liveUnavailable('revision') as RevisionResult;
  return postPipeline<RevisionResult>('/api/revision', p, id, s);
}
