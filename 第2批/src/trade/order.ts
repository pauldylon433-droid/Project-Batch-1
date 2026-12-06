import { readInquiry, SAMPLE_INQUIRY, diagramText } from '@shared/inquiry.mjs';
import { validReply, validStamp } from '@shared/sample-receipt.mjs';
import { decodePacket, makePacket } from '@/services/linkPacket';

export const ORDER_KEY = 'mhg.sample.order.v1';
export const COLORS = ['Cream / 奶油白', 'Oat / 燕麦色', 'Moss / 苔绿色'];
export type Build = 'fixed' | 'reversible';
export type Pick = 'A' | 'B' | 'ask';
export type Choice = 'A' | 'B' | 'carry' | 'later' | 'unsure' | 'answer';
export type Stamp = { id: string; rev: number; key: string };
export type Reply = Stamp & { choice: Choice; shade: 'ok' | 'pending' | 'na'; note: string; time: string };
export type Basis = { quote: string; note: string; sources: { title: string; url: string; cached: boolean }[] };
export type Material = { text: string; build: Build; color: string; en: string; zh: string; basis?: Basis };
export type MailOrigin = { letterId: string; source: string; english: string; reply: string; via: string };
export type Invitation = Material & Stamp & { agreed?: { side: 'A' | 'B'; rev: number } };
export type Proof = { side: 'A' | 'B'; rev: number; via: 'link' | 'demo' };
export type Revision = Material & { rev: number; key: string; created: string; pick: Pick | null; sent: boolean; reviewed?: boolean; swatchQuestion?: boolean;
  demo?: Reply; actual?: Reply; inherited?: Proof; changes: string[]; origin?: MailOrigin };
export type Order = { id: string; versions: Revision[] };
export type Sheet = { id: string; rev: number; text: string; rows: [string, string][]; history: string[] };
export type Role = 'buyer' | 'receipt' | 'handoff';
export const buildName = (b: Build) => b === 'fixed' ? '出厂固定 / Factory-fixed' : '现场可换边 / Reversible kit';
export const viaName = (v: Proof['via']) => v === 'link' ? '持链接人回执 / Link reply' : '模拟买家 / Simulation';
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
export function questionFor(text: string, build: Build) {
  const reading = readInquiry(text);
  if (reading.kind === 'open') return { en: 'Which detail should our team follow, and can you describe the reference you mean?', zh: '您希望我们按哪个细节执行？可以描述一下您指的参照吗？' };
  if (build === 'reversible') return { en: 'Both layouts use the same kit. Do you prefer picture A or B for installation, or shall we leave it open?', zh: '两种摆法共用一套部件。安装时您偏好图 A、图 B，还是稍后决定？' };
  if (reading.diagram) return { en: 'We read your message as picture ' + reading.diagram + '. Is that the layout you want us to sample?', zh: '按来信的视角，我们理解为图 ' + reading.diagram + '。请确认是否按这个方向打样。' };
  return { en: 'When you face the sofa, which picture shows the chaise you want us to make, A or B?', zh: '当您面对沙发时，希望我们按图 A 还是图 B 制作长座？' };
}
export function newOrder(): Order {
  return { id: randomId(), versions: [{ rev: 1, key: randomId(), created: new Date().toISOString(), pick: null, sent: false,
    text: SAMPLE_INQUIRY, build: 'fixed', color: COLORS[0], ...questionFor(SAMPLE_INQUIRY, 'fixed'), changes: ['首次开单 / Opened'] }] };
}
export const current = (order: Order) => order.versions[order.versions.length - 1];
export function invitation(order: Order, v: Revision): Invitation {
  const { rev, key, text, build, color, en, zh } = v;
  return { id: order.id, rev, key, text, build, color: readInquiry(text).kind === 'open' ? '—' : color, en, zh,
    ...(v.inherited?.via === 'link' ? { agreed: { side: v.inherited.side, rev: v.inherited.rev } } : {}) };
}
const short = (s: unknown, limit: number) => typeof s === 'string' && s.trim().length > 0 && s.length <= limit;
export function isInvite(i: Invitation) {
  return !!i && validStamp(i) && short(i.text, 600) && ['fixed', 'reversible'].includes(i.build) &&
    short(i.color, 65) && short(i.en, 500) && short(i.zh, 500) &&
    (!i.agreed || (['A','B'].includes(i.agreed.side) && Number.isInteger(i.agreed.rev) && i.agreed.rev > 0 && i.agreed.rev < i.rev));
}
export function isSheet(s: Sheet) {
  return s && /^[a-f0-9]{32}$/.test(s.id) && Number.isInteger(s.rev) && s.rev > 0 && short(s.text, 600) &&
    Array.isArray(s.rows) && s.rows.length <= 14 && s.rows.every(r => Array.isArray(r) && r.length === 2 && r.every(c => short(c, 1100))) &&
    Array.isArray(s.history) && s.history.length <= 16 && s.history.every(h => short(h, 1500));
}
export function shareURL(role: Role, data: Invitation | Reply | Sheet) {
  return makePacket('sample/' + role, data);
}
export function unpack(value: string): { role: Role; data: Invitation | Reply | Sheet } | null {
  const fragment = value.trim().split('#').pop() || '';
  const m = /^sample\/(buyer|receipt|handoff)\/([A-Za-z0-9_-]{1,100000})$/.exec(fragment);
  if (!m) return null;
  try {
    const data = decodePacket(m[2]);
    if (m[1] === 'buyer' ? !isInvite(data) : m[1] === 'receipt' ? !validReply(data) : !isSheet(data)) return null;
    return { role: m[1] as Role, data };
  } catch { return null; }
}
export function checkReply(reply: Reply, inv: Invitation): boolean {
  if (!validReply(reply) || reply.id !== inv.id || reply.rev !== inv.rev || reply.key !== inv.key) return false;
  return readInquiry(inv.text).kind === 'open'
    ? (reply.choice === 'answer' || reply.choice === 'unsure') && reply.shade === 'na'
    : ['A', 'B', 'unsure', ...(inv.agreed ? ['carry'] : []), ...(inv.build === 'reversible' ? ['later'] : [])].includes(reply.choice) && reply.shade !== 'na';
}
export function proofFor(v: Revision): Proof | undefined {
  if (!v.actual && v.inherited?.via === 'link') return v.inherited;
  const reply = v.actual ?? v.demo;
  if (!reply) return v.inherited;
  if (reply.choice === 'carry') return v.inherited;
  if (reply.choice === 'A' || reply.choice === 'B') return { side: reply.choice, rev: v.rev, via: v.actual ? 'link' : 'demo' };
  return undefined;
}
export function amend(order: Order, next: Material): Order {
  const old = current(order);
  const labels = { text: '来信 / Inquiry', build: '结构 / Build', color: '色样 / Swatch', en: '英文问题 / EN question', zh: '中文问题 / ZH question' };
  const fields = (Object.keys(labels) as (keyof typeof labels)[]).filter(k => old[k] !== next[k]);
  const sameLayout = fields.length === 1 && fields[0] === 'color';
  const inherited = sameLayout ? proofFor(old) : undefined;
  const swatchQuestion = inherited?.via === 'link';
  const question = swatchQuestion ? {
    en: 'Picture ' + inherited.side + ' was agreed in V' + inherited.rev + '. Can we use the new swatch, ' + next.color.split('/')[0].trim() + '?',
    zh: '图 ' + inherited.side + ' 的朝向已在 V' + inherited.rev + ' 确认。这次可以改用「' + next.color + '」吗？',
    basis: undefined,
  } : {};
  const changes = fields.length ? fields.map(k => k === 'color' ? old.color + ' → ' + next.color : labels[k]) : ['重新征询 / New confirmation'];
  if (old.rev >= 999) throw new Error('本单已达到版本上限，请先导出交接单。');
  return { ...order, versions: [...order.versions, { ...next, ...question, rev: old.rev + 1, key: randomId(), created: new Date().toISOString(),
    sent: false, pick: sameLayout ? old.pick : null, inherited, swatchQuestion, changes, origin: next.text === old.text ? old.origin : undefined }] };
}
export function recordReply(order: Order, r: Reply, via: 'link' | 'demo'): Order {
  const v = current(order);
  if (order.id !== r.id) throw new Error('这份回执属于另一张样单，请在原跟单浏览器中打开。');
  if (v.rev !== r.rev) throw new Error('这份回执属于 V' + r.rev + '，当前是 V' + v.rev + '。请给买家当前版本的链接。');
  if (!checkReply(r, invitation(order, v))) throw new Error('回执与这版样单不匹配。');
  const previous = via === 'link' ? v.actual : v.demo;
  if (previous) {
    if (previous.choice === r.choice && previous.shade === r.shade && previous.note === r.note && previous.time === r.time) return order;
    throw new Error('本版已有一份回执。要变更已回内容，请开启新版本。');
  }
  return replaceCurrent(order, { ...v, [via === 'link' ? 'actual' : 'demo']: r });
}
export function replaceCurrent(order: Order, revision: Revision): Order {
  return { ...order, versions: [...order.versions.slice(0, -1), revision] };
}
export function nextAction(v: Revision) {
  const reply = v.actual ?? v.demo;
  if (readInquiry(v.text).kind === 'open') return reply?.choice === 'answer'
    ? '跟单员核对买家文字，再交给工厂 / Seller to review the reply before handoff'
    : '等买家补充参照细节 / Buyer to clarify the reference';
  const proof = proofFor(v);
  if (v.build === 'fixed' && !proof) return '等待图号，再选方向货号 / Hold handed SKU until a diagram is agreed';
  if (v.build === 'reversible' && !proof) return '可按同套件报价，安装偏好待定 / Quote the shared kit; layout can wait';
  if (reply?.shade !== 'ok') return '跟单员核对色样后再安排打样 / Seller to confirm swatch before sampling';
  if (!v.actual || proof?.via === 'demo') return '模拟流程完成，真实打样前需买家回执 / Practice complete; obtain a buyer reply before sampling';
  return '跟单员复核样单，交工厂打样 / Seller to review and hand the brief to the factory';
}
export function buildSheet(order: Order, v: Revision): Sheet {
  const reply = v.actual ?? v.demo;
  const proof = proofFor(v);
  const open = readInquiry(v.text).kind === 'open';
  const rows: [string, string][] = [['追问 / Question', v.en + '\n' + v.zh],
    ['跟单员初判 / First call', v.pick === 'ask' ? '先问买家 / Ask first' : v.pick ? diagramText(v.pick) + ' / ' + diagramText(v.pick, true) : '尚未选择 / Pending']];
  if (!open) rows.push(['结构 / Build', buildName(v.build)],
    ['方向 / Layout', proof ? diagramText(proof.side) + ' / ' + diagramText(proof.side, true) + ' · V' + proof.rev + ' ' + viaName(proof.via) : '待确认 / Pending'],
    ['参考货号 / Demo SKU', v.build === 'reversible' ? 'FS-R · 同一套件 / Same kit' : proof ? 'FS-' + proof.side + ' · 示意货号 / Sample code' : '待定 / Pending'],
    ['色样 / Swatch', v.color + ' · ' + (reply?.shade === 'ok' ? viaName(v.actual ? 'link' : 'demo') + ' V' + v.rev : '待对色 / Pending')]);
  rows.push(['本版回执 / This revision', reply ? viaName(v.actual ? 'link' : 'demo') + ' · ' + ({ A: 'A', B: 'B', carry: '沿用已确认图号 / Prior layout retained', later: '安装时再决定 / Decide at installation', unsure: '尚不确定 / Unsure', answer: '文字答复 / Written reply' }[reply.choice]) + ' · ' + reply.time : '等待回执 / Awaiting reply']);
  if (reply?.note) rows.push(['买家备注 / Buyer note', reply.note]);
  if (v.basis) {
    const sources = v.basis.sources.map(s => (s.cached ? '缓存 / Cached · ' : '检索 / Search · ') + s.title + ' ' + s.url).join('\n');
    rows.push(['追问依据 / Question basis', ('知乎直答 / Zhihu AI · ' + v.basis.note + '\n' + (sources || '本次无社区来源 / No community source')).slice(0, 1080)]);
  }
  if (v.origin) rows.push(['询盘来处 / Source post', [v.origin.source, v.origin.english, v.origin.via].join('\n').slice(0, 1080)]);
  rows.push(['下一位 / Next action', nextAction(v)]);
  const history = order.versions.filter(h => h.rev <= v.rev).slice(-8).flatMap(h => {
    const decision = h.actual ?? h.demo;
    return ['V' + h.rev + ' · ' + h.changes.join('，') + (decision ? ' · ' + viaName(h.actual ? 'link' : 'demo') + ' · ' + decision.choice : '')];
  });
  return { id: order.id, rev: v.rev, text: v.text, rows, history };
}
export function sheetText(s: Sheet) {
  return ['梗海关 · 双语样单 / Sample handoff', s.id.slice(0, 8).toUpperCase() + ' · V' + s.rev, '买家原文 / Inquiry\n' + s.text,
    ...s.rows.map(([k, v]) => k + '\n' + v), '版本记录 / Recent revisions\n' + s.history.join('\n')].join('\n\n');
}
