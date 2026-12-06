import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '@/state/store';
import type { Finding } from '@/types';
import { SentenceProof, readerByline } from './SentenceProof';
import '@/styles/text-comparison.css';

const SOURCE_FOCUS_EVENT = 'mhg:source-focus';
export const MAX_SOURCE_CHARS = 600;

type SourceFocus = { span: string; findingId?: string };

/** Bring the matching passage into view without sending another request. */
export function focusSourceSpan(span: string, findingId?: string) {
  document.dispatchEvent(new CustomEvent<SourceFocus>(SOURCE_FOCUS_EVENT, { detail: { span, findingId } }));
}

function SourceText({ value, span }: { value: string; span?: string }) {
  if (!span || !value.includes(span)) return <p className="comparison-text">{value || '请填写中文稿'}</p>;
  const parts = value.split(span);
  return (
    <p className="comparison-text">{parts.map((part, i) => (
      <Fragment key={i}>
        {i > 0 && <mark data-source-match tabIndex={i === 1 ? -1 : undefined}>{span}</mark>}
        {part}
      </Fragment>
    ))}</p>
  );
}

function FindingContext({ finding }: { finding: Finding }) {
  return (
    <div className="comparison-details">
      {!!finding.readings.length && <p>可能的理解 · {finding.readings.join(' / ')}</p>}
      {finding.missing && <p>缺少的背景 · {finding.missing}</p>}
      {!!finding.refs.length && <p>对应依据 · {finding.refs.map((no) => `[${no}]`).join(' ')}</p>}
    </div>
  );
}

export function TextComparison() {
  const {
    state, dispatch, currentEnglish, currentStrategy, visibleGloss, intentList,
    inspectStale, strategiesStale, passportReading, latestSnapshot,
  } = useStore();
  const [focus, setFocus] = useState<SourceFocus | null>(null);
  const source = useRef<HTMLDivElement>(null);
  const originalSource = state.originalSourceText || state.sourceText;
  const originalEnglish = state.originalDraftEnglish || state.draftEnglish;
  const sourceEdited = originalSource !== state.sourceText;
  const sourceLength = [...state.sourceText].length;
  const inspect = state.lastInspect;
  const historyInspect = inspectStale || state.inspect.phase !== 'ready' || state.inspect.data.status !== 'ok';
  const found = inspect?.findings.find((item) => focus?.findingId ? item.id === focus.findingId : item.span === focus?.span);
  const currentReading = passportReading?.readerInput;
  const isDeclaring = state.stage === 'declare';

  useEffect(() => {
    const onSourceFocus = (event: Event) => setFocus((event as CustomEvent<SourceFocus>).detail);
    document.addEventListener(SOURCE_FOCUS_EVENT, onSourceFocus);
    return () => document.removeEventListener(SOURCE_FOCUS_EVENT, onSourceFocus);
  }, []);

  useLayoutEffect(() => {
    if (!focus || !source.current) return;
    const target = source.current.querySelector<HTMLElement>('[data-source-match]') ?? source.current;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }, [focus]);

  const readingEnglish = currentReading?.englishText || currentEnglish;
  const readerGloss = currentReading ? currentReading.visibleGloss : (state.includeGlossForReader ? visibleGloss : null);
  const proof = (english: string) => <SentenceProof source={originalSource} english={english}
    byline={readerByline(state.publisher, state.showPublisherToReader)} body={readerGloss ?? ''}
    onSave={value => dispatch({ type: 'setEditedEnglish', value })}/>;

  return (
    <section className="paper text-comparison" aria-labelledby="text-comparison-title">
      <header className="comparison-mast"><h2 id="text-comparison-title" className="section-title">{isDeclaring ? '核对你的输入' : '文案对照'}</h2>
        <span>{isDeclaring || !readingEnglish ? '原稿' : '中英对照'}</span></header>
      <div className="comparison-grid">
        {isDeclaring ? (
          <>
            <div className="comparison-column">
              <h3>最初输入的中文</h3>
              <SourceText value={originalSource} />
            </div>
            <div className="comparison-column">
              <label htmlFor="comparison-source-edit">当前中文稿</label>
              <textarea
                id="comparison-source-edit" className="input" rows={3} value={state.sourceText}
                maxLength={MAX_SOURCE_CHARS * 2} aria-describedby="comparison-source-count"
                aria-invalid={sourceLength > MAX_SOURCE_CHARS || undefined}
                onChange={(event) => dispatch({ type: 'setField', key: 'sourceText', value: event.target.value })}
              />
              <p id="comparison-source-count" className={`counter${sourceLength > MAX_SOURCE_CHARS ? ' counter-over' : ''}`}>
                {sourceLength} / {MAX_SOURCE_CHARS} 字符
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="comparison-column comparison-source" tabIndex={-1} ref={source}>
              <h3>{sourceEdited ? '当前中文稿' : '中文原文'}</h3>
              <SourceText value={state.sourceText} span={focus?.span} />
              {focus && (!focus.span || !state.sourceText.includes(focus.span)) && (
                <p className="field-hint" role="status">当前稿中找不到这处原文。请核对修改记录。</p>
              )}
              {sourceEdited && (
                <details className="comparison-details">
                  <summary>展开最初输入的中文</summary>
                  <SourceText value={originalSource} />
                </details>
              )}
              {state.stage === 'reading' && !!intentList.length && (
                <div className="comparison-details">
                  <p className="field-hint">希望保留的意思</p>
                  <ul>{intentList.map((item) => <li key={item.id}>{item.label}</li>)}</ul>
                </div>
              )}
            </div>
            <div className="comparison-column">
              {state.stage === 'inspect' && (
                <>
                  <h3>{found ? '这处疑问' : '查验结果'}</h3>
                  {inspect && historyInspect && <p className="field-hint">上次查验结果</p>}
                  {found ? <FindingContext finding={found} /> : inspect?.understanding?.summary
                    ? <p className="comparison-text">{inspect.understanding.summary}</p>
                    : <p className="field-hint">{inspect ? '在下方查看值得处理的地方。' : '完成查验后，这里会显示结果。'}</p>}
                </>
              )}
              {state.stage === 'strategy' && (
                <>
                  <h3>{currentEnglish ? '已选英文' : '英文稿'}</h3>
                  {currentEnglish
                    ? proof(currentEnglish)
                    : <p className="field-hint">等待选择英文表达</p>}
                  {currentStrategy && !state.useDraftEnglish && (strategiesStale || state.strategies.phase !== 'ready' || state.strategies.data.status !== 'ok') && (
                    <p className="field-hint">沿用上次生成的表达</p>
                  )}
                  {currentStrategy && !state.useDraftEnglish && !!currentStrategy.backTranslation && currentEnglish === currentStrategy.english && (
                    <div className="comparison-details">
                      <p className="field-hint">中文回译</p>
                      <p className="comparison-text">{currentStrategy.backTranslation}</p>
                    </div>
                  )}
                  {currentStrategy && !state.useDraftEnglish && !!currentStrategy.tradeoff.length && currentEnglish === currentStrategy.english && (
                    <div className="comparison-details"><p className="field-hint">本版取舍</p><ul>{currentStrategy.tradeoff.map((item, i) => <li key={i}>{item}</li>)}</ul></div>
                  )}
                </>
              )}
              {state.stage === 'reading' && (
                <>
                  <h3>{currentReading ? '本次送读的英文' : '当前待试读英文'}</h3>
                  {readingEnglish
                    ? proof(readingEnglish)
                    : <p className="field-hint">等待选择英文表达</p>}
                  {readerGloss && <p className="comparison-text comparison-details">随文解释 · {readerGloss}</p>}
                  {currentReading?.visiblePublisher && <p className="field-hint">读者看到的发布身份 · {currentReading.visiblePublisher}</p>}
                  <p className="field-hint">
                    读者设置 · {{ none: '几乎不了解中文文化', some: '看过一些中文内容', high: '长期接触中文社区' }[state.familiarity]}
                    {' · '}{{ social: '社交短帖', friends: '朋友聊天', brand: '轻量品牌表达' }[state.scene]}
                  </p>
                  {passportReading && (
                    <div className="comparison-details">
                      <p className="field-hint">{passportReading.provider === 'demo' ? '演示样例 · 整稿复述' : '本次 AI 模拟读者复述 · 整稿'}</p>
                      <p lang="en" className="comparison-text">{passportReading.reading.understood}</p>
                    </div>
                  )}
                  {!passportReading && latestSnapshot && (
                    <details className="comparison-details" open>
                      <summary>上次试读 · {latestSnapshot.versionLabel}</summary>
                      <p lang="en" className="comparison-text comparison-english">{latestSnapshot.englishText}</p>
                      {latestSnapshot.visibleGloss && <p className="comparison-text">当时的随文解释 · {latestSnapshot.visibleGloss}</p>}
                      <p className="field-hint">上次的读者复述</p>
                      <p lang="en" className="comparison-text">{latestSnapshot.reading.understood}</p>
                    </details>
                  )}
                </>
              )}
              {!!originalEnglish.trim() && originalEnglish !== currentEnglish && (
                <details className="comparison-details" open={state.stage === 'strategy' && !!currentEnglish ? true : undefined}>
                  <summary>查看最初的英文初稿</summary>
                  <p lang="en" className="comparison-text comparison-english">{originalEnglish}</p>
                </details>
              )}
            </div>
          </>
        )}
      </div>
      {(state.facts.length > 0 || ((state.stage === 'declare' || state.stage === 'inspect') && state.background.trim())) && (
        <dl className="comparison-notes">
          {(state.stage === 'declare' || state.stage === 'inspect') && state.background.trim() && (
            <div><dt>背景说明</dt><dd className="comparison-text">{state.background}</dd></div>
          )}
          {state.facts.length > 0 && (
            <div><dt>必须保留的信息</dt><dd><ul>{state.facts.map((fact) => <li key={fact.id}>{fact.text}</li>)}</ul></dd></div>
          )}
        </dl>
      )}
      {isDeclaring && originalEnglish.trim() && (
        <details className="comparison-details">
          <summary>查看英文初稿</summary>
          <p lang="en" className="comparison-text comparison-english">{originalEnglish}</p>
        </details>
      )}
    </section>
  );
}
