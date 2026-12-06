/** 工作台第二步 · 语境查验 */
import { useStore } from '@/state/store';
import { Inspector, Loading, FailureBox, ProvenanceTag, SourceCard, fmtTime } from '@/components/Common';
import { SelectionBox } from '@/components/CheckMark';
import { inspectorLine } from '@/content/inspector';
import { FindingEditor } from '@/components/FindingEditor';

const SEV_LABEL: Record<string, string> = {
  high: '重点', medium: '注意', low: '提示', confirm: '待确认',
};

/** 改写策略的中文名，用于说明某条来源影响了哪一版 */
const STRATEGY_LABEL: Record<string, string> = {
  context: '补背景版', scenario: '换情景版', 'keep-term': '保留中文词版',
};

export function StageInspect() {
  const { state, dispatch, runInspect, cancelPending, allSources, intentLabel, inspectStale } = useStore();
  const s = state.inspect;

  if (s.phase === 'loading') {
    return <Loading text={state.mode === 'demo' ? '正在打开示例查验' : '正在读原文、查找相关解释'} detail="稍后可以逐项核对，也可以补充背景。" scanning inspector={inspectorLine('inspecting')} onCancel={() => cancelPending('inspect')} />;
  }
  if (s.phase === 'failed') {
    return (
      <div className="stack stack-12">
      <FailureBox
        error={s.error}
        onRetry={() => runInspect()}
        onCancel={() => { cancelPending(); dispatch({ type: 'goScreen', screen: 'hall' }); }}
        extra={
          <p className="field-hint" style={{ marginTop: 8 }}>
            {state.activeFixtureId ? '原文和设置都已保留。可以重试，或回大厅用示例练习。' : '原文和设置都已保留。可以重试，也可以用这份文案继续自查。'}
          </p>
        }
      />
      {state.lastInspect && <PreviousFindings />}
      </div>
    );
  }
  if (s.phase === 'idle') {
    return (
      <div className="state-box">
        <p className="state-title">还没有开始查验</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => runInspect()}>开始查验</button>
      </div>
    );
  }

  const d = s.data;
  if (d.status === 'failed') {
    return <div className="stack stack-12"><FailureBox error={d.error} onRetry={() => runInspect()} />
      {state.lastInspect && <PreviousFindings />}
    </div>;
  }

  // 意图选项 = 模型候选 + 用户自建
  const options = [
    ...d.intentOptions.map((o) => ({ ...o, label: intentLabel(o.id) })),
    ...state.customIntents.filter((c) => !d.intentOptions.some((o) => o.id === c.id)).map((c) => ({ ...c, label: intentLabel(c.id) })),
  ];

  // V3：来源编号 -> 实际作用。改写阶段生成后在这里一并展示。
  const strategyUsage = state.strategies.phase === 'ready' && state.strategies.data.status === 'ok'
    ? state.strategies.data.sourceUsage ?? []
    : [];
  const usageByNo = new Map(
    [...(d.sourceUsage ?? []), ...strategyUsage].map((u) => [u.no, u]),
  );

  return (
    <div className="stack stack-24">
      <Inspector line={d.inspectorLine} />

      {inspectStale && (
        <div className="stale-banner" role="status">
          <span aria-hidden="true">⚠</span>
          <span style={{ flex: 1 }}>原文或读者设置已改动，下面的分析对应改动前的版本。</span>
          <button type="button" className="btn btn-stamp btn-sm" onClick={() => runInspect()}>重新查验</button>
        </div>
      )}

      {/* 模型对原文的理解 */}
      {d.understanding && (
        <section className="paper" style={{ padding: 16 }}>
          <div className="stack stack-8">
            <div className="row-between">
              <span className="eyebrow">原句可能想说什么</span>
              <ProvenanceTag provider={d.provider} providerLabel={d.providerLabel} generatedAt={d.generatedAt} />
            </div>
            <p style={{ fontSize: 14.5 }}>{d.understanding.summary}</p>
            <p className="field-hint">语气：{d.understanding.tone}</p>
            {!d.understanding.hasFigurative && (
              <p className="field-hint">这段内容没有检测到需要特殊处理的梗或引申义，按普通表达处理。</p>
            )}
            {d.model && <p className="field-hint">生成模型：{d.model}</p>}
          </div>
        </section>
      )}

      {/* 字面路径提示（演示关卡的多义词变体） */}
      {d.literalPath && d.literalPathNote && (
        <div className="stale-banner" role="status">
          <span aria-hidden="true">⟲</span>
          <span>{d.literalPathNote}</span>
        </div>
      )}

      {/* 第二步：检索依据 */}
      <section className="stack stack-12">
        <div className="section-head">
          <h2 className="section-title">{state.mode === 'demo' ? '示例语境说明' : '可供核对的社区资料'}</h2>
          {allSources.length > 0 && <span className="tag">{allSources.length} 条</span>}
          {d.anyCacheHit && <span className="tag">含缓存</span>}
        </div>

        {d.queriesUsed && d.queriesUsed.length > 0 && (
          <p className="field-hint">
            本次使用的检索词：{d.queriesUsed.map((q) => `「${q}」`).join('　')}
          </p>
        )}

        {/* 检索失败：明确显示，不静默 */}
        {d.searchErrors && d.searchErrors.length > 0 && (
          <div className="state-box state-box-warn" style={{ padding: '14px 16px' }} role="status">
            <p className="state-title" style={{ fontSize: 14 }}>部分检索未成功</p>
            {d.searchErrors.map((e, i) => (
              <p key={i} className="field-hint">「{e.query}」：{e.message}　{e.action}</p>
            ))}
          </div>
        )}

        {allSources.length === 0 ? (
          <div className="state-box state-box-warn" role="status">
            <span className="tag tag-warn">{d.sourceNotice ?? '暂未找到相关资料'}</span>
            <p className="state-desc">
              已继续基于你提供的原文和背景处理。下面的结论会标注「未获得社区依据」。
            </p>
          </div>
        ) : (
          <>
            <div className="stack stack-12">
              {allSources.map((src) => {
                // V3：这条资料实际支持了什么判断、影响了哪项改写
                const usage = usageByNo.get(src.no);
                return (
                  <div key={src.no} className="stack stack-6">
                    <SourceCard
                      source={src}
                      rejected={state.rejectedSourceNos.includes(src.no)}
                      onToggle={() => dispatch({ type: 'toggleSource', no: src.no })}
                    />
                    {usage && (
                      <div className="why-panel" style={{ marginTop: 0 }}>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {usage.adopted
                            ? <span className="tag tag-ok">已采用为依据</span>
                            : <span className="tag tag-warn">相关参考，未采用</span>}
                          {usage.span && <span className="field-hint">涉及原文：「{usage.span}」</span>}
                        </div>
                        {usage.adopted ? (
                          <>
                            <p className="field-hint" style={{ marginTop: 6 }}>支持的判断：{usage.supports}</p>
                            <p className="field-hint">
                              影响的改写：{usage.influenced.length > 0
                                ? usage.influenced.map((k) => STRATEGY_LABEL[k] ?? k).join('、')
                                : '未影响具体改写选择'}
                            </p>
                          </>
                        ) : (
                          <p className="field-hint" style={{ marginTop: 6 }}>{usage.notAdoptedReason}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {state.rejectedSourceNos.length > 0 && (
              <p className="field-hint" style={{ color: 'var(--stamp)' }}>
                已取消 {state.rejectedSourceNos.length} 条资料；取消的资料不会再作为后续改写的依据，重新生成后生效。
              </p>
            )}
          </>
        )}
      </section>

      {/* 表达意图 */}
      <section className="stack stack-12">
        <div className="section-head">
          <h2 className="section-title">你最想保留的意思</h2>
          <span className="field-hint">选 1—2 项，可直接改写文字</span>
          <span className="field-hint" style={{ marginLeft: 'auto' }}>已选 {state.selectedIntents.length} / 2</span>
        </div>
        <p className="field-hint">
          下列候选由模型根据原文推测；你的选择和改写优先于模型判断。
        </p>
        <div className="stack stack-8">
          {options.map((o) => {
            const selected = state.selectedIntents.includes(o.id);
            return (
              <div key={o.id} className="intent" data-selected={selected}>
                <button
                  type="button"
                  className="intent-hit"
                  aria-pressed={selected}
                  aria-label={`${selected ? '取消选择' : '选择'}：${o.label}`}
                  onClick={() => dispatch({ type: 'toggleIntent', id: o.id })}
                >
                  <SelectionBox checked={selected} />
                  <span className="intent-hit-label">{selected ? '已选' : '选它'}</span>
                </button>
                <input
                  className="intent-input"
                  value={o.label}
                  aria-label="编辑表达意图"
                  onChange={(e) => dispatch({ type: 'editIntentLabel', id: o.id, label: e.target.value })}
                />
              </div>
            );
          })}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => dispatch({ type: 'addCustomIntent', label: '我自己补一条：' })}
          >
            + 添加一条我自己的意思
          </button>
        </div>
      </section>

      {/* 语境缺口 */}
      <section className="stack stack-12">
        <div className="section-head">
          <h2 className="section-title">值得处理的地方</h2>
          <span className="tag">{d.findings.length} 项</span>
          <span className="tag">{d.evidenceNotice}</span>
        </div>

        <div className="stack stack-12">
          {d.findings.map((f) => {
            const expanded = state.expandedWhy.includes(f.id);
            const refSources = f.refs
              .map((n) => allSources.find((s) => s.no === n))
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            return (
              <article key={f.id} className="finding">
                <div className="finding-top">
                  <span className={`sev sev-${f.severity}`}>{SEV_LABEL[f.severity]}</span>
                  <div className="stack stack-6" style={{ flex: 1, minWidth: 0 }}>
                    <span className="finding-span">{f.span}</span>
                    <span className="field-hint">原文位置：{f.span}</span>
                  </div>
                </div>

                <div className="finding-body">
                  {f.readings.length > 0 && (
                    <div className="kv">
                      <span className="kv-key">可能出现的理解</span>
                      <div className="kv-val">
                        <ul className="reading-list">{f.readings.map((r, i) => <li key={i}>{r}</li>)}</ul>
                      </div>
                    </div>
                  )}
                  {f.missing && (
                    <div className="kv"><span className="kv-key">缺少的背景</span><span className="kv-val">{f.missing}</span></div>
                  )}
                  {f.suggestion && (
                    <div className="kv"><span className="kv-key">建议动作</span><span className="kv-val">{f.suggestion}</span></div>
                  )}

                  {/* 含义不确定时先问具体问题 */}
                  {f.kind === 'question' && f.question && (
                    <div className="question-box">
                      <strong>先确认一下：</strong>{f.question}
                    </div>
                  )}

                  {/* 来源关联：只显示服务端真实持有的编号 */}
                  <div className="row" style={{ gap: 6 }}>
                    <span className="kv-key" style={{ flex: 'none' }}>支持这条判断的资料</span>
                    {refSources.length > 0 ? refSources.map((s) => (
                      <a key={s.no} className="ref-chip" href={s.url} target="_blank" rel="noopener noreferrer nofollow" title={s.title}>
                        [{s.no}] {s.title.slice(0, 18)}
                      </a>
                    )) : <span className="tag tag-warn">未获得社区依据</span>}
                  </div>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ alignSelf: 'flex-start' }}
                    aria-expanded={expanded}
                    onClick={() => dispatch({ type: 'toggleWhy', id: f.id })}
                  >
                    {expanded ? '收起' : '为什么提醒我'}
                  </button>
                </div>
                <FindingEditor finding={f} />

                {expanded && (
                  <div className="why-panel">
                    <strong style={{ fontSize: 12.5 }}>判断依据</strong>
                    {f.modelBasis.length > 0 ? (
                      <ul className="why-list">{f.modelBasis.map((b, i) => <li key={i}>{b}</li>)}</ul>
                    ) : <p className="field-hint">模型未给出额外依据说明。</p>}

                    {/* V3：区分作者提供、检索返回、AI 推测 */}
                    <div className="stack stack-6" style={{ marginTop: 10 }}>
                      <strong style={{ fontSize: 12.5 }}>信息来源区分</strong>
                      {f.basis && f.basis.length > 0 ? (
                        f.basis.map((b, i) => (
                          <p key={i} className="field-hint">
                            <span className={`tag ${b.kind === 'author' ? 'tag-ok' : b.kind === 'retrieved' ? '' : 'tag-demo'}`}>
                              {b.kind === 'author' ? '作者提供' : b.kind === 'retrieved' ? '知乎检索' : 'AI 推测'}
                            </span>
                            {' '}{b.text}
                          </p>
                        ))
                      ) : (
                        <>
                          <p className="field-hint">· AI 推测：上面的判断依据由模型给出。</p>
                          {state.background.trim() && <p className="field-hint">· 作者提供的背景：{state.background.slice(0, 80)}</p>}
                        </>
                      )}
                      {refSources.map((s) => (
                        <p key={s.no} className="field-hint">
                          · 社区解释 [{s.no}]：{s.author || '作者未提供'}　获取于 {fmtTime(s.fetchedAt)}（摘要，非全文）
                        </p>
                      ))}
                      {refSources.length === 0 && <p className="field-hint">· 社区解释：本条未获得社区依据。</p>}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <div className="row-between">
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'goStage', stage: 'declare' })}>
          上一步：场景申报
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={state.selectedIntents.length === 0}
          onClick={() => dispatch({ type: 'goStage', stage: 'strategy' })}
        >
          下一步：选择表达
        </button>
      </div>
      {state.selectedIntents.length === 0 && (
        <p className="field-hint" style={{ textAlign: 'right' }}>请先选择至少 1 项最想保留的意思。</p>
      )}
    </div>
  );
}

function PreviousFindings() {
  const { state } = useStore();
  return <details className="paper" style={{ padding: 14 }}>
    <summary>查看上一次的查验与修改</summary>
    {state.lastInspect?.findings.map((finding) => <div key={finding.id} className="finding">
      <p>{finding.span}　{finding.suggestion}</p>
      <FindingEditor finding={finding} />
    </div>)}
  </details>;
}
