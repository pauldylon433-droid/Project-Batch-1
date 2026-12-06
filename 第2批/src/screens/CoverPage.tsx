import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { GZ_FOLLOW, GZ_REPLIES, sampleLetter } from '@shared/mail.mjs';
import { Checkbox } from '@/components/CheckMark';
import { TeaCounter } from '@/components/TeaCounter';
import { Brand } from '@/components/Brand';
import { GuideButton, type HallDestination } from '@/components/VisitorGuide';
import { GZ_POST, GZ_SOURCE, guangzhouReplyPost } from '@/mail/guangzhou';
import { record, useMailDraft } from '@/mail/store';
import '@/styles/tea-cover.css';

const readers = [
  {
    clue: 'stealing the last dumpling', translation: '过往经验：偷吃最后一只虾饺二十年。@Mia',
    outcomes: [
      { seal: '原梗放行', translation: 'Mia 说，投票前她得先试吃一只。' },
      { seal: '梗被说破', translation: '对方笑了。他本来就懂，只是想吃那只虾饺。' },
    ],
  },
  {
    clue: 'paid weekend role', translation: '这是有报酬的周末岗位吗？我今天可以发简历。',
    outcomes: [
      { seal: '仍在求职', translation: '他又问了一遍，申请究竟还要不要发。' },
      { seal: '误会说开', translation: '对方明白了，这次招的是一起吃早茶的人。' },
    ],
  },
] as const;
const styles = ['顺着梗回', '说明是饭局'] as const;
const firstLetter = sampleLetter(GZ_POST)!;

function focusPanel(panel: HTMLElement | null) {
  if (!panel) return;
  panel.focus({ preventScroll: true });
  panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

function Underline({ text, word }: { text: string; word: string }) {
  const at = text.indexOf(word);
  return at < 0 ? <>{text}</> : <>{text.slice(0, at)}<mark>{word}</mark>{text.slice(at + word.length)}</>;
}

interface CoverProps {
  skip: boolean;
  setSkip: (value: boolean) => void;
  reduceMotion: boolean;
  toggleMotion: () => void;
  reopened: boolean;
  onDismiss: () => void;
  onStart: (where: HallDestination) => void;
}

export function CoverPage({ skip, setSkip, reduceMotion, toggleMotion, reopened, onDismiss, onStart }: CoverProps) {
  const [opened, setOpened] = useState(false);
  const [reader, setReader] = useState<0 | 1>(0);
  const [choice, setChoice] = useState<0 | 1 | null>(null);
  const [stamped, setStamped] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [, setStory] = useMailDraft('guangzhou', { stage: 0, reach: 0, branch: 0, style: 0, coverReply: null as string[] | null });
  const dialog = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const continuation = useRef<HTMLElement>(null);
  const receipt = useRef<HTMLElement>(null);
  const activeRound = useRef(0);
  const readerInfo = readers[reader];
  const outcome = choice === null ? null : readerInfo.outcomes[choice];
  const outgoing = choice === null ? null : GZ_REPLIES[choice];
  const replyPost = outgoing ? guangzhouReplyPost(outgoing[0], reader) : null;
  const reply = replyPost ? sampleLetter(replyPost) : null;
  const fits = reader === choice;
  const motion = !opened ? 'greet' : stamped ? (fits ? 'greet' : 'sway') : 'read';
  const dialogue = !opened ? '我备好了蒸笼，还得备个招聘邮箱？'
    : !stamped ? '留意续信里画线的词，再替店家回一句。'
      : fits ? '把回执收好。换一个人，同一句话还能这么回吗？' : '再看一眼他圈的词，试试另一个回法。';

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    title.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = prev; };
  }, []);

  useLayoutEffect(() => {
    if (opened) focusPanel(continuation.current);
  }, [opened, reader]);

  useLayoutEffect(() => {
    if (stamped) focusPanel(receipt.current);
  }, [stamped]);

  function handleKey(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); onDismiss(); return; }
    if (event.key !== 'Tab') return;
    const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),a[href]') ?? [])
      .filter(control => control.getClientRects().length > 0);
    if (!controls?.length) return;
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  }

  function changeReader() {
    activeRound.current++;
    setReader(reader === 0 ? 1 : 0);
    setChoice(null);
    setStamped(false);
    setArchiveError('');
  }
  function choose(value: 0 | 1) {
    if (value === choice) return;
    activeRound.current++;
    setChoice(value);
    setStamped(false);
    setArchiveError('');
  }
  function stamp() {
    if (!replyPost || !reply || stamped) return;
    const round = activeRound.current;
    setStamped(true);
    record('guangzhou', replyPost, reply, 'demo').catch(() => {
      if (activeRound.current === round) setArchiveError('这封回信仅在本页显示。');
    });
  }

  return <div className="tea-cover" role="dialog" aria-modal="true" aria-labelledby="tea-title" ref={dialog} onKeyDown={handleKey}>
    <header className="tea-mast"><div className="tea-width tea-mast-inner">
      <Brand/>
      <nav aria-label="首页导航">
        <button className="tea-nav-link mast-hall" onClick={onDismiss}>{reopened ? '返回办理' : '申报大厅'}</button>
        <GuideButton className="tea-nav-link" onStart={onStart}/>
        <button className="tea-own" onClick={() => onStart('own')}>试我的文案 <span aria-hidden="true">↗</span></button>
      </nav>
    </div></header>
    <main className={'tea-width postal-spread' + (opened ? ' spread-open' : '')}>
      <div className="cover-intro"><p className="cover-location"><i aria-hidden="true"/>广州来信 <span>/</span> 早茶搭子</p>
        <h1 id="tea-title" tabIndex={-1} ref={title}>{opened ? <>吃早茶，<span>也得投简历？</span></> :
          <>把梗<span>寄出海<i>。</i></span></>}</h1>
      </div>
      <TeaCounter key={(opened ? 'open-' : 'front-') + reader + '-' + stamped} pose={motion} line={dialogue} stamped={stamped}/>
      <section className="tea-original" aria-label="店家原帖"><h2>店家原帖</h2>
        <p>{GZ_SOURCE}</p><p lang="en">{GZ_POST.title} {GZ_POST.body}</p></section>
      <article className={'tea-ticket' + (opened ? ' tea-open' : '')} aria-label="广州读者来信">
        <div className="tea-letter">
          <p className="tea-label">海外读者回信 <span>剧情模拟</span></p>
          <blockquote lang="en"><Underline text={firstLetter.reply} word="résumé"/></blockquote>
          <p>“简历往哪儿投？”</p>
        </div>
        {!opened ? <div className="tea-tear">
          <p>读他的下一句，猜猜他在求职还是接梗。</p>
          <button className="tea-red" onClick={() => setOpened(true)}>拆开下一句 <span aria-hidden="true">↓</span></button>
        </div> : <section className="tea-follow" aria-label="读者的续信" ref={continuation} tabIndex={-1}>
          <div className="tea-follow-head"><span className="tea-label">读者 {reader === 0 ? 'A' : 'B'} 的下一句</span>
            <button className="tea-text-button" onClick={changeReader}>换一位读者 <span aria-hidden="true">↔</span></button></div>
          <div key={reader} className="tea-line" aria-live="polite"><p lang="en"><Underline text={GZ_FOLLOW[reader]} word={readerInfo.clue}/></p>
            <p>{readerInfo.translation}</p></div>
          <fieldset className="tea-choices"><legend>{stamped && choice !== null ? '已盖章 · ' + styles[choice] : '替早茶店选一句回帖，再盖章'}</legend>
            {([0, 1] as const).map(i => <button key={i} type="button" aria-pressed={choice === i}
              onClick={() => choose(i)}>{styles[i]}</button>)}</fieldset>
          {outgoing && <div className="tea-outgoing"><p className="tea-label">店家的回帖</p>
            <p lang="en">{outgoing[0]}</p><p>{outgoing[1]}</p>
            {!stamped && <button className="tea-red" onClick={stamp}>盖章看反馈 <span aria-hidden="true">↓</span></button>}
          </div>}
          {stamped && outcome && reply && <section className="tea-receipt" ref={receipt} tabIndex={-1} aria-label={'本次回执，' + outcome.seal}>
            <div className="tea-receipt-head"><p className="tea-label">{reader === 0 && choice === 0 ? 'Mia 的回信' : '读者回信'}</p>
              <strong className={'tea-ink' + (fits ? ' tea-ink-good' : '')}>{outcome.seal}</strong></div>
            <p lang="en">{reply.reply}</p><p>{outcome.translation}</p>
            <button className="tea-receipt-own" onClick={() => onStart('own')}>试我的文案 <span aria-hidden="true">↗</span></button>
            <p className="receipt-tip">店家原帖被转进群聊。如果只剩标题，这顿早茶还像招聘吗？</p>
            <div className="tea-again"><button className="tea-text-button" onClick={changeReader}>换人再试</button>
              <a href="#mail/guangzhou" onClick={() => setStory({ stage: 2, reach: 2, branch: reader, style: choice!, coverReply: outgoing ? [...outgoing] : null })}>去做广州转发卡 ↗</a></div>
            {archiveError && <p role="status">{archiveError}</p>}
          </section>}
        </section>}
      </article>
    </main>
    <footer className="tea-width tea-footer">
      <nav aria-label="其他城市来信"><span>换一站</span><a href="#mail/foshan">佛山 · 读家具帖</a><a href="#mail/shenzhen">深圳 · 换发帖人</a></nav>
      <div><label><Checkbox checked={skip} onChange={e => setSkip(e.target.checked)}/>下次不再显示</label>
        <button className="tea-text-button" aria-pressed={reduceMotion} onClick={toggleMotion}>{reduceMotion ? '已减少动效' : '减少动效'}</button></div>
    </footer>
  </div>;
}
