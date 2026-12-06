/**
 * 通行证图片导出
 * ------------------------------------------------------------------
 * 用 Canvas 2D 自绘，不依赖任何第三方库，保证导出真实可用。
 * 卡片上只显示来源编号与短标题；完整链接随文本导出。
 */
import { CHECK_POINTS, CHECK_STROKE_WIDTH, CHECK_VIEWBOX } from '@/components/CheckMark';
import reverseLogo from '@/assets/lockup-reverse.svg?inline';

export interface PassportCardData {
  passNo: string;
  issuedAt: string;
  sourceText: string;
  currentSourceText?: string;
  initialEnglish?: string;
  finalEnglish: string;
  glossary: { term: string; gloss: string } | null;
  intents: string[];
  handled: string[];
  stamps: { label: string; detail: string }[];
  sources: { no: number; shortTitle: string }[];
  background: string | null;
  /** V3：发布身份与目标读者 */
  publisherLine?: string;
  audienceLine?: string;
  /** V3：必须保留的信息及其核对结果 */
  facts?: string[];
  /** V3：采用的修订 */
  revisions?: string[];
  /** V3：当前版本的试读结果摘要 */
  readingLines?: string[];
  /** V3：未确认事项 */
  pending?: string[];
  /** 已加载完成的刘看山形象；为 null 时正常导出正文，仅不绘制形象 */
  kanshan?: HTMLImageElement | null;
  brand?: HTMLImageElement | null;
  demo?: boolean;
  local?: boolean;
  pendingEnglish?: boolean;
}

const PAPER = '#F5EEDC';
const INK = '#173D3A';
const STAMP = '#D6503F';
const GOLD = '#C6A25A';
const EDGE = '#DDD0B4';

const DISCLAIMER = '本通行证记录的是你在本次办理中完成的动作，不构成真实性、翻译质量或海外传播效果的认证。完整来源链接随文本一并导出。';

/** 导出用角色图（项目同源资源） */
const KANSHAN_EXPORT_SRC = '/images/liu-kanshan.png';

/** 按最大宽度折行，返回行数组。 */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  // CJK 与全角标点可逐字断行；拉丁字母、数字和连字符必须整词断行
  const isBreakable = (ch: string) => !/[A-Za-z0-9'’\-–—.,!?;:()"“”]/.test(ch);

  for (const para of String(text).split('\n')) {
    // 先切成「可断点分隔的词元」：
    // - 连续拉丁片段算一个词元
    // - 连续 CJK 片段（最长 4 字）合为一个词元，避免「真香」这类关键词被拆开
    const tokens: string[] = [];
    let buf = '';
    let cjk = '';
    const flushLatin = () => { if (buf) { tokens.push(buf); buf = ''; } };
    const flushCjk = () => { if (cjk) { tokens.push(cjk); cjk = ''; } };

    for (const ch of para) {
      if (/[\u4e00-\u9fff\u3040-\u30ff]/.test(ch)) {
        flushLatin();
        cjk += ch;
        // 超过 4 字的长中文串允许在此断开，否则会整段溢出
        if (cjk.length >= 4) flushCjk();
      } else if (isBreakable(ch)) {
        flushLatin(); flushCjk();
        tokens.push(ch);
      } else {
        flushCjk();
        buf += ch;
      }
    }
    flushLatin(); flushCjk();

    let line = '';
    for (const tk of tokens) {
      const test = line + tk;
      if (ctx.measureText(test).width > maxW && line.trim()) {
        lines.push(line.replace(/\s+$/, ''));
        // 换行后丢弃行首空格，避免左缘不齐
        line = tk === ' ' ? '' : tk;
      } else {
        line = test;
      }
      // 单个词元本身超宽（极长英文单词或 URL）时按字符强制切分
      while (ctx.measureText(line).width > maxW && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line.replace(/^\s+|\s+$/g, ''));
  }
  return lines;
}

export function renderPassportCard(data: PassportCardData): HTMLCanvasElement {
  const W = 1200;
  const SCALE = 2;
  const PAD = 72;
  const INNER = W - PAD * 2;

  // 先用离屏上下文测量所需高度
  const probe = document.createElement('canvas').getContext('2d')!;
  const F = '"PingFang SC","Microsoft YaHei",sans-serif';
  const M = 'Consolas,"Courier New",monospace';

  let h = 0;
  h += 150;                                   // 页眉
  h += 56;                                    // 原文标题
  probe.font = `26px ${F}`;
  h += wrap(probe, data.sourceText, INNER).length * 42 + 30;
  if (data.currentSourceText) {
    h += 66 + wrap(probe, data.currentSourceText, INNER).length * 42;
  }
  if (data.initialEnglish) {
    probe.font = `26px ${M}`;
    h += 66 + wrap(probe, data.initialEnglish, INNER).length * 42;
  }
  h += 56;                                    // 英文标题
  probe.font = `30px ${M}`;
  h += wrap(probe, data.finalEnglish, INNER - 48).length * 48 + 40;
  if (data.glossary) {
    h += 50;
    probe.font = `22px ${F}`;
    h += wrap(probe, data.glossary.gloss, INNER - 44).length * 34 + 46;
  }
  if (data.background) {
    h += 50;
    probe.font = `22px ${F}`;
    h += wrap(probe, data.background, INNER).length * 34 + 24;
  }
  h += 52 + Math.max(1, data.intents.length) * 44;         // 长标签有可能每项占一行
  if (data.handled.length > 0) {
    probe.font = `21px ${F}`;
    h += 56 + data.handled.reduce((total, item) => total + wrap(probe, `· ${item}`, INNER).length * 38, 0);
  }
  // V3 新增区块
  if (data.publisherLine || data.audienceLine) h += 52 + 2 * 34;
  probe.font = `21px ${F}`;
  for (const items of [data.facts, data.pending]) {
    if (items?.length) h += 52 + items.reduce((total, t) => total + wrap(probe, `· ${t}`, INNER).length * 34, 0);
  }
  if (data.revisions?.length) {
    probe.font = `21px ${F}`;
    for (const r of data.revisions) h += wrap(probe, `· ${r}`, INNER).length * 32;
    h += 52 + 10;
  }
  if (data.readingLines?.length) {
    probe.font = `21px ${F}`;
    for (const r of data.readingLines) h += wrap(probe, r, INNER).length * 32;
    h += 52 + 10;
  }
  // 印章按两列布局，行数随数量增长
  const stampHeight = Math.max(Math.ceil(data.stamps.length / 2) * 92, 154) + 24;
  h += 56 + stampHeight;
  h += 52 + data.sources.length * 34;                       // 来源
  probe.font = `17px ${F}`;
  h += 60 + wrap(probe, DISCLAIMER, INNER).length * 28;     // 免责声明（实测行数）
  // 预留安全余量，最终会按真实内容高度裁掉多余空白
  const H = Math.max(900, h + 80);

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);

  // --- 背景纸 ---
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  for (let y = 0; y < H; y += 3) {
    ctx.globalAlpha = 0.05;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  let y = 0;

  // --- 页眉 ---
  ctx.fillStyle = INK;
  ctx.fillRect(32, 32, W - 64, 96);
  if (data.brand) ctx.drawImage(data.brand, PAD, 47.5, 209, 65);
  const titleX = data.brand ? PAD + 239 : PAD;
  ctx.fillStyle = PAPER;
  ctx.font = `bold 34px ${F}`;
  ctx.fillText((data.brand ? '' : '梗海关 · ') + (data.pendingEnglish ? '中文待译单' : '文化通行证'), titleX, 81);
  ctx.fillStyle = GOLD;
  ctx.font = `16px ${M}`;
  ctx.fillText((data.pendingEnglish ? 'TRANSLATION BRIEF' : 'CULTURAL PASS') + (data.local ? ' · 本地自查' : ''), titleX, 107);
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD;
  ctx.font = `16px ${M}`;
  ctx.fillText(data.passNo, W - PAD, 78);
  ctx.fillStyle = 'rgba(245,238,220,0.8)';
  ctx.fillText(data.issuedAt, W - PAD, 103);
  ctx.textAlign = 'left';
  y = 128 + 48;

  const label = (t: string) => {
    ctx.fillStyle = '#6B8582';
    ctx.font = `bold 15px ${M}`;
    ctx.fillText(t, PAD, y);
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD, y + 10); ctx.lineTo(W - PAD, y + 10); ctx.stroke();
    y += 42;
  };

  // --- V3：发布身份与目标读者 ---
  if (data.publisherLine || data.audienceLine) {
    label('PUBLISHER & AUDIENCE · 发布身份与目标读者');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `21px ${F}`;
    if (data.publisherLine) { ctx.fillText(data.publisherLine, PAD, y); y += 34; }
    if (data.audienceLine) { ctx.fillText(data.audienceLine, PAD, y); y += 34; }
    y += 8;
  }

  // --- 原文 ---
  label('ORIGINAL · 中文原文');
  ctx.fillStyle = INK;
  ctx.font = `26px ${F}`;
  for (const l of wrap(ctx, data.sourceText, INNER)) { ctx.fillText(l, PAD, y); y += 42; }
  y += 24;

  if (data.currentSourceText) {
    label('CURRENT CHINESE · 当前中文稿');
    ctx.fillStyle = INK;
    ctx.font = `26px ${F}`;
    for (const l of wrap(ctx, data.currentSourceText, INNER)) { ctx.fillText(l, PAD, y); y += 42; }
    y += 24;
  }

  if (data.initialEnglish) {
    label('INITIAL ENGLISH · 最初的英文初稿');
    ctx.fillStyle = INK;
    ctx.font = `26px ${M}`;
    for (const l of wrap(ctx, data.initialEnglish, INNER)) { ctx.fillText(l, PAD, y); y += 42; }
    y += 24;
  }

  // --- 最终英文 ---
  label(data.local ? 'ENGLISH · 英文稿' : 'FINAL ENGLISH · 最终英文');
  ctx.fillStyle = STAMP;
  ctx.fillRect(PAD, y - 26, 5, 0); // 占位，稍后重绘左边条
  const enStartY = y;
  ctx.fillStyle = INK;
  ctx.font = `30px ${M}`;
  const enLines = wrap(ctx, data.finalEnglish, INNER - 48);
  for (const l of enLines) { ctx.fillText(l, PAD + 24, y); y += 48; }
  ctx.fillStyle = STAMP;
  ctx.fillRect(PAD, enStartY - 32, 5, enLines.length * 48);
  y += 30;

  // --- 中文词解释 ---
  if (data.glossary) {
    label(`GLOSSARY · ${data.glossary.term}`);
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `22px ${F}`;
    for (const l of wrap(ctx, data.glossary.gloss, INNER - 44)) { ctx.fillText(l, PAD + 20, y); y += 34; }
    y += 20;
  }

  // --- 背景备注（用户选择带入时才有）---
  if (data.background) {
    label('CONTEXT NOTE · 背景备注');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `22px ${F}`;
    for (const l of wrap(ctx, data.background, INNER)) { ctx.fillText(l, PAD, y); y += 34; }
    y += 14;
  }

  // --- 保留的意思 ---
  label('KEPT MEANING · 你选择保留的意思');
  ctx.font = `21px ${F}`;
  {
    // 按实际文字宽度自然流式排布，避免固定两列造成间距失衡
    let cx = PAD;
    let rows = 1;
    for (const t of data.intents) {
      const markSize = 21;
      const gap = 7;
      const w = Math.min(ctx.measureText(t).width + markSize + gap + 26, INNER);
      if (cx > PAD && cx + w > PAD + INNER) { cx = PAD; rows++; }
      const yy = y + (rows - 1) * 44;
      ctx.fillStyle = 'rgba(47,125,95,0.12)';
      ctx.fillRect(cx, yy - 22, w, 32);
      ctx.fillStyle = '#216048';
      ctx.save();
      ctx.translate(cx + 13, yy - 18);
      ctx.scale(markSize / CHECK_VIEWBOX, markSize / CHECK_VIEWBOX);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = CHECK_STROKE_WIDTH;
      ctx.beginPath();
      ctx.moveTo(...CHECK_POINTS[0]);
      ctx.lineTo(...CHECK_POINTS[1]);
      ctx.lineTo(...CHECK_POINTS[2]);
      ctx.stroke();
      ctx.restore();
      ctx.fillText(t, cx + 13 + markSize + gap, yy, w - markSize - gap - 26);
      cx += w + 12;
    }
    y += rows * 44 + 10;
  }

  if (data.handled.length > 0) {
    label('语境问题处理记录');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `21px ${F}`;
    for (const item of data.handled) {
      for (const line of wrap(ctx, `· ${item}`, INNER)) { ctx.fillText(line, PAD, y); y += 38; }
    }
    y += 14;
  }

  // --- V3：必须保留的信息 ---
  if (data.facts?.length) {
    label('REQUIRED FACTS · 必须保留的信息');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `21px ${F}`;
    for (const t of data.facts) {
      for (const line of wrap(ctx, `· ${t}`, INNER)) { ctx.fillText(line, PAD, y); y += 34; }
    }
    y += 10;
  }

  // --- V3：采用的修订 ---
  if (data.revisions?.length) {
    label('APPLIED REVISIONS · 采用的修订');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `21px ${F}`;
    for (const t of data.revisions) {
      for (const line of wrap(ctx, `· ${t}`, INNER)) { ctx.fillText(line, PAD, y); y += 32; }
    }
    y += 10;
  }

  // --- V3：当前版本的试读结果 ---
  if (data.readingLines?.length) {
    label(data.local ? 'SELF-CHECK · 本地自查' : data.demo ? 'READING · 预设试读' : 'READING · 知乎 AI 模拟试读');
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `21px ${F}`;
    for (const t of data.readingLines) {
      for (const line of wrap(ctx, t, INNER)) { ctx.fillText(line, PAD, y); y += 32; }
    }
    y += 10;
  }

  // --- V3：未确认事项 ---
  if (data.pending?.length) {
    label('PENDING · 未确认事项');
    ctx.fillStyle = STAMP;
    ctx.font = `21px ${F}`;
    for (const t of data.pending) {
      for (const line of wrap(ctx, `· ${t}`, INNER)) { ctx.fillText(line, PAD, y); y += 34; }
    }
    ctx.fillStyle = '#3D5F5C';
    y += 10;
  }

  // --- 印章 ---
  // 两列布局：V3 的章最多 6 枚，单行会超出画布宽度
  label('STAMPS · 已完成的动作');
  const stampTop = y;
  data.stamps.forEach((st, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = PAD + col * 290;
    ctx.save();
    ctx.translate(x + 130, stampTop + row * 92 + 32);
    ctx.rotate(((i % 2 === 0 ? -3 : 2) * Math.PI) / 180);
    ctx.strokeStyle = STAMP;
    ctx.lineWidth = 3;
    ctx.strokeRect(-128, -32, 256, 74);
    ctx.fillStyle = 'rgba(214,80,63,0.07)';
    ctx.fillRect(-128, -32, 256, 74);
    ctx.fillStyle = STAMP;
    ctx.font = `bold 22px ${F}`;
    ctx.textAlign = 'center';
    ctx.fillText(st.label, 0, 0, 232);
    ctx.font = `15px ${F}`;
    ctx.fillStyle = 'rgba(142,45,32,0.85)';
    ctx.fillText(st.detail, 0, 26, 232);
    ctx.restore();
  });
  ctx.textAlign = 'left';
  y = stampTop;

  // 刘看山形象：绘制在印章行右侧的空白处，不挤占正文
  if (data.kanshan && data.kanshan.naturalWidth > 0) {
    try {
      const img = data.kanshan;
      const ih = 132;
      const iw = Math.round(ih * (img.naturalWidth / img.naturalHeight));
      const ix = W - PAD - iw;
      const iy = y - 26;
      // 深色衬底，保证白色形象在纸色上可辨
      ctx.save();
      ctx.fillStyle = INK;
      ctx.beginPath();
      const bx = ix - 14, by = iy - 10, bw = iw + 28, bh = ih + 34;
      const r = 6;
      ctx.moveTo(bx + r, by);
      ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
      ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
      ctx.arcTo(bx, by + bh, bx, by, r);
      ctx.arcTo(bx, by, bx + bw, by, r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.stroke();
      ctx.drawImage(img, ix, iy, iw, ih);
      ctx.fillStyle = GOLD;
      ctx.font = `13px ${F}`;
      ctx.textAlign = 'center';
      ctx.fillText('语境查验员 刘看山', ix + iw / 2, iy + ih + 18);
      ctx.restore();
      ctx.textAlign = 'left';
    } catch { /* 绘制失败不影响正文导出 */ }
  }

  // 印章占用的实际高度：按两列布局的行数计算，并保证不低于角色图高度
  y = stampTop + stampHeight;

  // --- 来源（卡片只显示编号与短标题）---
  label('SOURCES · 来源信息');
  ctx.font = `19px ${F}`;
  for (const s of data.sources) {
    ctx.strokeStyle = '#6B8582';
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD, y - 16, 32, 24);
    ctx.fillStyle = '#6B8582';
    ctx.font = `15px ${M}`;
    ctx.fillText(String(s.no), PAD + 11, y + 2);
    ctx.fillStyle = '#3D5F5C';
    ctx.font = `19px ${F}`;
    ctx.fillText(s.shortTitle, PAD + 46, y + 2);
    y += 34;
  }
  y += 18;

  // --- 免责声明 ---
  ctx.strokeStyle = EDGE;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
  ctx.setLineDash([]);
  y += 30;
  ctx.fillStyle = '#6B8582';
  ctx.font = `17px ${F}`;
  for (const l of wrap(ctx, DISCLAIMER, INNER)) { ctx.fillText(l, PAD, y); y += 28; }

  // --- 按真实内容高度裁剪，消除底部多余空白 ---
  const contentH = Math.max(900, Math.round(y + 44));
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = W * SCALE;
  finalCanvas.height = contentH * SCALE;
  const fctx = finalCanvas.getContext('2d')!;
  // 先铺底色，避免裁剪区域出现透明边
  fctx.fillStyle = PAPER;
  fctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
  fctx.drawImage(canvas, 0, 0, W * SCALE, contentH * SCALE, 0, 0, W * SCALE, contentH * SCALE);

  // 边框按最终高度绘制，保证四边闭合
  fctx.scale(SCALE, SCALE);
  fctx.strokeStyle = INK;
  fctx.lineWidth = 3;
  fctx.strokeRect(22, 22, W - 44, contentH - 44);
  fctx.strokeStyle = GOLD;
  fctx.lineWidth = 1;
  fctx.strokeRect(32, 32, W - 64, contentH - 64);

  return finalCanvas;
}

/** 触发下载；返回是否成功。 */
/** 加载同源角色图片；失败或超时返回 null，导出照常进行。 */
function loadImage(src: string, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (v: HTMLImageElement | null) => { if (!settled) { settled = true; resolve(v); } };
    const timer = setTimeout(() => done(null), timeoutMs);
    img.onload = () => { clearTimeout(timer); done(img); };
    img.onerror = () => { clearTimeout(timer); done(null); };
    img.src = src;        // 同源资源，无跨域污染
  });
}

export async function downloadPassportImage(data: PassportCardData): Promise<boolean> {
  // 等待图片加载完成后再绘制，避免导出空白
  const [kanshan, brand] = await Promise.all([
    data.kanshan ?? loadImage(KANSHAN_EXPORT_SRC), data.brand ?? loadImage(reverseLogo),
  ]);
  const canvas = renderPassportCard({ ...data, kanshan, brand });
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.passNo}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
