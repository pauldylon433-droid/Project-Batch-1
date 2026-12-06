import { useEffect, useRef, useState } from 'react';
import { diagramText, readInquiry, SAMPLE_INQUIRY } from '@shared/inquiry.mjs';
import { CheckMark } from '@/components/CheckMark';
import { CityHeading, CityRail, NextPost } from '@/components/Itinerary';
import { fetchHealth } from '@/services/api';
import { amend, buildSheet, COLORS, current, invitation, nextAction, recordReply, replaceCurrent,
  shareURL, unpack, type Invitation, type Material, type Order, type Pick, type Reply, type Role, type Sheet } from './order';
import { editOrder, isMemoryOnly, useOrder } from './useOrder';
import { MaterialEditor } from './MaterialEditor';
import { BuyerPage, DownloadSheet, InspectorNote, LinkBox, relay, SheetBody, TradeFrame } from './TradePaper';
import { CopyStory, FirstCall, Perspective, SourceDrawer } from './Perspective';
import './trade.css';

const STEPS = ['接询盘', '换位核对', '问买家', '交样单'];
export function OwnerDesk() {
  const order = useOrder();
  const v = current(order);
  const inv = invitation(order, v);
  const [step, setStep] = useState(() => v.actual || v.demo ? 3 : v.sent || v.reviewed || v.inherited ? 2 : v.pick ? 1 : 0);
  const [editing, setEditing] = useState(false);
  const [showConditions, setShowConditions] = useState(() => !matchMedia('(max-width:780px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width:780px)');
    const adapt = () => setShowConditions(!media.matches);
    media.addEventListener('change', adapt);
    return () => media.removeEventListener('change', adapt);
  }, []);
  const [note, setNote] = useState('');
  const [inbox, setInbox] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [relayReady, setRelayReady] = useState(false);
  const [historyRev, setHistoryRev] = useState(0);
  const [shareSheet, setShareSheet] = useState(false);
  const [replay, setReplay] = useState<Pick | null>(null);
  const stageTop = useRef<HTMLDivElement>(null);
  const open = readInquiry(v.text).kind === 'open';
  const working = v.actual ?? v.demo;
  const sheet = buildSheet(order, order.versions.find(item => item.rev === historyRev) ?? v);
  function go(n: number) {
    setStep(n); setEditing(false); setHistoryRev(0); setShareSheet(false); setNote('');
    requestAnimationFrame(() => {
      const el = stageTop.current;
      el?.focus({ preventScroll: true });
      if (el && (el.getBoundingClientRect().top < -6 || el.getBoundingClientRect().top > window.innerHeight - 530))
        el.scrollIntoView({block:'start', behavior:'instant'});
    });
  }
  async function update(change: (o: Order) => Order) {
    try { return await editOrder(inv, change); }
    catch (e) { setNote((e as Error).message); return null; }
  }
  async function pick(choice: Pick) {
    const result = await update(o => current(o).pick ? o : replaceCurrent(o, { ...current(o), pick: choice }));
    if (result) { setReplay(v.pick && v.pick !== choice ? choice : null); go(1); }
  }
  async function saveMaterial(m: Material) {
    const result = await update(o => amend(o, m)); if (!result) return;
    const next = current(result);
    go(next.pick ? 2 : 0); setReplay(null); setLinkInput(''); setInbox('');
    setNote('已存为 V' + next.rev + '。' + (next.inherited ? '朝向沿用 V' + next.inherited.rev + ' 的回执，新色样等待确认。' : '本版独立收取回执。'));
  }
  async function markSent() {
    const result = await update(o => replaceCurrent(o, { ...current(o), sent: true })); if (result) setNote('链接已备好。把它交给看图的人。');
  }
  async function simulate() {
    if (v.demo || v.actual) return;
    const read = readInquiry(v.text);
    const known = v.text === SAMPLE_INQUIRY;
    const reply: Reply = { id: inv.id, rev: inv.rev, key: inv.key, choice: known ? 'B' : read.diagram ?? 'unsure',
      shade: open ? 'na' : known ? 'ok' : 'pending', time: new Date().toISOString(),
      note: known ? 'On my left when I’m sitting on it. Picture B, please.' : read.diagram ? 'That picture matches the viewpoint in the inquiry.' : 'Could you send a reference so I can check?' };
    const result = await update(o => recordReply(o, reply, 'demo'));
    if (result) go(3);
  }
  async function importLink() {
    const packet = unpack(linkInput);
    if (packet?.role !== 'receipt') { setNote('请粘贴买家生成的回执链接。'); return; }
    if (await update(o => recordReply(o, packet.data as Reply, 'link'))) { go(3); setLinkInput(''); setNote('已登记持链接人的回执。'); }
  }
  useEffect(() => { let active = true; fetchHealth().then(h => { if (active) setRelayReady(h.capabilities.inquiryRelay === 'temporary'); }); return () => { active = false; }; }, []);
  const stamp = { id: order.id, rev: v.rev, key: v.key };
  async function checkInbox() {
    if (!relayReady || !v.sent || v.actual) return;
    setInbox('正在查收…');
    try {
      const result = await relay('collect', stamp);
      if (result.reply && await update(o => recordReply(o, result.reply!, 'link'))) setInbox('已收到持链接人的回执。');
      else setInbox('暂未收到。也可粘贴买家发回的回执链接。');
    } catch { setInbox('本次未能在线查收，仍可用回执链接收件。'); }
  }
  useEffect(() => {
    if (!v.sent || v.actual || !relayReady) return;
    let active = true, busy = false;
    const check = async () => {
      if (!active || busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const result = await relay('collect', stamp);
        if (active && result.reply) {
          await editOrder(stamp, o => recordReply(o, result.reply!, 'link'));
          if (active) setInbox('已收到持链接人的回执。');
        }
      } catch { /* The return link remains an independent route. */ }
      finally { busy = false; }
    };
    void check(); const timer = window.setInterval(check, 12000);
    const end = window.setTimeout(() => clearInterval(timer), 30 * 60_000);
    window.addEventListener('focus', check);
    return () => { active = false; clearInterval(timer); clearTimeout(end); window.removeEventListener('focus', check); };
  }, [order.id, v.rev, v.key, v.sent, !!v.actual, relayReady]);
  const canStep = (n: number) => n === step || n === 0 || !!working ||
    (n === 1 && !!v.pick) || (n >= 2 && !!(v.reviewed || v.sent || (v.pick && order.versions.length>1))) ||
    (n === 3 && order.versions.length>1);
  const receiptStatus = v.actual ? '持链接人已回复' : v.demo ? '已收到模拟回信' : v.sent ? '等待买家回复' : '待开确认单';
  const previous = order.versions.at(-2);
  return <TradeFrame><CityRail city="foshan" desk/>
    <div className="trade-title"><CityHeading city="foshan" label={'佛山 · 询盘跟进 / V' + v.rev}
      title={step === 3 ? '这封询盘，怎么交接？' : open ? '这封询盘，还缺哪条信息？' : '沙发的左边，是谁的左边？'}>
      {step === 3 ? '核对买家的答复和待确认事项，再保存双语交接单。'
        : open ? '挑出一个没说清楚的细节，写信问买家，再把答复交给同事。'
          : step === 1 ? '买家说的方向，是从哪儿看的？试着站到对方的位置。'
          : step === 2 ? '自己体验就选模拟回信。和买家一起核对，可以发确认链接。'
          : v.text === SAMPLE_INQUIRY ? '「躺平」是玩笑，沙发朝向得问清。买家想把长座放在左边，你会选哪张图？'
            : '先按来信选图，再换个位置核对左右。'}
    </CityHeading></div>
    <nav className="trade-steps" aria-label="样单步骤">{STEPS.map((s, i) => <button key={s} disabled={!canStep(i)} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}><span>{i !== step && [v.pick, v.reviewed, working, false][i] ? <CheckMark/> : '0' + (i + 1)}</span>{s}</button>)}</nav>
    <div className="trade-layout"><aside className="trade-docket">
      <div className="docket-top"><h2>买家原话</h2><span>{v.origin?.via || (v.text === SAMPLE_INQUIRY ? '剧情模拟' : '当前询盘')} · V{v.rev}</span></div>
      <blockquote lang="en">{v.text}</blockquote>
      <details className="inquiry-context" open={showConditions} onToggle={e => setShowConditions(e.currentTarget.open)}>
      <summary>{v.origin ? '原帖与样单条件' : '来信与样单条件'}</summary>
      {v.origin ? <div className="trade-origin"><small>来自佛山读者回信 · {v.origin.via}</small><p>{v.origin.source}</p><p lang="en">{v.origin.english}</p><a href="#mail/foshan">回看引出询盘的文案 ↗</a></div>
        : <p className="trade-hint">{v.text === SAMPLE_INQUIRY ? '剧情模拟 · 买家想把长座放在左边。' : '本版询盘'} <a href="#mail/foshan">从家具帖玩起 ↗</a></p>}
      {!open && <div className="docket-facts"><div><span>工厂条件</span><b>{v.build === 'fixed' ? '出厂固定 · A / B 两个货号' : '现场可换边 · 同套件同报价'}</b></div><div><span>提议色样</span><b>{v.color}</b></div></div>}
      <div className="docket-facts"><div><span>跟单员初判</span><b>{v.pick === 'ask' ? '先问买家' : v.pick ? '图 ' + v.pick : '尚未选图'}</b></div><div><span>本版回执</span><b>{receiptStatus}</b></div></div>
      {previous && <details className="docket-diff"><summary>与上一版对照</summary><p>V{previous.rev} 原话</p><blockquote>{previous.text}</blockquote>
        <p>V{v.rev} 改动</p><strong>{v.changes.join(' · ')}</strong>
        {previous.build !== v.build && <p>{previous.build === 'fixed' ? '固定款' : '可换边款'} → {v.build === 'fixed' ? '固定款' : '可换边款'}</p>}
        {previous.en !== v.en && <><p>上一版追问</p><blockquote>{previous.en}</blockquote><p>本版追问</p><blockquote>{v.en}</blockquote></>}</details>}
      </details>
      <button className="trade-text-btn change-inquiry" aria-expanded={editing} onClick={() => { setEditing(!editing); setNote(''); }}>{editing ? '收起材料' : '换来信 / 改样单'}</button>
      {isMemoryOnly() && <p role="status" className="trade-hint">浏览器当前无法保存本机草稿，请在关页前下载交接单。</p>}
    </aside>
    <div className="trade-work" ref={stageTop} tabIndex={-1}>
      {note && <p className="trade-notice" role="status">{note}</p>}
      {editing ? <MaterialEditor key={v.rev} version={v} onSave={saveMaterial} onClose={() => setEditing(false)}/> : <>
      {step === 0 && <FirstCall v={v} onPick={pick}/>}
      {step === 1 && <>{replay && <p className="trade-notice">这轮重选了{replay === 'ask' ? '先问买家' : '图 ' + replay}。跟单档案保留第一次选择。</p>}
        <Perspective key={v.rev} v={replay ? { ...v, pick: replay } : v} onContinue={async () => { if (await update(o => replaceCurrent(o, { ...current(o), reviewed: true }))) go(2); }}/></>}
      {step === 2 && <section className="trade-panel trade-stage"><h2>这样问买家，清楚吗？</h2>
        <blockquote>{v.en}</blockquote><p>{v.zh}</p>
        {v.basis && <details className="trade-details"><summary>已采纳的知乎直答建议及依据</summary><div><blockquote>{v.basis.quote}</blockquote><p>{v.basis.note}</p>
          {v.basis.sources.length ? v.basis.sources.map(s => <p key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title || '知乎来源'} · {s.cached ? '检索缓存' : '本次检索'}</a></p>) : <p>本次未取得社区来源。</p>}</div></details>}
        {!working && <div className="trade-demo"><div><h3>自己体验</h3><p>用一封模拟回信体验交接。单上会注明「模拟买家」。</p></div>
          <button className="btn btn-primary" onClick={simulate}>让模拟买家回信</button></div>}
        <div className="trade-dispatch"><h3>请买家确认</h3><p>{window.location.protocol === 'file:' ||
          ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname) ? '本机链接只能在这台电脑上体验。要发给买家，请在公网网站生成链接。' : '把链接发给买家，对方可以在手机上核对问题并回复。'}</p>
          {v.sent ? <LinkBox label="本版买家链接" value={shareURL('buyer', inv)} open/> : <button className="btn" onClick={markSent}>生成买家链接</button>}</div>
        {v.sent && <div className="trade-dispatch"><h3>查收买家的答复</h3><p className="trade-hint">{relayReady ? '本页会自动查收。没收到？把买家的回执链接贴到下面。' : '把买家发回的链接贴在这里，或用开单时的浏览器打开。'}</p>
          {relayReady && !v.actual && <button className="btn" onClick={checkInbox}>立即查收回执</button>}
          <label className="trade-field">回执链接<input value={linkInput} onChange={e => setLinkInput(e.target.value)} placeholder="粘贴买家发回的链接" /></label>
          <button className="btn" disabled={!linkInput.trim()} onClick={importLink}>登记回执</button><p role="status">{inbox}</p></div>}
        <button className={working ? 'btn btn-primary' : 'trade-text-btn'} onClick={() => go(3)}>查看当前交接单</button>
      </section>}
      {step === 3 && <>
        <section className="trade-panel trade-result"><div className="trade-section-head"><h2>{working ? '初判和回信，对得上吗？' : '还没回信，先留下待办'}</h2><span className="trade-chip">{receiptStatus}</span></div>
          {working && <div className="receipt-reveal"><div><p>你的初判</p><strong>{v.pick === 'ask' ? '先问一句' : v.pick ? '图 ' + v.pick : '尚未选图'}</strong></div>
            <div><p>{v.actual ? '持链接人的回信' : '模拟买家的回信'}</p><strong>{working.choice === 'A' || working.choice === 'B' ? diagramText(working.choice) : working.choice === 'carry' ? '沿用图 ' + v.inherited?.side : working.choice === 'answer' ? '已补充参照' : working.choice === 'later' ? '留到安装时' : '还要再确认'}</strong>
            {working.note && <blockquote>{working.note}</blockquote>}</div></div>}
          <InspectorNote>{v.actual ? '回执已附在本版原话旁。交接前，再核对一次回复人的身份。'
            : v.demo && v.text === SAMPLE_INQUIRY ? (v.pick === 'B' ? '你和买家都选了图 B。' : v.pick === 'A' ? '你选了 A，买家却选了 B。幸好在打样前多问了一句。' : '多问一句，果然有用。') + '买家说的左边，是坐下后的左手边。'
            : '交接单把已收到的答复与待办逐项列出。'}</InspectorNote>
          <p>{nextAction(v).split(' / ')[0]}</p>
          {!working && <div><button className="btn btn-primary" onClick={() => go(2)}>回到买家确认</button></div>}
          <button className="continue-jump" onClick={() => {
            const next = document.getElementById('next-post');
            next?.focus({ preventScroll:true });
            next?.scrollIntoView({block:'start', behavior:'instant'});
          }}>换个场景或试我的文案 <span aria-hidden="true">↓</span></button>
        </section>
        {order.versions.length > 1 && <label className="trade-field version-select">翻看已存版本<select value={historyRev || v.rev} onChange={e => { setHistoryRev(Number(e.target.value)); setShareSheet(false); }}>
          {[...order.versions].reverse().map(r => <option key={r.rev} value={r.rev}>V{r.rev} · {r.changes.join('，')}{r.rev === v.rev ? '（当前）' : ''}</option>)}</select></label>}
        <SheetBody sheet={sheet}/><div className="trade-actions"><DownloadSheet sheet={sheet}/>
          <button className="btn" onClick={() => setShareSheet(!shareSheet)}>生成只读交接链接</button>
          <button className="btn" onClick={() => window.print()}>打印 / 存为 PDF</button></div>
        {shareSheet && <section className="trade-panel"><LinkBox label={'同事只读 · V' + sheet.rev + ' 快照'} value={shareURL('handoff', sheet)}/></section>}
        <div className="trade-actions revisit-sample">
          {working && <button className="trade-text-btn" onClick={() => go(2)}>回到买家确认</button>}
          {!open && <button className="trade-text-btn" onClick={() => saveMaterial({ text:v.text, en:v.en, zh:v.zh, build:v.build, basis:v.basis, color:v.color === COLORS[1] ? COLORS[0] : COLORS[1] })}>{v.color === COLORS[1] ? '改回奶油白，开新版' : '改为燕麦色，开新版'}</button>}
          {!open && <button className="trade-text-btn" onClick={() => go(0)}>再玩一次盲选</button>}
        </div></>}
      {!open && <><SourceDrawer/><CopyStory/></>}</>}
    </div></div>
    <p className="trade-end">示例货号仅用于演示。回执链接不验证买家身份，实际打样前请另行核实。</p>
    {step === 3 && !editing && <NextPost city="foshan" inquiry={!open}/>}
  </TradeFrame>;
}

function ReceiptPage({ reply }: { reply: Reply }) {
  const [status, setStatus] = useState('');
  const [done, setDone] = useState(false);
  async function accept() {
    try {
      const exists = localStorage.getItem('mhg.sample.order.v1');
      if (!exists && !isMemoryOnly()) throw new Error('请在最初开样单的浏览器打开，或把这个链接发给跟单员。');
      const source = exists ? JSON.parse(exists) as Order : null;
      if (source && (source.id !== reply.id || current(source).rev !== reply.rev)) {
        throw new Error(source.id === reply.id ? '这是 V' + reply.rev + ' 回执，当前已到 V' + current(source).rev + '。请使用新版买家链接。' : '这份回执属于另一张样单，请发给原跟单员。');
      }
      await editOrder(reply, o => recordReply(o, reply, 'link')); setStatus('已登记回执。'); setDone(true);
    } catch (e) { setStatus((e as Error).message); }
  }
  return <TradeFrame publicRole><section className="trade-public trade-panel"><p className="trade-kicker">RETURN MAIL · V{reply.rev}</p><h1>收到一份买家回执</h1>
    <p>请在开单的浏览器登记。样单将保留回复的图号、备注和版本。</p>
    <div className="trade-actions">{!done && <button className="btn btn-primary" onClick={accept}>登记这份回执</button>}
      {done && <a className="btn btn-primary" href="#sample">查看交接单</a>}</div><p role="status">{status}</p>
    <LinkBox label="转交原跟单员" value={shareURL('receipt', reply)}/></section></TradeFrame>;
}
export function SampleRoute({ hash }: { hash: string }) {
  if (hash === '#sample' || hash === '#sample/') return <OwnerDesk/>;
  const packet = unpack(hash);
  if (!packet) return <TradeFrame publicRole><section className="trade-public trade-panel"><h1>链接没有带全</h1><p>请让发件人重复制整条链接。 / Please ask the sender for the full link.</p></section></TradeFrame>;
  const role: Role = packet.role;
  if (role === 'buyer') return <BuyerPage inv={packet.data as Invitation}/>;
  if (role === 'receipt') return <ReceiptPage reply={packet.data as Reply}/>;
  return <TradeFrame publicRole><div className="trade-public"><p className="trade-kicker">同事只读 · HANDOFF COPY</p><SheetBody sheet={packet.data as Sheet}/><DownloadSheet sheet={packet.data as Sheet}/></div></TradeFrame>;
}
