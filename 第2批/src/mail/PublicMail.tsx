import { useState } from 'react';
import { LinkBox } from '@/trade/TradePaper';
import { PostCard } from './Cards';
import { importLetter, readInvite, returnLink, useMailDraft, validQuote } from './store';
import { History } from './Mailbox';
import { Brand } from '@/components/Brand';

function ReplyCard({ invite }: { invite: ReturnType<typeof readInvite> }) {
  const [draft, change] = useMailDraft('reader.' + invite.id, { text: '', link: '', quote:'' });
  const matches = validQuote(invite.post,draft.quote.trim());
  return <main className="reader-paper"><header><Brand/><span>读者来信</span></header><h1>What would you reply?</h1>
    <p>Read this post as it appears in your feed. / 只看这张帖子，回一句你自然会说的话。</p>
    <PostCard post={invite.post}/><label className="mail-field">Your reply / 你的回信<textarea rows={3} maxLength={600} value={draft.text}
      onChange={e => change({ text: e.target.value, link: '' })}/></label>
    <details className="mail-quiet"><summary>Which words caught your eye? / 标出触发这一句的原词（选填）</summary>
      <label className="mail-field">Words from the post / 帖中原词<input value={draft.quote} maxLength={180} onChange={e => change({ quote:e.target.value,link:'' })}/></label>
      {!matches && <p role="status">Copy the wording as shown above. / 请按帖子里的原词填写。</p>}</details>
    <button className="btn btn-primary" disabled={!draft.text.trim() || !matches} onClick={() => { if (!draft.link) change({ link: returnLink(invite.id, draft.text, draft.quote) }); }}>封好回信 / Seal reply</button>
    {draft.link && <section><p>用原聊天工具把链接发还给邀请人。 / Send this link back to the sender.</p><LinkBox value={draft.link} label="Return link / 回信链接"/></section>}
  </main>;
}
export function PublicMail({ hash }: { hash: string }) {
  const [notice, setNotice] = useState(''), [bucket, setBucket] = useState('');
  if (hash.startsWith('#mail/read/')) {
    try { return <ReplyCard invite={readInvite(hash)}/>; }
    catch (err) { return <main className="reader-paper"><Brand/><h1>邀请链接不完整</h1><p>{(err as Error).message}</p></main>; }
  }
  async function receive() {
    try { setBucket(await importLetter(hash)); setNotice('已登记，回信与发出时的帖子保存在一起。'); }
    catch (err) { setNotice((err as Error).message); }
  }
  return <main className="reader-paper"><header><Brand/><span>回邮</span></header><h1>收到一封读者回信</h1>
    <p>请用发出邀请的浏览器登记。回信会保存在当时寄出的版本旁。</p><button className="btn btn-primary" onClick={receive}>登记到原稿</button><p role="status">{notice}</p>
    {bucket && <><History bucket={bucket}/><a className="btn" href={bucket.startsWith('bench/') ? '#hall/own' : '#mail/' + bucket}>{bucket.startsWith('bench/') ? '回到我的文案' : '查看原稿与回信'}</a></>}</main>;
}
