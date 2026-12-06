/**
 * 演示模式管线（前后端共享）
 * ------------------------------------------------------------------
 * 纯函数、零外部依赖，可同时运行在 Node 服务端与浏览器中。
 *
 * 为什么要共享：
 *   CloudBase 静态网站托管没有后端，/api/* 会 404。
 *   把演示逻辑放在这里，前端即可在无后端环境下离线完成品牌关卡；
 *   服务端继续复用同一份实现，避免两份数据和行为漂移。
 *
 * 实时模式（真实检索 + 真实模型）不在本模块内，必须由服务端完成。
 *
 * V3 诚实边界：
 *   演示关卡的试读结果由实际英文文本推导，不是「改完必然变好」的写死结论；
 *   用户把文本改成超出演示分支的内容时，返回 outOfScope，由界面引导实时模式。
 */
import { allFixtures } from './fixtures.mjs';
import { runLocalFactChecks } from './fact-check.mjs';

export const DEMO_META = {
  provider: 'demo',
  providerLabel: '原创演示样例',
  evidenceNotice: '原创演示样例，尚未连接资料检索',
};

const DEMO_SOURCE_NOTICE = '原创演示样例，尚未连接资料检索';

function normalize(t) {
  return String(t || '').replace(/\s+/g, '').replace(/[，。！？、；：,.!?;:"'"'（）()]/g, '');
}

/** 把输入匹配到内置演示样例；只做精确与高相似匹配，不做模糊冒充。 */
export function matchFixture(sourceText) {
  const key = normalize(sourceText);
  if (!key) return null;
  for (const f of Object.values(allFixtures)) {
    for (const variant of [f.sourceText, ...(f.variantTexts || [])]) {
      const vk = normalize(variant);
      if (vk && vk === key) {
        return { fixture: f, variantMatched: normalize(f.sourceText) !== vk };
      }
    }
  }
  return null;
}

const MAX_MAIN_CHARS = 280;

/** 演示关卡是否为 V3 品牌场景（带事实申报与修订能力）。 */
function isBrandFixture(f) {
  return typeof f.buildRevision === 'function';
}

/** 第一步 + 第二步：语境查验（演示数据，不检索） */
export function demoInspect(input) {
  const m = matchFixture(input.sourceText);
  if (!m) return null;
  const f = m.fixture;
  const brand = isBrandFixture(f);
  return {
    status: 'ok',
    ...DEMO_META,
    fixtureId: f.id,
    fixtureTitle: f.title,
    variantMatched: m.variantMatched,
    literalPath: Boolean(m.variantMatched && f.literalPathNote),
    literalPathNote: m.variantMatched ? f.literalPathNote ?? null : null,
    intentOptions: f.buildIntentOptions(input, m.variantMatched),
    adjustableOptions: brand && f.buildAdjustable ? f.buildAdjustable(input) : [],
    findings: f.buildFindings(input, m.variantMatched)
      .map((x) => ({
        ...x,
        refs: [],
        modelBasis: x.why.basis,
        // V3：区分作者提供 / 检索返回 / AI 推测。演示模式没有检索来源。
        basis: x.basis ?? x.why.basis.map((t) => ({ kind: 'model', text: t })),
      })),
    sources: [],
    sourceUsage: [],
    sourceNotice: DEMO_SOURCE_NOTICE,
    inspectorLine: f.inspectorLines.inspect,
  };
}

/** 第三步：三种改写（演示数据） */
export function demoStrategies(input) {
  const m = matchFixture(input.sourceText);
  if (!m) return null;
  const f = m.fixture;
  const facts = Array.isArray(input.facts) ? input.facts : [];
  return {
    status: 'ok',
    ...DEMO_META,
    fixtureId: f.id,
    strategies: f.buildStrategies(input, m.variantMatched)
      .map((s) => ({
        ...s,
        refs: [],
        overLimit: s.english.length > MAX_MAIN_CHARS,
        // 演示模式下事实核对只做可结构化的部分，其余标为待确认
        factChecks: facts.length ? runLocalFactChecks(facts, s.english) : [],
        lengthConflict: null,
      })),
    sourceUsage: [],
    inspectorLine: f.inspectorLines.strategy,
  };
}

export function matchesDemoEnglish(input) {
  const expected = demoStrategies(input)?.strategies ?? [];
  const english = String(input.finalEnglish ?? '').trim();
  return expected.some((strategy) => {
    if (strategy.english.trim() === english) return true;
    const base = { ...input, finalEnglish: strategy.english, strategyKey: strategy.key };
    return [true, false].some((includeGlossForReader) => {
      const visibleGloss = strategy.glossary
        ? strategy.glossary.term + ': ' + strategy.glossary.gloss : null;
      const proposals = demoRevision({ ...base, visibleGloss, includeGlossForReader })?.proposals ?? [];
      return proposals.some((p) => p.spanFound && p.proposedEnglish.trim() === english);
    });
  });
}

/**
 * 第四步 + 第五步：模拟试读与对照（演示数据）
 * 结果由当前英文文本推导，修改英文会得到不同的试读结论。
 */
export function demoReading(input) {
  const m = matchFixture(input.sourceText);
  if (!m) return null;
  const f = m.fixture;
  if (!matchesDemoEnglish(input)) return null;
  const brand = isBrandFixture(f);
  const englishText = String(input.finalEnglish ?? '').trim();
  const facts = Array.isArray(input.facts) ? input.facts : [];

  const r = f.buildReading(input, m.variantMatched);

  // 只有实际会与正文一起展示给读者的内容才计入 readerInput
  const visibleGloss = input.includeGlossForReader && input.visibleGloss
    ? String(input.visibleGloss).slice(0, 400)
    : null;
  const visiblePublisher = input.showPublisherToReader && input.publisherLabel
    ? String(input.publisherLabel).slice(0, 80)
    : null;

  return {
    status: 'ok',
    ...DEMO_META,
    simulationLabel: 'AI 模拟试读',
    fixtureId: f.id,
    reading: { understood: r.understood, tone: r.tone, questions: r.questions },
    checks: r.checks.map((c) => ({
      intentId: c.intentId,
      label: c.label,
      // 旧关卡用 delivered/partial/missing，品牌关卡直接用四态
      status: c.status === 'delivered' ? 'reflected'
        : c.status === 'partial' ? 'shifted'
          : c.status === 'missing' ? 'not_reflected'
            : c.status,
      evidence: c.evidence ?? '',
      note: c.note,
    })),
    suggestions: [],
    factChecks: brand && facts.length ? runLocalFactChecks(facts, englishText) : [],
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
    inspectorLine: f.inspectorLines.reading,
  };
}

/**
 * V3 · 修订建议（演示数据）
 * 针对当前英文文本定位具体片段。没有可改之处时返回 noChangeNeeded。
 */
export function demoRevision(input) {
  const m = matchFixture(input.sourceText);
  if (!m) return null;
  const f = m.fixture;
  if (!isBrandFixture(f)) {
    return {
      status: 'ok',
      ...DEMO_META,
      proposals: [],
      noChangeNeeded: true,
      note: '这个附加案例没有预设修订演示。三个品牌场景提供完整的修订对照流程。',
      inspectorLine: '这一关只演示到试读。要看修订对照，换一个品牌场景。',
    };
  }

  const r = f.buildRevision(input, m.variantMatched);
  const englishText = String(input.finalEnglish ?? '');
  return {
    status: 'ok',
    ...DEMO_META,
    proposals: (r.proposals ?? []).map((p) => {
      // 片段必须在当前英文中逐字存在，否则无法定位，也无法展示真实差异
      const index = p.targetSpan ? englishText.indexOf(p.targetSpan) : -1;
      const spanFound = index >= 0 && englishText.indexOf(p.targetSpan, index + 1) === -1;
      return {
        ...p,
        proposedEnglish: spanFound ? englishText.replace(p.targetSpan, p.replacement) : englishText,
        spanFound,
      };
    }),
    noChangeNeeded: Boolean(r.noChangeNeeded),
    note: r.note,
    generatedAt: new Date().toISOString(),
    inspectorLine: f.inspectorLines.revision ?? '我只改一处，改完再让读者重新读一遍。',
  };
}
