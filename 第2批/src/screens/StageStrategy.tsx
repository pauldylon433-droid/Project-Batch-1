/** 工作台第三步 · 选择表达 */
import { useState, type ReactNode } from 'react';
import { useStore } from '@/state/store';
import { Inspector, Loading, FailureBox, ProvenanceTag } from '@/components/Common';
import { Checkbox, CheckMark } from '@/components/CheckMark';
import { inspectorLine } from '@/content/inspector';
import type { FactCheck } from '@/types';
import { BenchMail } from '@/mail/Mailbox';
import { readerByline } from '@/components/SentenceProof';

const MAX_MAIN = 280;

const FACT_MARK: Record<FactCheck['status'], { icon: ReactNode; cls: string; label: string }> = {
  present: { icon: <CheckMark />, cls: 'check-delivered', label: '已出现' },
  absent: { icon: '×', cls: 'check-missing', label: '未出现' },
  changed: { icon: '≠', cls: 'check-partial', label: '发生变化' },
  needs_confirm: { icon: '?', cls: 'check-uncertain', label: '需确认' },
};

export function StageStrategy() {
  const { state, dispatch, runStrategies, cancelPending, currentStrategy, currentEnglish, acceptedSources, allSources, strategiesStale, intentList } = useStore();
  const s = state.strategies;
  const [editing, setEditing] = useState(false);
  const mailProps = { source: state.originalSourceText || state.sourceText,
    byline: readerByline(state.publisher, state.showPublisherToReader) };
  const mailGloss = (gloss?: {term:string; gloss:string}) => state.includeGlossForReader && gloss ? gloss.term + ': ' + gloss.gloss : '';

  // V3：使用已有英文初稿时，保留原稿并可直接试读
  if (state.useDraftEnglish && s.phase === 'idle') {
    return (
      <div className="stack stack-24">
        <Inspector line="你已经有英文了，那就直接拿它去试读。要不要另外生成三版，你自己决定。" />

        <section className="paper" style={{ padding: 18 }}>
          <div className="stack stack-12">
            <div className="row-between">
              <h2 className="section-title">你的英文初稿</h2>
              <span className="tag tag-ok">保留原稿</span>
            </div>
            <p className="english-block">{currentEnglish}</p>
            <BenchMail {...mailProps} english={currentEnglish}/>
            <p className={`counter${currentEnglish.length > MAX_MAIN ? ' counter-over' : ''}`}>
              {currentEnglish.length} / {MAX_MAIN} 字符
            </p>
            <div className="row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'toggleUseDraft' })}>
                改用系统生成的版本
              </button>
              <button type="button" className="btn btn-sm" disabled={intentList.length === 0} onClick={runStrategies}>
                也生成三种表达供对比
              </button>
            </div>
            <p className="field-hint">
              初稿不会被改动。只有你主动点击时才会调用模型生成其他版本。
            </p>
          </div>
        </section>

        <div className="row-between">
          <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'goStage', stage: 'inspect' })}>
            上一步：语境查验
          </button>
          <button type="button" className="btn btn-primary" disabled={!currentEnglish.trim()} onClick={() => dispatch({ type: 'goStage', stage: 'reading' })}>
            下一步：试读与修订
          </button>
        </div>
      </div>
    );
  }

  if (s.phase === 'loading') {
    return <Loading text="正在生成三种英文版本" detail="按补背景 / 改情景 / 保留中文词三种策略分别改写。" scanning inspector={inspectorLine('strategy')} onCancel={() => cancelPending('strategies')} />;
  }
  if (s.phase === 'failed') {
    return (
      <FailureBox error={s.error} onRetry={runStrategies} onCancel={() => dispatch({ type: 'goStage', stage: 'inspect' })}
        extra={<p className="field-hint" style={{ marginTop: 8 }}>语境查验的结果已保留，可以直接重试。</p>} />
    );
  }
  if (s.phase === 'idle') {
    return (
      <div className="state-box">
        <p className="state-title">同一句话，试三种讲法</p>
        <p className="state-desc">{state.mode === 'demo' ? '这个示例准备了三种英文写法。先比较每版保住了什么。' : '按你确认的意思和资料，试试补背景、换情景或保留中文词。'}</p>
        <button type="button" className="btn btn-primary btn-sm" disabled={intentList.length === 0} onClick={runStrategies}>
          生成三种版本
        </button>
        {intentList.length === 0 && <button className="btn btn-ghost btn-sm" onClick={() => dispatch({type:'goStage',stage:'inspect'})}>回语境查验，选要保留的意思</button>}
      </div>
    );
  }

  const d = s.data;
  if (d.status === 'failed') return <FailureBox error={d.error} onRetry={runStrategies} />;

  const over = currentEnglish.length > MAX_MAIN;

  return (
    <div className="stack stack-24">
      <Inspector line={d.inspectorLine} />
      {d.optionalError && <FailureBox error={d.optionalError}
        extra={<p className="field-hint">英文已保留，部分事实或来源仍待核对。</p>} />}

      {strategiesStale && (
        <div className="stale-banner" role="status">
          <span aria-hidden="true">⚠</span>
          <span style={{ flex: 1 }}>原文、意图或采用的资料已改动，下面的英文版本对应改动前的输入，需要重新生成。</span>
          <button type="button" className="btn btn-stamp btn-sm" onClick={runStrategies}>重新生成</button>
        </div>
      )}

      <section className="stack stack-12">
        <div className="section-head">
          <h2 className="section-title">比较三种英文写法</h2>
          <ProvenanceTag provider={d.provider} providerLabel={d.providerLabel} generatedAt={d.generatedAt} />
          <span className="tag">{d.evidenceNotice}</span>
        </div>
        <p className="field-hint">
          本次采用 {acceptedSources.length} 条资料
          {state.rejectedSourceNos.length > 0 && `（已排除 ${state.rejectedSourceNos.length} 条）`}
          ；要保留的意思：{intentList.map((i) => i.label).join('、') || '未指定'}
        </p>

        <div className="strategy-grid">
          {d.strategies.map((st) => {
            const selected = state.strategyKey === st.key;
            const refs = st.refs.map((n) => allSources.find((x) => x.no === n)).filter((x): x is NonNullable<typeof x> => Boolean(x));
            return (
              <div key={st.id} className="strategy" data-selected={selected}>
                <div className="strategy-head">
                  <span className="strategy-key">{st.id}</span>
                  <span className="strategy-name">{st.name}</span>
                </div>

                <p className="english-block">{st.english}</p>
                <BenchMail {...mailProps} english={st.english} body={mailGloss(st.glossary)}/>
                <p className={`counter${st.overLimit ? ' counter-over' : ''}`}>
                  {st.english.length} / {MAX_MAIN} 字符{st.overLimit ? '（已超出，见下方取舍）' : ''}
                </p>

                <div className="stack stack-6">
                  <span className="sim-key">中文回译</span>
                  <p className="back-translation">{st.backTranslation || '（模型未提供回译）'}</p>
                </div>

                {st.kept.length > 0 && (
                  <div className="stack stack-6">
                    <span className="sim-key">保留了什么</span>
                    <div className="chip-list">{st.kept.map((k, i) => <span key={i} className="chip">{k}</span>)}</div>
                  </div>
                )}

                {st.tradeoff.length > 0 && (
                  <div className="stack stack-6">
                    <span className="sim-key">做了什么取舍</span>
                    <div className="chip-list">{st.tradeoff.map((t, i) => <span key={i} className="chip chip-cost">{t}</span>)}</div>
                  </div>
                )}

                {st.overLimit && (
                  <p className="question-box" style={{ fontSize: 13 }}>
                    这一版超过 {MAX_MAIN} 字符上限。你可以选用后手动精简，或改选更短的版本。
                  </p>
                )}

                {/* V3：保留要求与长度冲突时展示冲突，不静默删事实 */}
                {st.lengthConflict && (
                  <p className="question-box" style={{ fontSize: 13, borderColor: 'var(--stamp)' }}>
                    {st.lengthConflict}
                  </p>
                )}

                {/* V3：这一版对你申报信息的核对结果 */}
                {st.factChecks && st.factChecks.length > 0 && (
                  <div className="stack stack-6">
                    <span className="sim-key">你要求保留的信息</span>
                    <div className="stack stack-6">
                      {st.factChecks.map((c) => {
                        const m = FACT_MARK[c.status];
                        return (
                          <div key={c.factId} className="row" style={{ gap: 6, alignItems: 'flex-start' }}>
                            <span className={`check-mark ${m.cls}`} style={{ width: 20, height: 20, fontSize: 12 }} aria-hidden="true">{m.icon}</span>
                            <span className="field-hint" style={{ flex: 1 }}>
                              {c.text} — {m.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {st.glossary && (
                  <div className="glossary">
                    <div className="row" style={{ gap: 8 }}>
                      <span className="glossary-term">{st.glossary.term}</span>
                      <span className="glossary-pinyin">{st.glossary.pinyin}</span>
                    </div>
                    <p style={{ marginTop: 4 }}>{st.glossary.gloss}</p>
                  </div>
                )}

                {st.note && <p className="field-hint">{st.note}</p>}

                <div className="row" style={{ gap: 6 }}>
                  <span className="kv-key" style={{ flex: 'none' }}>依据</span>
                  {refs.length > 0 ? refs.map((r) => (
                    <a key={r.no} className="ref-chip" href={r.url} target="_blank" rel="noopener noreferrer nofollow" title={r.title}>
                      [{r.no}] {r.title.slice(0, 16)}
                    </a>
                  )) : <span className="field-hint">仅依据原文与你的背景</span>}
                </div>

                <button
                  type="button"
                  className={selected ? 'btn btn-primary btn-sm' : 'btn btn-sm'}
                  aria-pressed={selected}
                  onClick={() => { dispatch({ type: 'setStrategy', key: st.key }); setEditing(false); }}
                >
                  {selected ? <><CheckMark />已选用这一版</> : '选用这一版'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {currentStrategy && (
        <section className="paper" style={{ padding: 18 }}>
          <div className="stack stack-12">
            <div className="row-between">
              <h3 style={{ fontSize: 16 }}>最终英文主文案</h3>
              <div className="row">
                <span className={`counter${over ? ' counter-over' : ''}`}>{currentEnglish.length} / {MAX_MAIN}</span>
                {state.editedEnglish !== null && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { dispatch({ type: 'resetEditedEnglish' }); setEditing(false); }}>
                    还原为生成版本
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing((v) => !v)}>
                  {editing ? '完成编辑' : '修改这段英文'}
                </button>
              </div>
            </div>

            {editing ? (
              <textarea
                className="input"
                rows={3}
                maxLength={1200}
                style={{ fontFamily: 'var(--font-mono)' }}
                value={currentEnglish}
                onChange={(e) => dispatch({ type: 'setEditedEnglish', value: e.target.value })}
              />
            ) : (
              <p className="english-block">{currentEnglish}</p>
            )}

            <BenchMail {...mailProps} english={currentEnglish} body={mailGloss(currentStrategy.glossary)}/>
            {over && <p className="field-hint" style={{ color: 'var(--stamp)' }}>超过 {MAX_MAIN} 字符，建议精简；较长的背景解释会单独展示。</p>}
            <p className="field-hint">
              修改这段英文后，只需重新试读。语境查验和三种写法都会保留。
            </p>

            {currentStrategy.glossary && (
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <Checkbox checked={state.includeGlossForReader} onChange={() => dispatch({ type: 'toggleGlossForReader' })} />
                <span style={{ fontSize: 13.5 }}>
                  发布时会把 {currentStrategy.glossary.term} 的英文解释一起展示（勾选后，试读的 AI 读者也会看到这条解释）
                </span>
              </label>
            )}
          </div>
        </section>
      )}

      <div className="row-between">
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'goStage', stage: 'inspect' })}>
          上一步：语境查验
        </button>
        <button type="button" className="btn btn-primary" disabled={!currentEnglish.trim()} onClick={() => dispatch({ type: 'goStage', stage: 'reading' })}>
          下一步：试读与修订
        </button>
      </div>
      {!state.strategyKey && <p className="field-hint" style={{ textAlign: 'right' }}>
        {state.useDraftEnglish && currentEnglish.trim() ? '也可以直接用你写的英文去试读。' : '选一版喜欢的英文，再去试读。'}
      </p>}
    </div>
  );
}
