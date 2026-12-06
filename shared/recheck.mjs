import { matchFixture, demoReading } from './demo-pipeline.mjs';

// These are authored practice edits with known context, not automatic judgments of arbitrary text.
/** @type {Record<string, string | undefined>} */
export const PRACTICE_CONTEXT = Object.freeze({
  gz1: '这里只是一起吃这一顿，不是约会或长期交友。',
  gz2: '早茶是上午喝茶吃点心的一餐。',
  sz1: '品牌也把自己当作打工人，用第一人称自嘲。',
  sz2: '放个风是周末轻松出去透透气。',
  fs1: '有排面说的是住得自在、有自己的风格。',
  fs2: '只说空间有限，不承诺具体面积。',
});

const DEMO_INTENTS = {
  gz1: 'gz-boundary',
  sz1: 'sz-selfmock', sz2: 'sz-relax',
  fs1: 'fs-attitude',
};

/** @returns {import('../src/types.ts').RecheckResult} */
export function demoRecheck(input, issue) {
  const matched = matchFixture(input.originalSourceText);
  const fixture = matched?.fixture;
  const expected = PRACTICE_CONTEXT[issue.id];
  const failure = /** @type {const} */ ({
    status: 'failed', stage: 'recheck',
    error: { code: 'DEMO_OUT_OF_SCOPE', message: '这处改动超出了预设演示。', action: '差异已保留，语义复查需使用实时处理。' },
  });
  if (!fixture || !expected || input.sourceText !== fixture.sourceText) return failure;
  if (!fixture.buildFindings(input, matched.variantMatched).some((f) => f.id === issue.id)) return failure;
  if (issue.field === 'background' && input.background === [fixture.defaultBackground, expected].filter(Boolean).join('\n')) {
    return { status: 'ok', provider: 'demo', verdict: 'clearer', note: '补充的背景把这一处意思说清楚了。英文仍需单独试读。' };
  }
  if (issue.field === 'english' && input.background === fixture.defaultBackground) {
    const reading = demoReading(input);
    if (reading) {
      const check = reading.checks.find((c) => c.intentId === DEMO_INTENTS[issue.id]);
      return {
        status: 'ok', provider: 'demo',
        verdict: check?.status === 'reflected' ? 'clearer' : ['shifted', 'not_reflected'].includes(check?.status) ? 'still_unclear' : 'uncertain',
        note: check?.note || '这次演示复述供你核对，未对该问题单独下结论。',
        understood: reading?.reading.understood,
      };
    }
  }
  return failure;
}
