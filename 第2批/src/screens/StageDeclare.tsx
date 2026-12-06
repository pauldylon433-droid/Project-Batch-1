/**
 * 界面二 · 第一步：品牌场景申报（V3 新增）
 * ------------------------------------------------------------------
 * 在这里把三类信息分开确认：
 *   必须一致 -> facts（用户自己写的事实、数字、对象、关系边界）
 *   希望传达 -> 下一步的表达意图
 *   可以调整 -> adjustable（允许本地化处理的部分）
 *
 * 发布身份只影响语气判断，不改变事实；是否展示给读者由用户决定。
 */
import { useEffect, useState } from 'react';
import { useStore } from '@/state/store';
import { Checkbox, CheckMark } from '@/components/CheckMark';
import { fetchFixtures, localFixtureBundle } from '@/services/api';
import { MAX_SOURCE_CHARS } from '@/components/TextComparison';
import type { FamiliarityId, SceneId, PublisherId, FactItem } from '@/types';

const PUBLISHER_HINT: Record<PublisherId, string> = {
  brand: '以品牌名义发帖。开玩笑时，留意读者会不会当成商品承诺。',
  creator: '写自己的感受时，用 I 更容易让人听出你的口吻。',
  consumer: '从自己的使用体验说起，别替商家做承诺。',
};

const FACT_KIND_LABEL: Record<FactItem['kind'], string> = {
  number: '数字 / 单位',
  object: '对象 / 名称',
  relation: '关系边界',
  other: '其他',
};

const FACT_KIND_HINT: Record<FactItem['kind'], string> = {
  number: '检查数字有没有漏写，单位和对应的商品还要自己核对。',
  object: '核对商品、活动或其他名称有没有写错。',
  relation: '留意称呼和语气有没有改变双方的关系。',
  other: '写清楚哪一点不能改。',
};

export function StageDeclare() {
  const { state, dispatch, runInspect, inspectStale, cancelPending } = useStore();
  const [bundle, setBundle] = useState(localFixtureBundle);
  const local = state.mode === 'local';
  const [newFact, setNewFact] = useState('');
  const [newKind, setNewKind] = useState<FactItem['kind']>('number');

  useEffect(() => {
    let alive = true;
    fetchFixtures().then((b) => { if (alive) setBundle(b); }).catch(() => { /* 使用本地兜底 */ });
    return () => { alive = false; };
  }, []);

  function addFact() {
    const t = newFact.trim();
    if (!t) return;
    dispatch({ type: 'addFact', text: t, kind: newKind });
    setNewFact('');
  }

  const canProceed = state.sourceText.trim().length > 0 && [...state.sourceText].length <= MAX_SOURCE_CHARS;

  return (
    <div className="stack stack-24 declare-fields">
      {/* ---- 发布身份 ---- */}
      <section className="paper" style={{ padding: 18 }}>
        <div className="stack stack-12">
          <div className="section-head">
            <h2 className="section-title">谁来发帖？</h2>
          </div>

          <div className="choice-group" role="group" aria-label="发布身份">
            {(bundle?.publishers ?? [
              { id: 'brand', label: '品牌官方' },
              { id: 'creator', label: '创作者个人' },
              { id: 'consumer', label: '消费者分享' },
            ]).map((o) => (
              <button
                key={o.id} type="button" className="choice"
                aria-pressed={state.publisher === o.id}
                onClick={() => dispatch({ type: 'setPublisher', value: o.id as PublisherId })}
              >
                {state.publisher === o.id && <CheckMark />}{o.label}
              </button>
            ))}
          </div>
          <p className="field-hint">{PUBLISHER_HINT[state.publisher]}</p>

          <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
            <Checkbox
              checked={state.showPublisherToReader}
              onChange={() => dispatch({ type: 'toggleShowPublisher' })}
            />
            <span style={{ fontSize: 13.5 }}>
              让试读的人看到发帖身份
            </span>
          </label>
        </div>
      </section>

      {/* ---- 面向谁 ---- */}
      <section className="paper" style={{ padding: 18 }}>
        <div className="stack stack-12">
          <div className="section-head">
            <h2 className="section-title">写给谁看？</h2>
          </div>

          {bundle && (
            <>
              <div className="stack stack-8">
                <span className="field-label">读者平时接触多少中文内容？</span>
                <div className="choice-group" role="group" aria-label="读者对中文文化的熟悉程度">
                  {bundle.familiarity.map((o) => (
                    <button key={o.id} type="button" className="choice"
                      aria-pressed={state.familiarity === o.id}
                      onClick={() => dispatch({ type: 'setFamiliarity', value: o.id as FamiliarityId })}>
                      {state.familiarity === o.id && <CheckMark />}{o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="stack stack-8">
                <span className="field-label">阅读场景</span>
                <div className="choice-group" role="group" aria-label="阅读场景">
                  {bundle.scenes.map((o) => (
                    <button key={o.id} type="button" className="choice"
                      aria-pressed={state.scene === o.id}
                      onClick={() => dispatch({ type: 'setScene', value: o.id as SceneId })}>
                      {state.scene === o.id && <CheckMark />}{o.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <details className="declare-option" open={state.audienceNote ? true : undefined}>
            <summary>补充读者背景（选填）</summary>
            <textarea
              id="audience" className="input" rows={2}
              aria-label="读者背景" maxLength={300}
              placeholder="比如，读者喜欢露营，可能没听过「打工人」。"
              value={state.audienceNote}
              onChange={(e) => dispatch({ type: 'setField', key: 'audienceNote', value: e.target.value })}
            />
          </details>
        </div>
      </section>

      {/* ---- 必须保留的信息 ---- */}
      <details className="declare-option fact-options" open={state.activeFixtureId ? true : undefined}>
        <summary>不能改的细节{state.facts.length ? ` · 已填 ${state.facts.length} 项` : '（选填）'}</summary>
        <div className="stack stack-12">
          <div className="section-head">
            <h2 className="section-title">必须保留的信息</h2>
            <span className="tag">{state.facts.length} / 6</span>
          </div>
          <p className="field-hint">
            比如重量、价格，或两个人是什么关系。每写一条，点一次「添加」。
          </p>

          {state.facts.length > 0 && (
            <div className="stack stack-8">
              {state.facts.map((f) => (
                <div key={f.id} className="intent" data-selected={true}>
                  <div className="stack stack-6" style={{ flex: 1, minWidth: 0, padding: '8px 10px' }}>
                    <input
                      className="intent-input"
                      value={f.text}
                      aria-label="编辑必须保留的信息"
                      onChange={(e) => dispatch({ type: 'editFact', id: f.id, text: e.target.value })}
                    />
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      {(['number', 'object', 'relation', 'other'] as FactItem['kind'][]).map((k) => (
                        <button
                          key={k} type="button" className="choice btn-sm"
                          aria-pressed={f.kind === k}
                          onClick={() => dispatch({ type: 'setFactKind', id: f.id, kind: k })}
                        >
                          {FACT_KIND_LABEL[k]}
                        </button>
                      ))}
                      {f.demoPreset && <span className="tag tag-demo">演示设定</span>}
                    </div>
                    <p className="field-hint">{FACT_KIND_HINT[f.kind]}</p>
                  </div>
                  <button
                    type="button" className="btn btn-ghost btn-sm"
                    onClick={() => dispatch({ type: 'removeFact', id: f.id })}
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
          )}

          {state.facts.length < 6 && (
            <div className="stack stack-8">
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="input" style={{ flex: 1, minWidth: 200 }}
                  placeholder="例如：单人帐篷净重 1.8 kg"
                  value={newFact}
                  aria-label="新增必须保留的信息"
                  onChange={(e) => setNewFact(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addFact(); } }}
                />
                <button type="button" className="btn btn-sm" onClick={addFact} disabled={!newFact.trim()}>
                  添加
                </button>
              </div>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="field-hint">类别：</span>
                {(['number', 'object', 'relation', 'other'] as FactItem['kind'][]).map((k) => (
                  <button
                    key={k} type="button" className="choice btn-sm"
                    aria-pressed={newKind === k}
                    onClick={() => setNewKind(k)}
                  >
                    {FACT_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="field-hint" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
            这里只核对文案。商品规格和价格请另行核实。
          </p>
        </div>
      </details>

      {/* ---- 可以调整的部分 ---- */}
      {!local && state.adjustable.length > 0 && (
        <section className="paper" style={{ padding: 18 }}>
          <div className="stack stack-12">
            <div className="section-head">
              <h2 className="section-title">可以调整的部分</h2>
              <span className="field-hint">勾选允许改动的部分，取消勾选表示想保留原样。</span>
            </div>
            <div className="stack stack-8">
              {state.adjustable.map((a) => (
                <label key={a.id} className="row" style={{ gap: 8, cursor: 'pointer' }}>
                  <Checkbox
                    checked={a.allowed}
                    onChange={() => dispatch({ type: 'toggleAdjustable', id: a.id })}
                  />
                  <span style={{ fontSize: 13.5 }}>{a.label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---- 已有英文初稿 ---- */}
      {!local && <details className="declare-option" open={state.activeFixtureId || state.draftEnglish.trim() ? true : undefined}>
        <summary>使用自己的英文初稿（选填）</summary>
        <div className="stack stack-12">
          <div className="section-head">
            <h2 className="section-title">已有英文初稿</h2>
            <span className="field-hint">选填</span>
          </div>
          <p className="field-hint">
            勾选后，确认原意就可以用自己的英文稿试读。
          </p>
          <textarea
            id="draft" className="input" rows={3} maxLength={1200}
            style={{ fontFamily: 'var(--font-mono)' }}
            aria-label="英文初稿" placeholder="把你写好的英文贴在这里。"
            value={state.draftEnglish}
            onChange={(e) => dispatch({ type: 'setField', key: 'draftEnglish', value: e.target.value })}
          />
          {state.draftEnglish.trim() && (
            <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
              <Checkbox
                checked={state.useDraftEnglish}
                onChange={() => dispatch({ type: 'toggleUseDraft' })}
              />
              <span style={{ fontSize: 13.5 }}>
                用这版英文试读
              </span>
            </label>
          )}
        </div>
      </details>}

      <div className="declare-next">
        <p className="field-hint">{newFact.trim() ? '请在「不能改的细节」里点「添加」保存这条信息，或清空输入框。'
          : canProceed ? local ? '下一步，确认你最想保留的意思。' : '下一步，看看哪些词容易让读者会错意。'
          : state.sourceText.trim() ? '把上方的当前中文稿缩短到字数上限内，就可以继续。'
            : '先在上方的当前中文稿填入原句，就可以继续。'}</p>
        <div className="row-between">
        <button type="button" className="btn btn-ghost" onClick={() => { cancelPending(); dispatch({ type: 'goScreen', screen: 'hall' }); }}>
          返回申报大厅
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canProceed}
          onClick={() => {
            if (newFact.trim()) {
              const opts=document.querySelector<HTMLDetailsElement>('.fact-options');
              if(opts) {opts.open=true;opts.querySelector<HTMLInputElement>('input[aria-label="新增必须保留的信息"]')?.focus();}
              return;
            }
            dispatch({ type: 'goStage', stage: 'inspect' });
            if (!local && (state.inspect.phase === 'idle' || inspectStale)) runInspect();
          }}
        >
          {local ? '下一步：确认原意' : '下一步：语境查验'}
        </button>
        </div>
      </div>
    </div>
  );
}
