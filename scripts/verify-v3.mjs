/**
 * V3 验证：快照不可变、修订可应用、对照诚实
 * ------------------------------------------------------------------
 * 覆盖 TASK.md 第 8 节中与本轮新增能力相关的检查项：
 *   - 历史快照不被后续编辑污染
 *   - 修订建议的 targetSpan 必须能在当前文本中定位
 *   - 读者条件变化时不得标作同条件对比
 *   - 事实核对区分结构化 / 模型辅助 / 需用户确认
 *   - 演示关卡的试读结论由实际英文决定，而非写死
 *
 * 运行：node scripts/verify-v3.mjs
 */
import { createSnapshot, compareSnapshots, applyRevision, diffSummary } from '../shared/revision.mjs';
import { runLocalFactChecks, classifyFact } from '../shared/fact-check.mjs';
import { demoInspect, demoStrategies, demoReading, demoRevision } from '../shared/demo-pipeline.mjs';
import { allFixtures, primaryFixtureList } from '../shared/fixtures.mjs';

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
};

console.log('=== 快照不可变 ===');
{
  const result = {
    reading: { understood: 'A', tone: 'B', questions: ['q1'] },
    checks: [{ intentId: 'i1', label: '原标签', status: 'reflected', evidence: 'e', note: 'n' }],
    provider: 'demo', providerLabel: 'x', simulationLabel: 'AI 模拟试读',
    generatedAt: '2026-01-01T00:00:00Z', readerInput: { englishText: 'ORIGINAL' },
  };
  const intents = [{ id: 'i1', label: '原标签' }];
  const snap = createSnapshot({
    id: 's1', versionLabel: 'v1', result, englishText: 'ORIGINAL',
    visibleGloss: null, visiblePublisher: null,
    familiarity: 'some', scene: 'brand', intents, factChecks: [],
  });
  // 模拟后续编辑：直接改动源对象
  result.reading.understood = 'MUTATED';
  result.checks[0].status = 'not_reflected';
  intents[0].label = '被改过的标签';
  try { snap.englishText = 'HACKED'; } catch { /* 冻结对象在严格模式下抛错，属预期 */ }

  check('复述不被后续编辑污染', snap.reading.understood === 'A');
  check('对照状态不被后续编辑污染', snap.checks[0].status === 'reflected');
  check('当时的意图标签被固定', snap.intentsAtTime[0].label === '原标签');
  check('英文正文不可被改写', snap.englishText === 'ORIGINAL');
}

console.log('\n=== 读者条件变化不得标作同条件 ===');
{
  const mk = (fam, eng) => createSnapshot({
    id: 'x' + fam, versionLabel: 'v', englishText: eng,
    result: { reading: { understood: 'u', tone: 't', questions: [] }, checks: [], provider: 'demo', providerLabel: 'p' },
    visibleGloss: null, visiblePublisher: null, familiarity: fam, scene: 'brand', intents: [], factChecks: [],
  });
  const same = compareSnapshots(mk('some', 'A'), mk('some', 'B'));
  const diff = compareSnapshots(mk('some', 'A'), mk('none', 'B'));
  check('相同条件标为同条件比较', same.sameConditions === true);
  check('条件变化时 sameConditions=false', diff.sameConditions === false);
  check('条件变化时列出具体差异', diff.conditionDiff.length > 0, JSON.stringify(diff.conditionDiff));
}

console.log('\n=== 变化方向允许变差与无变化 ===');
{
  const mk = (status) => createSnapshot({
    id: 's' + status, versionLabel: 'v', englishText: 'E',
    result: { reading: { understood: 'u', tone: 't', questions: [] }, checks: [{ intentId: 'i1', label: 'L', status, evidence: '', note: '' }], provider: 'demo', providerLabel: 'p' },
    visibleGloss: null, visiblePublisher: null, familiarity: 'some', scene: 'brand', intents: [], factChecks: [],
  });
  check('变好标 improved', compareSnapshots(mk('not_reflected'), mk('reflected')).changes[0].direction === 'improved');
  check('变差标 worsened', compareSnapshots(mk('reflected'), mk('not_reflected')).changes[0].direction === 'worsened');
  check('无变化标 unchanged', compareSnapshots(mk('reflected'), mk('reflected')).changes[0].direction === 'unchanged');
}

console.log('\n=== 修订只接受可定位的片段 ===');
{
  const text = 'Hello world, this is a test.';
  const ok = applyRevision(text, { targetSpan: 'world', replacement: 'there' });
  const bad = applyRevision(text, { targetSpan: 'NOT_PRESENT', replacement: 'x' });
  check('片段存在时可应用', ok.ok && ok.text === 'Hello there, this is a test.');
  check('片段不存在时拒绝应用', bad.ok === false && bad.reason === 'SPAN_NOT_FOUND');
  check('原文在失败时保持不变', bad.text === text);
  const d = diffSummary(text, ok.text);
  check('差异能显示实际增删', d.changed && d.removed === 'world' && d.added === 'there');
}

console.log('\n=== 事实核对区分核对方式 ===');
{
  check('数字类走结构化', classifyFact({ kind: 'number' }) === 'structural');
  check('关系类交用户确认', classifyFact({ kind: 'relation' }) === 'user');
  const facts = [
    { id: 'n1', text: '净重 1.8 kg', kind: 'number' },
    { id: 'r1', text: '只是这一顿的伙伴', kind: 'relation' },
  ];
  const absent = runLocalFactChecks(facts, 'A tent that is light.');
  const present = runLocalFactChecks(facts, 'The tent weighs 1.8 kg.');
  check('数字缺失标 absent', absent.find((c) => c.factId === 'n1').status === 'absent');
  check('数字出现标 present', present.find((c) => c.factId === 'n1').status === 'present');
  check('数字出现仍提示指代需核对', /指代/.test(present.find((c) => c.factId === 'n1').note));
  check('关系边界不自动判定通过', absent.find((c) => c.factId === 'r1').status === 'needs_confirm');
}

console.log('\n=== 三个品牌场景的演示流程 ===');
{
  check('主关卡为三个大湾区品牌场景', primaryFixtureList.length === 3,
    primaryFixtureList.map((f) => f.id).join(','));
  for (const f of primaryFixtureList) {
    const fx = allFixtures[f.id];
    const input = {
      mode: 'demo', sourceText: f.sourceText, familiarity: 'some', scene: 'brand',
      facts: fx.demoFacts ?? [], publisher: 'brand',
    };
    const ins = demoInspect(input);
    const st = demoStrategies(input);
    check(`${f.id} 查验与改写可用`, Boolean(ins && st && st.strategies.length >= 3));

    let revisionReachable = false;
    for (const s of st.strategies) {
      const p = { ...input, finalEnglish: s.english };
      const rd = demoReading(p);
      const rv = demoRevision(p);
      const issues = rd.checks.filter((c) => c.status !== 'reflected').length;
      if (issues > 0 && rv.proposals.length === 0 && !rv.noChangeNeeded) {
        check(`${f.id}/${s.key} 有问题时应给出建议`, false);
      }
      for (const prop of rv.proposals) {
        if (!prop.spanFound) { check(`${f.id}/${s.key} 修订片段可定位`, false, prop.targetSpan); continue; }
        const applied = applyRevision(s.english, prop);
        if (!applied.ok) { check(`${f.id}/${s.key} 修订可应用`, false); continue; }
        // 新版本必须重新推导试读结论，而不是复用旧结果
        const rd2 = demoReading({ ...p, finalEnglish: applied.text });
        if (JSON.stringify(rd2.reading) !== JSON.stringify(rd.reading)) revisionReachable = true;
      }
    }
    check(`${f.id} 至少一条路径能走通修订对照`, revisionReachable);
  }
}

console.log('\n=== 读者请求不夹带内部信息 ===');
{
  const fx = allFixtures['gz-dimsum'];
  const rd = demoReading({
    mode: 'demo', sourceText: fx.sourceText, familiarity: 'some', scene: 'brand',
    finalEnglish: demoStrategies({ sourceText: fx.sourceText, familiarity: 'some', scene: 'brand' }).strategies[0].english,
    facts: fx.demoFacts,
  });
  const sent = JSON.stringify(rd.readerInput);
  check('读者请求不含中文原文', !sent.includes(fx.sourceText));
  check('明确列出未送出的内容', rd.readerInput.excluded.includes('修订理由') && rd.readerInput.excluded.includes('事实申报单'));
}

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail === 0 ? 0 : 1);
