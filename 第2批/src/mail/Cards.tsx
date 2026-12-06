import { useEffect, useRef, useState } from 'react';
import type { PublicPost } from '@shared/mail.mjs';
import { postText } from './store';

export const FOOD = '/images/last-dumpling.jpg';
const W = 800, PAD = 40;
let picture: Promise<HTMLImageElement> | undefined;
function photo() {
  if (!picture) picture = new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img);
    img.onerror = () => { picture = undefined; reject(new Error('配图还未载入，请重试。')); }; img.src = FOOD;
  });
  return picture;
}
function lines(ctx: CanvasRenderingContext2D, text: string) {
  const rows: string[] = [];
  const fits = (s: string) => ctx.measureText(s).width <= W - 2 * PAD;
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (fits(next)) { line = next; continue; }
      if (line) rows.push(line);
      line = '';
      for (const letter of word) {
        if (line && !fits(line + letter)) { rows.push(line); line = ''; }
        line += letter;
      }
    }
    rows.push(line);
  }
  return rows;
}
const headingFont = 'bold 46px Georgia, "Microsoft YaHei", serif';
const bodyFont = '32px Georgia, "Microsoft YaHei", serif';
export async function cardBitmap(p: PublicPost) {
  const canvas = document.createElement('canvas'); canvas.width = W;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('浏览器未能生成图片。');
  ctx.font = headingFont; const title = lines(ctx, p.title);
  ctx.font = bodyFont; const caption = p.body ? lines(ctx, p.body) : [];
  const headEnd = 94 + title.length * 55 + 16;
  const photoEnd = headEnd + (p.photo ? 366 : 0);
  canvas.height = photoEnd + (caption.length ? 42 + caption.length * 42 : 0);
  ctx.fillStyle = '#fffcf1'; ctx.fillRect(0, 0, W, canvas.height);
  ctx.fillStyle = '#254f43'; ctx.fillRect(0, 0, W, 9);
  ctx.font = 'bold 23px "Trebuchet MS", sans-serif'; ctx.fillText(p.byline, PAD, 58, W - 2 * PAD);
  ctx.strokeStyle = '#cec5a9'; ctx.beginPath(); ctx.moveTo(PAD, 75); ctx.lineTo(W - PAD, 75); ctx.stroke();
  ctx.fillStyle = '#183e35'; ctx.font = headingFont;
  title.forEach((s, i) => ctx.fillText(s, PAD, 132 + i * 55));
  if (p.photo) {
    const img = await photo(), iw = W - 2 * PAD, ih = 350;
    const scale = Math.max(iw / img.naturalWidth, ih / img.naturalHeight);
    const sw = iw / scale, sh = ih / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, PAD, headEnd, iw, ih);
  }
  ctx.font = bodyFont; ctx.fillStyle = '#374d40';
  caption.forEach((s, i) => ctx.fillText(s, PAD, photoEnd + 43 + i * 42));
  return { canvas, stops: [headEnd / canvas.height, photoEnd / canvas.height, 1] };
}
export function PostCard({ post, onLayout }: { post: PublicPost; onLayout?: (stops: number[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true; setFailed(false);
    cardBitmap(post).then(d => {
      if (!active || !canvas.current) return;
      const c = canvas.current; c.width = d.canvas.width; c.height = d.canvas.height;
      c.getContext('2d')!.drawImage(d.canvas, 0, 0); onLayout?.(d.stops);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [post.byline, post.title, post.body, post.photo, onLayout]);
  return failed ? <p>{postText(post)} · 配图暂时未载入</p> : <canvas ref={canvas} className="mail-canvas" role="img" aria-label={postText(post)} />;
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function saveText(text: string, name: string) {
  downloadBlob(new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' }), name);
}
export async function saveCard(post: PublicPost) {
  const { canvas } = await cardBitmap(post);
  const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('图片生成失败，请重试。');
  downloadBlob(blob, 'Context-Customs-share-card.png');
}
export function cropPost(p: PublicPost, cut: number, pin: boolean): PublicPost {
  return { ...p, photo: p.photo && (cut >= 1 || pin), body: cut >= 2 ? p.body : '' };
}
const CUTS = ['只留标题', '标题与照片', '完整转发'];
export function CropTable({ full, cut, pin, setCut }: { full: PublicPost; cut: number; pin: boolean; setCut: (n: number) => void }) {
  const [stops, setStops] = useState([.32,.83,1]);
  const frame = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const effective = pin && cut === 0 ? 1 : cut;
  function move(y: number) {
    const rect = frame.current?.getBoundingClientRect(); if (!rect?.height) return;
    const ratio = (y - rect.top) / rect.height;
    const closest = [0,1,2].reduce((a, b) => Math.abs(stops[b] - ratio) < Math.abs(stops[a] - ratio) ? b : a);
    setCut(closest);
  }
  return <div className="crop-table"><div><h3>拖动截图下沿</h3><div className="crop-frame" ref={frame}>
    <PostCard post={full} onLayout={setStops}/>
    <div className="crop-mask" style={{top:(stops[effective] * 100) + '%'}}/>
    <div className="crop-edge" role="slider" aria-label="截图下沿" aria-valuemin={0} aria-valuemax={2} aria-valuenow={cut} aria-valuetext={CUTS[effective]} tabIndex={0}
      style={{top:(stops[effective] * 100) + '%'}}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); dragged.current = true; }}
      onPointerMove={e => { if (dragged.current) move(e.clientY); }}
      onPointerUp={e => { if (dragged.current) move(e.clientY); dragged.current = false; }}
      onLostPointerCapture={() => { dragged.current = false; }}
      onKeyDown={e => {
        const values: Record<string,number> = { ArrowUp: cut - 1, ArrowLeft: cut - 1, ArrowDown: cut + 1, ArrowRight: cut + 1, Home: 0, End: 2 };
        if (e.key in values) { e.preventDefault(); setCut(Math.min(2, Math.max(0, values[e.key]))); }
      }}><span aria-hidden="true">↕</span></div></div></div>
    <div><h3>对方手机里只剩这些</h3><div className="crop-phone"><PostCard post={cropPost(full, cut, pin)}/></div></div>
    <div className="mail-options crop-presets" role="group" aria-label="截图范围">{CUTS.map((x,i) => <button type="button" key={x} aria-pressed={cut===i} onClick={() => setCut(i)}>{x}</button>)}</div>
  </div>;
}
