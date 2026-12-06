/**
 * 界面二 · 第四步：独立模拟试读 + 修订对照（V3 重点）
 * ------------------------------------------------------------------
 * 完整流程：
 *   首次试读 -> 定位一处未体现/偏移/不确定 -> 展示修订建议与拟议改动
 *   -> 用户确认采用 -> 对新版本重新试读 -> 并排对照
 *
 * 诚实约束：
 *   - 全程标注「本次 AI 模拟结果」，不生成理解率或传播效果。
 *   - 不预设修改一定更好：允许无变化、变差、仍不确定。
 *   - 读者条件变化时不得标作同条件对比。
 *   - 历史快照不可变，确认前不覆盖原稿。
 */
import { useStore } from '@/state/store';
import { Inspector, Loading, FailureBox, ProvenanceTag } from '@/components/Common';
import { CheckMark } from '@/components/CheckMark';
import type { ReactNode } from 'react';
import { inspectorLine } from '@/content/inspector';
import { diffSummary } from '@shared/revision.mjs';
import type { CheckStatus, FactCheck } from '@/types';

const MARK: Record<CheckStatus, { icon: ReactNode; cls: string; label: string }> = {
  reflected: { icon: <CheckMark />, cls: 'check-delivered', label: '在这次复述中体现' },
  not_reflected: { icon: '×', cls: 'check-missing', label: '未体现' },
  shifted: { icon: '≠', cls: 'check-partial', label: '可能偏移' },
  uncertain: { icon: '?', cls: 'check-uncertain', label: '仍不确定' },
};

const FACT_MARK: Record<FactCheck['status'], { icon: ReactNode; cls: string; label: string }> = {
  present: { icon: <CheckMark />, cls: 'check-delivered', label: '已出现' },
  absent: { icon: '×', cls: 'check-missing', label: '未出现' },
  changed: { icon: '≠', cls: 'check-partial', label: '发生变化' },
  needs_confirm: { icon: '?', cls: 'check-uncertain', label: '需确认' },
};

const FACT_METHOD_LABEL: Record<FactCheck['method'], string> = {
  structural: '结构化核对',
  model: '模型辅助核对',
  user: '需你确认',
};

const FAM_LABEL = { none: '几乎不了解中文文化', some: '看过一些中文内容', high: '长期接触中文社区' };
const SCENE_LABEL = { social: '社交短帖', friends: '朋友聊天', brand: '轻量品牌表达' };

const DIRECTION_LABEL: Record<string, { text: string; cls: string }> = {
  improved: { text: '这次传达得更清楚', cls: 'check-delivered' },
  worsened: { text: '这次反而更不清楚', cls: 'check-missing' },
  unchanged: { text: '没有变化', cls: 'check-uncertain' },
  new: { text: '新增的对照项', cls: 'check-uncertain' },
  dropped: { text: '这一版没有对照', cls: 'check-uncertain' },
};

export function StageReading() {
  const {
    state, dispatch, runReading, runRevision, applyProposal, cancelPending,
    currentEnglish, readingStale, intentList,
    baseSnapshot, latestSnapshot, comparison, readingIssues,
  } = useStore();
  const s = state.reading;
  const rev = state.revision;

  const staleResult = readingStale && s.phase === 'ready' && s.data.status === 'ok';

  let body: React.ReactNode;

  if (s.phase === 'loading') {
    body = <Loading text={state.mode === 'demo' ? '正在打开预设试读' : 'AI 读者正在阅读'} detail="读者只看英文和随稿展示的内容，看不到中文原文和你想保留的意思。" scanning inspector={inspectorLine('reading')} onCancel={() => cancelPending('reading')} />;
  } else if (s.phase === 'failed') {
    body = <FailureBox error={s.error} onRetry={runReading} extra={<p className="field-hint" style={{ marginTop: 8 }}>前面几步的分析和改写都已保留。</p>} />;
  } else if (s.phase === 'idle') {
    body = (
      <div className="state-box">
        <p className="state-title">听听读者怎么复述</p>
        <p className="state-desc">{state.mode === 'demo' ? '打开这版英文对应的预设试读，和你想保留的意思比一比。' : '让知乎 AI 只看英文和随稿信息，复述它读到的意思。'}</p>
        <button type="button" className="btn btn-primary" disabled={!currentEnglish} onClick={runReading}>
          开始模拟试读
        </button>
      </div>
    );
  } else if (s.data.status === 'failed') {
    body = <FailureBox error={s.data.error} onRetry={runReading} />;
  } else {
    const d = s.data;
    const r = d.reading;
    body = (
      <div className="stack stack-24" style={{ opacity: readingStale ? 0.62 : 1 }}>
        <Inspector line={d.inspectorLine} />

        <section className="simulation">
          <div className="row">
            <span className="sim-label">{state.mode === 'demo' ? '预设试读' : d.simulationLabel}</span>
            {latestSnapshot && <span className="tag">{latestSnapshot.versionLabel}</span>}
            <ProvenanceTag provider={d.provider} providerLabel={d.providerLabel} generatedAt={d.generatedAt} />
          </div>

          {/* 隔离证明：让用户看到这次请求实际送出了什么 */}
          {d.readerInput?.isolated && (
            <details className="isolation">
              <summary>读者能看到哪些信息？</summary>
              <ul className="why-list">
                <li>能看到英文正文。</li>
                <li>{d.readerInput.visibleGloss ? '附有随文解释。' : '没有随文解释。'}</li>
                <li>{d.readerInput.visiblePublisher ? '署名为' + d.readerInput.visiblePublisher + '。' : '没有署名。'}</li>
                <li>按你选择的读者背景和场景试读。</li>
                <li>看不到{d.readerInput.excluded.join('、')}。</li>
              </ul>
            </details>
          )}

          <div className="sim-block">
            <span className="sim-key">它理解的事件</span>
            <p className="sim-val sim-val-en">{r.understood}</p>
          </div>
          <div className="sim-block">
            <span className="sim-key">它感受到的语气</span>
            <p className="sim-val sim-val-en">{r.tone}</p>
          </div>
          {r.questions.length > 0 && (
            <div className="sim-block">
              <span className="sim-key">它仍不理解的地方</span>
              <ul className="reading-list sim-val-en">{r.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
            </div>
          )}
          <p className="field-hint">
            {state.mode === 'demo' ? '这是提前写好的演示回信。' : '这是知乎 AI 模拟的读者反应。'}仅供修改参考，无法代表真实受众。
          </p>
        </section>

        {/* 事实核对 */}
        {d.factChecks && d.factChecks.length > 0 && (
          <section className="stack stack-12">
            <div className="section-head">
              <h2 className="section-title">你要求保留的信息</h2>
              <span className="tag">{d.factChecks.length} 项</span>
            </div>
            <div className="stack stack-8">
              {d.factChecks.map((c) => {
                const m = FACT_MARK[c.status];
                return (
                  <div key={c.factId} className="check-row">
                    <span className={`check-mark ${m.cls}`} aria-hidden="true">{m.icon}</span>
                    <div className="stack stack-6" style={{ flex: 1, minWidth: 0 }}>
                      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <span className="check-label">{c.text}</span>
                        <span className="field-hint">{m.label}</span>
                        <span className="tag">{FACT_METHOD_LABEL[c.method]}</span>
                      </div>
                      {c.evidence && <p className="evidence">英文中的对应片段：“{c.evidence}”</p>}
                      <p className="check-note">{c.note}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="field-hint">
              这是文本一致性核对，不是商品事实真实性认证，也不构成法务或广告合规审查。
            </p>
          </section>
        )}

        {/* 第五步：对照 */}
        <section className="stack stack-12">
          <div className="section-head">
            <h2 className="section-title">与你确认的意思逐项对照</h2>
          </div>

          {d.compareError ? (
            <FailureBox error={d.compareError} onRetry={runReading}
              extra={<p className="field-hint">逐项对照尚未完成。读者复述已保留。</p>} />
          ) : d.checks.length === 0 ? (
            <p className="field-hint">本次没有可对照的意图。</p>
          ) : (
            <div className="stack stack-8">
              {d.checks.map((c) => {
                const m = MARK[c.status];
                return (
                  <div key={c.intentId} className="check-row">
                    <span className={`check-mark ${m.cls}`} aria-hidden="true">{m.icon}</span>
                    <div className="stack stack-6" style={{ flex: 1, minWidth: 0 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <span className="check-label">{c.label}</span>
                        <span className="field-hint">{m.label}</span>
                      </div>
                      {c.evidence && <p className="evidence">复述中的对应文本：“{c.evidence}”</p>}
                      <p className="check-note">{c.note}</p>
                    </div>
                  </div>
                );
              })}
              <p className="field-hint">
                以上判断描述的是这一次模拟复述的表现，不代表真实受众的理解概率。
              </p>
            </div>
          )}
        </section>
      </div>
    );
  }

  /* ---------- 修订区：建议 -> 草稿 -> 确认采用 ---------- */
  const hasReading = s.phase === 'ready' && s.data.status === 'ok';
  const pending = state.pendingProposal;

  let revisionBlock: React.ReactNode = null;
  if (hasReading && !readingStale) {
    if (pending) {
      // 确认前不覆盖原稿：这里展示拟议改动与实际差异
      const proposed = state.pendingEdited ?? pending.proposedEnglish;
      const diff = diffSummary(currentEnglish, proposed);
      revisionBlock = (
        <section className="paper" style={{ padding: 18, borderColor: 'var(--stamp)' }}>
          <div className="stack stack-12">
            <div className="section-head">
              <h2 className="section-title">拟议改动</h2>
              <span className="tag tag-warn">尚未采用</span>
            </div>

            <p className="field-hint">针对：{pending.addressesLabel || '当前文本'}</p>
            {pending.reason && <p className="check-note">{pending.reason}</p>}

            <div className="stack stack-6">
              <span className="sim-key">实际差异</span>
              {diff.changed ? (
                <p className="english-block" style={{ fontSize: 14 }}>
                  <span style={{ opacity: 0.6 }}>{diff.prefix}</span>
                  {diff.removed && <span className="diff-removed">{diff.removed}</span>}
                  {diff.added && <span className="diff-added">{diff.added}</span>}
                  <span style={{ opacity: 0.6 }}>{diff.suffix}</span>
                </p>
              ) : (
                <p className="field-hint">当前草稿与原文相同，没有实际改动。</p>
              )}
            </div>

            <div className="stack stack-6">
              <span className="sim-key">修改后的完整英文（可继续编辑）</span>
              <textarea
                className="input" rows={3}
                style={{ fontFamily: 'var(--font-mono)' }}
                value={proposed}
                aria-label="编辑修订后的英文"
                onChange={(e) => dispatch({ type: 'editPending', value: e.target.value })}
              />
            </div>

            <div className="row">
              <button type="button" className="btn btn-primary btn-sm" onClick={applyProposal}>
                采用这处修改
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'cancelPendingProposal' })}>
                取消，保留原稿
              </button>
            </div>
            <p className="field-hint">
              采用后原稿仍保留在上一张快照里，不会被覆盖。采用后需要重新试读才能看到对照。
            </p>
          </div>
        </section>
      );
    } else if (rev.phase === 'loading') {
      revisionBlock = <Loading text="正在生成修订建议" detail="只针对当前这一版英文，定位一处具体问题。" onCancel={() => cancelPending('revision')} />;
    } else if (rev.phase === 'failed') {
      revisionBlock = (
        <FailureBox
          error={rev.error}
          onRetry={runRevision}
          extra={<p className="field-hint" style={{ marginTop: 8 }}>已有的试读结果仍然保留，可以照常复制和导出。</p>}
        />
      );
    } else if (rev.phase === 'ready' && rev.data.status === 'failed') {
      revisionBlock = (
        <FailureBox
          error={rev.data.error}
          onRetry={runRevision}
          extra={<p className="field-hint" style={{ marginTop: 8 }}>已有的试读结果仍然保留。</p>}
        />
      );
    } else if (rev.phase === 'ready' && rev.data.status === 'ok') {
      const rd = rev.data;
      revisionBlock = (
        <section className="paper" style={{ padding: 18 }}>
          <div className="stack stack-12">
            <div className="section-head">
              <h2 className="section-title">修订建议</h2>
              <ProvenanceTag provider={rd.provider} providerLabel={rd.providerLabel} generatedAt={rd.generatedAt} />
            </div>
            <Inspector line={rd.inspectorLine} />
            {rd.note && <p className="check-note">{rd.note}</p>}

            {rd.noChangeNeeded || rd.proposals.length === 0 ? (
              <div className="state-box" style={{ padding: '14px 16px' }}>
                <p className="state-title" style={{ fontSize: 14.5 }}>本次没有需要修改的地方</p>
                <p className="state-desc">
                  一开始就表达清楚时，可以直接完成查验。不改也是一种结论。
                </p>
              </div>
            ) : (
              <div className="stack stack-8">
                {rd.proposals.map((p, i) => (
                  <div key={p.id} className="suggestion">
                    <span className="suggestion-no">{i + 1}</span>
                    <div className="stack stack-6" style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 14 }}>
                        把「<span className="diff-removed">{p.targetSpan}</span>」
                        改成「<span className="diff-added">{p.replacement}</span>」
                      </p>
                      {p.addressesLabel && <p className="field-hint">针对：{p.addressesLabel}</p>}
                      {p.reason && <p className="check-note">{p.reason}</p>}
                      <button
                        type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }}
                        onClick={() => dispatch({ type: 'choosePending', proposal: p })}
                      >
                        查看并编辑这处修改
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="field-hint">
              修订建议只展示给你，不会进入 AI 读者的请求。
            </p>
          </div>
        </section>
      );
    } else {
      revisionBlock = (
        <section className="paper" style={{ padding: 18 }}>
          <div className="stack stack-12">
            <h2 className="section-title">还想再改一版吗</h2>
            <p className="field-hint">
              {readingIssues.length > 0
                ? `这次试读里有 ${readingIssues.length} 项没有完全传达。可以让系统定位一处具体问题，给出小范围修订建议。`
                : '这次试读里没有发现明显问题。你也可以让系统再检查一遍，看有没有可以收紧的地方。'}
            </p>
            <button type="button" className="btn btn-stamp btn-sm" style={{ alignSelf: 'flex-start' }} onClick={runRevision}>
              给我一处修订建议
            </button>
            <p className="field-hint">只有你主动点击时才会调用模型，不会自动反复改写。</p>
          </div>
        </section>
      );
    }
  }

  /* ---------- 前后对照 ---------- */
  let compareBlock: React.ReactNode = null;
  if (comparison && baseSnapshot && latestSnapshot) {
    const c = comparison;
    compareBlock = (
      <section className="stack stack-12">
        <div className="section-head">
          <h2 className="section-title">修改前后对照</h2>
          <span className="tag">{c.base.versionLabel} → {c.revised.versionLabel}</span>
          {c.sameConditions
            ? <span className="tag tag-ok">同一读者条件</span>
            : <span className="tag tag-warn">读者条件已改变</span>}
        </div>

        {!c.sameConditions && (
          <div className="state-box state-box-warn" style={{ padding: '12px 14px' }} role="status">
            <p className="state-title" style={{ fontSize: 14 }}>这不是同条件对比</p>
            {c.conditionDiff.map((d, i) => <p key={i} className="field-hint">· {d}</p>)}
            <p className="field-hint">两次试读的读者条件不同，差异可能来自条件变化而非文本修改。</p>
          </div>
        )}

        <div className="compare-grid">
          {[c.base, c.revised].map((snap) => (
            <div key={snap.id} className="paper" style={{ padding: 14 }}>
              <div className="stack stack-8">
                <div className="row" style={{ gap: 8 }}>
                  <span className="tag">{snap.versionLabel}</span>
                  <span className="field-hint">{new Date(snap.generatedAt).toLocaleString('zh-CN', { hour12: false })}</span>
                </div>
                <span className="sim-key">读者实际看到的英文</span>
                <p className="english-block" style={{ fontSize: 13.5 }}>{snap.englishText}</p>
                <span className="sim-key">读者的复述</span>
                <p className="sim-val sim-val-en" style={{ fontSize: 13.5 }}>{snap.reading.understood}</p>
                <span className="sim-key">读到的语气</span>
                <p className="sim-val sim-val-en" style={{ fontSize: 13.5 }}>{snap.reading.tone}</p>
                {snap.reading.questions.length > 0 && (
                  <>
                    <span className="sim-key">仍不理解</span>
                    <ul className="reading-list sim-val-en" style={{ fontSize: 13 }}>
                      {snap.reading.questions.map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                  </>
                )}
                <p className="field-hint">
                  读者条件：{FAM_LABEL[snap.familiarity]}　·　{SCENE_LABEL[snap.scene]}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="stack stack-8">
          <span className="sim-key">逐项变化</span>
          {c.changes.map((ch) => {
            const dir = DIRECTION_LABEL[ch.direction];
            return (
              <div key={ch.intentId} className="check-row">
                <span className={`check-mark ${dir.cls}`} aria-hidden="true">
                  {ch.direction === 'improved' ? '↑' : ch.direction === 'worsened' ? '↓' : '='}
                </span>
                <div className="stack stack-6" style={{ flex: 1, minWidth: 0 }}>
                  <span className="check-label">{ch.label}</span>
                  <p className="field-hint">
                    {ch.before ? MARK[ch.before].label : '（无）'} → {ch.after ? MARK[ch.after].label : '（无）'}　·　{dir.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {(c.newQuestions.length > 0 || c.resolvedQuestions.length > 0) && (
          <div className="stack stack-8">
            {c.newQuestions.length > 0 && (
              <>
                <span className="sim-key" style={{ color: 'var(--stamp)' }}>新版本中新出现的疑问</span>
                <ul className="reading-list sim-val-en">{c.newQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </>
            )}
            {c.resolvedQuestions.length > 0 && (
              <>
                <span className="sim-key">旧版本中已消失的疑问</span>
                <ul className="reading-list sim-val-en">{c.resolvedQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </>
            )}
          </div>
        )}

        <p className="field-hint">
          两次都属于{state.mode === 'demo' ? '预设演示' : 'AI 模拟'}。差异可供修改时参考，无法据此推断真实读者的反应。
        </p>

        {state.snapshots.length > 2 && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="field-hint">选择对照基线：</span>
            {state.snapshots.slice(0, -1).map((snap) => (
              <button
                key={snap.id} type="button" className="choice btn-sm"
                aria-pressed={state.baseSnapshotId === snap.id}
                onClick={() => dispatch({ type: 'setBaseSnapshot', id: snap.id })}
              >
                {state.baseSnapshotId === snap.id && <CheckMark />}{snap.versionLabel}
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  const canIssue = s.phase === 'ready' && s.data.status === 'ok' && !readingStale;

  return (
    <div className="stack stack-24">
      {staleResult && (
        <div className="stale-banner" role="status">
          <span style={{ flex: 1 }}>稿件或读者设置已改动。下方试读对应上一个版本。</span>
          <button type="button" className="btn btn-stamp btn-sm" onClick={runReading}>重新试读</button>
        </div>
      )}
      {body}
      {revisionBlock}
      {compareBlock}

      <div className="row-between">
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'goStage', stage: 'strategy' })}>
          上一步：选择表达
        </button>
        <button type="button" className="btn btn-stamp btn-lg" disabled={!canIssue} onClick={() => dispatch({ type: 'issuePassport' })}>
          领取文化通行证
        </button>
      </div>
      {!canIssue && (
        <p className="field-hint" style={{ textAlign: 'right' }}>
          {readingStale ? '请先用当前版本重新试读，再领取通行证。' : '完成一次模拟试读后即可领取。'}
        </p>
      )}
      {intentList.length === 0 && (
        <p className="field-hint" style={{ textAlign: 'right' }}>提示：回到语境查验选择要保留的意思，才能进行逐项对照。</p>
      )}
    </div>
  );
}
