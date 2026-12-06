import { useRef } from 'react';
import { useStore } from '@/state/store';
import { wordNotes, numberNote, selfFacts } from '@/services/selfCheck';
import { SentenceProof, readerByline } from '@/components/SentenceProof';
import { BenchMail } from '@/mail/Mailbox';
import { CheckMark } from '@/components/CheckMark';
import type { StageId } from '@/types';

// A self-check deliberately has no AI reading, synthetic snapshot or search results.
export function SelfCheck() {
  const { state: s, dispatch, currentEnglish: english } = useStore();
  const focusInput = useRef<HTMLTextAreaElement>(null);
  const notes = wordNotes(s.sourceText);
  const hasEnglish = !!english.trim();
  const numbers = numberNote(s.sourceText, english);
  const check = selfFacts(s.facts, english);
  const scope = s.originalSourceText || s.sourceText;
  const byline = readerByline(s.publisher, s.showPublisherToReader);
  const edit = (value: string) => dispatch({type:'setField', key:'draftEnglish', value});
  const go = (stage:StageId) => dispatch({type:'goStage', stage});
  const source = <aside className="self-source" aria-label="原文对照">
    <h2>中文原文</h2>
    <p>{!notes.length ? s.sourceText
      : s.sourceText.split(new RegExp('(' + notes.map(n => n[0]).join('|') + ')','g')).map((piece,i) =>
        i%2 ? <mark key={i}>{piece}</mark> : piece)}</p>
    {s.stage !== 'inspect' && <div><h3>想保留的意思</h3><p>{s.selfMeaning.trim() || '保留整句原意'}</p></div>}
    {s.stage !== 'inspect' && s.background.trim() && <details><summary>背景说明</summary><p>{s.background}</p></details>}
    {scope !== s.sourceText && <details><summary>最初的中文稿</summary><p>{scope}</p></details>}
    {s.stage === 'inspect' && hasEnglish && <div><h3>已有的英文</h3><p lang="en">{english}</p></div>}
    {s.stage !== 'inspect' && s.originalDraftEnglish && s.originalDraftEnglish !== english && <details>
      <summary>最初的英文稿</summary><p lang="en">{s.originalDraftEnglish}</p></details>}
    <button type="button" className="self-link" onClick={()=>go('declare')}>修改中文或读者设置</button>
  </aside>;
  return <div className="self-sheet">
    <div className="self-pair">{source}
      {s.stage === 'inspect' && <section className="self-work">
        {notes.length > 0 && <div className="word-notes"><h3>这些词，读者可能有别的理解</h3>
          {notes.map(([word, question]) => <p key={word}><b>{word}</b>{question}</p>)}</div>}
        <label htmlFor="self-meaning">你最想让读者明白什么？</label>
        <textarea id="self-meaning" rows={2} maxLength={100} value={s.selfMeaning}
          placeholder="写下最重要的一点。留空就保留整句原意。"
          onChange={e=>dispatch({type:'selfMeaning', value:e.target.value})}/>
        <label htmlFor="self-bg">需要补充的背景 <small>选填</small></label>
        <textarea id="self-bg" rows={2} value={s.background} placeholder="比如，这句话是谁在什么场合说的？"
          onChange={e=>dispatch({type:'setField',key:'background',value:e.target.value})}/>
      </section>}
      {s.stage === 'strategy' && <section className="self-work">
        <label htmlFor="self-en">给读者看的英文</label>
        <textarea id="self-en" ref={focusInput} lang="en" rows={4} maxLength={1200} value={english}
          placeholder="自己写一版，或贴上已有译稿。" onChange={e=>edit(e.target.value)}/>
        <p className="field-hint">{english.length} 个字符{english.length>280 && ' · 发短帖时可再精简'}</p>
        {numbers && <p className="self-hint" role="status">{numbers}</p>}
        {notes.length > 0 && <details className="phrase-notes" open>
          <summary>这几个词，可以这样说</summary>
          <p className="field-hint">这些是预先写好的短语。选合适的放进稿里，再补全整句话。</p>
          {notes.map(([word, , phrase, context]) => <div key={word}>
            <span>{word} · {context}<b lang="en">{phrase}</b></span>
            <button className="self-link" disabled={english.trimEnd().length+phrase.length+1>1200}
              onClick={()=>{edit([english.trimEnd(),phrase].filter(Boolean).join(' '));focusInput.current?.focus();}}>
              {hasEnglish ? '加到句末' : '用这句'}</button>
          </div>)}
        </details>}
      </section>}
      {s.stage === 'reading' && <section className="self-work">
        <h2>{hasEnglish ? '英文稿' : '中文待译单'}</h2>
        {hasEnglish ? <>
          <SentenceProof source={scope} english={english} byline={byline} onSave={edit}/>
          {numbers && <p className="self-hint" role="status">{numbers}</p>}
          {check.length>0 && <div className="word-notes"><h3>不能改的细节</h3>
            {check.map(c=><p key={c.factId}><b>{c.text}</b>{c.note}</p>)}</div>}
          <BenchMail source={scope} english={english} byline={byline} localOnly/>
        </> : <p>这份单子会留下中文原文、读者和你想保留的意思。拿到英文稿后，可以回来接着核对。</p>}
        <p className="field-hint">{hasEnglish ? '本地自查只比对文字和数字，语气和意思请你自己判断。' : '英文标为「待补充」，不会生成试读结果。'}</p>
      </section>}
    </div>
    <footer className="self-next">
      <button type="button" className="self-link" onClick={()=>go(s.stage==='inspect' ? 'declare' : s.stage==='strategy' ? 'inspect' : 'strategy')}>
        ← {s.stage==='inspect' ? '返回场景申报' : s.stage==='strategy' ? '返回原意确认' : hasEnglish ? '修改英文' : '补写英文'}
      </button>
      {s.stage === 'reading' ? <button type="button" className="btn btn-primary" onClick={()=>dispatch({type:'issuePassport'})}>
          <CheckMark/>{hasEnglish ? '完成自查，领取通行证' : '生成中文待译单'}</button>
        : <button type="button" className="btn btn-primary" onClick={()=>go(s.stage==='inspect'?'strategy':'reading')}>
          {s.stage==='inspect' ? '确认原意，继续' : hasEnglish ? '下一步：核对双语稿' : '先核对中文待译单'} <span aria-hidden="true">→</span>
        </button>}
    </footer>
  </div>;
}
