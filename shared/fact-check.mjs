/**
 * 事实核对（前后端共用）
 * ------------------------------------------------------------------
 * 边界声明（务必保持）：
 *   本模块只做「用户申报的信息是否出现在英文里」的有限核对。
 *   它不是商品事实真实性认证，也不是法务或广告合规审查。
 *
 * 三种核对方式，必须在结果中区分：
 *   structural  数字与单位可被结构化核对（出现 / 未出现 / 发生变化）。
 *               但数字出现不等于指代关系正确，因此结构化命中后
 *               仍可能需要用户确认语义。
 *   model       文本含义由模型辅助核对，证据不足时标 needs_confirm。
 *   user        难以自动判断的语义关系，直接交给用户确认。
 *
 * 不做的事：不用正则替代全部事实核对，不自动换算单位，
 *           不推断原文没有的商品属性。
 */

/** 从一段文本中抽取数字与紧随其后的单位。 */
export function extractNumbers(text) {
  const out = [];
  const s = String(text ?? '');
  // 支持 1,200 / 3.5 / 500 这类写法，并捕获紧随的单位词
  const re = /(\d[\d,]*(?:\.\d+)?)\s*([a-zA-Z\u4e00-\u9fa5%°]{0,8})/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const raw = m[1].replace(/,/g, '');
    const value = Number.parseFloat(raw);
    if (!Number.isFinite(value)) continue;
    out.push({ value, unit: (m[2] || '').trim(), raw: m[0].trim() });
  }
  return out;
}

/** 中文数字到阿拉伯数字的有限映射，只覆盖最常见的小数量词。 */
const CN_NUM = {
  一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

export function extractCnNumbers(text) {
  const out = [];
  const s = String(text ?? '');
  for (const [ch, value] of Object.entries(CN_NUM)) {
    if (s.includes(ch)) out.push({ value, unit: '', raw: ch });
  }
  return out;
}

/**
 * 判断一条申报事实属于哪种核对方式。
 * 数字类走结构化；关系与对象类交给模型或用户。
 */
export function classifyFact(fact) {
  if (fact.kind === 'number') return 'structural';
  if (fact.kind === 'relation') return 'user';
  return 'model';
}

/**
 * 结构化核对：只判断数值是否出现在英文中。
 * 返回 present / absent / changed，并始终提示「出现不等于指代正确」。
 */
export function checkNumberFact(fact, englishText) {
  const declared = [...extractNumbers(fact.text), ...extractCnNumbers(fact.text)];
  if (declared.length === 0) {
    return {
      status: 'needs_confirm',
      evidence: '',
      note: '这条申报里没有识别到可结构化核对的数字，需要你确认是否已经写进英文。',
    };
  }
  const inEnglish = extractNumbers(englishText);
  const englishValues = new Set(inEnglish.map((n) => n.value));

  const missing = declared.filter((d) => !englishValues.has(d.value));
  if (missing.length === declared.length) {
    return {
      status: 'absent',
      evidence: '',
      note: `你要求保留的数字「${missing.map((m) => m.raw).join('、')}」没有出现在这一版英文里。`,
    };
  }

  const hit = declared.find((d) => englishValues.has(d.value));
  const hitInEnglish = inEnglish.find((n) => n.value === hit.value);
  if (missing.length > 0) {
    return {
      status: 'changed',
      evidence: hitInEnglish?.raw ?? '',
      note: `部分数字出现了，但「${missing.map((m) => m.raw).join('、')}」缺失，与你的申报不一致。`,
    };
  }

  // 命中数值并不保证它修饰的对象正确
  const unitChanged = hit.unit && hitInEnglish?.unit && hit.unit !== hitInEnglish.unit;
  return {
    status: unitChanged ? 'needs_confirm' : 'present',
    evidence: hitInEnglish?.raw ?? String(hit.value),
    note: unitChanged
      ? `数字一致，但单位由「${hit.unit}」变成了「${hitInEnglish.unit}」，需要你确认是否是同一件事。`
      : '数字已出现。数字出现不代表它修饰的对象一定正确，请你核对指代关系。',
  };
}

/**
 * 对一组申报事实执行可自动完成的部分。
 * 模型辅助与用户确认类不在这里下结论，只标出待办状态。
 */
export function runLocalFactChecks(facts, englishText) {
  const list = Array.isArray(facts) ? facts : [];
  const english = String(englishText ?? '');
  return list.map((f) => {
    const method = classifyFact(f);
    if (method === 'structural') {
      const r = checkNumberFact(f, english);
      return { factId: f.id, text: f.text, method, status: r.status, evidence: r.evidence, note: r.note };
    }
    if (method === 'user') {
      return {
        factId: f.id, text: f.text, method, status: 'needs_confirm', evidence: '',
        note: '关系边界难以自动判断，请你自己核对这一版英文是否守住了这条边界。',
      };
    }
    return {
      factId: f.id, text: f.text, method, status: 'needs_confirm', evidence: '',
      note: '这条需要结合语义判断，等待模型辅助核对或由你确认。',
    };
  });
}

/** 合并模型返回的语义核对结果；结构化结论优先保留。 */
export function mergeFactChecks(localChecks, modelChecks) {
  const byId = new Map((Array.isArray(modelChecks) ? modelChecks : []).map((c) => [c.factId, c]));
  return localChecks.map((local) => {
    if (local.method === 'structural') return local;
    const m = byId.get(local.factId);
    if (!m) return local;
    return {
      ...local,
      status: m.status ?? local.status,
      evidence: m.evidence ?? '',
      note: m.note || local.note,
    };
  });
}

/** 统计需要用户注意的项，用于界面提示与通行证记录。 */
export function summarizeFactChecks(checks) {
  const list = Array.isArray(checks) ? checks : [];
  return {
    total: list.length,
    present: list.filter((c) => c.status === 'present').length,
    absent: list.filter((c) => c.status === 'absent').length,
    changed: list.filter((c) => c.status === 'changed').length,
    needsConfirm: list.filter((c) => c.status === 'needs_confirm').length,
  };
}
