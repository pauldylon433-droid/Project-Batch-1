/** 界面三：文化通行证 */
import { useMemo, useState } from 'react';
import { useStore } from '@/state/store';
import { downloadPassportImage, type PassportCardData } from '@/services/exportImage';
import type { StampRecord } from '@/types';
import { fmtTime } from '@/components/Common';
import { KanshanMotion } from '@/components/KanshanMotion';
import { Checkbox, CheckMark } from '@/components/CheckMark';
import { inspectorLine } from '@/content/inspector';
import { Brand } from '@/components/Brand';
import { fixtureCity, CITIES } from '@/components/Itinerary';
import type { HallDestination } from '@/components/VisitorGuide';
import { History } from '@/mail/Mailbox';
import { benchBucket, receiptText, useEntries, LABEL } from '@/mail/store';
import { selfFacts, numberNote } from '@/services/selfCheck';

function fmt(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function Passport({ onStart }: { onStart: (where: HallDestination) => void }) {
  const {
    state, dispatch, currentEnglish, currentStrategy, acceptedSources, intentList,
    passportReading, latestSnapshot, comparison, findingIsCurrent,
  } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const city = fixtureCity(state.activeFixtureId);
  const local = state.mode === 'local';
  const pendingEnglish = local && !currentEnglish.trim();
  const title = pendingEnglish ? '中文待译单' : '文化通行证';
  const selfNote = pendingEnglish ? '已整理中文原文和翻译要点，英文待补充。'
    : '这版由你自行核对，没有进行知乎 AI 试读。';
  const localNote = local ? [selfNote, numberNote(state.sourceText,currentEnglish)].filter(Boolean).join(' ') : '';

  const show = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2200); };

  const issuedAt = fmt(state.passportIssuedAt);
  const passNo = useMemo(
    () => `MHG-${(state.activeFixtureId ?? 'own').toUpperCase().slice(0, 6)}-${String(Date.parse(state.passportIssuedAt ?? '') || Date.now()).slice(-6)}`,
    [state.activeFixtureId, state.passportIssuedAt],
  );

  const intents = intentList.map((i) => i.label);
  const originalSource = state.originalSourceText || state.sourceText;
  const mailBucket = benchBucket(originalSource);
  const letters = useEntries(mailBucket);
  const mailLog = receiptText(letters);
  const sourceEdited = originalSource !== state.sourceText;
  const initialEnglish = state.originalDraftEnglish;
  const showInitialEnglish = !pendingEnglish && Boolean(initialEnglish && initialEnglish !== currentEnglish);

  const PUBLISHER_LABEL: Record<string, string> = {
    brand: '品牌官方', creator: '创作者个人', consumer: '消费者分享',
  };

  // V3：只有与当前版本对应、未过期的试读结果才进入通行证
  const currentReading = passportReading;
  const factChecks = local ? selfFacts(state.facts,currentEnglish) : currentReading?.factChecks ?? [];
  const unresolved = factChecks.filter((c) => c.status !== 'present');

  const handled = (state.lastInspect?.findings ?? []).flatMap((finding) => {
    const edit = state.findingEdits[finding.id];
    if (!edit || (edit.field === 'background' && !state.includeBackgroundInPass)) return [];
    const reviewed = findingIsCurrent(edit) && edit.phase === 'ready' && edit.result?.status === 'ok' ? edit.result : null;
    if (!reviewed && edit.before === edit.after) return [];
    const label = reviewed ? {
      clearer: '传达更清楚',
      still_unclear: '仍有歧义',
      unchanged: '未变化',
      uncertain: '仍不确定',
    }[reviewed.verdict] : '已修改，待复查';
    return [`${finding.span || '语境问题'} · ${label}`];
  });

  // 印章只对应实际完成的动作
  const stamps: StampRecord[] = useMemo(() => {
    const out: StampRecord[] = [];
    if (local) {
      out.push({id:'intent',label:'原意已确认',detail:state.selfMeaning.trim() ? '写下了想保留的意思' : '选择保留整句原意'});
      if (!pendingEnglish) out.push({id:'self',label:'已完成自查',detail:'本人对照中文核对了英文'});
    }
    if (state.selectedIntents.length > 0) {
      out.push({ id: 'intent', label: '原意已确认', detail: `你选定了 ${state.selectedIntents.length} 项要保留的意思` });
    }
    if (state.facts.length > 0) {
      out.push({ id: 'facts', label: '事实要求已申报', detail: `登记了 ${state.facts.length} 项必须保留的信息` });
    }
    if (state.background.trim()) {
      out.push({ id: 'context', label: '背景已补充', detail: '填写了背景说明' });
    }
    if (currentReading) {
      out.push({ id: 'reading', label: '已完成模拟试读', detail: state.mode === 'demo' ? '预设试读与原意逐条对照' : '知乎 AI 复述与原意逐条对照' });
    }
    if (state.appliedRevisions.length > 0) {
      out.push({ id: 'revision', label: '已采用修订', detail: `采用了 ${state.appliedRevisions.length} 处修改` });
    }
    if (comparison) {
      out.push({
        id: 'compare',
        label: '已完成前后对照',
        detail: comparison.sameConditions ? '同一读者条件下对照两版' : '对照两版（读者条件已变化）',
      });
    }
    return out;
  }, [state.mode, state.selfMeaning, pendingEnglish, local, state.selectedIntents, state.facts, state.background, state.appliedRevisions, currentReading, comparison]);

  const isDemo = state.mode === 'demo';
  // 未获得的章：让「章 = 实际动作」可被核对
  const missingStamps = useMemo(() => {
    const got = new Set(stamps.map((s) => s.id));
    const all = [
      { id: 'intent', label: '原意已确认' },
      { id: 'facts', label: '事实要求已申报' },
      { id: 'context', label: '背景已补充' },
      { id: 'reading', label: '已完成模拟试读' },
      { id: 'revision', label: '已采用修订' },
      { id: 'compare', label: '已完成前后对照' },
    ];
    return all.filter((a) => !got.has(a.id)).map((a) => a.label);
  }, [stamps]);

  const sources = useMemo(() => {
    if (local) return [{no:1,shortTitle:'个人文案 · 本地自查',url:null,note:'本项仅记录作者的稿件与核对要点。'}];
    if (isDemo) {
      return [{ no: 1, shortTitle: '原创演示样例（本项目编写）', url: null as string | null, note: '演示数据，未连接资料检索' }];
    }
    if (acceptedSources.length === 0) {
      return [{ no: 1, shortTitle: '未获得社区依据', url: null as string | null, note: '本次检索未取得可用资料，结论基于原文与你的背景说明' }];
    }
    return acceptedSources.map((s) => ({
      no: s.no,
      shortTitle: s.title || '(无标题)',
      url: s.url || null,
      note: `${s.author ? `作者 ${s.author}｜` : ''}检索摘要，非全文｜获取于 ${fmtTime(s.fetchedAt)}`,
    }));
  }, [local, isDemo, acceptedSources]);

  const glossary = currentStrategy?.glossary ?? null;

  const bilingual = useMemo(() => {
    const lines = [
      `【梗海关 · ${title} ${passNo}】`,
      `办理时间：${issuedAt}`,
      '',
      `发布身份：${PUBLISHER_LABEL[state.publisher] ?? state.publisher}${state.showPublisherToReader ? '（读者可见）' : '（读者不可见）'}`,
      `目标读者：${{ none: '几乎不了解中文文化', some: '看过一些中文内容', high: '长期接触中文社区' }[state.familiarity]}　·　${{ social: '社交短帖', friends: '朋友聊天', brand: '轻量品牌表达' }[state.scene]}`,
    ];
    if (state.audienceNote.trim()) lines.push(`读者补充说明：${state.audienceNote.trim()}`);
    lines.push('', `中文原文：${originalSource}`);
    if (sourceEdited) lines.push(`当前中文稿：${state.sourceText}`);
    if (showInitialEnglish) lines.push('', `最初的英文初稿：${initialEnglish}`);
    lines.push('', pendingEnglish ? '英文待补充' : `English: ${currentEnglish}`);
    if (glossary) lines.push('', `${glossary.term}（${glossary.pinyin}）: ${glossary.gloss}`);
    if (state.includeBackgroundInPass && state.background.trim()) lines.push('', `背景备注：${state.background.trim()}`);
    lines.push('', `确认保留的意思：${intents.join('、') || '（未选择）'}`);

    if (state.facts.length) {
      lines.push('', '必须保留的信息：');
      for (const f of state.facts) {
        const c = factChecks.find((x) => x.factId === f.id);
        const mark = c ? { present: '已出现', absent: '未出现', changed: '发生变化', needs_confirm: '需确认' }[c.status] : '未核对';
        lines.push(`- ${f.text}（${mark}）`);
      }
    }

    if (handled.length) lines.push('', '语境问题处理记录：', ...handled.map((h) => `- ${h}`));

    if (state.appliedRevisions.length) {
      lines.push('', '采用的修订：');
      for (const r of state.appliedRevisions) {
        lines.push(`- 针对「${r.label}」：${r.before} → ${r.after}`);
      }
    }

    if (currentReading) {
      lines.push(
        '', `当前版本的试读结果（${latestSnapshot?.versionLabel ?? 'v1'}，${isDemo ? '预设试读' : '知乎 AI 模拟'}）`,
        `- 读者复述：${currentReading.reading.understood}`,
        `- 读到的语气：${currentReading.reading.tone}`,
      );
      if (currentReading.reading.questions.length) {
        lines.push(`- 仍不理解：${currentReading.reading.questions.join('；')}`);
      }
      for (const c of currentReading.checks) {
        const m = { reflected: '已体现', not_reflected: '未体现', shifted: '可能偏移', uncertain: '仍不确定' }[c.status];
        lines.push(`- ${c.label}：${m}`);
      }
    } else {
      lines.push('', local ? localNote : '当前版本还没有试读结果。');
    }

    if (comparison) {
      lines.push(
        '', `${currentReading ? '前后对照' : '历次试读对照'}：${comparison.base.versionLabel} → ${comparison.revised.versionLabel}`,
        comparison.sameConditions ? '- 读者条件相同' : `- 读者条件已改变：${comparison.conditionDiff.join('；')}（不是同条件对比）`,
      );
      for (const ch of comparison.changes) {
        lines.push(`- ${ch.label}：${ch.before ?? '无'} → ${ch.after ?? '无'}`);
      }
    }

    const pending = unresolved.map((c) => c.text);
    if (pending.length) lines.push('', `未确认事项：${pending.join('；')}`);

    lines.push('', '印章：', ...stamps.map((s) => `- ${s.label}（${s.detail}）`));
    lines.push('', '来源：', ...sources.map((s) => `[${s.no}] ${s.shortTitle}${s.url ? ` ${s.url}` : ''} — ${s.note}`));
    lines.push('', '说明：以上印章记录的是办理动作，不构成真实性、翻译质量或海外传播效果的认证。');
    if (!local) lines.push(isDemo ? '本份通行证使用预设试读，未调用知乎。' : 'AI 模拟试读仅供参考，无法代表真实读者。');
    if (mailLog && !pendingEnglish) lines.push('', '历次回信及当时的英文', mailLog);
    return lines.join('\n');
  }, [passNo, issuedAt, originalSource, sourceEdited, initialEnglish, showInitialEnglish, state.sourceText, state.background, state.includeBackgroundInPass, state.publisher,
    state.showPublisherToReader, state.familiarity, state.scene, state.audienceNote, state.facts,
    state.appliedRevisions, currentEnglish, glossary, intents, handled, stamps, sources,
    factChecks, currentReading, latestSnapshot, comparison, unresolved, PUBLISHER_LABEL, mailLog, local, pendingEnglish, localNote, title]);

  async function copy(text: string, okMsg: string) {
    // 优先用异步剪贴板；在无权限环境（自动化、非安全上下文）回退到 execCommand
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        show(okMsg);
        return;
      }
    } catch { /* 继续走下面的回退路径 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      show(ok ? okMsg : '复制失败，请手动选择文本复制。');
    } catch {
      show('复制失败，请手动选择文本复制。');
    }
  }

  async function exportImage() {
    if (busy) return; // 连续点击不重复提交
    setBusy(true);
    try {
      const data: PassportCardData = {
        demo:isDemo, local, pendingEnglish,
        passNo, issuedAt,
        sourceText: originalSource,
        currentSourceText: sourceEdited ? state.sourceText : undefined,
        initialEnglish: showInitialEnglish ? initialEnglish : undefined,
        finalEnglish: pendingEnglish ? '待补充' : currentEnglish,
        glossary: glossary ? { term: glossary.term, gloss: glossary.gloss } : null,
        intents,
        handled,
        stamps: stamps.map((s) => ({ label: s.label, detail: s.detail })),
        sources: sources.map((s) => ({ no: s.no, shortTitle: s.shortTitle })),
        background: state.includeBackgroundInPass && state.background.trim() ? state.background.trim() : null,
        publisherLine: `发布身份：${PUBLISHER_LABEL[state.publisher] ?? state.publisher}${state.showPublisherToReader ? '（读者可见）' : '（读者不可见）'}`,
        audienceLine: `目标读者：${{ none: '几乎不了解中文文化', some: '看过一些中文内容', high: '长期接触中文社区' }[state.familiarity]}　·　${{ social: '社交短帖', friends: '朋友聊天', brand: '轻量品牌表达' }[state.scene]}`,
        facts: state.facts.map((f) => {
          const c = factChecks.find((x) => x.factId === f.id);
          const mark = c
            ? { present: '已出现', absent: '未出现', changed: '发生变化', needs_confirm: '需确认' }[c.status]
            : '未核对';
          return `${f.text} — ${mark}`;
        }),
        revisions: state.appliedRevisions.map((r) => `针对「${r.label}」：${r.before} → ${r.after}`),
        readingLines: [...(currentReading
          ? [
            `读者复述：${currentReading.reading.understood}`,
            `读到的语气：${currentReading.reading.tone}`,
            ...currentReading.checks.map(
              (c) => `${c.label}：${{ reflected: '已体现', not_reflected: '未体现', shifted: '可能偏移', uncertain: '仍不确定' }[c.status]}`,
            ),
          ]
          : [local ? localNote : '当前版本还没有试读结果。']), ...(pendingEnglish ? [] : letters.slice(-2)).map(e => LABEL[e.via] + ' · ' + e.post.title + ' → ' + e.reply)],
        pending: unresolved.map((c) => c.text),
      };
      const ok = await downloadPassportImage(data);
      show(ok ? '图片已导出到你的下载目录。' : '图片生成失败，请重试。');
    } catch {
      show('图片导出失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack stack-24">
      {/* 完成提示：小尺寸角色，不占用结果正文空间 */}
      <div className="passport-done">
        <KanshanMotion className="passport-officer" pose="greet" alt="刘看山"/>
        <p>{local ? pendingEnglish ? '翻译要点记好了。写好英文后，回来接着核对。' : '稿子核对好了。往下可以复制全文，或者存成图片。' : inspectorLine('passport')}</p>
      </div>

      <div className="passport">
        <div className="passport-head">
          <div className="passport-brand">
            <Brand reverse/>
            <div>
              <h1 className="passport-title"><span className="pass-readout">梗海关 · </span>{title}</h1>
              <div className="passport-no">{pendingEnglish ? 'TRANSLATION BRIEF' : 'CULTURAL PASS'}{local && ' · 本地自查'}</div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="passport-no">{passNo}</div>
            <div className="passport-no" style={{ color: 'rgba(245,238,220,0.78)' }}>{issuedAt}</div>
          </div>
        </div>

        <div className="passport-body">
          <div className="pp-section">
            <span className="pp-label">Publisher &amp; Audience · 发布身份与目标读者</span>
            <p className="field-hint">
              发布身份：{PUBLISHER_LABEL[state.publisher] ?? state.publisher}
              {state.showPublisherToReader ? '（读者可见）' : '（读者不可见，仅用于语气判断）'}
            </p>
            <p className="field-hint">
              目标读者：{{ none: '几乎不了解中文文化', some: '看过一些中文内容', high: '长期接触中文社区' }[state.familiarity]}
              　·　场景：{{ social: '社交短帖', friends: '朋友聊天', brand: '轻量品牌表达' }[state.scene]}
            </p>
            {state.audienceNote.trim() && <p className="field-hint">补充说明：{state.audienceNote}</p>}
          </div>

          <div className="pp-section">
            <div className="comparison-grid">
              <div>
                <span className="pp-label">中文原文</span>
                <p className="pp-source comparison-text">{originalSource}</p>
                {sourceEdited && (
                  <div className="comparison-details">
                    <span className="pp-label">当前中文稿</span>
                    <p className="pp-source comparison-text">{state.sourceText}</p>
                  </div>
                )}
              </div>
              <div>
                <span className="pp-label">{local ? '英文稿' : '最终英文'}</span>
                {pendingEnglish ? <p>待补充</p> : <>
                  <p lang="en" className="pp-english comparison-text comparison-english">{currentEnglish}</p>
                  <span className="field-hint">{currentEnglish.length} 个字符</span>
                </>}
                {showInitialEnglish && (
                  <details className="comparison-details">
                    <summary>查看最初的英文初稿</summary>
                    <p lang="en" className="comparison-text comparison-english">{initialEnglish}</p>
                  </details>
                )}
              </div>
            </div>
          </div>

          {glossary && (
            <div className="pp-section">
              <span className="pp-label">Glossary · 中文词解释</span>
              <div className="glossary">
                <div className="row" style={{ gap: 8 }}>
                  <span className="glossary-term">{glossary.term}</span>
                  <span className="glossary-pinyin">{glossary.pinyin}</span>
                </div>
                <p style={{ marginTop: 4 }}>{glossary.gloss}</p>
              </div>
            </div>
          )}

          <div className="pp-section">
            <span className="pp-label">Kept Meaning · 你选择保留的意思</span>
            <div className="chip-list">
              {intents.length ? intents.map((t, i) => <span key={i} className="chip"><CheckMark />{t}</span>) : <span className="field-hint">未选择</span>}
            </div>
          </div>

          {handled.length > 0 && (
            <div className="pp-section">
              <span className="pp-label">语境问题处理记录</span>
              <ul className="reading-list" style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>
                {handled.map((h, i) => <li key={i}>{h}</li>)}
              </ul>
            </div>
          )}

          {/* V3：事实要求与核对结果 */}
          {state.facts.length > 0 && (
            <div className="pp-section">
              <span className="pp-label">Required Facts · 必须保留的信息</span>
              <ul className="reading-list" style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>
                {state.facts.map((f) => {
                  const c = factChecks.find((x) => x.factId === f.id);
                  const mark = c
                    ? { present: '已出现', absent: '未出现', changed: '发生变化', needs_confirm: '需确认' }[c.status]
                    : '未核对';
                  return <li key={f.id}>{f.text} — {mark}{f.demoPreset ? '（演示设定）' : ''}</li>;
                })}
              </ul>
              <p className="field-hint">
                请另行核实商品规格和价格。
              </p>
            </div>
          )}

          {/* V3：采用的修订 */}
          {state.appliedRevisions.length > 0 && (
            <div className="pp-section">
              <span className="pp-label">Applied Revisions · 采用的修订</span>
              {state.appliedRevisions.map((r, i) => (
                <div key={i} className="stack stack-6" style={{ marginBottom: 8 }}>
                  <span className="field-hint">针对：{r.label}</span>
                  <p className="field-hint" style={{ textDecoration: 'line-through', opacity: 0.7 }}>{r.before}</p>
                  <p className="field-hint">{r.after}</p>
                </div>
              ))}
            </div>
          )}

          {/* V3：当前版本对应的试读结果；过期结果不会进入这里 */}
          <div className="pp-section">
            <span className="pp-label">
              {local ? '本地自查' : 'Reading · 当前版本的试读结果'}
              {latestSnapshot && currentReading ? `（${latestSnapshot.versionLabel}）` : ''}
            </span>
            {local ? <p>{localNote}</p> : currentReading ? (
              <>
                <p className="field-hint">读者复述：{currentReading.reading.understood}</p>
                <p className="field-hint">读到的语气：{currentReading.reading.tone}</p>
                <div className="chip-list" style={{ marginTop: 6 }}>
                  {currentReading.checks.map((c) => (
                    <span key={c.intentId} className={`chip${c.status === 'reflected' ? '' : ' chip-cost'}`}>
                      {c.status === 'reflected' && <CheckMark />}
                      {c.label}：{{ reflected: '已体现', not_reflected: '未体现', shifted: '可能偏移', uncertain: '仍不确定' }[c.status]}
                    </span>
                  ))}
                </div>
                <p className="field-hint" style={{ marginTop: 6 }}>
                  {isDemo ? '预设试读仅用于演示。' : '知乎 AI 模拟试读仅供修改参考，无法代表真实受众。'}
                </p>
              </>
            ) : (
              <span className="field-hint">
                当前版本尚无有效试读结果：英文或读者设置改动后，旧的试读结果已过期，不计入本通行证。
              </span>
            )}
          </div>

          {/* V3：前后对照摘要 */}
          {comparison && (
            <div className="pp-section">
              <span className="pp-label">
                {currentReading ? '前后对照' : '历次试读对照'}（{comparison.base.versionLabel} → {comparison.revised.versionLabel}）
              </span>
              {!comparison.sameConditions && (
                <p className="field-hint" style={{ color: 'var(--stamp)' }}>
                  读者条件已改变，这不是同条件对比：{comparison.conditionDiff.join('；')}
                </p>
              )}
              <ul className="reading-list" style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>
                {comparison.changes.map((ch) => (
                  <li key={ch.intentId}>
                    {ch.label}：{ch.before ? { reflected: '已体现', not_reflected: '未体现', shifted: '可能偏移', uncertain: '仍不确定' }[ch.before] : '无'}
                    {' → '}
                    {ch.after ? { reflected: '已体现', not_reflected: '未体现', shifted: '可能偏移', uncertain: '仍不确定' }[ch.after] : '无'}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* V3：未确认事项 */}
          {unresolved.length > 0 && (
            <div className="pp-section">
              <span className="pp-label">Pending · 未确认事项</span>
              <ul className="reading-list" style={{ fontSize: 13.5, color: 'var(--stamp)' }}>
                {unresolved.map((c) => <li key={c.factId}>{c.text}：{c.note}</li>)}
              </ul>
            </div>
          )}

          <div className="pp-section">
            <span className="pp-label">Stamps · 已完成的动作</span>
            <div className="stamp-row">
              {stamps.map((s) => (
                <div key={s.id} className="stamp">
                  <span className="stamp-label">{s.label}</span>
                  <span className="stamp-detail">{s.detail}</span>
                </div>
              ))}
            </div>
            {/* 让「盖章对应实际动作」这件事可核对：显示未获得的章 */}
            {!local && missingStamps.length > 0 && (
              <p className="field-hint">
                未获得：{missingStamps.join('、')}。每个章只对应你实际完成的动作，不会预先给出。
              </p>
            )}
          </div>

          {/* 背景备注由用户决定是否带入 */}
          {state.background.trim() && (
            <div className="pp-section">
              <span className="pp-label">Context Note · 背景备注</span>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <Checkbox
                  checked={state.includeBackgroundInPass}
                  onChange={() => dispatch({ type: 'toggleIncludeBackground' })}
                />
                <span style={{ fontSize: 13.5 }}>复制或导出时附上背景说明</span>
              </label>
              {state.includeBackgroundInPass && <p className="pp-source">{state.background}</p>}
            </div>
          )}

          <div className="pp-section">
            <span className="pp-label">Sources · 来源信息</span>
            {sources.map((s) => (
              <div key={s.no} className="source-ref">
                <span className="source-no">{s.no}</span>
                <span>
                  {s.shortTitle} — {s.note}
                  {s.url && <><br /><span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, wordBreak: 'break-all' }}>{s.url}</span></>}
                </span>
              </div>
            ))}
            {sources.some(s=>s.url) && <p className="field-hint">图片只显示来源和标题。复制全文可以保留链接。</p>}
          </div>

          <p className="disclaimer">
            印章只记录已完成的步骤。发布前，请自行核实事实和译文。
            {local ? '' : isDemo
              ? '本次结论基于标注的原创演示样例，未连接资料检索与模型。'
              : '本次结论由知乎直答生成，社区依据来自知乎搜索返回的摘要（非全文）；单条内容只代表其作者本人的观点。'}
          </p>
        </div>
      </div>

      {!pendingEnglish && <History bucket={mailBucket}/>}
      <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
        {!pendingEnglish && <button type="button" className="btn btn-primary" onClick={() => copy(currentEnglish, '英文已复制。')}>复制英文</button>}
        <button type="button" className={pendingEnglish ? 'btn btn-primary' : 'btn'} onClick={() => copy(bilingual, '全文已复制。')}>{pendingEnglish ? '复制待译单' : '复制双语全文'}</button>
        <button type="button" className="btn btn-stamp" disabled={busy} onClick={exportImage}>
          {busy ? '正在生成…' : '导出图片'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => {
          if (pendingEnglish) dispatch({type:'goStage',stage:'strategy'});
          dispatch({ type: 'goScreen', screen: 'bench' });
        }}>{pendingEnglish ? '补写英文' : '返回修改'}</button>
      </div>
      <nav className="pass-next" aria-label="完成申报后继续">
        <div><h2>{state.activeFixtureId ? '用自己的话，再试一次？' : '这版文案，可以带走了。'}</h2>
          <p>离开前，先复制或导出{title}。</p></div>
        <div className="next-actions">
          {state.activeFixtureId
            ? <button className="dispatch-cta" onClick={() => onStart('own')}>试我的文案 ↗</button>
            : <button className="dispatch-cta" onClick={() => {
                if (window.confirm('新建申报会清空当前个人草稿。请先复制或导出需要留存的内容。继续吗？')) {
                  dispatch({type:'resetAll'}); onStart('own');
                }
              }}>新建申报 ↗</button>}
          {city && <a className="trial-link" href={'#mail/' + city}>去{CITIES[city].name}{CITIES[city].task}</a>}
          <button className="trial-link" onClick={() => onStart('samples')}>换个示例</button>
        </div>
      </nav>

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
