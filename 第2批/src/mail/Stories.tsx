import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BRAND, EMPLOYEE, FS_LINES, GZ_BODY, GZ_CARD, GZ_TITLE, GZ_FOLLOW as FOLLOW, GZ_REPLIES as REPLIES, SZ_LINES, sampleLetter, type PublicPost } from '@shared/mail.mjs';
import { readInquiry, SAMPLE_INQUIRY } from '@shared/inquiry.mjs';
import { Checkbox } from '@/components/CheckMark';
import { CITIES, CityHeading, CityRail, NextPost } from '@/components/Itinerary';
import { InspectorNote, TradeFrame } from '@/trade/TradePaper';
import { openFromMail } from '@/trade/useOrder';
import { CropTable, cropPost, FOOD, PostCard, saveCard, saveText } from './Cards';
import { Mailbox, History } from './Mailbox';
import { GZ_SOURCE as GZ, GZ_POST as gzPost, guangzhouReplyPost } from './guangzhou';
import { LABEL, postText, receiptText, record, samePost, unsavedMail, useEntries, useMailDraft, type Entry, type Scene } from './store';

const FS = '今天不卷了，回家躺平。';
const SZ = '打工人终于能出门透口气了。';
const createPost = (byline: string, title: string, body = '', photo = false): PublicPost => ({ byline, title, body, photo });
const fsPost = (title: string) => createPost('At Home · Foshan', title);
const szPost = (staff: boolean, title: string) => createPost(staff ? EMPLOYEE : BRAND, title);
const places = {
  guangzhou: { en: 'GUANGZHOU', title: '最后一只虾饺，分谁一半？', href: 'https://www.zhihu.com/roundtable/question2', link: '知乎圆桌《问题不大｜赐我一个搭子》', insight: '延伸阅读里有不同活动的“搭子”。这条早茶文案靠分虾饺的小动作交代两人的关系。' },
  foshan: { en: 'FOSHAN', title: '沙发听说你想躺平。', href: 'https://www.zhihu.com/tardis/zm/art/449058912', link: '知乎访谈 · 彭凯平对话比尔·博内特', insight: '对照访谈中谈及的“躺平”，再看一眼商品帖。表达生活态度和承诺靠背角度，各需要什么证据？' },
  shenzhen: { en: 'SHENZHEN', title: '换个署名，还好笑吗？', href: 'https://media.people.com.cn/n1/2020/1028/c40606-31908489.html', link: '北青报评论《“打工人”自嘲背后也有坚韧与奋斗》· 人民网转载', insight: '“打工人”可以是说话人对自己的称呼。发帖人换成品牌，读者还能听出同样的自嘲吗？' },
};
function Story({ city, children, blind = false, chapter = 0 }: {
  city: Scene; children: ReactNode; blind?: boolean; chapter?: number;
}) {
  const place = places[city];
  const directions = {
    guangzhou: ['先猜对方在求职还是接梗，再拆续信。', '看看两位读者的下文，替店家各回一句。', '裁掉照片或正文，看看转发后还剩多少笑点。'],
    foshan: ['先只看英文，选一句你会回的话，再揭晓中文。', '试着保住“躺平”的笑点，再把买家追问的细节带去对图。'],
    shenzhen: ['先换署名，再换代词。看看谁在自嘲，谁听起来像在教训人。'],
  };
  const end = city === 'guangzhou' ? chapter === 2 : !blind;
  const root = useRef<HTMLElement>(null);
  const previous = useRef(chapter);
  useLayoutEffect(() => {
    if (previous.current === chapter) return;
    previous.current = chapter;
    root.current?.querySelector('h1')?.focus({ preventScroll:true });
    window.scrollTo({top:0,behavior:'instant'});
  }, [chapter]);
  return <TradeFrame><article className="mail-story" ref={root}>
    <CityRail city={city}/>
    <CityHeading city={city} label={CITIES[city].name + ' · ' + ({guangzhou:'早茶店',foshan:'家具品牌',shenzhen:'户外品牌'}[city])}
      title={blind ? '你会怎样回这条家具帖？' : place.title}>{directions[city][chapter]}</CityHeading>{children}
    {!blind && <details className="mail-source"><summary>延伸阅读 · 这个梗怎么用？</summary><p>{place.insight}</p><a href={place.href} target="_blank" rel="noreferrer">{place.link} ↗</a>
      <p className="mail-hint">阅读材料用来解释语境。这里的品牌和剧情回信均为虚构。</p></details>}
    {unsavedMail() && <p role="status">浏览器当前只在此窗口暂存稿件。关页前请下载要留的文案和回信。</p>}
    {end ? <NextPost city={city}/> : <footer className="mail-footer"><a href="#hall/own">试我的文案 ↗</a></footer>}
  </article></TradeFrame>;
}
function Steps({ labels, active, reach, go }: { labels: string[]; active: number; reach: number; go: (s: number) => void }) {
  return <nav className="mail-steps" aria-label="本关进度">{labels.map((s,i) => <button key={s} disabled={i > reach}
    aria-current={active === i ? 'step' : undefined} onClick={() => go(i)}><span>{i + 1}.</span>{s}</button>)}</nav>;
}
function Field({ label, value, change, limit = 280 }: { label: string; value: string; change: (s: string) => void; limit?: number }) {
  return <label className="mail-field">{label}<textarea rows={2} maxLength={limit} value={value} onChange={e => change(e.target.value)}/></label>;
}
function Original({ text, en }: { text: string; en?: string }) {
  return <aside className="mail-original"><small>中文原句</small><p>{text}</p>{en && <><small>最初的英文帖</small><p lang="en">{en}</p></>}</aside>;
}
function Callout({ children, meaning }: { children: ReactNode; meaning?: string }) {
  return <blockquote className="mail-letter"><small>剧情模拟 · 读者回信</small><p lang="en">{children}</p>
    {meaning && <span className="letter-meaning">{meaning}</span>}</blockquote>;
}
function options(labels: string[], choice: number, select: (n: number) => void) {
  return <div className="mail-options">{labels.map((label, i) => <button className="btn" key={label} aria-pressed={choice === i} onClick={() => select(i)}>{label}</button>)}</div>;
}
export function Guangzhou() {
  const [d, set] = useMailDraft('guangzhou', { stage: 0, reach: 0, guess: -1, branch: 0, style: 0,
    replies: REPLIES.map(x => [...x]), coverReply: null as string[] | null, cut: 2, pin: false, shareTitle: GZ_TITLE });
  const entries = useEntries('guangzhou');
  const [notice, note] = useState('');
  const stage = (s: number) => { set({ stage: s, reach: Math.max(s, d.reach), coverReply: s === 2 ? d.coverReply : null }); note(''); };
  const visible = cropPost({ ...gzPost, title: d.shareTitle }, d.cut, d.pin);
  const pair = (d.stage === 2 && d.coverReply) || d.replies[d.style];
  function editReply(at: number, s: string) { const replies = d.replies.map((r,i) => i === d.style ? r.map((v,j) => j === at ? s : v) : r); set({replies}); }
  async function guess(i: number) { await record('guangzhou', gzPost, sampleLetter(gzPost)!, 'demo'); set({guess:i, stage:1, reach:Math.max(1,d.reach)}); }
  return <Story city="guangzhou" chapter={d.stage}><Steps labels={['猜读法','回续信','裁转发图']} active={d.stage} reach={d.reach} go={stage}/>
    {d.stage === 0 ? <div className="mail-split"><div className="mail-sheet"><Original text={GZ}/><PostCard post={gzPost}/></div>
      <section className="mail-desk"><Callout meaning="简历往哪儿投？">Where do I send my résumé?</Callout><InspectorNote>我的“误读”章都举起来了。等等，这人真想上班？</InspectorNote>
        <h2>你会怎么接这一句？</h2>{options(['解释一下，我们没招人','先别改，他在接梗','等一句，现在还说不准'], d.guess, guess)}</section></div>
    : d.stage === 1 ? <div className="mail-split"><div className="mail-sheet"><Original text={GZ} en={GZ_TITLE + ' ' + GZ_BODY}/><Callout>Where do I send my résumé?</Callout>
        {d.guess >= 0 && <small className="mail-hint">你的第一反应 · {['澄清招聘','接住玩笑','再多听一句'][d.guess]}</small>}</div>
      <section className="mail-desk"><h2>同一句开场，两种下文</h2>{options(['拆开 A 的下一句','拆开 B 的下一句'], d.branch, i => set({branch:i,style:i}))}
        <Callout meaning={d.branch === 0 ? '偷吃最后一只虾饺，我有二十年经验。@Mia' : '是付薪的周末岗位吗？我今天就能发简历。'}>{FOLLOW[d.branch]}</Callout>
        <InspectorNote>{d.branch === 0 ? '连偷吃虾饺的经历都写进了简历。店家可以接着演。' : '对方问到了薪酬和周末班。先说清楚，这回是约饭。'}</InspectorNote>
        {options(['顺着玩笑回','认真说明','两边都接得住'], d.style, i => set({style:i}))}
        <Field label="品牌回帖 · 英文可改" value={pair[0]} change={s => editReply(0,s)}/><Field label="对应中文 · 可改" value={pair[1]} change={s => editReply(1,s)}/>
        <details className="mail-quiet"><summary>把这句回给他，会发生什么？</summary><Mailbox bucket="guangzhou" post={guangzhouReplyPost(pair[0], d.branch)}/></details>
        <button className="btn btn-primary" onClick={() => stage(2)}>试试转发原帖</button></section></div>
    : <section className="mail-desk"><Original text={GZ} en={GZ_TITLE + ' ' + GZ_BODY}/><h2>群聊里的截图，少了哪一句？</h2>
      <p>拖动截图下沿，或点“只留标题”。看看朋友收到的版本，还能约到这顿早茶吗？</p>
      {d.coverReply && <details className="mail-quiet"><summary>刚才给读者 {d.branch === 0 ? 'A' : 'B'} 的回帖</summary>
        <p lang="en">{pair[0]}</p><p>{pair[1]}</p><p className="mail-hint">转发图只用店家原帖。下载帖子时，会一并保存这份回帖。</p></details>}
      <CropTable full={{ ...gzPost, title: d.shareTitle }} cut={d.cut} pin={d.pin} setCut={cut => set({cut})}/>
      <details className="mail-quiet" open><summary>改转发标题，保留原帖</summary><Field label="只在转发卡上使用的标题" value={d.shareTitle} change={shareTitle => set({shareTitle})}/>
        {options(['沿用原帖招募句','换成分虾饺的问句'], [GZ_TITLE,GZ_CARD].indexOf(d.shareTitle), i => set({shareTitle: [GZ_TITLE,GZ_CARD][i]}))}
        <label className="mail-check"><Checkbox checked={d.pin} onChange={e => set({pin:e.target.checked})}/>标题与照片一起转发</label></details>
      <InspectorNote>{visible.body ? '“分一半”还在。拆封回信，看看对方读到了邀请还是招聘。'
        : visible.title === GZ_CARD ? '你把“分一半”写进了标题，截图再短也带得走。'
          : visible.photo ? '照片留下了。读者看得见虾饺，还知道你想分给谁吗？'
            : visible.title === GZ_TITLE ? '只剩 recruiting 和 dim sum partners。你会当成招聘吗？' : '现在只剩你写的标题了。单看这句，别人知道发生了什么吗？'}</InspectorNote>
      <Mailbox bucket="guangzhou" post={visible}/>
      <div className="mail-options"><button className="btn" disabled={!d.shareTitle.trim()} onClick={async () => { try { await saveCard(visible); note('转发卡已生成。'); } catch (e) { note((e as Error).message); } }}>下载眼前这张转发图</button>
        <button className="btn" disabled={!d.shareTitle.trim() || !pair.every(s => s.trim())} onClick={() => saveText([GZ, '英文原帖', postText(gzPost), '本次转发', postText(visible),
          '最初来信（剧情模拟）', 'Where do I send my résumé?', '读者续信（剧情模拟）', FOLLOW[d.branch], '我的双语回帖', ...pair, receiptText(entries)].join('\n\n'), 'Guangzhou-dim-sum.txt')}>下载帖子与双语回帖</button>
        </div><p role="status">{notice}</p>
    </section>}</Story>;
}

export function Foshan() {
  const [d,set] = useMailDraft('foshan', { revealed: false, first:'', reading:'', line:FS_LINES[0] });
  const [notice,note] = useState('');
  const entries = useEntries('foshan'), post = fsPost(d.line);
  const [atInquiry, setAtInquiry] = useState(false);
  const editor = useRef<HTMLHeadingElement>(null);
  const buyerBox = useRef<HTMLDivElement>(null);
  const showBuyer = () => {
    setAtInquiry(true);
    buyerBox.current?.focus({preventScroll:true});
    buyerBox.current?.scrollIntoView({block:'start', behavior:'instant'});
  };
  function revisit(step: number) {
    if (step === 2) return showBuyer();
    setAtInquiry(false);
    if (step === 0) set({revealed:false});
    else {
      editor.current?.focus({preventScroll:true});
      editor.current?.scrollIntoView({block:'start', behavior:'instant'});
    }
  }
  async function reveal(reading: string) { await record('foshan', fsPost(FS_LINES[0]), sampleLetter(fsPost(FS_LINES[0]))!, 'demo'); set({revealed:true,reading}); }
  async function transfer(entry: Entry) {
    try { await openFromMail({ letterId:entry.id, source:FS, english:entry.post.title, reply:entry.reply, via:LABEL[entry.via] }); location.hash = 'sample'; }
    catch (err) { note((err as Error).message); }
  }
  const sideEntries = entries.filter(e => readInquiry(e.reply).kind !== 'open').reverse();
  const currentLetters = sideEntries.filter(e => samePost(e.post, fsPost(d.line.trim())));
  const previousLetters = sideEntries.filter(e => !currentLetters.includes(e));
  function showInquiry(e: Entry) {
    return <div key={e.id} className="buyer-follow"><small>{LABEL[e.via]} · 回复 “{e.post.title}”</small><p lang="en">{e.reply}</p>
      {e.via === 'demo' && e.reply === SAMPLE_INQUIRY && <p className="mail-hint">买家想把长座放在左侧。是面对沙发，还是坐在沙发上？</p>}
      <button className="btn btn-primary" onClick={() => transfer(e)}>带着这封询盘去对图 <span aria-hidden="true">→</span></button></div>;
  }
  return <Story city="foshan" chapter={d.revealed ? 1 : 0} blind={!d.revealed}>
    <Steps labels={['读英文','改文案','看询盘']} active={!d.revealed ? 0 : atInquiry ? 2 : 1}
      reach={d.revealed ? 2 : 0} go={revisit}/>
    {!d.revealed ? <div className="mail-split blind-post"><div className="mail-sheet"><PostCard post={fsPost(FS_LINES[0])}/>
      <InspectorNote>中文我先替你捂住。只看这两句，你觉得店家在说什么？</InspectorNote></div>
      <section className="mail-desk"><h2>你会留哪条评论？</h2>
        {options(['靠背能放平到多少度？','今晚沙发赢了，我懂','我还没读准'], -1, i => reveal(['靠背能放平到多少度？','今晚沙发赢了，我懂','我还没读准'][i]))}
        <details className="mail-quiet" open={d.first ? true : undefined}><summary>我想自己回一句</summary>
          <Field label="你的第一反应" value={d.first} change={first => set({first})}/>
          <button className="btn" disabled={!d.first.trim()} onClick={() => reveal(d.first)}>记录我的读法，揭晓中文</button>
        </details></section></div>
    : <><div className="mail-split"><aside className="mail-sheet">
        <Original text={FS} en={FS_LINES[0]}/><h2>你刚才读到的意思</h2><p className="mail-first-reading">{d.reading}</p>
        <InspectorNote>下了班，谁都想躺平。可沙发靠背能放多平？工厂资料里没写。</InspectorNote>
        <button className="btn" onClick={() => revisit(0)}>再读一次英文帖</button></aside>
      <section className="mail-desk" onFocusCapture={() => setAtInquiry(false)}><h2 ref={editor} tabIndex={-1}>换一句，看评论往哪儿走</h2>
        {options(['原帖','写成功能','说得稳妥','保住笑点'], FS_LINES.indexOf(d.line), i => {set({line:FS_LINES[i]}); note('');})}
        <Field label="给读者看的英文 · 可改" value={d.line} change={line => {set({line}); note('');}}/>
        <p className="line-insight" aria-live="polite">{[
          'Lie flat 说的是人，还是沙发？拆封回信，看看读者怎么猜。',
          'Reclines flat 把“放平”写成了功能。先向工厂核实角度，再答复买家。',
          'Relax 留住了放松的意思，“不卷了”的调侃却淡了。',
          '把沙发写成今晚的赢家，能接住“不卷了”的玩笑，也没许诺靠背角度。',
        ][FS_LINES.indexOf(d.line)] ?? '这句是你自己写的。读者能分清心情和功能吗？'}</p>
        <Mailbox bucket="foshan" post={post} history={false}/>
      </section></div>
      <div className="mail-transfer" role="region" aria-label="买家询盘" tabIndex={-1} ref={buyerBox} onFocusCapture={() => setAtInquiry(true)}>
        <header><p className="place-name">佛山 · 从评论到询盘</p><h2>有人想订一张沙发</h2></header>
        {currentLetters.length ? currentLetters.map(showInquiry) : <div className="buyer-follow">
          <p>给当前英文帖附上一封模拟询盘，试试用图纸问清买家的意思。</p>
          <button className="btn btn-primary" disabled={!d.line.trim()} onClick={async () => {
            try { await record('foshan',fsPost(d.line.trim()),{reply:SAMPLE_INQUIRY,quote:''},'demo'); requestAnimationFrame(showBuyer); }
            catch (err) { note((err as Error).message); }
          }}>拆买家的后续来信</button>
          {!d.line.trim() && <small>先选一句或写下英文帖。</small>}</div>}
        {previousLetters.length > 0 && <details className="mail-quiet"><summary>查看其他版本的询盘（{previousLetters.length}）</summary>
          {previousLetters.map(showInquiry)}</details>}
        <p role="status">{notice}</p>
      </div>
      <History bucket="foshan" post={post}/>
      <div className="mail-options"><button className="btn" disabled={!d.line.trim()} onClick={() => saveText([FS, '我的盲读',d.reading,'当前英文',d.line, '事实待核 · 靠背角度',receiptText(entries)].join('\n\n'),'Foshan-copy-and-inquiries.txt')}>下载文案与询盘记录</button></div></>}
  </Story>;
}

export function Shenzhen() {
  const [d,set] = useMailDraft('shenzhen',{ staff:true, experiment:SZ_LINES[0], custom:false, employeeCopy:SZ_LINES[0], brandCopy:SZ_LINES[2] });
  const [note, setNote] = useState('');
  const active = szPost(d.staff,d.custom ? (d.staff ? d.employeeCopy : d.brandCopy) : d.experiment);
  const reply = sampleLetter(active);
  const entries = useEntries('shenzhen');
  const preview = useRef<HTMLDivElement>(null);
  const line = SZ_LINES.indexOf(active.title);
  const reaction = line === 0 ? (d.staff ? '我也是！再不看手机，屏幕使用时间都要报失踪了。' : '是你们团队周末要去团建吗？') :
    line === 1 ? (d.staff ? '等等，你也看到了我的屏幕使用时间？' : '我出个门，还得装备品牌批准？') : '自动回复已经设好，户外见！';
  function readDraft(staff: boolean) {
    set({staff,custom:true}); setNote('');
    requestAnimationFrame(() => {
      preview.current?.focus({preventScroll:true});
      preview.current?.scrollIntoView({block:'nearest',behavior:'instant'});
    });
  }
  return <Story city="shenzhen"><div className="mail-split voices">
    <section className="mail-sheet"><Original text={SZ}/>
      <h2>换个账号说这句话</h2><div className="mail-avatars">{[true,false].map(staff => <button key={String(staff)} aria-pressed={d.staff === staff} onClick={() => { set({staff, experiment:active.title, custom:false}); setNote(''); }}>
        <span aria-hidden="true">{staff ? '岑' : '△'}</span><b>{staff ? '员工小岑' : '户外品牌'}</b></button>)}</div>
      <p className="mail-hint">再换代词试试。英文里，touch grass 常用来打趣人该少刷屏，出门走走。</p>
      {options(['We · 我们','You · 你们'], line, i => { set({experiment:SZ_LINES[i],custom:false}); setNote(''); })}
      <div className="voice-preview" ref={preview} tabIndex={-1}>
        <div className="voice-live" aria-live="polite" aria-atomic="true">
          <div className="mail-mini-post"><small>{active.byline}</small><p lang="en">{active.title}</p></div>
          {reply && <Callout meaning={reaction}>{reply.reply}</Callout>}
        </div>
        <Mailbox bucket="shenzhen" post={active} history={false}/>
      </div>
    </section><section className="mail-desk">
      <InspectorNote>{line === 0 ? (d.staff ? '小岑说 We，把自己也算进去了。换成品牌号，“我们”又是谁？' : '品牌说 We，像在说自家团队。换成 You，看看语气怎么变。')
        : line === 1 ? (d.staff ? '这回是 You。小岑像在打趣朋友。换成品牌号，还是这口气吗？' : '品牌对顾客说 You，像在催人少刷手机。试着邀请读者，而别替他们做决定。')
          : '读一遍成稿。读者能听出来，说话的人是在调侃自己，还是在邀请别人？'}</InspectorNote>
      <h2>给两个账号各写一稿</h2>
      <p className="mail-hint">改稿会同步更新预览。切换示例时，两份成稿都保留。</p>
      <Field label="员工账号 · 英文成稿" value={d.employeeCopy} change={employeeCopy => { set({employeeCopy,staff:true,custom:true}); setNote(''); }}/>
      <Field label="品牌账号 · 英文成稿" value={d.brandCopy} change={brandCopy => { set({brandCopy,staff:false,custom:true}); setNote(''); }}/>
      <div className="mail-options"><button className="btn" onClick={() => readDraft(true)}>试读员工稿</button><button className="btn" onClick={() => readDraft(false)}>试读品牌稿</button>
        <button className="btn btn-primary" disabled={!d.employeeCopy.trim() || !d.brandCopy.trim()} onClick={() => { saveText([SZ, EMPLOYEE,d.employeeCopy,BRAND,d.brandCopy,receiptText(entries)].join('\n\n'),'Shenzhen-two-voices.txt'); setNote('两个账号的成稿已一起导出。'); }}>导出两份账号文案</button></div>
      <p role="status">{note}</p></section></div><History bucket="shenzhen" post={active}/></Story>;
}
export function MailLead() {
  return <section className="hall-correspondence">
    <a className="hall-photo-story" href="#mail/guangzhou" aria-label="拆广州的第一封回信">
      <img src={FOOD} alt="两双筷子伸向最后一只虾饺" width="1024" height="683"/>
      <span className="hall-photo-caption"><small>三城来信 · 广州</small><strong>最后一只虾饺，分谁一半？</strong>
        <span>拆早茶来信 ↗</span></span></a>
    <nav aria-label="其他城市"><a href="#mail/foshan">佛山 · 读家具帖 ↗</a><a href="#mail/shenzhen">深圳 · 换发帖人 ↗</a></nav>
    <div className="foshan-inquiry"><span>想直接跟进买家来信？</span><a href="#sample">接佛山询盘 <span aria-hidden="true">↗</span></a></div>
  </section>;
}
