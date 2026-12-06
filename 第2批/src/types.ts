/** 梗海关 — 共享类型定义 */

export type FamiliarityId = 'none' | 'some' | 'high';
export type SceneId = 'social' | 'friends' | 'brand';
export type StrategyKey = 'context' | 'scenario' | 'keep-term';
export type StageId = 'declare' | 'inspect' | 'strategy' | 'reading';
export type Provider = 'live' | 'demo';
export type RunMode = 'live' | 'demo';

/** V3：发布身份。影响语气判断，不影响事实。 */
export type PublisherId = 'brand' | 'creator' | 'consumer';

/** 第五步的四种对照状态 */
export type CheckStatus = 'reflected' | 'not_reflected' | 'shifted' | 'uncertain';

export interface Option { id: string; label: string; short?: string }

export interface FixtureSummary {
  id: string; title: string; badge: string;
  sourceText: string; gapType: string; teaser: string; demoNotice: string;
  /** V3：演示场景的品牌与地域标注（均为原创虚构） */
  brand?: string;
  region?: string;
  originNotice?: string;
}

export interface IntentOption {
  id: string; label: string; editable: boolean; preset?: boolean;
}

/* ============================================================
 * V3 · B. 原意与事实分开确认
 * ============================================================ */

/** 用户要求必须保留的信息。由用户输入，不由模型生成。 */
export interface FactItem {
  id: string;
  /** 用户原话 */
  text: string;
  /** 结构化线索：数字/单位可被结构化核对；对象与关系边界只能由模型辅助判断 */
  kind: 'number' | 'object' | 'relation' | 'other';
  /** 演示关卡中的预设事实需显式标注 */
  demoPreset?: boolean;
}

/** 事实核对方式：结构化 / 模型辅助 / 需用户确认 */
export type FactCheckMethod = 'structural' | 'model' | 'user';

export type FactCheckStatus =
  /** 在英文中出现且核对一致 */
  | 'present'
  /** 用户要求写入但英文中未出现 */
  | 'absent'
  /** 出现了，但指代关系/语义无法自动确认 */
  | 'needs_confirm'
  /** 与用户申报的内容发生了变化 */
  | 'changed';

export interface FactCheck {
  factId: string;
  text: string;
  status: FactCheckStatus;
  method: FactCheckMethod;
  /** 英文中对应的片段；没有就留空 */
  evidence: string;
  note: string;
}

/** 可以调整的部分：中文词本身、语序、字面形式 */
export interface AdjustableItem {
  id: string;
  label: string;
  /** 用户是否允许调整该项 */
  allowed: boolean;
}

/* ============================================================
 * 来源
 * ============================================================ */

/** 来源：字段全部来自接口实际返回，缺失则留空 */
export interface Source {
  no: number;
  title: string;
  author: string;
  url: string;
  snippet: string;
  contentType: string;
  voteUpCount: number | null;
  commentCount: number | null;
  publishedAt: string | null;
  query: string;
  fetchedAt: string;
  fromCache: boolean;
  isSnippet: boolean;
}

/**
 * V3 · C. 来源的实际作用
 * 说明某条来源涉及原文哪一处、支持什么判断、影响了哪项改写。
 * adopted=false 表示仅相关、未被采用为判断依据。
 */
export interface SourceUsage {
  no: number;
  /** 涉及原文的哪一处 */
  span: string;
  /** 支持了什么判断 */
  supports: string;
  /** 影响了哪项改写选择；为空表示未影响具体改写 */
  influenced: StrategyKey[];
  adopted: boolean;
  /** 未采用的原因（仅相关参考时填写） */
  notAdoptedReason: string;
}

/** 信息归属：区分作者提供、检索返回、AI 推测 */
export type BasisKind = 'author' | 'retrieved' | 'model';

export interface BasisItem {
  kind: BasisKind;
  text: string;
  /** 仅 retrieved 时有效 */
  refNo?: number;
}

export interface Finding {
  id: string;
  span: string;
  severity: 'high' | 'medium' | 'low' | 'confirm';
  kind: 'finding' | 'question';
  readings: string[];
  missing: string;
  suggestion: string;
  question?: string;
  modelBasis: string[];
  refs: number[];
  /** V3：按来源分类的依据 */
  basis?: BasisItem[];
}

export interface Glossary { term: string; pinyin: string; gloss: string }

export interface Strategy {
  id: 'A' | 'B' | 'C';
  key: StrategyKey;
  name: string;
  english: string;
  backTranslation: string;
  kept: string[];
  tradeoff: string[];
  note: string;
  refs: number[];
  overLimit: boolean;
  glossary?: Glossary;
  flavorLoss?: boolean;
  /** V3：本版本对用户申报事实的核对结果 */
  factChecks?: FactCheck[];
  /** V3：保留要求与长度要求冲突时的说明 */
  lengthConflict?: string | null;
}

export interface Reading {
  understood: string;
  tone: string;
  questions: string[];
}

export interface ReadingCheck {
  intentId: string;
  label: string;
  status: CheckStatus;
  evidence: string;
  note: string;
}

export interface Suggestion { action: string; reason: string }

export interface ReaderInputTrace {
  englishText: string;
  visibleGloss: string | null;
  /** 发布者身份：只有实际会展示给读者时才送出 */
  visiblePublisher: string | null;
  familiarity: FamiliarityId;
  scene: SceneId;
  isolated: boolean;
  excluded: string[];
}

export interface PipelineError {
  code: string;
  message: string;
  action: string;
  reason?: string;
  capability?: 'zhihuSearch' | 'zhida' | 'quota';
  transport?: 'cli' | 'http';
  upstreamStatus?: number;
  upstreamCode?: number | string;
  retryAt?: string;
}

export type FindingField = 'sourceText' | 'background' | 'english';
export type RecheckResult = StageFailed | {
  status: 'ok';
  provider: Provider;
  verdict: 'clearer' | 'still_unclear' | 'unchanged' | 'uncertain';
  note: string;
  understood?: string;
};

/* ============================================================
 * V3 · E. 修改前后试读对比
 * ============================================================ */

/**
 * 试读快照：生成后不可变。
 * 后续对原文、身份、事实、意图、英文或读者设置的修改都不得回写这里。
 */
export interface ReadingSnapshot {
  id: string;
  /** 版本标识，如 v1 / v2 */
  versionLabel: string;
  generatedAt: string;
  /** 读者实际看到的英文 */
  englishText: string;
  /** 读者实际看到的随文解释 */
  visibleGloss: string | null;
  /** 读者实际看到的发布者身份 */
  visiblePublisher: string | null;
  /** 读者条件 */
  familiarity: FamiliarityId;
  scene: SceneId;
  /** 读者复述 */
  reading: Reading;
  /** 与作者确认内容的逐项对照 */
  checks: ReadingCheck[];
  /** 当时的作者确认内容（意图快照） */
  intentsAtTime: { id: string; label: string }[];
  /** 当时的事实核对结果 */
  factChecksAtTime: FactCheck[];
  /** 本次试读实际送出的输入 */
  readerInput: ReaderInputTrace | null;
  provider: Provider;
  providerLabel: string;
  simulationLabel: string;
  /** 该快照由哪次修订产生；v1 为 null */
  fromRevisionId: string | null;
}

/** 一条针对当前文本的修订建议 */
export interface RevisionProposal {
  id: string;
  /** 拟改位置：当前英文中的片段 */
  targetSpan: string;
  /** 该位置拟替换成的文本 */
  replacement: string;
  /** 应用后的完整英文 */
  proposedEnglish: string;
  /** 针对哪一项未体现/偏移/不确定 */
  addressesIntentId: string | null;
  addressesLabel: string;
  /** 为什么这样改（仅展示给作者，不进入读者请求） */
  reason: string;
  /** 模型是否确实定位到了该片段 */
  spanFound: boolean;
}

export interface RevisionOk {
  status: 'ok';
  provider: Provider;
  providerLabel: string;
  proposals: RevisionProposal[];
  /** 没有可改之处时为 true：允许「本次无需修订」 */
  noChangeNeeded: boolean;
  note: string;
  generatedAt?: string;
  model?: string;
  inspectorLine: string;
}

export type RevisionResult = RevisionOk | StageFailed;

/** 两次试读的并排对照 */
export interface SnapshotComparison {
  base: ReadingSnapshot;
  revised: ReadingSnapshot;
  /** 读者条件是否相同；不同则不得标作同条件比较 */
  sameConditions: boolean;
  conditionDiff: string[];
  /** 逐项变化 */
  changes: {
    intentId: string;
    label: string;
    before: CheckStatus | null;
    after: CheckStatus | null;
    direction: 'improved' | 'worsened' | 'unchanged' | 'new' | 'dropped';
  }[];
  /** 新版本中新出现的疑问 */
  newQuestions: string[];
  /** 旧版本中已消失的疑问 */
  resolvedQuestions: string[];
}

/* ---------- 各阶段结果 ---------- */

export interface InspectOk {
  status: 'ok';
  provider: Provider;
  providerLabel: string;
  evidenceNotice: string;
  model?: string;
  understanding?: {
    summary: string; tone: string; hasFigurative: boolean;
    expressions: { span: string; literalMeaning: string; contextualMeaning: string; ambiguous: boolean }[];
    searchQueries: string[];
  };
  fixtureId?: string;
  fixtureTitle?: string;
  variantMatched?: boolean;
  literalPath?: boolean;
  literalPathNote?: string | null;
  intentOptions: IntentOption[];
  /** V3：可调整项候选 */
  adjustableOptions?: AdjustableItem[];
  findings: Finding[];
  sources: Source[];
  /** V3：来源的实际作用 */
  sourceUsage?: SourceUsage[];
  sourceNotice: string | null;
  searchErrors?: (PipelineError & { query: string })[];
  anyCacheHit?: boolean;
  queriesUsed?: string[];
  generatedAt?: string;
  inspectorLine: string;
}

export interface StrategyOk {
  status: 'ok';
  provider: Provider;
  providerLabel: string;
  evidenceNotice: string;
  model?: string;
  fixtureId?: string;
  strategies: Strategy[];
  usedSourceNos?: number[];
  /** V3：本轮改写实际受哪些来源影响 */
  sourceUsage?: SourceUsage[];
  optionalError?: PipelineError | null;
  generatedAt?: string;
  inspectorLine: string;
}

export interface ReadingOk {
  status: 'ok';
  provider: Provider;
  providerLabel: string;
  simulationLabel: string;
  model?: string;
  fixtureId?: string;
  reading: Reading;
  checks: ReadingCheck[];
  suggestions: Suggestion[];
  /** V3：本次英文对事实申报的核对 */
  factChecks?: FactCheck[];
  compareError?: PipelineError | null;
  readerInput?: ReaderInputTrace;
  generatedAt?: string;
  inspectorLine: string;
}

export interface StageFailed {
  status: 'failed';
  stage: string;
  error: PipelineError;
}

export type InspectResult = InspectOk | StageFailed;
export type StrategyResult = StrategyOk | StageFailed;
export type ReadingResult = ReadingOk | StageFailed;

/** 异步资源状态：输入 / 处理 / 结果 / 失败可重试 */
export type AsyncState<T> =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'ready'; data: T }
  | { phase: 'failed'; error: PipelineError };

export interface StampRecord { id: string; label: string; detail: string }
