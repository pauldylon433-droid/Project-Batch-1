/**
 * 试读快照与前后对照（前后端共用）
 * ------------------------------------------------------------------
 * 不可变保证：
 *   createSnapshot 深拷贝当时的英文、读者条件、复述、对照与作者确认内容。
 *   之后对原文、意图、事实或英文的任何修改都不会回写已生成的快照。
 *
 * 诚实比较：
 *   只有读者条件完全相同的两次试读才可标为同条件对比。
 *   条件不同的比较会被标记，并列出具体差异，不得继续宣称同条件。
 *   不预设修改一定更好：direction 允许 improved / worsened / unchanged。
 */

/** 深拷贝，切断与当前状态的引用关系。 */
function frozenCopy(value) {
  return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
}

const FAM_LABEL = {
  none: '几乎不了解中文文化',
  some: '看过一些中文内容',
  high: '长期接触中文社区',
};

const SCENE_LABEL = {
  social: '社交短帖',
  friends: '朋友聊天',
  brand: '轻量品牌表达',
};

/**
 * 从一次成功的试读结果生成不可变快照。
 * @param {object} params
 */
export function createSnapshot({
  id, versionLabel, result, englishText, visibleGloss, visiblePublisher,
  familiarity, scene, intents, factChecks, fromRevisionId = null,
}) {
  return Object.freeze({
    id,
    versionLabel,
    generatedAt: result.generatedAt || new Date().toISOString(),
    englishText: String(englishText ?? ''),
    visibleGloss: visibleGloss ?? null,
    visiblePublisher: visiblePublisher ?? null,
    familiarity,
    scene,
    reading: frozenCopy(result.reading),
    checks: frozenCopy(result.checks) ?? [],
    intentsAtTime: frozenCopy(intents) ?? [],
    factChecksAtTime: frozenCopy(factChecks) ?? [],
    readerInput: frozenCopy(result.readerInput) ?? null,
    provider: result.provider,
    providerLabel: result.providerLabel,
    simulationLabel: result.simulationLabel || 'AI 模拟试读',
    fromRevisionId,
  });
}

/** 四种对照状态的相对好坏，仅用于标注变化方向，不代表真实效果。 */
const RANK = { not_reflected: 0, shifted: 1, uncertain: 2, reflected: 3 };

function directionOf(before, after) {
  if (before === null && after === null) return 'unchanged';
  if (before === null) return 'new';
  if (after === null) return 'dropped';
  const b = RANK[before] ?? 2;
  const a = RANK[after] ?? 2;
  if (a > b) return 'improved';
  if (a < b) return 'worsened';
  return 'unchanged';
}

/**
 * 并排对照两次试读。
 * 读者条件不同时 sameConditions=false，并给出 conditionDiff。
 */
export function compareSnapshots(base, revised) {
  const conditionDiff = [];
  if (base.familiarity !== revised.familiarity) {
    conditionDiff.push(
      `读者背景：${FAM_LABEL[base.familiarity] ?? base.familiarity} → ${FAM_LABEL[revised.familiarity] ?? revised.familiarity}`,
    );
  }
  if (base.scene !== revised.scene) {
    conditionDiff.push(
      `阅读场景：${SCENE_LABEL[base.scene] ?? base.scene} → ${SCENE_LABEL[revised.scene] ?? revised.scene}`,
    );
  }
  if ((base.visibleGloss ?? null) !== (revised.visibleGloss ?? null)) {
    conditionDiff.push('随正文展示的解释发生了变化');
  }
  if ((base.visiblePublisher ?? null) !== (revised.visiblePublisher ?? null)) {
    conditionDiff.push('展示给读者的发布者身份发生了变化');
  }

  // 以两版出现过的全部意图为并集，避免漏掉新增或移除项
  const ids = [];
  for (const c of [...(base.checks ?? []), ...(revised.checks ?? [])]) {
    if (!ids.includes(c.intentId)) ids.push(c.intentId);
  }

  const changes = ids.map((intentId) => {
    const b = (base.checks ?? []).find((c) => c.intentId === intentId) ?? null;
    const a = (revised.checks ?? []).find((c) => c.intentId === intentId) ?? null;
    return {
      intentId,
      label: a?.label || b?.label || intentId,
      before: b ? b.status : null,
      after: a ? a.status : null,
      direction: directionOf(b ? b.status : null, a ? a.status : null),
    };
  });

  const baseQ = (base.reading?.questions ?? []).map((q) => String(q).trim()).filter(Boolean);
  const revQ = (revised.reading?.questions ?? []).map((q) => String(q).trim()).filter(Boolean);
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
  const baseSet = new Set(baseQ.map(norm));
  const revSet = new Set(revQ.map(norm));

  return {
    base,
    revised,
    sameConditions: conditionDiff.length === 0,
    conditionDiff,
    changes,
    newQuestions: revQ.filter((q) => !baseSet.has(norm(q))),
    resolvedQuestions: baseQ.filter((q) => !revSet.has(norm(q))),
  };
}

/**
 * 把一条修订建议应用到当前英文。
 * 找不到目标片段时不做模糊替换，由调用方提示用户手动编辑。
 */
export function applyRevision(englishText, proposal) {
  const text = String(englishText ?? '');
  const span = String(proposal?.targetSpan ?? '');
  const replacement = String(proposal?.replacement ?? '');
  if (!span || !text.includes(span)) {
    return { ok: false, text, reason: 'SPAN_NOT_FOUND' };
  }
  if (text.indexOf(span, text.indexOf(span) + 1) !== -1) {
    return { ok: false, text, reason: 'SPAN_NOT_UNIQUE' };
  }
  return { ok: true, text: text.replace(span, replacement), reason: null };
}

/** 生成可读的差异片段，用于「显示实际差异」。 */
export function diffSummary(before, after) {
  const b = String(before ?? '');
  const a = String(after ?? '');
  if (b === a) return { changed: false, removed: '', added: '', prefix: '', suffix: '' };

  let start = 0;
  while (start < b.length && start < a.length && b[start] === a[start]) start++;

  let endB = b.length;
  let endA = a.length;
  while (endB > start && endA > start && b[endB - 1] === a[endA - 1]) { endB--; endA--; }

  return {
    changed: true,
    prefix: b.slice(Math.max(0, start - 30), start),
    removed: b.slice(start, endB),
    added: a.slice(start, endA),
    suffix: b.slice(endB, Math.min(b.length, endB + 30)),
  };
}
