/** 界面一：申报大厅 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '@/state/store';
import { fetchFixtures, fetchHealth, localFixtureBundle, type FixtureBundle, type HealthInfo } from '@/services/api';
import { draftInMemory, loadProgress } from '@/services/storage';
import { KanshanMotion } from '@/components/KanshanMotion';
import { CheckMark } from '@/components/CheckMark';
import { MailLead } from '@/mail/Stories';
import { CITIES, CITY_ORDER, fixtureCity } from '@/components/Itinerary';
import type { Scene } from '@/mail/store';
import { BenchMail } from '@/mail/Mailbox';
import { SentenceProof, readerByline } from '@/components/SentenceProof';
import type { PublisherId, FactItem } from '@/types';

/**
 * V3 品牌场景的预设申报内容。
 * 与 shared/brand-fixtures.mjs 中的演示设定保持一致，全部为原创虚构素材。
 */
const FIXTURE_PRESETS: Record<string, { publisher: PublisherId; background: string; facts: FactItem[] }> = {
  'sz-outdoor': {
    publisher: 'brand',
    background: '深圳本地的轻户外装备品牌，主要客户是周末想出城透气的上班族。这条是品牌官方账号发的英文短帖。',
    facts: [
      { id: 'sz-f1', text: '单人帐篷净重 1.8 kg', kind: 'number', demoPreset: true },
      { id: 'sz-f2', text: '说话的是品牌，不是某个员工个人', kind: 'relation', demoPreset: true },
    ],
  },
  'gz-dimsum': {
    publisher: 'brand',
    background: '广州的广式点心品牌，想向英语读者介绍早茶这种「一起慢慢吃、慢慢聊」的体验。这条是品牌官方账号发的英文短帖。',
    facts: [
      { id: 'gz-f1', text: '早茶是上午的餐饮场景，不是下午茶', kind: 'object', demoPreset: true },
      { id: 'gz-f2', text: '「搭子」只是一起吃这一顿的伙伴，不是交友或约会', kind: 'relation', demoPreset: true },
    ],
  },
  'fs-home': {
    publisher: 'brand',
    background: '佛山的家居品牌，主要客户住在面积不大的城市公寓里。这条是品牌官方账号发的英文短帖，只表达态度，不介绍具体商品。',
    facts: [
      { id: 'fs-f1', text: '这条不提任何具体尺寸、材质或价格', kind: 'object', demoPreset: true },
      { id: 'fs-f2', text: '「有排面」是生活氛围，不是商品功能承诺', kind: 'relation', demoPreset: true },
    ],
  },
};

const SCENE_IMAGES = Object.fromEntries(CITY_ORDER.map(id => [CITIES[id].fixture, CITIES[id].image]));

export function DeclarationHall({ fromCity, tryCity, onOpened }: {
  fromCity?: Scene; tryCity?: Scene; onOpened: () => void;
}) {
  const { state, dispatch, runInspect, cancelPending, currentEnglish, intentList } = useStore();
  const [bundle, setBundle] = useState<FixtureBundle>(localFixtureBundle);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    fetchFixtures().then((b) => { if (alive) { setBundle(b); setLoadError(null); } })
      .catch((e: Error) => { if (alive) setLoadError(e.message); });
    fetchHealth().then((h) => { if (alive) setHealth(h); }).catch(() => { /* 状态条降级显示 */ });
    setDone(loadProgress());
    return () => { alive = false; };
  }, []);

  const maxChars = bundle.maxSourceChars ?? 600;
  const charCount = [...state.sourceText].length;
  const over = charCount > maxChars;
  const canSubmit = state.sourceText.trim().length > 0 && !over;
  // A past limit is a warning. A user-initiated retry is the only way to
  // detect restored quota. Entering step one does not call the model.
  const liveReady = !!health?.livePipeline;
  const zhidaWarning = health?.availability?.zhida;
  const searchWarning = health?.availability?.zhihuSearch;
  const healthMessage = health?.diagnostic ?? zhidaWarning ?? searchWarning;
  const retryTime = healthMessage?.retryAt ? Date.parse(healthMessage.retryAt) : NaN;
  const from = fromCity ? CITIES[fromCity] : null;
  const opened = useRef(false);

  useLayoutEffect(() => {
    if (!tryCity || opened.current) return;
    const fixture = bundle.primaryFixtures.find(f => f.id === CITIES[tryCity].fixture);
    if (!fixture) return;
    opened.current = true;
    onOpened();
    openFixture(fixture.id, fixture.sourceText);
  }, [tryCity]);

  async function refreshHealth() {
    setCheckingHealth(true);
    try {
      setHealth(await fetchHealth({ refresh: true }));
    } finally {
      setCheckingHealth(false);
    }
  }

  function openFixture(id: string, sourceText: string) {
    cancelPending();
    // 内置关卡默认走演示样例，可在工作台切换为真实处理
    // V3：品牌场景带入预设的发布身份、背景与演示事实，并显式标注为演示设定
    const preset = FIXTURE_PRESETS[id];
    dispatch({
      type: 'loadFixture', id, sourceText, mode: 'demo',
      preset: preset ? {
        publisher: preset.publisher,
        background: preset.background,
        facts: preset.facts,
      } : undefined,
    });
    runInspect({
      sourceText, mode: 'demo',
      background: preset?.background ?? '',
      publisher: preset?.publisher ?? 'brand',
      facts: preset?.facts ?? [],
      familiarity: state.familiarity, scene: state.scene,
      intentList: [], acceptedSources: [], strategyKey: null, finalEnglish: null,
      audienceNote: '', showPublisherToReader:false, publisherLabel:null, draftEnglish:null,
      adjustable:[], readingIssues:[], visibleGloss:null, includeGlossForReader:false,
    });
  }

  /** 平滑滚动到目标区块；减去固定门头高度，避免标题/输入框被遮挡 */
  function scrollToId(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    const gate = document.querySelector('.gate') as HTMLElement | null;
    const offset = (gate?.offsetHeight ?? 0) + 12;
    const top = el.getBoundingClientRect().top + window.scrollY - offset;
    const reduce = document.querySelector('.no-motion')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    // 跳转后把焦点交给目标区，保证键盘用户同步
    const focusable = id === 'hall-levels' ? el : el.querySelector<HTMLElement>('#src');
    focusable?.focus({ preventScroll: true });
  }

  const liveDefault = liveReady && !zhidaWarning && state.mode !== 'local';
  function submitOwn() {
    if (!canSubmit) { document.getElementById('src')?.focus(); return; }
    cancelPending();
    if (!liveDefault && state.mode !== 'local') {
      dispatch({type:'continueLocally', english:currentEnglish, meaning:intentList.map(i => i.label).join('、')});
    } else if (liveDefault) dispatch({ type: 'setMode', value: 'live' });
    dispatch({ type: 'startOwn' });
  }

  return (
    <div className="stack stack-28 declaration-hall">
      <section className="hall-editorial">
        <div className="hall-hero-text">
          <p className="cover-location"><i aria-hidden="true"/>申报大厅</p>
          <h1>今天，<span>寄哪一句<i>？</i></span></h1>
          <p className="hall-lead">去三座城市拆信，看看同一句话能被读出几种意思。<br/>也可以从自己的文案开始，或用示例练一遍。</p>
          <div className="hall-cta">
            <button type="button" className="btn btn-primary" onClick={() => scrollToId('hall-own')}>
              试我的文案 <span aria-hidden="true">↗</span>
            </button>
            <button type="button" className="btn" onClick={() => scrollToId('hall-levels')}>
              用示例练申报 <span aria-hidden="true">↓</span>
            </button>
          </div>
        </div>
        <MailLead/>
      </section>


      <section className="stack stack-16" id="hall-levels" tabIndex={-1}>
        <div className="row-between">
          <div className="row">
            <h2 className="section-title">用品牌示例练申报</h2>
          </div>
          <span className="field-hint">已体验 {done.filter((d) => bundle.primaryFixtures.some((f) => f.id === d)).length} / 3</span>
        </div>
        <p className="field-hint">每个城市各有一句练习稿。选一句，查语境、改英文、看试读，最后领取文化通行证。预设流程不消耗知乎额度。</p>

        {loadError ? (
          <div className="state-box state-box-error" role="alert">
            <p className="state-title">无法加载演示场景</p>
            <p className="state-desc">{loadError}</p>
          </div>
        ) : (
          <>
            <div className="luggage-grid city-editions">
              {[...bundle.primaryFixtures].sort((a,b) => CITY_ORDER.indexOf(fixtureCity(a.id)!) - CITY_ORDER.indexOf(fixtureCity(b.id)!)).map((f) => (
                <button key={f.id} type="button" className="luggage" onClick={() => openFixture(f.id, f.sourceText)}>
                  {SCENE_IMAGES[f.id] && <span className="edition-scene" aria-hidden="true">
                    <img src={SCENE_IMAGES[f.id]} alt="" width="619" height="700" loading="lazy"/>
                  </span>}
                  <div className="luggage-head">
                    <span className="luggage-title">{f.title}</span>
                    {done.includes(f.id) && <span className="tag tag-ok" style={{ marginLeft: 'auto' }}><CheckMark />已体验</span>}
                  </div>
                  {f.region && <p className="edition-region">{f.region}</p>}
                  <p className="luggage-source">{f.sourceText}</p>
                  <span className="edition-enter">用这句<span aria-hidden="true">↗</span></span>
                </button>
              ))}
            </div>

            {bundle.legacyFixtures.length > 0 && (
              <details className="capability-detail">
                <summary>再看三个中文网络梗</summary>
                <div className="stack stack-12" style={{ marginTop: 12 }}>
                  <p className="field-hint">
                    这三句可以查语境和试读。想比较修订前后的效果，请用上方的品牌示例。
                  </p>
                  <div className="luggage-grid">
                    {bundle.legacyFixtures.map((f) => (
                      <button key={f.id} type="button" className="luggage" onClick={() => openFixture(f.id, f.sourceText)}>
                        <div className="luggage-head">
                          <span className="luggage-badge">附加</span>
                          <span className="luggage-title">{f.title}</span>
                          {done.includes(f.id) && <span className="tag tag-ok" style={{ marginLeft: 'auto' }}><CheckMark />已体验</span>}
                        </div>
                        <p className="luggage-source">{f.sourceText}</p>
                        <p className="luggage-meta">语境缺口：{f.gapType}</p>
                        <span className="luggage-enter">打开 <span aria-hidden="true">↗</span></span>
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            )}
          </>
        )}
      </section>

      <section className="paper" id="hall-own" aria-labelledby="writing-title">
        <header className="writing-head">
          <div><div className="writing-title-line"><h2 className="section-title" id="writing-title">试我的文案</h2>
            <span className="writing-mode">{liveDefault ? '知乎 AI 辅助' : '本地自查'}</span></div>
            {from && <p className="writing-origin"><b>{from.name}来信</b>{from.cue}</p>}
            <p id="writing-cue" aria-live="polite">{over ? `原文超过 ${maxChars} 字，请删去 ${charCount-maxChars} 字再继续。`
              : !state.sourceText.trim() ? '先写下你想发布的中文。没有英文初稿也能开始。'
                : state.draftEnglish.trim() ? '现在可以开始申报，也可以先在下方选一句英文修改。'
                  : '只填中文也能开始申报。'}</p>
          </div>
          <KanshanMotion className="writing-officer" pose="read" alt="刘看山在收稿"/>
        </header>
        <div className="stack stack-16 writing-body">
          <div className="own-copy-desk">
          <div className="stack stack-8">
            <label className="field-label" htmlFor="src">中文原文 <small>必填</small></label>
            <textarea
              id="src" className="input" rows={3} maxLength={maxChars * 2}
              aria-describedby="writing-cue writing-count" aria-invalid={over || undefined}
              placeholder="周末找个早茶搭子，最后一只虾饺分你一半。"
              value={state.sourceText}
              onChange={(e) => dispatch({ type: 'setField', key: 'sourceText', value: e.target.value })}
            />
            <div className="row-between">
              <span className="field-hint">一句话也可以。</span>
              <span id="writing-count" className={`counter${over ? ' counter-over' : ''}`}>{charCount} / {maxChars}</span>
            </div>
          </div>
          <div className="stack stack-8">
            <label className="field-label" htmlFor="own-english">英文初稿 <small>选填</small></label>
            <textarea id="own-english" className="input" rows={3} maxLength={1200} lang="en"
              placeholder="有译稿就贴在这里，也可以稍后再写。"
              value={state.draftEnglish} onChange={e => dispatch({ type: 'setField', key: 'draftEnglish', value: e.target.value })}/>
            <p className="field-hint">发英文短帖时，建议控制在 {bundle.maxMainChars ?? 280} 个字符以内。</p>
          </div>
          </div>
          <div className="stack stack-8">
            <label className="field-label" htmlFor="bg">还想让读者知道什么？ <small>选填</small></label>
            <textarea
              id="bg" className="input" rows={2}
              placeholder="比如，「搭子」指一起喝早茶的人，店里没有招聘的打算。"
              value={state.background}
              onChange={(e) => dispatch({ type: 'setField', key: 'background', value: e.target.value })}
            />
          </div>

          <div className="writing-submit">
            <div>
              <p>{!canSubmit ? (over ? `请把中文缩短到 ${maxChars} 字以内。` : '填写中文原文，就可以开始。')
                : '下一步，选发帖人和读者。'}</p>
              <p className="field-hint">{liveDefault
                ? '可选知乎 AI 辅助或本地自查。申报不会发布文案。'
                : liveReady ? '当前使用本地自查，下一步可切换到知乎 AI。'
                  : '本地自查不自动翻译。可以自己写英文，也可以先存一份中文待译单。'}
                {draftInMemory() && ' 浏览器无法保存草稿，关页前请先导出。'}
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-lg" disabled={!canSubmit} onClick={submitOwn}>
              开始申报 <span aria-hidden="true">→</span>
            </button>
          </div>
          {health && !health.staticOnly && <details className="connection-details">
            <summary>{liveReady && !healthMessage ? '已连接知乎 AI' : healthMessage && liveReady ? '部分知乎服务暂时受限' : '知乎 AI 未连接'} · 查看连接状态</summary>
            <div className="capability-bar" aria-live="polite">
            <span className={'tag ' + (liveReady && !healthMessage ? 'tag-ok' : 'tag-warn')}>
              {health.state === 'offline' ? '服务暂时连不上'
                : healthMessage ? '实时查验受限' : liveReady ? '已连接知乎' : '待连接知乎'}
            </span>
            <span className="capability-brief">
              {healthMessage
                ? healthMessage.message + (searchWarning && !zhidaWarning && liveReady ? ' 可继续使用原文与自填背景。' : '')
                : liveReady ? '知乎搜索提供依据，知乎直答负责改写与试读。'
                  : '仍可用自己的文案完成本地自查。'}
            </span>
            {healthMessage && ['QUOTA_LIMITED', 'LIMIT_TYPE_UNKNOWN'].includes(healthMessage.code) && (
              <a href="https://developer.zhihu.com/profile" target="_blank" rel="noreferrer">查看知乎接口用量</a>
            )}
            {retryTime > Date.now() && <span className="field-hint">
              {new Date(retryTime).toLocaleTimeString('zh-CN')} 后可重试
            </span>}
            {health.transport && (
              <details className="capability-detail">
                <summary>服务详情</summary>
                <div>
                  {health.release && <span>版本 {health.release} · </span>}
                  <span>通道 {health.transport.toUpperCase()} · </span>
                  <span>凭据来源 {health.credentialSource === 'environment' ? '服务端环境'
                    : health.credentialSource === 'credential_store' ? '本机凭据库' : '未确认'}</span>
                  {healthMessage && <p>{healthMessage.code}{healthMessage.upstreamCode && ' · ' + healthMessage.upstreamCode}</p>}
                </div>
              </details>
            )}
            <button type="button" className="btn btn-ghost btn-sm" disabled={checkingHealth} onClick={refreshHealth}>
              {checkingHealth ? '正在检查…' : '刷新连接状态'}
            </button>
          </div></details>}
          {state.sourceText.trim() && state.draftEnglish.trim() && <section className="own-proof" aria-label="自己的文案校样">
            <div className="comparison-mast"><h3>先改一句英文</h3><span>选做</span></div>
            <SentenceProof source={state.sourceText} english={state.draftEnglish}
              byline={readerByline(state.publisher, state.showPublisherToReader)}
              onSave={value => dispatch({ type: 'setField', key: 'draftEnglish', value })}/>
            <BenchMail source={state.sourceText} english={state.draftEnglish} byline={readerByline(state.publisher, state.showPublisherToReader)} localOnly={!liveDefault}/>
          </section>}
        </div>
      </section>
    </div>
  );
}
