import { useRef, useState, type ReactNode } from 'react';
import { KANSHAN } from '@/content/inspector';
import { Brand } from '@/components/Brand';
import { GuideButton } from '@/components/VisitorGuide';
import { useMotion } from '@/components/KanshanMotion';
import { CheckMark } from '@/components/CheckMark';
import { diagramText, readInquiry } from '@shared/inquiry.mjs';
import { fetchHealth } from '@/services/api';
import { SofaPlan } from './SofaPlan';
import { checkReply, shareURL, sheetText, type Choice, type Invitation, type Reply, type Sheet } from './order';

export function TradeFrame({ children, publicRole = false }: { children: ReactNode; publicRole?: boolean }) {
  const { reduced: quiet, toggle } = useMotion();
  return <div className={'trade-frame' + (quiet ? ' no-motion' : '')}>
    <header className="trade-mast"><div><a className="trade-brand" aria-label="梗海关首页" href="#cover"><Brand/></a>
      <nav aria-label="站点操作">{!publicRole && <><GuideButton onStart={where => { window.location.hash = '#hall/' + where; }}/>
        <button aria-pressed={quiet} onClick={toggle}>{quiet ? '恢复动效' : '减少动效'}</button></>}
        <a href="#hall">申报大厅</a></nav></div></header>
    <main className="trade-shell" tabIndex={-1}>{children}</main>
  </div>;
}
export function InspectorNote({ children }: { children: ReactNode }) {
  return <div className="trade-voice"><img src={KANSHAN.src.full} alt="" width="32" height="43" /><p><b>刘看山</b>{children}</p></div>;
}
export function LinkBox({ value, label, open = false }: { value: string; label: string; open?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value); setCopied('已复制 / Copied');
    } catch {
      ref.current?.focus(); ref.current?.select();
      let copiedHere = false;
      try { copiedHere = document.execCommand('copy'); } catch { /* Manual selection stays available. */ }
      setCopied(copiedHere ? '已复制 / Copied' : '链接已选中，可手动复制 / Select and copy');
    }
  }
  return <div className="trade-link"><label>{label}<input ref={ref} value={value} readOnly onFocus={e => e.target.select()} /></label>
    <div className="trade-actions"><button className="btn btn-primary" onClick={copy}>复制链接 / Copy link</button>
      {open && <a href={value} className="btn" target="_blank" rel="noreferrer">打开买家页 / Open</a>}
      <span role="status">{copied}</span></div></div>;
}
export function SheetBody({ sheet }: { sheet: Sheet }) {
  return <article className="trade-sheet" aria-label="双语样单">
    <div className="trade-sheet-head"><div><Brand/><h2>双语交接单 <small>Sample handoff</small></h2></div><span className="sheet-seal">V{sheet.rev}</span></div>
    <p className="trade-caption">买家原文 / Original inquiry</p><blockquote lang="en">{sheet.text}</blockquote>
    <dl>{sheet.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="trade-caption">最近版本 / Recent revisions · {sheet.id.slice(0, 8).toUpperCase()}</p>
    <ol className="trade-history">{sheet.history.map((h, i) => <li key={i}>{h}</li>)}</ol>
  </article>;
}
export function DownloadSheet({ sheet }: { sheet: Sheet }) {
  function download() {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + sheetText(sheet)], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'Sample-' + sheet.id.slice(0, 8) + '-V' + sheet.rev + '.txt';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  return <button className="btn btn-primary" onClick={download}>下载双语样单</button>;
}
export async function relay(action: 'drop' | 'collect', body: object) {
  const res = await fetch('/api/sample/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000), cache: 'no-store' });
  if (!res.ok) throw new Error('Relay unavailable');
  const data = await res.json();
  if (!data.ok) throw new Error('Relay unavailable');
  return data as { ok: true; reply?: Reply | null };
}
export function BuyerPage({ inv }: { inv: Invitation }) {
  const open = readInquiry(inv.text).kind === 'open';
  const [choice, setChoice] = useState<Choice | null>(inv.agreed ? 'carry' : null);
  const [changingLayout, setChangingLayout] = useState(false);
  const [shade, setShade] = useState<'ok' | 'pending' | null>(null);
  const [note, setNote] = useState('');
  const cacheKey = 'mhg.buyer.' + inv.id + '.' + inv.rev;
  const [reply, setReply] = useState<Reply | null>(() => {
    try { const saved = JSON.parse(sessionStorage.getItem(cacheKey) || 'null'); return saved && checkReply(saved, inv) ? saved : null; }
    catch { return null; }
  });
  const [delivery, setDelivery] = useState(reply ? 'Keep the return link below. / 可用下方链接交回这份回执。' : '');
  const canReply = choice && (open ? choice === 'unsure' || !!note.trim() : shade);
  async function submit() {
    if (!choice || !canReply) return;
    const r: Reply = { id: inv.id, key: inv.key, rev: inv.rev, choice, shade: open ? 'na' : shade!, note: note.trim(), time: new Date().toISOString() };
    setReply(r); setDelivery('Checking delivery… / 正在尝试送达');
    try { sessionStorage.setItem(cacheKey, JSON.stringify(r)); } catch { /* Link remains available in this tab. */ }
    try {
      if ((await fetchHealth()).capabilities.inquiryRelay !== 'temporary') throw new Error();
      await relay('drop', r); setDelivery('Available for collection for 30 minutes. / 回执可在 30 分钟内在线查收。');
    } catch { setDelivery('Send the return link to your seller. / 请把下方回执链接发回跟单员。'); }
  }
  const option = (val: Choice, en: string, zh: string) => <button key={val} className="trade-option" aria-pressed={choice === val} onClick={() => setChoice(val)}>
    {choice === val && <CheckMark />}<span>{en}<small>{zh}</small></span></button>;
  return <TradeFrame publicRole><div className="trade-public">
    <p className="trade-kicker">FOSHAN · BUYER COPY · V{inv.rev}</p>
    <h1>{reply ? 'Your reply is ready' : 'Check your sample'}</h1><p className="trade-intro">{reply ? '买家回执已生成' : '买家确认单'}</p>
    <section className="trade-panel"><p className="trade-caption">Original inquiry / 买家原文</p><blockquote>{inv.text}</blockquote>
      <h2 lang="en">{inv.en}</h2><p>{inv.zh}</p>
      {!open && (!inv.agreed || changingLayout) && <p className="trade-hint">Front of sofa at bottom in both drawings. / 两图背靠在上，正面在下。</p>}
      {reply ? <div className="reply-summary"><b>{open ? 'Reply' : 'Layout'} · {reply.choice === 'A' || reply.choice === 'B' ? diagramText(reply.choice, true) : ({ carry: 'Keep picture ' + inv.agreed?.side, later: 'Decide later', unsure: 'Unsure', answer: 'Written reply' }[reply.choice])}</b>
          {!open && <p>{inv.color} · {reply.shade === 'ok' ? 'Swatch agreed / 色样已确认' : 'Swatch pending / 待对色'}</p>}{reply.note && <p>{reply.note}</p>}</div> :
      <>{inv.agreed && <div className="prior-layout"><SofaPlan side={inv.agreed.side} color={inv.color}/><div><strong>Agreed layout · Picture {inv.agreed.side}</strong><p>沿用 V{inv.agreed.rev} 已确认的图号，本次只需对色。</p>
        <button className="trade-text-btn" onClick={() => { setChangingLayout(!changingLayout); setChoice(changingLayout ? 'carry' : null); }}>{changingLayout ? 'Keep previous layout / 沿用原图' : 'Change layout / 方向有变'}</button></div></div>}
        <div className="trade-diagrams">{!open && (!inv.agreed || changingLayout) && (['A','B'] as const).map(side => <button key={side} className="plan-choice" aria-pressed={choice === side} onClick={() => setChoice(side)}>
        <strong>Picture {side} / 图 {side}</strong><SofaPlan side={side} color={inv.color}/><small>{diagramText(side, true).slice(4)}</small></button>)}</div>
        {(!inv.agreed || changingLayout) && <div className="trade-actions">{open && option('answer', 'I can clarify', '补充参照')}{!open && inv.build === 'reversible' && option('later', 'Decide at installation', '安装时再决定')}{option('unsure','I’m not sure yet','我还不确定')}</div>}
        {!open && <fieldset className="trade-fieldset"><legend>Swatch / 色样 · {inv.color}</legend>
          <div className="trade-actions"><button aria-pressed={shade === 'ok'} className="trade-option" onClick={() => setShade('ok')}>Agree / 确认色样</button>
          <button aria-pressed={shade === 'pending'} className="trade-option" onClick={() => setShade('pending')}>Need a swatch / 还要对色</button></div></fieldset>}
        <label className="trade-field">{open ? 'Your reply / 您的答复' : 'Note (optional) / 备注（选填）'}<textarea maxLength={240} value={note} onChange={e => setNote(e.target.value)} /></label>
        <button disabled={!canReply} className="btn btn-primary" onClick={submit}>Confirm reply / 生成回执</button></>}
    </section>
    {reply && <section className="trade-panel"><h2>Return to seller / 交回跟单员</h2><p role="status">{delivery}</p>
      <LinkBox value={shareURL('receipt', reply)} label="Return link / 回执链接"/>
      <p className="trade-hint">Send this link if your seller has not received the reply. / 跟单员尚未收到时，可用原聊天工具发回此链接。</p></section>}
  </div></TradeFrame>;
}
