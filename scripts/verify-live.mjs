// 真实链路验证脚本（临时）
import { runInspect, runStrategies, runReading } from '../server/pipeline.mjs';

const base = { familiarity: 'some', scene: 'social', background: '', mode: 'live' };

const t0 = Date.now();
console.log('=== 第一步+第二步：理解原文 + 真实检索 ===');
const ins = await runInspect({ ...base, sourceText: '昨天说绝对不买，今天已经买了三个。真香。' });
console.log('status:', ins.status, '| provider:', ins.provider, '| model:', ins.model);
if (ins.status !== 'ok') { console.log('ERROR:', JSON.stringify(ins.error)); process.exit(1); }
console.log('summary:', ins.understanding.summary);
console.log('searchQueries:', ins.understanding.queriesUsed ?? ins.queriesUsed);
console.log('sourceNotice:', ins.sourceNotice);
console.log('sources:', ins.sources.length);
for (const s of ins.sources) {
  console.log(`  [${s.no}] ${s.title.slice(0,46)} | 作者=${s.author || '(空)'} | 赞=${s.voteUpCount} | ${s.url.slice(0,56)}`);
  console.log(`       fetchedAt=${s.fetchedAt} fromCache=${s.fromCache} isSnippet=${s.isSnippet}`);
}
console.log('intents:', ins.intentOptions.map(i=>i.label).join(' / '));
console.log('findings:');
for (const f of ins.findings) console.log(`  [${f.severity}/${f.kind}] ${f.span} refs=${JSON.stringify(f.refs)}`);
console.log(`耗时 ${Date.now()-t0}ms`);

console.log('\n=== 第三步：三个英文版本 ===');
const intents = ins.intentOptions.filter(i=>i.preset).slice(0,2);
const strat = await runStrategies({ ...base, sourceText: '昨天说绝对不买，今天已经买了三个。真香。', intents, acceptedSources: ins.sources });
console.log('status:', strat.status, '| usedSourceNos:', JSON.stringify(strat.usedSourceNos));
if (strat.status !== 'ok') { console.log('ERROR:', JSON.stringify(strat.error)); process.exit(1); }
for (const s of strat.strategies) {
  console.log(`  [${s.id}/${s.key}] len=${s.english.length} over=${s.overLimit} refs=${JSON.stringify(s.refs)}`);
  console.log(`      EN: ${s.english}`);
  console.log(`      回译: ${s.backTranslation}`);
  console.log(`      取舍: ${s.tradeoff.join(' | ')}`);
  if (s.glossary) console.log(`      词条: ${s.glossary.term} = ${s.glossary.gloss.slice(0,70)}`);
}

console.log('\n=== 第四步+第五步：隔离试读 + 对照 ===');
const picked = strat.strategies[0];
const rd = await runReading({
  ...base,
  sourceText: '昨天说绝对不买，今天已经买了三个。真香。',
  finalEnglish: picked.english,
  intentList: intents,
  includeGlossForReader: false,
});
console.log('status:', rd.status);
if (rd.status !== 'ok') { console.log('ERROR:', JSON.stringify(rd.error)); process.exit(1); }
console.log('readerInput:', JSON.stringify(rd.readerInput));
console.log('understood:', rd.reading.understood);
console.log('tone:', rd.reading.tone);
console.log('questions:', rd.reading.questions.join(' | '));
console.log('checks:');
for (const c of rd.checks) console.log(`  ${c.label} => ${c.status} | evidence="${c.evidence}" | ${c.note}`);
console.log('suggestions:');
for (const s of rd.suggestions) console.log(`  - ${s.action} （${s.reason}）`);
console.log(`\n总耗时 ${Date.now()-t0}ms`);
