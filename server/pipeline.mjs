/**
 * 查验管线：真实处理链
 * ------------------------------------------------------------------
 * 第一步 理解原文    -> askZhida + validateUnderstanding
 * 第二步 检索依据    -> gatherSources（最多 2 个查询，去重筛选）
 * 第三步 三个英文版本 -> askZhida + validateStrategies（引用编号由服务端校验）
 * 第四步 独立模拟试读 -> askZhida（隔离请求，仅英文+解释+读者设置）
 * 第五步 对照并建议  -> askZhida + validateComparison
 *
 * 演示模式（fixtures）仍保留为可选入口，并明确标注 provider='demo'。
 */
import { askZhida } from './zhihu-provider.mjs';
import { gatherSources } from './sources.mjs';
import { demoInspect, demoStrategies, demoReading, demoRevision, matchFixture as sharedMatchFixture } from '../shared/demo-pipeline.mjs';
import { runLocalFactChecks, mergeFactChecks } from '../shared/fact-check.mjs';
import { demoRecheck } from '../shared/recheck.mjs';
import * as P from './prompts.mjs';
import * as V from './validate.mjs';

export const MAX_MAIN_CHARS = 280;

/** 模型不可用时的统一失败载荷：已生成内容由调用方保留，不清空。 */
function publicError(r) {
  const { code, message, action, capability, transport, upstreamStatus, upstreamCode, retryAt } = r ?? {};
  return {
    code: code ?? 'UNKNOWN',
    message: message ?? '处理失败。',
    action: action ?? '可以点击重试。',
    capability, transport, upstreamStatus, upstreamCode, retryAt,
  };
}

function failure(stage, r, extra = {}) {
  return {
    status: 'failed',
    stage,
    error: publicError(r),
    ...extra,
  };
}

function invalidOutput(stage, reason, extra = {}) {
  return {
    status: 'failed',
    stage,
    error: {
      code: 'INVALID_MODEL_OUTPUT',
      message: '模型返回的结果不符合预期格式，已拦截，未作为结果显示。',
      action: '可以点击重试；多次失败可改用演示关卡。',
      reason,
    },
    ...extra,
  };
}

/** 调用模型并校验结构；格式不符时自动重试一次（附加更强的格式约束）。 */
async function askValidated(prompt, validator, { timeoutMs = 120_000, signal } = {}) {
  let last = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    signal?.throwIfAborted();
    const p = attempt === 0
      ? prompt
      : `${prompt}\n\n重要：上一次的回答不是合法 JSON。这一次只输出一个 JSON 对象，第一个字符必须是 {，最后一个字符必须是 }，不要任何前言、解释或代码块标记。`;
    const raw = await askZhida(p, { timeoutMs, signal });
    if (!raw.ok) return { kind: 'call_failed', raw };
    const v = validator(raw.content);
    if (v.ok) return { kind: 'ok', value: v.value, model: raw.model };
    last = v;
  }
  return { kind: 'invalid', reason: last?.reason ?? 'UNKNOWN' };
}

/* ============================================================
 * 演示模式（原创演示样例）
 * 实现位于 shared/demo-pipeline.mjs，与前端共用同一份，避免行为漂移。
 * ============================================================ */
export const matchFixture = sharedMatchFixture;

const demoOutOfScope = (stage) => failure(stage, {
  code: 'DEMO_OUT_OF_SCOPE', message: '当前内容超出了预设演示。',
  action: '可以保留改动，或切换到实时处理。',
});

/* ============================================================
 * 第一步 + 第二步：理解原文并检索依据
 * ============================================================ */
export async function runInspect(input) {
  // 演示模式：显式请求时才走，默认走真实链路
  if (input.mode === 'demo') {
    const demo = demoInspect(input);
    return demo ?? demoOutOfScope('understand');
  }

  // ---- 第一步：理解原文 ----
  const ur = await askValidated(P.buildUnderstandPrompt(input), V.validateUnderstanding, { signal: input.signal });
  if (ur.kind === 'call_failed') return failure('understand', ur.raw);
  if (ur.kind === 'invalid') return invalidOutput('understand', ur.reason);
  const understanding = ur.value;

  // ---- 第二步：检索依据（仅在模型认为需要外部佐证时）----
  let sources = [];
  let searchErrors = [];
  let anyCacheHit = false;
  let queriesUsed = [];
  if (understanding.searchQueries.length > 0) {
    const g = await gatherSources(understanding.searchQueries, { signal: input.signal });
    sources = g.sources;
    searchErrors = g.errors;
    anyCacheHit = g.anyCacheHit;
    queriesUsed = g.queriesUsed;
  }

  const allowed = new Set(sources.map((s) => s.no));

  // ---- 语境缺口（结合来源）----
  const fr = await askValidated(
    P.buildFindingsPrompt({ ...input, understanding, sources }),
    (c) => V.validateFindings(c, allowed),
    { signal: input.signal },
  );
  if (fr.kind === 'call_failed') return failure('findings', fr.raw, { understanding, sources });
  if (fr.kind === 'invalid') return invalidOutput('findings', fr.reason, { understanding, sources });

  // 含义不确定的表达，补一条澄清提问（不强行认定是梗）
  const extraQuestions = understanding.expressions
    .filter((e) => e.ambiguous && e.clarifyQuestion)
    .slice(0, 2)
    .map((e, i) => ({
      id: `q${i}`,
      span: e.span,
      severity: 'confirm',
      kind: 'question',
      readings: [e.literalMeaning, e.contextualMeaning].filter(Boolean),
      missing: '这个表达有多种可能的含义，需要你确认。',
      suggestion: '确认后再决定是否按引申义处理。',
      question: e.clarifyQuestion,
      modelBasis: ['该表达存在多种常见含义，当前上下文不足以唯一确定。'],
      refs: [],
    }));

  const findings = [...extraQuestions, ...fr.value].slice(0, 4);

  const sourceNotice = sources.length === 0
    ? (searchErrors.length > 0
      ? '检索未成功，本次结论未获得社区依据'
      : (understanding.searchQueries.length === 0
        ? '本段内容无需外部资料佐证，未发起检索'
        : '暂未找到相关资料'))
    : null;

  return {
    status: 'ok',
    provider: 'live',
    providerLabel: '知乎直答实时生成',
    evidenceNotice: sources.length ? '依据知乎社区检索结果' : '未获得社区依据',
    model: ur.model,
    understanding,
    intentOptions: understanding.candidateIntents,
    // V3：允许本地化处理的部分，由用户确认
    adjustableOptions: [
      { id: 'adj-word', label: '中文词本身可以换成英文表达', allowed: true },
      { id: 'adj-order', label: '表达顺序可以调整', allowed: true },
      { id: 'adj-literal', label: '字面形式可以改写', allowed: true },
    ],
    findings: findings.map((f) => ({
      ...f,
      // V3：区分作者提供的背景、检索返回的资料、AI 对本句的推测
      basis: [
        ...(input.background ? [{ kind: 'author', text: `作者提供的背景：${String(input.background).slice(0, 200)}` }] : []),
        ...f.refs.map((n) => {
          const s = sources.find((x) => x.no === n);
          return { kind: 'retrieved', refNo: n, text: s ? `检索返回 [${n}]：${s.title}` : `检索返回 [${n}]` };
        }),
        ...f.modelBasis.map((t) => ({ kind: 'model', text: t })),
      ],
    })),
    sources,
    sourceNotice,
    searchErrors,
    anyCacheHit,
    queriesUsed,
    generatedAt: new Date().toISOString(),
    inspectorLine: understanding.hasFigurative
      ? '这段里有几个词不能照字面搬，我把容易掉的地方圈出来了。'
      : '这段话不绕弯子，我按普通表达处理，只挑真正会卡住读者的地方。',
  };
}

/* ============================================================
 * 第三步：生成三个英文版本
 * ============================================================ */
export async function runStrategies(input) {
  if (input.mode === 'demo') {
    const demo = demoStrategies(input);
    return demo ?? demoOutOfScope('strategies');
  }

  // 只采用用户未取消的来源：未采用的来源不得作为新结果的依据
  const sources = Array.isArray(input.acceptedSources) ? input.acceptedSources : [];
  const allowed = new Set(sources.map((s) => s.no));

  const sr = await askValidated(
    P.buildStrategiesPrompt({
      ...input, sources, maxChars: MAX_MAIN_CHARS,
      publisher: input.publisher,
      facts: Array.isArray(input.facts) ? input.facts : [],
      adjustable: Array.isArray(input.adjustable) ? input.adjustable : [],
    }),
    (c) => V.validateStrategies(c, allowed, MAX_MAIN_CHARS),
    { timeoutMs: 150_000, signal: input.signal },
  );
  if (sr.kind === 'call_failed') return failure('strategies', sr.raw);
  if (sr.kind === 'invalid') return invalidOutput('strategies', sr.reason);

  const strategies = sr.value;
  const facts = Array.isArray(input.facts) ? input.facts : [];

  // ---- V3 · B：对每一版英文核对用户申报的信息 ----
  // 结构化部分（数字/单位）在本地完成；语义部分交模型辅助，证据不足标「需确认」。
  let optionalError = null;
  if (facts.length > 0) {
    const factIds = facts.map((f) => f.id);
    for (const st of strategies) {
      const local = runLocalFactChecks(facts, st.english);
      const needsModel = local.some((c) => c.method === 'model');
      if (needsModel && !optionalError) {
        const fc = await askValidated(
          P.buildFactCheckPrompt({ facts, englishText: st.english }),
          (c) => V.validateFactChecks(c, factIds),
          { signal: input.signal },
        );
        st.factChecks = fc.kind === 'ok' ? mergeFactChecks(local, fc.value) : local;
        if (fc.kind === 'call_failed') optionalError = publicError(fc.raw);
      } else {
        st.factChecks = local;
      }
      // 长度与保留要求冲突时展示冲突，不静默删事实
      const missing = st.factChecks.filter((c) => c.status === 'absent');
      st.lengthConflict = st.overLimit && missing.length > 0
        ? `这一版超出长度上限，同时有 ${missing.length} 项你要求保留的信息没有写进去。请自行取舍，系统不会替你删除事实。`
        : null;
    }
  }

  // ---- V3 · C：说明每条来源实际支持了什么判断、影响了哪版改写 ----
  let sourceUsage = [];
  if (sources.length > 0 && !optionalError) {
    const su = await askValidated(
      P.buildSourceUsagePrompt({ sourceText: input.sourceText, sources, strategies }),
      (c) => V.validateSourceUsage(c, allowed),
      { signal: input.signal },
    );
    if (su.kind === 'ok') sourceUsage = su.value;
    if (su.kind === 'call_failed') optionalError = publicError(su.raw);
  }

  return {
    status: 'ok',
    provider: 'live',
    providerLabel: '知乎直答实时生成',
    evidenceNotice: sources.length ? '依据你采用的社区资料' : '未采用社区资料，仅依据原文与你的背景说明',
    model: sr.model,
    strategies,
    usedSourceNos: [...allowed],
    sourceUsage,
    optionalError,
    generatedAt: new Date().toISOString(),
    inspectorLine: '三版都在这儿了。差别不在辞藻，在它们各自放弃了什么。',
  };
}

/* ============================================================
 * 第四步 + 第五步：独立模拟试读与对照
 * ------------------------------------------------------------
 * 隔离保证：
 *   readerInput 只由 englishText / visibleGloss / familiarity / scene 构成。
 *   原文、意图、来源、此前分析都不进入读者请求。
 *   对照在读者返回之后，由另一次独立请求完成。
 * ============================================================ */
export async function runReading(input) {
  if (input.mode === 'demo') {
    const demo = demoReading(input);
    return demo ?? demoOutOfScope('reading');
  }

  const englishText = String(input.finalEnglish ?? '').trim();
  if (!englishText) {
    return failure('reading', { code: 'NO_ENGLISH', message: '还没有可供试读的英文内容。', action: '请先选择一个英文版本。' });
  }

  // 只有实际会与正文一起展示给读者的解释才允许进入读者请求
  const visibleGloss = input.includeGlossForReader && input.visibleGloss
    ? String(input.visibleGloss).slice(0, 400)
    : null;

  // 发布者身份只有在读者侧实际可见时才送出；否则一律不带入
  const visiblePublisher = input.showPublisherToReader && input.publisher
    ? (P.PUBLISHER_VISIBLE_TEXT[input.publisher] ?? null)
    : null;

  // ---- 第四步：独立读者请求（严格隔离）----
  const readerPrompt = P.buildReaderPrompt({
    englishText,
    visibleGloss,
    visiblePublisher,
    familiarity: input.familiarity,
    scene: input.scene,
  });
  const rr = await askValidated(readerPrompt, V.validateReaderResponse, { signal: input.signal });
  if (rr.kind === 'call_failed') return failure('reading', rr.raw);
  if (rr.kind === 'invalid') return invalidOutput('reading', rr.reason);
  const reading = rr.value;

  // ---- 第五步：对照（独立请求）----
  const intents = Array.isArray(input.intentList) ? input.intentList.filter((i) => i?.id && i?.label) : [];
  let checks = [];
  let suggestions = [];
  let compareError = null;

  if (intents.length > 0) {
    const cr = await askValidated(
      P.buildComparisonPrompt({ intents, englishText, reading }),
      (c) => V.validateComparison(c, intents.map((i) => i.id)),
      { signal: input.signal },
    );
    if (cr.kind === 'call_failed') {
      compareError = publicError(cr.raw);
    } else if (cr.kind === 'invalid') {
      compareError = { code: 'INVALID_MODEL_OUTPUT', message: '对照结果格式异常，已拦截，未作为结果显示。', action: '可以重新试读。' };
    } else {
      const labelOf = new Map(intents.map((i) => [i.id, i.label]));
      checks = cr.value.checks.map((c) => ({ ...c, label: labelOf.get(c.intentId) ?? c.intentId }));
      suggestions = cr.value.suggestions;
    }
  }

  return {
    status: 'ok',
    provider: 'live',
    providerLabel: '知乎直答实时生成',
    simulationLabel: 'AI 模拟试读',
    model: rr.model,
    reading,
    checks,
    suggestions,
    // 对照失败不影响已拿到的读者复述
    compareError,
    // V3：本次英文对事实申报的核对（结构化部分，语义部分在改写阶段已完成）
    factChecks: Array.isArray(input.facts) && input.facts.length
      ? runLocalFactChecks(input.facts, englishText)
      : [],
    // 可追踪：本次试读实际送出的输入
    readerInput: {
      englishText,
      visibleGloss,
      visiblePublisher,
      familiarity: input.familiarity,
      scene: input.scene,
      isolated: true,
      excluded: ['中文原文', '作者意图', '事实申报单', '检索分析', '旧复述', '修订理由'],
    },
    generatedAt: new Date().toISOString(),
    inspectorLine: checks.some((c) => c.status === 'not_reflected' || c.status === 'shifted')
      ? '读者读到的和你想说的，有一条没对上。要不要补一句？'
      : '这一版读者接住了。你再看看有没有想调的地方。',
  };
}

/* ============================================================
 * V3 · E：修订建议（独立请求）
 * ------------------------------------------------------------
 * 只针对当前英文文本提出小范围修订，输出仅展示给作者。
 * 本阶段产生的理由、差异和意图信息绝不进入后续读者请求。
 * ============================================================ */
export async function runRevision(input) {
  if (input.mode === 'demo') {
    const demo = demoRevision(input);
    return demo ?? demoOutOfScope('revision');
  }

  const englishText = String(input.finalEnglish ?? '').trim();
  if (!englishText) {
    return failure('revision', { code: 'NO_ENGLISH', message: '还没有可供修订的英文内容。', action: '请先完成一次试读。' });
  }

  const intents = Array.isArray(input.intentList) ? input.intentList.filter((i) => i?.id && i?.label) : [];
  // 只把「没传达好」的项作为修订目标，避免为了改而改
  const issues = Array.isArray(input.readingIssues)
    ? input.readingIssues
      .filter((i) => i && typeof i.intentId === 'string')
      .slice(0, 4)
      .map((i) => ({
        intentId: String(i.intentId).slice(0, 40),
        status: String(i.status ?? '').slice(0, 20),
        note: String(i.note ?? '').slice(0, 200),
      }))
    : [];
  const facts = Array.isArray(input.facts) ? input.facts : [];

  const rv = await askValidated(
    P.buildRevisionPrompt({ englishText, issues, intents, facts }),
    (c) => V.validateRevision(c, englishText, intents.map((i) => i.id)),
    { signal: input.signal },
  );
  if (rv.kind === 'call_failed') return failure('revision', rv.raw);
  if (rv.kind === 'invalid') return invalidOutput('revision', rv.reason);

  return {
    status: 'ok',
    provider: 'live',
    providerLabel: '知乎直答实时生成',
    proposals: rv.value.proposals,
    noChangeNeeded: rv.value.noChangeNeeded,
    note: rv.value.note,
    model: rv.model,
    generatedAt: new Date().toISOString(),
    inspectorLine: rv.value.noChangeNeeded
      ? '这一版我没找到该动的地方。不改也是一种结论。'
      : '我只动一处，改完再让读者重新读一遍，你自己比。',
  };
}

export async function runRecheck(input) {
  const { issue, signal } = input;
  if (!issue) return failure('recheck', { code: 'MISSING_ISSUE', message: '请先选择要复查的问题。' });
  if (input.mode === 'demo') return demoRecheck(input, issue);

  let reading = null;
  if (issue.field === 'english') {
    if (!input.finalEnglish?.trim()) return failure('recheck', { code: 'NO_ENGLISH', message: '请先填写英文。' });
    const read = await askValidated(P.buildReaderPrompt({
      englishText: input.finalEnglish.trim(),
      visibleGloss: input.includeGlossForReader ? input.visibleGloss : null,
      visiblePublisher: input.showPublisherToReader ? P.PUBLISHER_VISIBLE_TEXT[input.publisher] ?? null : null,
      familiarity: input.familiarity,
      scene: input.scene,
    }), V.validateReaderResponse, { signal });
    if (read.kind === 'call_failed') return failure('recheck:reading', read.raw);
    if (read.kind === 'invalid') return invalidOutput('recheck:reading', read.reason);
    reading = read.value;
  }

  const checked = await askValidated(P.buildRecheckPrompt({
    ...input, reading, intents: input.intentList, sources: input.acceptedSources,
  }), (raw) => {
    const data = V.extractJson(raw);
    const note = V.cleanText(data?.note, 400);
    if (!note || !['clearer', 'still_unclear', 'unchanged', 'uncertain'].includes(data?.verdict)) {
      return { ok: false, reason: 'INVALID_RECHECK' };
    }
    return { ok: true, value: { verdict: data.verdict, note } };
  }, { signal });
  if (checked.kind === 'call_failed') return failure('recheck', checked.raw);
  if (checked.kind === 'invalid') return invalidOutput('recheck', checked.reason);
  return { status: 'ok', provider: 'live', ...checked.value, understood: reading?.understood };
}
