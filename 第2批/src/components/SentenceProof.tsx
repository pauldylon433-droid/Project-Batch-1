import { useState } from 'react';
import { publicPost } from '@shared/mail.mjs';
import { diffSummary } from '@shared/revision.mjs';
import { benchBucket, LABEL, samePost, useEntries, type Entry } from '@/mail/store';
import type { PublisherId } from '@/types';
import '@/styles/sentence-proof.css';

export function readerByline(publisher: PublisherId, visible: boolean) {
  return visible ? { brand: 'Brand account', creator: 'Independent creator', consumer: 'Customer' }[publisher] : 'Anonymous';
}

function copySentences(text: string) {
  const segments = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text), s => s.segment)
    : text.match(/[^.!?。！？]+[.!?。！？]*\s*|[.!?。！？]+\s*/gu) ?? [];
  let offset = 0;
  return segments.map(segment => {
    const start = offset + segment.length - segment.trimStart().length;
    offset += segment.length;
    const value = segment.trim();
    return { start, end: start + value.length, value };
  }).filter(s => s.value);
}

function Reaction({ letter }: { letter: Entry }) {
  return <blockquote className="proof-reaction"><small>{LABEL[letter.via]}</small><p lang="en">{letter.reply}</p></blockquote>;
}

export function SentenceProof({ source, english, byline, body = '', onSave }: {
  source: string; english: string; byline: string; body?: string; onSave: (value: string) => void;
}) {
  const entries = useEntries(benchBucket(source));
  const [selected, setSelected] = useState(0);
  const [edit, setEdit] = useState<{ version: string; index: number; value: string } | null>(null);
  const [change, setChange] = useState<{ before: string; after: string; version: string } | null>(null);
  const post = publicPost({ title: english, body, byline, photo: false });
  const version = JSON.stringify([source, english, byline, body]);
  const sentences = copySentences(english);
  if (!sentences.length) return null;
  const index = Math.min(selected, sentences.length - 1);
  const sentence = sentences[index];
  const current = post ? entries.filter(e => samePost(e.post, post)) : [];
  const prior = post ? entries.slice().reverse().find(e => e.post.title !== post.title &&
    e.post.byline === post.byline && e.post.body === post.body && e.post.photo === post.photo) : null;
  function quotedSentence(entry: Entry) {
    if (!entry.quote || entry.post.body.includes(entry.quote) || entry.post.byline.includes(entry.quote) ||
      english.indexOf(entry.quote) !== english.lastIndexOf(entry.quote)) return -1;
    return sentences.findIndex(s => s.value.includes(entry.quote));
  }
  const whole = current.filter(e => quotedSentence(e) < 0);
  const active = current.filter(e => quotedSentence(e) === index);
  const editing = edit?.version === version && edit.index === index;
  const difference = change?.version === version ? diffSummary(change.before, change.after) : null;
  const nextEnglish = editing ? english.slice(0, sentence.start) + edit.value.trim() + english.slice(sentence.end) : english;
  function save() {
    if (!editing || !edit.value.trim() || nextEnglish.length > 1200) return;
    setChange({ before: sentence.value, after: edit.value.trim(), version: JSON.stringify([source, nextEnglish, byline, body]) });
    setEdit(null);
    onSave(nextEnglish);
  }
  return <section className="sentence-proof" aria-label="英文逐句校对">
    <p className="proof-guide">点选一句英文，核对原词或修改这句。</p>
    <ol className="proof-lines">{sentences.map((s, i) => {
      const quote = current.filter(e => quotedSentence(e) === i).at(-1)?.quote;
      const at = quote ? s.value.indexOf(quote) : -1;
      return <li key={s.start}><button type="button" aria-pressed={i === index}
        onClick={() => { if (i !== index) { setSelected(i); setEdit(null); } }}>
        <span className="proof-line-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
        <span lang="en">{quote && at >= 0 ? <>{s.value.slice(0, at)}<mark>{quote}</mark>{s.value.slice(at + quote.length)}</> : s.value}</span>
      </button></li>;
    })}</ol>
    {editing ? <div className="proof-edit" data-dirty={edit.value !== sentence.value}>
      <label>校改第 {index + 1} 句<textarea className="input" rows={2} lang="en" autoFocus value={edit.value}
        onChange={e => setEdit({ ...edit, value: e.target.value })}/></label>
      <div><button className="btn btn-primary btn-sm" onClick={save} disabled={!edit.value.trim() || nextEnglish.length > 1200}>保存这句</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>取消</button></div>
      {edit.value !== sentence.value && <p className="field-hint" role="status">
        {!edit.value.trim() ? '这句还没写完。补上内容再保存，或点「取消」保留原句。'
          : nextEnglish.length > 1200 ? '英文全文最多 1200 个字符，请缩短后再保存。'
            : '这句还没保存。点「保存这句」再继续，或点「取消」保留原句。'}
      </p>}
    </div> : <button className="proof-edit-link" onClick={() => setEdit({ version, index, value: sentence.value })}>校改第 {index + 1} 句</button>}
    {difference?.changed && <p className="proof-change" role="status"><strong>本次校改</strong>{difference.removed && <del>{difference.removed}</del>}
      {difference.added && <ins>{difference.added}</ins>}</p>}
    {active.length > 0 && <aside className="proof-margin"><h4>第 {index + 1} 句的回信</h4>
      {active.map(letter => <div key={letter.id}><q lang="en">{letter.quote}</q><Reaction letter={letter}/></div>)}</aside>}
    {whole.length > 0 && <details className="proof-archive"><summary>这版的整稿回信（{whole.length}）</summary>
      {whole.map(e => <Reaction key={e.id} letter={e}/>)}</details>}
    {prior && <details className="proof-archive"><summary>查看上一稿与当时的回信</summary>
      <p lang="en">{prior.post.title}</p><Reaction letter={prior}/></details>}
    {difference?.changed && !current.length && <p className="field-hint">新稿已保存，可以重新送读。</p>}
  </section>;
}
