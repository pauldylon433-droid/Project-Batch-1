import { useState } from 'react';
import { diagramText, readInquiry } from '@shared/inquiry.mjs';
import { CheckMark } from '@/components/CheckMark';
import { InspectorNote } from './TradePaper';
import { SofaPlan } from './SofaPlan';
import { TurnPlan, useSeatProgress } from './TurnPlan';
import { type Pick, type Revision } from './order';

export function FirstCall({ v, onPick }: { v: Revision; onPick: (p: Pick) => void }) {
  const open = readInquiry(v.text).kind === 'open';
  return <section className="trade-panel trade-stage first-diagram">
    <h2>{open ? '这封来信，还差哪一句？' : '你会把哪张图送到打样台？'}</h2>
    {open ? <><p>先把你要问的细节写准。买家可以直接回复文字。</p><button className="btn btn-primary" onClick={() => onPick('ask')}>先问清参照</button></> : <>
      <p>从上往下看，靠背在上方。点一张图，再换个角度看看。</p>
      {v.pick && <p className="trade-hint">可以重选。交接单仍会保留你第一次的判断。</p>}
      <div className="trade-diagrams">{(['A','B'] as const).map(side => <button className="plan-choice" key={side} onClick={() => onPick(side)} aria-label={'选图 ' + side + (side === 'A' ? '，正面看长座在左' : '，正面看长座在右')} aria-pressed={v.pick === side}>
        <span className="plan-label"><b>图 {side}</b><span>工厂图纸</span></span><SofaPlan side={side} color={v.color}/>
        <span className="plan-foot">{side === 'A' ? '正面看 · 长座在左' : '正面看 · 长座在右'}{v.pick === side && <CheckMark/>}</span>
      </button>)}</div><button className="btn ask-first" onClick={() => onPick('ask')}>先不选，问问买家</button></>}
  </section>;
}
export function Perspective({ v, onContinue }: { v: Revision; onContinue: () => void }) {
  const reading = readInquiry(v.text);
  const [view, setView] = useState<'facing' | 'seated'>('facing');
  const [hand, setHand] = useState<'left' | 'right'>(reading.side ?? 'left');
  const implied = ((view === 'facing') === (hand === 'left')) ? 'A' : 'B';
  const seated = view === 'seated';
  const p = useSeatProgress(seated);
  const moving = p !== Number(seated);
  const [tried,setTried] = useState(false);
  const swap = () => { setTried(true);setView(seated ? 'facing' : 'seated'); };
  const handName = hand === 'left' ? '左手' : '右手';
  return <section className="trade-panel trade-stage viewpoint">
    <h2>{reading.kind === 'open' ? '请买家用什么作参照？' : '坐下来，左右会变吗？'}</h2>
    {reading.kind === 'open' ? <><p>请买家提供样品、色板编号或其他参照。想改这句追问，可以点「换来信 / 改样单」。</p><blockquote>{v.en}</blockquote></> : <>
      <p>点图让刘看山转身。图纸不动，红箭头始终指向他的{handName}边。</p>
      <div className="perspective-grid">
        <button type="button" className="perspective-board" aria-label="点击图纸切换站姿和坐姿" aria-pressed={seated} onClick={swap}>
          <span className="plan-label"><b>俯视图</b><span>斜线区为长座</span></span>
          <TurnPlan progress={p} hand={hand} color={v.color}/>
        </button>
        <div className="perspective-control">
          <div className="point-hand" role="group" aria-label="观察刘看山的哪只手">
            {(['left','right'] as const).map(h => <button key={h} aria-pressed={h === hand} onClick={() => setHand(h)}>{h === 'left' ? '左手' : '右手'}</button>)}
          </div>
          <div className="turn-readout" aria-live="polite" aria-atomic="true" aria-busy={moving}>
            <b>{moving ? '…' : '图 ' + implied}</b>
            <div><strong>{moving ? '刘看山正在转身' : seated ? '坐在沙发上' : '面对沙发'}</strong>
              <p>{moving ? '看红箭头怎么转。' : handName + '指向图纸' + (implied === 'A' ? '左' : '右') + '侧。'}</p></div>
          </div>
          <button className={'btn seat-action ' + (tried ? '' : 'btn-primary')} onClick={swap}>
            <span aria-hidden="true">↻</span> {seated ? '让刘看山站回来' : '让刘看山坐下'}
          </button>
        </div>
      </div>
      <p className="view-takeaway">{reading.kind === 'explicit' ? '买家已经说明是从哪边看的。对应' + diagramText(reading.diagram) + '，再请对方确认图号。'
          : (v.pick === 'ask' ? '幸好你多问了一句。' : '你刚才选了图 ' + v.pick + '。') +
            '买家没说从哪边看，最好发两张图请对方选。'}</p>
      <p className="trade-hint">{v.build === 'fixed' ? '长座出厂后不能换边，请先确认图号。' : '长座安装时能换边，价格相同，可以先报价。'}</p>
    </>}
    <button className={'btn inquiry-continue ' + (tried || reading.kind==='open' ? 'btn-primary' : '')} onClick={onContinue}>
      准备买家确认单 <span aria-hidden="true">→</span>
    </button>
  </section>;
}
export function SourceDrawer() {
  return <details className="trade-details"><summary>为什么值得问？看两种真实的标法</summary><div>
    <p>BM Furniture 的角沙发指南让顾客站到沙发前判断左右。<a href="https://bmfurniture.co.uk/retail-furniture/buying-guides/left-or-right-hand-corner-sofa/" target="_blank" rel="noreferrer">阅读选购指南</a></p>
    <p>Karimoku 的 CASTOR 系列手册按坐姿给部件名称里的 L、R 定向，见 PDF 第 6 页。<a href="https://www.karimoku-newstandard.jp/cn/wp-content/uploads/sites/4/2022/10/24_CASTOR-LOBBY-SOFA-SYSTEM_EN_05_DP.pdf" target="_blank" rel="noreferrer">打开系列手册</a></p>
    <p className="trade-hint">编辑选编的公开资料。具体订单由持链接人对图确认。</p></div></details>;
}
export function CopyStory() {
  const [pick, setPick] = useState('');
  return <details className="trade-details"><summary>刘看山的文案夹 · 这张沙发真的能「躺平」吗？</summary><div>
    <p>佛山品牌想发「下班就想躺平」。工厂只给了外观图，没提供靠背可调的规格。你会发哪句？</p>
    <div className="trade-actions">{['The sofa reclines flat.', 'Off the clock. Time to unwind.'].map(line => <button className="trade-option" aria-pressed={pick === line} key={line} onClick={() => setPick(line)}>{line}</button>)}</div>
    {pick && <InspectorNote>{pick.startsWith('The sofa') ? '这句会让买家期待靠背能放平。要用它，得先请工厂确认机构和角度。' : '这句留下了下班松口气的心情。工厂没有提供的功能，也就没有顺手写进文案。'}</InspectorNote>}
    <p className="trade-hint">知乎访谈里，彭凯平谈到「躺平」也可表达情绪和生活态度。这给文案提供语境，产品规格仍要向工厂核实。<a href="https://www.zhihu.com/tardis/zm/art/449058912" target="_blank" rel="noreferrer">阅读知乎访谈</a></p>
  </div></details>;
}
