import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KanshanMotion, useMotion, type KanshanPose } from './KanshanMotion';

export type HallDestination = 'own' | 'samples';
const pages: { tab: string; title: string; instruction: string; example: string; caption: string; pose: KanshanPose }[] = [
  { tab: '填原文', title: '先写下中文原句。', instruction: '点「试我的文案」，填好中文，再点「开始申报」。下一步选发帖人和读者。英文初稿可以稍后再写。',
    example: '早茶搭子招募中。', caption: '店家想约人一起吃点心。把这层背景写进申报单。', pose: 'greet' },
  { tab: '查语境', title: '哪层意思最容易被误解？', instruction: '用知乎 AI 查验时，点开疑问，补一句背景再复查。用本地自查时，自己写下想保留的意思。',
    example: '“招募”会让人想到工作吗？', caption: '这里想说的是一起吃早茶。要是有人来投简历，这句玩笑就没讲清楚。', pose: 'read' },
  { tab: '选表达', title: '试着用英文说一遍。', instruction: '知乎 AI 可以提供三种写法。本地自查时，写一版英文或贴上译稿。暂时没有英文，也能继续。',
    example: 'Looking for a dim sum buddy.', caption: '想保留“最后一只虾饺分你一半”？可以把这个具体动作写回英文里。', pose: 'idle' },
  { tab: '读回信', title: '核对原意，带走文案。', instruction: '看知乎 AI 的试读结果，或自己逐句核对。完成后可领取文化通行证。只有中文，就先导出待译单。',
    example: 'Where do I send my résumé?', caption: '这是广州剧情里的回信。也可以在校稿时生成好友盲读链接，看看真人会抓住哪个词。', pose: 'sway' },
];

export function GuideButton({ onStart, className }: { onStart: (where: HallDestination) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">使用说明</button>
    {open && createPortal(<Guide onClose={() => setOpen(false)} onStart={onStart}/>, document.body)}</>;
}

function Guide({ onClose, onStart }: { onClose: () => void; onStart: (where: HallDestination) => void }) {
  const { reduced } = useMotion();
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const page = pages[index];
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; };
  }, []);
  function close(where?: HallDestination) {
    ref.current?.close();
    onClose();
    if (where) onStart(where);
  }
  return <dialog ref={ref} className={'visitor-guide' + (reduced ? ' no-motion' : '')} aria-labelledby="guide-title"
    onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="guide-sheet">
      <header className="guide-header"><span><i aria-hidden="true"/>游客使用说明</span>
        <button type="button" className="guide-close" aria-label="关闭使用说明" autoFocus onClick={() => close()}>×</button></header>
      <h2 id="guide-title">一句文案，怎样过关？</h2>
      <nav className="guide-tabs" aria-label="申报指南章节">{pages.map((item, i) =>
        <button key={item.tab} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{item.tab}</button>)}</nav>
      <div className="guide-leaf" key={index} aria-live="polite">
        <div><p className="guide-count">第 {index + 1} / {pages.length} 步</p><h3>{page.title}</h3><p>{page.instruction}</p></div>
        <figure className="guide-example"><KanshanMotion pose={page.pose}/><figcaption><blockquote
          lang={index > 1 ? 'en' : 'zh-CN'}>{page.example}</blockquote><p>{page.caption}</p></figcaption></figure>
      </div>
      <footer className="guide-bottom">
        <p>个人申报不会自动发布。想先练一遍，可以用品牌示例，不消耗知乎额度。</p>
        <div><button type="button" className="guide-samples" onClick={() => close('samples')}>选个内置场景 <span aria-hidden="true">↗</span></button>
          {index < pages.length - 1 ? <button type="button" className="dispatch-button" onClick={() => setIndex(index + 1)}>下一步 <span aria-hidden="true">→</span></button>
            : <button type="button" className="dispatch-button" onClick={() => close('own')}>去填我的文案 <span aria-hidden="true">↗</span></button>}
        </div>
      </footer>
    </div>
  </dialog>;
}
