import assert from 'node:assert/strict';
import { demoInspect, demoReading, demoRevision, demoStrategies } from '../shared/demo-pipeline.mjs';
import { allFixtures } from '../shared/fixtures.mjs';
import { demoRecheck, PRACTICE_CONTEXT } from '../shared/recheck.mjs';
import { applyRevision } from '../shared/revision.mjs';

const fixture = allFixtures['gz-dimsum'];
const input = { mode: 'demo', sourceText: fixture.sourceText, originalSourceText: fixture.sourceText, background: fixture.defaultBackground, familiarity: 'some', scene: 'brand' };
const issues = demoInspect(input).findings;
const issue = { ...issues[0], field: 'background' };
const background = [input.background, PRACTICE_CONTEXT[issue.id]].join('\n');
assert.equal(demoRecheck({ ...input, background }, issue).verdict, 'clearer');
assert.equal(demoRecheck({ ...input, background: '无关背景' }, issue).error.code, 'DEMO_OUT_OF_SCOPE');
assert.equal(demoRecheck({ ...input, sourceText: fixture.sourceText + '另一天见。' }, issue).error.code, 'DEMO_OUT_OF_SCOPE');
assert.equal(demoReading({ ...input, finalEnglish: 'An arbitrary English draft.' }), null);
const first = { ...input, finalEnglish: demoStrategies(input).strategies[0].english };
const proposal = demoRevision(first).proposals[0];
const second = { ...first, finalEnglish: applyRevision(first.finalEnglish, proposal).text };
const verdict = demoRecheck(second, { ...issue, field: 'english' });
assert.equal(verdict.verdict, 'clearer');
assert.notEqual(demoReading(first).reading.understood, demoReading(second).reading.understood);
assert.equal(applyRevision('same same', { targetSpan: 'same', replacement: 'other' }).reason, 'SPAN_NOT_UNIQUE');

process.env.ZHIHU_TRANSPORT = 'http';
process.env.ZHIHU_ACCESS_SECRET = 'mock-only';
process.env.MHG_ZHIDA_GAP_MS = '0';
const requests = [];
let quotaExhausted = false;
globalThis.fetch = async (_url, options) => {
  const prompt = JSON.parse(options.body).messages[0].content;
  requests.push(prompt);
  if (quotaExhausted) return Response.json({ Code: 30002 }, { status: 429 });
  const data = prompt.includes('<post>')
    ? { understood: 'We meet just for one meal.', tone: 'friendly', questions: [] }
    : { verdict: 'clearer', note: '本次说明写清了用餐范围。' };
  return Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
};
const { runRecheck } = await import('../server/pipeline.mjs');
const live = { ...input, mode: 'live', sourceText: '测试内部中文', background: '测试内部背景', intentList: [{ id: 'goal', label: '测试内部目标' }], acceptedSources: [], issue: { id: 'item', span: '测试问题', field: 'english', note: '测试内部理由' }, finalEnglish: 'Join us for one meal.' };
const reread = await runRecheck(live);
assert.equal(reread.provider, 'live');
assert.equal(reread.verdict, 'clearer');
assert.equal(requests.length, 2);
assert.ok(requests[0].includes(live.finalEnglish));
for (const secret of [live.sourceText, live.background, live.intentList[0].label, live.issue.note]) {
  assert.ok(!requests[0].includes(secret));
  assert.ok(requests[1].includes(secret));
}
const backgroundResult = await runRecheck({ ...live, beforeText: '原来没有用餐范围', issue: { ...live.issue, field: 'background' } });
assert.equal(backgroundResult.verdict, 'clearer');
assert.equal(requests.length, 3);
assert.ok(requests[2].includes('原来没有用餐范围'));
quotaExhausted = true;
const unsuccessful = await runRecheck(live);
assert.equal(unsuccessful.error.code, 'QUOTA_LIMITED');
assert.equal(unsuccessful.error.capability, 'zhida');
assert.equal(unsuccessful.error.upstreamStatus, 429);
assert.equal(requests.length, 4);
console.log('V3.1 checks passed: preset scope, single-span edits, separate blind reading, focused review, quota failure without auto-retry.');
