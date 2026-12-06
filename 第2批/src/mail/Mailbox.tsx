import { useEffect, useRef, useState } from 'react';
import { publicPost, sampleLetter, type Letter, type PublicPost } from '@shared/mail.mjs';
import { isBackendKnownUnavailable } from '@/services/api';
import { LinkBox } from '@/trade/TradePaper';
import { benchBucket, importLetter, LABEL, makeInvite, postText, record, samePost, useEntries } from './store';

export function History({ bucket, post }: { bucket: string; post?: PublicPost }) {
  const entries = useEntries(bucket);
  if (!entries.length) return null;
  const letters = entries.slice().reverse().map(e => <li key={e.id}>
      <div className="mail-history-label"><b>{LABEL[e.via]}</b>{post && <span>{samePost(e.post, post) ? '与当前稿相同' : '先前寄出的稿'}</span>}</div>
      <div className="mail-pair"><div><small>对方看到的</small><p className="mail-public-text">{postText(e.post)}</p></div>
        <div><small>对方的回应</small><p lang="en">{e.reply}</p>{e.quote && <span className="mail-trigger">留意的词 <q lang="en">{e.quote}</q></span>}</div></div>
    </li>);
  return <section className="mail-history" aria-label="回信对照"><h3>原帖与回信 <small>{entries.length} 封</small></h3>
    <ol>{letters.slice(0,3)}</ol>{letters.length > 3 && <details className="mail-quiet">
      <summary>查看更早的 {letters.length - 3} 封回信</summary><ol start={4}>{letters.slice(3)}</ol>
    </details>}</section>;
}

function MailActions({ bucket, post, localOnly }: { bucket: string; post: PublicPost; localOnly?:boolean }) {
  const known = sampleLetter(post);
  const offline = isBackendKnownUnavailable();
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [invite, setInvite] = useState(''), [receipt, setReceipt] = useState('');
  const [newReply, setNewReply] = useState<Letter | null>(null);
  const pending = useRef<AbortController | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; pending.current?.abort(); }; }, []);
  async function run(kind: 'ai' | 'demo' | 'invite' | 'import') {
    if (pending.current) return;
    const ctl = new AbortController(); pending.current = ctl; setBusy(true); setNote(''); setNewReply(null);
    try {
      if (kind === 'invite') { const link = await makeInvite(bucket, post); if (alive.current) setInvite(link); }
      if (kind === 'import') { await importLetter(receipt, bucket); if (alive.current) { setReceipt(''); setNote('回信已归入当时寄出的版本。'); } }
      if (kind === 'demo' && known) {
        const fresh = await record(bucket, post, known, 'demo');
        if (alive.current) {
          setNote(fresh ? '这封剧情回信已存入下方的“原帖与回信”。' : '这封剧情回信已保存。换个版本，再比一比。');
          if (bucket === 'foshan' || (!fresh && bucket !== 'shenzhen')) setNewReply(known);
        }
      }
      if (kind === 'ai') {
        if (offline) throw new Error('本地预览可试玩剧情。实时回信请打开云托管网址。');
        const res = await fetch('/api/mail-read', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ post }) });
        const data = await res.json().catch(() => null); const r = data?.result;
        if (!res.ok || r?.status !== 'ok') throw new Error([r?.error?.message || data?.error?.message || '实时回信暂时无法接通。', r?.error?.action].filter(Boolean).join(' '));
        if (alive.current && !ctl.signal.aborted) { await record(bucket, post, r, 'ai'); if (alive.current) {
          setNote('已收到知乎 AI 模拟回信。'); if (['shenzhen','foshan'].includes(bucket)) setNewReply(r);
        } }
      }
    } catch (err) { if (alive.current && !ctl.signal.aborted) setNote((err as Error).message || '未能收信，请再试一次。'); }
    finally { if (alive.current) setBusy(false); pending.current = null; }
  }
  return <>
    <div className="mail-options">
      {known && <button className="btn btn-primary" disabled={busy} onClick={() => run('demo')}>{bucket === 'shenzhen' ? '保存这封回信' : '拆一封剧情回信'}</button>}
      {!offline && !localOnly && <button className="btn" disabled={busy} onClick={() => run('ai')}>请知乎 AI 盲读这一版</button>}
      <button className="btn" disabled={busy} onClick={() => run('invite')}>生成好友盲读链接</button>
    </div>
    <p className="mail-hint">{!known && !localOnly && '这版没有预设回信。'}对方只会看到这版公开内容。
      {location.protocol === 'file:' || ['127.0.0.1','localhost','[::1]'].includes(location.hostname) ? '本机链接只能在这台电脑上打开。' : ''}
      {!offline && !localOnly && '请知乎 AI 回信会消耗额度。'}</p>
    <p className="mail-feedback" role="status">{busy ? '正在处理这封信…' : note}</p>
    {newReply && <blockquote className="new-reply" lang="en" aria-live="polite">{newReply.reply}</blockquote>}
    {invite && <div className="mail-invite"><LinkBox label="这一版的盲读邀请" value={invite}/>
      <a href={invite} target="_blank" rel="noreferrer">预览好友看到的页面 ↗</a>
      {(location.protocol === 'file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname)) && <p className="mail-hint">此链接可在本机另一个浏览器预览。发给手机或朋友时，请从部署后的公网首页重新生成邀请。</p>}</div>}
    <details className="mail-quiet"><summary>登记朋友发回的链接</summary><label className="mail-field">回信链接<input value={receipt} onChange={e => setReceipt(e.target.value)}/></label>
      <button className="btn" disabled={busy || !receipt.trim()} onClick={() => run('import')}>登记这封回信</button></details>
  </>;
}

export function Mailbox({ bucket, post, history = true, localOnly }: { bucket: string; post: PublicPost; history?: boolean; localOnly?:boolean }) {
  const valid = publicPost(post);
  return <div className="mailbox">{valid ? <MailActions key={JSON.stringify([bucket, valid])} bucket={bucket} post={valid} localOnly={localOnly}/>
    : <p className="mail-hint">写下要寄出的英文后，可以请读者回信。</p>}
    {history && <History bucket={bucket} post={post}/>}</div>;
}

export function BenchMail({ source, english, byline, body = '', localOnly }: { source: string; english: string; byline: string; body?: string; localOnly?:boolean }) {
  return <details className="mail-bench"><summary>收一封回信</summary><p className="mail-hint">读者看到此刻的英文、公开署名和随稿说明。更改稿件后，可以再寄一次。</p>
    <Mailbox bucket={benchBucket(source)} post={{ title: english, byline, body, photo: false }} localOnly={localOnly}/></details>;
}
