/**
 * 模型输出结构校验
 * ------------------------------------------------------------------
 * 原则：模型返回的任何内容都不可信。
 * - 必须能解析为预期结构，否则按失败处理，不把错误内容显示成成功。
 * - 引用编号必须能对应服务端实际持有的来源，模型凭空生成的编号一律丢弃。
 * - 文本一律按纯文本渲染（前端用 React 文本节点），此处额外剥离控制字符。
 */

/** 从模型输出里稳健地提取第一个 JSON 对象（容忍代码块包裹和前后说明）。 */
export function extractJson(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  if (start === -1) return null;
  // 括号配对扫描，跳过字符串内的花括号
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(s.slice(start, i + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

/** 清洗为安全纯文本：去控制字符、限长、折叠空白。 */
export function cleanText(v, maxLen = 1200) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function cleanMultiline(v, maxLen = 2000) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function cleanList(v, maxItems, maxLen = 200) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => cleanText(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

/**
 * 只保留服务端真实持有的来源编号。
 * @param {unknown} v 模型给出的编号数组
 * @param {Set<number>} allowed 实际检索到的来源编号集合
 */
export function sanitizeRefs(v, allowed) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    const n = typeof x === 'number' ? x : parseInt(String(x).replace(/[^\d]/g, ''), 10);
    if (Number.isInteger(n) && allowed.has(n) && !out.includes(n)) out.push(n);
  }
  return out.slice(0, 5);
}

/* ============================================================
 * 第一步：理解原文
 * ============================================================ */
export function validateUnderstanding(raw) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };

  const expressions = Array.isArray(j.expressions) ? j.expressions.slice(0, 5).map((e) => ({
    span: cleanText(e?.span, 60),
    literalMeaning: cleanText(e?.literalMeaning, 200),
    contextualMeaning: cleanText(e?.contextualMeaning, 240),
    ambiguous: Boolean(e?.ambiguous),
    needsSearch: Boolean(e?.needsSearch),
    clarifyQuestion: cleanText(e?.clarifyQuestion, 160),
  })).filter((e) => e.span) : [];

  const intents = Array.isArray(j.candidateIntents) ? j.candidateIntents.slice(0, 6)
    .map((x, i) => ({ id: `ai-${i}`, label: cleanText(x, 60), editable: true, preset: i < 2 }))
    .filter((x) => x.label) : [];

  if (intents.length === 0) return { ok: false, reason: 'NO_INTENTS' };

  return {
    ok: true,
    value: {
      summary: cleanText(j.summary, 300),
      tone: cleanText(j.tone, 160),
      expressions,
      candidateIntents: intents,
      searchQueries: cleanList(j.searchQueries, 2, 60),
      hasFigurative: Boolean(j.hasFigurative),
    },
  };
}

/* ============================================================
 * 第一步补充：语境缺口（带来源引用）
 * ============================================================ */
export function validateFindings(raw, allowedRefs) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const arr = Array.isArray(j.findings) ? j.findings : [];
  const findings = arr.slice(0, 4).map((f, i) => {
    const kind = f?.kind === 'question' ? 'question' : 'finding';
    const sev = ['high', 'medium', 'low', 'confirm'].includes(f?.severity) ? f.severity : 'medium';
    return {
      id: `f${i}`,
      span: cleanText(f?.span, 60),
      severity: sev,
      kind,
      readings: cleanList(f?.readings, 3, 220),
      missing: cleanText(f?.missing, 240),
      suggestion: cleanText(f?.suggestion, 240),
      question: kind === 'question' ? cleanText(f?.question, 200) : '',
      modelBasis: cleanList(f?.basis, 3, 220),
      refs: sanitizeRefs(f?.refs, allowedRefs),
    };
  }).filter((f) => f.span && (f.readings.length > 0 || f.missing));

  if (findings.length === 0) return { ok: false, reason: 'NO_FINDINGS' };
  return { ok: true, value: findings };
}

/* ============================================================
 * 第三步：三个英文版本
 * ============================================================ */
const STRATEGY_KEYS = ['context', 'scenario', 'keep-term'];

export function validateStrategies(raw, allowedRefs, maxChars) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const arr = Array.isArray(j.strategies) ? j.strategies : [];
  const out = [];
  for (const key of STRATEGY_KEYS) {
    const s = arr.find((x) => x?.key === key);
    if (!s) continue;
    const english = cleanMultiline(s.english, 600);
    if (!english) continue;
    const g = s.glossary;
    out.push({
      id: ['A', 'B', 'C'][STRATEGY_KEYS.indexOf(key)],
      key,
      name: cleanText(s.name, 40) || { context: '补一句背景，让读者跟上', scenario: '改用具体情景，保留情绪', 'keep-term': '保留中文词，并加简短解释' }[key],
      english,
      backTranslation: cleanMultiline(s.backTranslation, 600),
      kept: cleanList(s.kept, 4, 60),
      tradeoff: cleanList(s.tradeoff, 4, 140),
      note: cleanText(s.note, 240),
      refs: sanitizeRefs(s.refs, allowedRefs),
      overLimit: english.length > maxChars,
      glossary: key === 'keep-term' && g && cleanText(g.term, 24)
        ? { term: cleanText(g.term, 24), pinyin: cleanText(g.pinyin, 40), gloss: cleanText(g.gloss, 320) }
        : undefined,
    });
  }
  if (out.length < 2) return { ok: false, reason: 'TOO_FEW_STRATEGIES' };
  return { ok: true, value: out };
}

/* ============================================================
 * 第四步：独立模拟试读（读者侧，绝不含原文/意图）
 * ============================================================ */
export function validateReaderResponse(raw) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const understood = cleanText(j.understood, 500);
  const tone = cleanText(j.tone, 300);
  if (!understood) return { ok: false, reason: 'NO_UNDERSTOOD' };
  return {
    ok: true,
    value: { understood, tone, questions: cleanList(j.questions, 4, 200) },
  };
}

/* ============================================================
 * 第五步：对照核对
 * ============================================================ */
const CHECK_STATUS = ['reflected', 'not_reflected', 'shifted', 'uncertain'];

export function validateComparison(raw, intentIds) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const arr = Array.isArray(j.checks) ? j.checks : [];
  const checks = arr.slice(0, 6).map((c) => ({
    intentId: cleanText(c?.intentId, 40),
    status: CHECK_STATUS.includes(c?.status) ? c.status : 'uncertain',
    evidence: cleanText(c?.evidence, 300),
    note: cleanText(c?.note, 300),
  })).filter((c) => intentIds.includes(c.intentId));

  if (checks.length === 0) return { ok: false, reason: 'NO_CHECKS' };

  const suggestions = Array.isArray(j.suggestions) ? j.suggestions.slice(0, 3).map((s) => ({
    action: cleanText(s?.action, 200),
    reason: cleanText(s?.reason, 240),
  })).filter((s) => s.action) : [];

  return { ok: true, value: { checks, suggestions } };
}

/* ============================================================
 * V3 · 事实核对（语义部分）
 * ============================================================ */
const FACT_STATUS = ['present', 'absent', 'changed', 'needs_confirm'];

export function validateFactChecks(raw, allowedIds) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const arr = Array.isArray(j.checks) ? j.checks : [];
  const checks = arr.slice(0, 12).map((c) => ({
    factId: cleanText(c?.factId, 40),
    // 非法状态一律降级为需确认，不冒充确定结论
    status: FACT_STATUS.includes(c?.status) ? c.status : 'needs_confirm',
    evidence: cleanText(c?.evidence, 300),
    note: cleanText(c?.note, 300),
  })).filter((c) => allowedIds.includes(c.factId));
  if (checks.length === 0) return { ok: false, reason: 'NO_FACT_CHECKS' };
  return { ok: true, value: checks };
}

/* ============================================================
 * V3 · 来源的实际作用
 * ============================================================ */
const STRATEGY_KEY_SET = ['context', 'scenario', 'keep-term'];

export function validateSourceUsage(raw, allowed) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const arr = Array.isArray(j.usage) ? j.usage : [];
  const usage = arr.slice(0, 8).map((u) => {
    const n = typeof u?.no === 'number' ? u.no : parseInt(String(u?.no).replace(/[^\d]/g, ''), 10);
    if (!Number.isInteger(n) || !allowed.has(n)) return null;
    const influenced = Array.isArray(u?.influenced)
      ? u.influenced.map((x) => cleanText(x, 20)).filter((x) => STRATEGY_KEY_SET.includes(x))
      : [];
    const supports = cleanText(u?.supports, 240);
    // 没有写明支持了什么判断，就不能标为已采用
    const adopted = Boolean(u?.adopted) && Boolean(supports);
    return {
      no: n,
      span: cleanText(u?.span, 60),
      supports,
      influenced: [...new Set(influenced)],
      adopted,
      notAdoptedReason: adopted ? '' : (cleanText(u?.notAdoptedReason, 200) || '该资料与本句相关，但不足以支持具体判断，未作为依据采用。'),
    };
  }).filter(Boolean);
  if (usage.length === 0) return { ok: false, reason: 'NO_USAGE' };
  return { ok: true, value: usage };
}

/* ============================================================
 * V3 · 修订建议
 * ------------------------------------------------------------
 * targetSpan 必须在当前英文中逐字存在，否则丢弃该条，
 * 避免产生无法定位、无法展示差异的「幻觉修订」。
 * ============================================================ */
export function validateRevision(raw, englishText, allowedIntentIds) {
  const j = extractJson(raw);
  if (!j) return { ok: false, reason: 'NOT_JSON' };
  const english = String(englishText ?? '');
  const arr = Array.isArray(j.proposals) ? j.proposals : [];

  const proposals = arr.slice(0, 3).map((p, i) => {
    const targetSpan = cleanMultiline(p?.targetSpan, 300);
    const replacement = cleanMultiline(p?.replacement, 400);
    if (!targetSpan || !english.includes(targetSpan) || english.indexOf(targetSpan, english.indexOf(targetSpan) + 1) !== -1) return null;
    if (replacement === targetSpan) return null;
    const intentId = cleanText(p?.addressesIntentId, 40);
    return {
      id: cleanText(p?.id, 20) || `r${i}`,
      targetSpan,
      replacement,
      proposedEnglish: english.replace(targetSpan, replacement),
      addressesIntentId: allowedIntentIds.includes(intentId) ? intentId : null,
      addressesLabel: cleanText(p?.addressesLabel, 80),
      reason: cleanText(p?.reason, 300),
      spanFound: true,
    };
  }).filter(Boolean);

  const noChangeNeeded = Boolean(j.noChangeNeeded) || proposals.length === 0;
  return {
    ok: true,
    value: {
      proposals,
      noChangeNeeded,
      note: cleanText(j.note, 300) || (noChangeNeeded ? '本次没有需要修改的地方。' : ''),
    },
  };
}
