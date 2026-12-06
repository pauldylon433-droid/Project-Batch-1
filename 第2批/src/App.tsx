/** 应用骨架：固定门头 + 三个界面路由 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '@/state/store';
import { DeclarationHall } from '@/screens/DeclarationHall';
import { StageDeclare } from '@/screens/StageDeclare';
import { StageInspect } from '@/screens/StageInspect';
import { StageStrategy } from '@/screens/StageStrategy';
import { StageReading } from '@/screens/StageReading';
import { SelfCheck } from '@/screens/SelfCheck';
import { Passport } from '@/screens/Passport';
import { CoverPage } from '@/screens/CoverPage';
import { TextComparison } from '@/components/TextComparison';
import { CheckMark } from '@/components/CheckMark';
import { Brand } from '@/components/Brand';
import { KanshanMotion, useMotion } from '@/components/KanshanMotion';
import { GuideButton, type HallDestination } from '@/components/VisitorGuide';
import { CITY_ORDER, CITIES, fixtureCity } from '@/components/Itinerary';
import type { Scene } from '@/mail/store';
import { clearAllLocalData, hasLocalData, loadCoverSkip, saveCoverSkip } from '@/services/storage';
import { fetchHealth, type HealthInfo } from '@/services/api';
import type { StageId } from '@/types';

const STAGES: { id: StageId; no: string; label: string }[] = [
  { id: 'declare', no: '01', label: '场景申报' },
  { id: 'inspect', no: '02', label: '语境查验' },
  { id: 'strategy', no: '03', label: '选择表达' },
  { id: 'reading', no: '04', label: '试读与修订' },
];

const HEADINGS = {
  declare: ['谁来发，给谁看？', '核对原文，选好发帖人和读者。如果默认选项合适，可以直接继续。'],
  inspect: ['哪层意思不能丢？', '勾选想保留的意思。遇到容易误读的词，补一句背景，再单独复查。'],
  strategy: ['这句话，用英文怎么说？', '挑一版最贴近原意的英文，或用自己的译稿。选好后还能改。'],
  reading: ['只看英文，能读懂多少？', '把读者复述和原意逐项对照。修订后可再试读，满意就领取文化通行证。'],
} as const;

const trialCity = () => CITY_ORDER.find(id => window.location.hash === '#hall/try/' + id);

export function App({ fromCity }: { fromCity?: Scene }) {
  const { state, dispatch, currentEnglish, intentList, readingStale, strategiesStale, inspectStale, cancelPending } = useStore();
  const [origin, setOrigin] = useState(fromCity);
  const [tryCity, setTryCity] = useState(trialCity);
  const city = fixtureCity(state.activeFixtureId);
  const local = state.mode === 'local';
  const bilingual = !!currentEnglish.trim();
  const previousFocus = useRef<HTMLElement | null>(null);
  const gateRef = useRef<HTMLElement>(null);
  const { reduced: reduceMotion, toggle: toggleMotion } = useMotion();
  const [destination, setDestination] = useState<HallDestination | null>(() =>
    window.location.hash === '#hall/own' ? 'own' : window.location.hash === '#hall/samples' ? 'samples' : null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [probing, setProbing] = useState<'idle' | 'checking' | 'failed'>('idle');
  const [hasDraft, setHasDraft] = useState(false);

  // 同步读取偏好：在首帧前决定是否显示封面，避免已选择跳过的人看到闪现
  const [coverSkipPref, setCoverSkipPref] = useState(() => loadCoverSkip());
  const [showCover, setShowCover] = useState(() => window.location.hash === '#cover' ||
    (!loadCoverSkip() && !/^#hall(?:\/|$)/.test(window.location.hash)));
  // 区分「首次自动展示」与「顶部按钮手动重开」
  const [coverReopened, setCoverReopened] = useState(false);

  // A new stage starts at its heading; viewing the cover preserves the scroll position.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!showCover) document.getElementById('app-main')?.focus({ preventScroll: true });
  }, [state.screen, state.stage, state.mode]);

  function closeCover() {
    if (window.location.hash === '#cover') window.history.replaceState(null, '', window.location.href.split('#')[0]);
    setShowCover(false);
    setCoverReopened(false);
    setHasDraft(hasLocalData());
  }

  function enterHallAt(where: HallDestination | null, via?: Scene) {
    cancelPending();
    if (via) setOrigin(via);
    setDestination(where);
    dispatch({ type: 'goScreen', screen: 'hall' });
    closeCover();
  }

  const wasCovered = useRef(showCover);
  useLayoutEffect(() => {
    if (!showCover && destination && state.screen === 'hall') {
      const target = document.getElementById(destination === 'own' ? 'src' : 'hall-levels');
      target?.focus({ preventScroll: true });
      const section = destination === 'own' ? document.getElementById('hall-own') : target;
      if (section) {
        // Closing the cover can add a second row of header controls at phone widths.
        const headerHeight = gateRef.current?.offsetHeight ?? 0;
        window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - headerHeight - 14, behavior: 'instant' });
      }
      setDestination(null);
    } else if (wasCovered.current && !showCover) {
      const target = previousFocus.current?.isConnected ? previousFocus.current : document.getElementById('app-main');
      target?.focus({ preventScroll: true });
    }
    wasCovered.current = showCover;
  }, [showCover, destination, state.screen]);

  function openCover() {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setCoverReopened(true);
    setShowCover(true);
  }

  useEffect(() => {
    const followLink = () => {
      if (window.location.hash === '#cover') openCover();
      if (window.location.hash === '#hall') enterHallAt(null);
      if (window.location.hash === '#hall/own') enterHallAt('own');
      if (window.location.hash === '#hall/samples') enterHallAt('samples');
      const trial = trialCity();
      if (trial) { enterHallAt(null, trial); setTryCity(trial); }
    };
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, [dispatch, cancelPending]);

  useEffect(() => {
    const gate = gateRef.current;
    if (!gate) return;
    const updateHeight = () => document.documentElement.style.setProperty('--gate-height', `${gate.offsetHeight}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(gate);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => setHealth(null));
    setHasDraft(hasLocalData());
  }, [state.screen]);

  function clearLocal() {
    if (!window.confirm('清除本机的文案草稿、读者来信和邀请、跟单样单及回执、关卡进度与封面偏好？如需留档，请先导出。此操作不可撤销。')) return;
    cancelPending();
    clearAllLocalData();
    dispatch({ type: 'resetAll' });
    setHasDraft(false);
    setCoverSkipPref(false);
  }

  const stageDone: Record<StageId, boolean> = {
    declare: state.sourceText.trim().length > 0 && (state.stage !== 'declare' || !!state.lastStrategies),
    inspect: intentList.length > 0 && !inspectStale && (state.stage === 'strategy' || state.stage === 'reading' || !!state.lastStrategies),
    strategy: Boolean(state.strategyKey || state.useDraftEnglish) && !strategiesStale,
    reading: state.reading.phase === 'ready' && state.reading.data.status === 'ok' && !readingStale,
  };
  const reachable: Record<StageId, boolean> = {
    declare: true,
    inspect: !!state.sourceText.trim() && [...state.sourceText].length <= 600,
    strategy: (!!state.lastInspect && intentList.length > 0) || !!state.lastStrategies || state.useDraftEnglish,
    reading: !!currentEnglish.trim() || state.snapshots.length > 0,
  };
  if (!state.activeFixtureId && !local) {
    reachable.strategy = reachable.inspect && !!state.lastInspect && intentList.length > 0;
    reachable.reading = reachable.strategy && reachable.reading;
  }
  const stageIndex = STAGES.findIndex(item => item.id === state.stage);
  const stages = local ? STAGES.map((s,i)=>({...s, label:['场景申报','确认原意','写英文','核对文案'][i]})) : STAGES;
  if (local) {
    for (const [i,s] of stages.entries()) {
      stageDone[s.id] = i < state.selfThrough;
      if (i > 1) reachable[s.id] = reachable.inspect && i <= state.selfThrough;
    }
  }
  const heading = local ? {
    declare:HEADINGS.declare,
    inspect:['哪层意思最重要？', '把你最在意的意思写下来。没有特别要强调的，就按整句原意继续。'],
    strategy:['换成英文，你想怎么说？', '对照原意写一版英文。现在还写不出来，可以先整理中文待译单。'],
    reading:bilingual ? ['两种说法，意思还一样吗？','对照中文读一遍英文，点选要改的句子。核对后就能领文化通行证。']
      : ['动笔翻译前，再看一眼。','核对中文和想保留的意思。下一步可以复制或导出待译单。'],
  }[state.stage] : HEADINGS[state.stage];
  function changeMethod() {
    cancelPending();
    if (local) {
      dispatch({type:'setMode',value:'live'});
      dispatch({type:'goStage',stage:'declare'});
    } else dispatch({type:'continueLocally',english:currentEnglish,meaning:intentList.map(i=>i.label).join('、')});
  }

  return (
    <div className={reduceMotion ? 'no-motion' : undefined} onClickCapture={event => {
      const button = (event.target as Element).closest('button');
      if (!button?.matches('.btn, .stage-item, .self-link, .proof-lines button') || button.closest('.proof-edit')) return;
      const draft = event.currentTarget.querySelector<HTMLTextAreaElement>('.proof-edit[data-dirty=true] textarea');
      if (!draft || draft.closest('[inert]') || button.closest('[role=dialog]')) return;
      event.stopPropagation();
      event.preventDefault();
      draft.focus();
      draft.scrollIntoView({block:'center'});
    }}>
      {showCover && (
        <CoverPage
          skip={coverSkipPref}
          setSkip={value => { saveCoverSkip(value); setCoverSkipPref(value); }}
          reduceMotion={reduceMotion}
          toggleMotion={toggleMotion}
          reopened={coverReopened}
          onDismiss={closeCover}
          onStart={where => enterHallAt(where, 'guangzhou')}
        />
      )}
      <div className="app-frame" inert={showCover || undefined} aria-hidden={showCover || undefined}>
      <header className="gate" ref={gateRef}>
        <div className="gate-inner">
          <button type="button" className="gate-mark" onClick={openCover} title="查看封面"
            aria-label={state.screen === 'hall' ? '梗海关首页' : '查看封面'}><Brand/></button>
          <nav className="gate-tools" aria-label="站点操作">
            <GuideButton className="gate-btn" onStart={enterHallAt}/>
            {state.screen === 'hall' ? <button type="button" className="gate-btn" onClick={openCover}>查看封面</button> :
              <button type="button" className="gate-btn" onClick={() => enterHallAt(null, city)}>申报大厅</button>}
            <details className="desk-settings" onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }} onKeyDown={event => {
              if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); }
            }}>
            <summary aria-label="动效与本地数据" title="动效与本地数据">•••</summary>
            <div>
            <button
              type="button"
              className="gate-btn"
              aria-pressed={reduceMotion}
              onClick={toggleMotion}
              title="切换刘看山和页面动效"
            >
              {reduceMotion ? '恢复动效' : '减少动效'}
            </button>
            {(hasDraft || !!state.sourceText || !!state.background || !!state.draftEnglish) && (
              <button type="button" className="gate-btn" onClick={clearLocal} title="清除本机草稿、关卡进度与封面偏好">
                清除本地数据
              </button>
            )}
            </div>
            </details>
          </nav>
        </div>
        <div className="belt" aria-hidden="true" />
      </header>

      <main className="shell" id="app-main" tabIndex={-1}>
        {state.screen === 'hall' && <DeclarationHall fromCity={origin} tryCity={tryCity} onOpened={() => {
          setTryCity(undefined);
          // Consume once. Reloading or going back must not restart a practice session.
          window.history.replaceState(null, '', '#hall');
        }}/>}

        {state.screen === 'bench' && (
          <div className="bench">
            <aside className="bench-aside">
              <div className="paper" style={{ padding: 14 }}>
                <div className="stack stack-8">
                  <span className="eyebrow">{city ? CITIES[city].name + '示例 · ' + CITIES[city].title : state.activeFixtureId ? '网络梗示例' : '我的申报'}</span>
                  <nav className="stage-nav" aria-label="查验步骤">
                    {stages.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="stage-item"
                        aria-current={state.stage === s.id ? 'step' : undefined}
                        aria-label={stageDone[s.id] ? s.label + '，已完成' : s.label}
                        data-done={stageDone[s.id]}
                        disabled={state.stage !== s.id && !reachable[s.id]}
                        onClick={() => dispatch({ type: 'goStage', stage: s.id })}
                      >
                        <span className="stage-no" aria-hidden="true">{stageDone[s.id] ? <CheckMark /> : s.no}</span>
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </nav>
                </div>
              </div>

              <details className="paper bench-mode" style={{ padding: 14 }}>
                <summary>{local ? '本地自查 · 不用额度' : state.mode === 'live' ? '知乎 AI 辅助 · 使用额度' : '预设演示 · 不用额度'}</summary>
                <div className="stack stack-8">
                  {state.activeFixtureId && <>
                  <div className="choice-group" role="group" aria-label="处理方式">
                    <button
                      type="button" className="choice btn-sm"
                      aria-pressed={state.mode === 'live'}
                      disabled={state.mode !== 'live' && !health?.livePipeline}
                      onClick={() => { if (state.mode !== 'live') { cancelPending(); dispatch({ type: 'setMode', value: 'live' }); } }}
                    >
                      知乎实时查验
                    </button>
                    <button
                      type="button" className="choice btn-sm"
                      aria-pressed={state.mode === 'demo'}
                      onClick={() => { if (state.mode !== 'demo') { cancelPending(); dispatch({ type: 'setMode', value: 'demo' }); } }}
                    >
                      预设演示
                    </button>
                  </div>
                  <p className="field-hint">切换方式会清空查验和试读结果，保留输入的文案。</p>
                  </>}
                  <p className="field-hint">
                    {local ? '英文由你填写。这里能核对数字和改动，不能自动翻译或模拟试读。' : state.mode === 'live'
                      ? '知乎搜索提供语境，知乎直答改写和模拟试读。文案不会自动发布。'
                      : '示例使用预先写好的反馈。想换一句话？点「试我的文案」。'}
                  </p>
                  {!state.activeFixtureId && state.stage !== 'declare' && (!local || health?.livePipeline) && <>
                    <p className="field-hint">切换后保留当前文案，原来的查验和试读结果不再使用。</p>
                    <button className="btn btn-sm" onClick={changeMethod}>{local ? '用知乎 AI 重新查验' : '改用本地自查'}</button>
                  </>}
                  {state.activeFixtureId && <button className="btn btn-sm" onClick={() => enterHallAt('own', city)}>试我的文案</button>}
                </div>
              </details>

              {(inspectStale || strategiesStale || readingStale) && (
                <div className="paper" style={{ padding: 12, borderColor: 'var(--stamp)' }}>
                  <p style={{ fontSize: 13, color: 'var(--stamp)' }}>
                    稿件或设置有变化，请更新
                    {[inspectStale && '语境查验', strategiesStale && '英文改写', readingStale && '试读'].filter(Boolean).join('、')}。
                  </p>
                </div>
              )}
            </aside>

            <section className={state.stage === 'declare' ? 'declare-workspace' : undefined}>
              <header className="declare-opening">
                <div><small>{stages[stageIndex].no} / 04　{stages[stageIndex].label}</small>
                  <h1>{heading[0]}</h1><p>{heading[1]}</p></div>
                {state.stage === 'declare' && <KanshanMotion pose="read" alt="刘看山在核对申报单"/>}
              </header>
              {!state.activeFixtureId && state.stage==='declare' && <div className="author-method">
                <p><strong>{local ? '本地自查' : '知乎 AI 辅助'}</strong>
                  {local ? '英文由你填写，不用知乎额度。' : '点下一步后，知乎会分析你的文案，不会发布。'}</p>
                {(!local || health?.livePipeline) && <button className="self-link" onClick={changeMethod}>
                  {local ? '改用知乎 AI' : '改用本地自查'}</button>}
                {local && !health?.livePipeline && !health?.staticOnly && <button className="self-link"
                  disabled={probing === 'checking'} onClick={async ()=>{
                    setProbing('checking');
                    const h = await fetchHealth({refresh:true});
                    setHealth(h);
                    setProbing(h.livePipeline ? 'idle' : 'failed');
                  }}>{probing === 'checking' ? '正在检查…' : probing === 'failed' ? '知乎未连接，点此重试' : '检查知乎连接'}</button>}
              </div>}
              {(!local || state.stage === 'declare') && <TextComparison key={state.stage} />}
              {state.stage === 'declare' && <StageDeclare />}
              {local && state.stage!=='declare' && <SelfCheck key={state.stage}/>}
              {!local && state.stage === 'inspect' && <StageInspect />}
              {!local && state.stage === 'strategy' && <StageStrategy />}
              {!local && state.stage === 'reading' && <StageReading />}
            </section>
          </div>
        )}

        {state.screen === 'passport' && <Passport onStart={where => enterHallAt(where, city)}/>}
      </main>

      <footer className="shell app-footer">
        <p>梗海关 Context Customs<span>知乎黑客松 S3「AI × 出海」参赛作品</span></p>
        <p><a href="https://hackathon-s3.event.zhihu.com/" target="_blank" rel="noopener noreferrer">刘看山形象来源 · 知乎黑客松官方资源 ↗</a>
          <span>文案由你决定是否发布</span></p>
      </footer>
      </div>
    </div>
  );
}
