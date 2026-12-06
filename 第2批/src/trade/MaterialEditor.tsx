import { useEffect, useRef, useState } from 'react';
import { EXPLICIT_INQUIRY, GENERIC_INQUIRY, SAMPLE_INQUIRY, readInquiry, diagramText } from '@shared/inquiry.mjs';
import { fetchHealth, type HealthInfo } from '@/services/api';
import { COLORS, buildName, questionFor, type Build, type Material, type Revision } from './order';

type Coach = { status: 'ok'; quote: string; reason: string; question: string; zh: string; sources: { url: string; title: string; snippet: string; fromCache: boolean }[]; notice: string };
export function MaterialEditor({ version, onSave, onClose }: { version: Revision; onSave: (m: Material) => Promise<void>; onClose: () => void }) {
  const [m, setM] = useState<Material>(() => ({ text: version.text, build: version.build, en: version.en, zh: version.zh, color: version.color, basis: version.basis }));
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const call = useRef<AbortController | null>(null);
  const reading = readInquiry(m.text);
  const local = !m.text.trim() ? '先填一封来信。' : reading.kind === 'explicit' ? '原文已给出视角，对应' + diagramText(reading.diagram) + '。' : reading.kind === 'open' ? '进入文字确认。可以追问色板、面料或其他参照。' :
    m.build === 'reversible' ? '这两种摆法共用同套件，报价可以继续。' : '来信尚未锁定视角，这会改变打样货号。';
  useEffect(() => { let alive = true; fetchHealth().then(h => { if (alive) setHealth(h); }); return () => { alive = false; call.current?.abort(); }; }, []);
  function change(draft: Material) {
    call.current?.abort(); setBusy(false); setCoach(null); setError(''); setM(draft);
  }
  const suggested = questionFor(m.text, m.build);
  const generatedSwatchQuestion = version.swatchQuestion && m.en === version.en && m.zh === version.zh;
  const editedQuestion = !generatedSwatchQuestion && (m.en !== suggested.en || m.zh !== suggested.zh);
  function resetQuestion(text: string, build: Build, replace = false) {
    const next = !replace && editedQuestion ? { en: m.en, zh: m.zh } : questionFor(text, build);
    change({ ...m, text, build, ...next, basis: undefined });
  }
  async function consult() {
    if (!health?.livePipeline || busy) return;
    const controller = new AbortController(); call.current = controller; setBusy(true); setError(''); setCoach(null);
    try {
      const res = await fetch('/api/inquiry-coach', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceText: m.text.trim(), background: reading.kind === 'open' ? '尚无额外工厂事实。' : buildName(m.build) + '。色样提议 ' + m.color }), signal: controller.signal });
      const data = await res.json();
      const result = data?.result;
      if (!res.ok || result?.status !== 'ok') {
        const problem = result?.error || data?.error;
        throw new Error([problem?.message || '本次未取得建议。', problem?.action].filter(Boolean).join(' '));
      }
      if (!controller.signal.aborted) setCoach(result);
    } catch (e) { if (!controller.signal.aborted) setError((e as Error).message + ' 手工编辑仍可继续。'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <section className="trade-panel editor-pane" aria-label="编辑来信与样单">
    <div className="trade-section-head"><h2>改一处，看看跟单怎么变</h2><button className="trade-text-btn" onClick={onClose}>收起编辑</button></div>
    <div className="trade-actions presets"><span>试封来信</span>
      {[[SAMPLE_INQUIRY,'没写视角'],[EXPLICIT_INQUIRY,'写清视角'],[GENERIC_INQUIRY,'询问表面处理']].map(([text, label]) => <button key={label} className="trade-chip" onClick={() => resetQuestion(text, m.build, true)}>{label}</button>)}</div>
    <label className="trade-field">买家来信 · 可输入自己的中英文<textarea maxLength={600} value={m.text} onChange={e => resetQuestion(e.target.value, m.build)}/></label>
    {reading.kind !== 'open' && <div className="trade-form-grid"><label className="trade-field">工厂条件<select value={m.build} onChange={e => resetQuestion(m.text, e.target.value as Build)}>
      <option value="fixed">出厂固定 · 两个方向货号</option><option value="reversible">现场可换边 · 部件与报价相同</option></select></label>
      <label className="trade-field">提议色样<input list="trade-swatches" maxLength={65} value={m.color} onChange={e => change({ ...m, color: e.target.value })}/><datalist id="trade-swatches">{COLORS.map(c => <option key={c}>{c}</option>)}</datalist></label></div>}
    <p className="trade-inline" role="status"><b>原文核对</b>{local}</p>
    <label className="trade-field">发给买家的英文<textarea value={m.en} maxLength={500} onChange={e => change({ ...m, en: e.target.value, basis: undefined })}/></label>
    <label className="trade-field">同一句的中文<textarea value={m.zh} maxLength={500} onChange={e => change({ ...m, zh: e.target.value, basis: undefined })}/></label>
    {editedQuestion && <div className="trade-actions"><span>已保留你编辑的追问</span><button className="trade-text-btn" onClick={() => resetQuestion(m.text, m.build, true)}>换回本地建议</button></div>}
    <div className="trade-coach"><button className="btn" disabled={!health?.livePipeline || busy || !m.text.trim()} onClick={consult}>{busy ? '正在读来信…' : '请知乎直答帮我拟一句'}</button>
      <p className="trade-hint">{health?.livePipeline ? '主动点击才使用额度。可查看原句和检索依据，再决定采纳。' : '当前可用本地核对、手写追问和买家回执。知乎直答需要连到已配置凭据的服务。'}</p>
      {error && <p role="alert">{error}</p>}
      {coach && <div className="trade-result"><p className="trade-caption">知乎直答 · 本次建议</p><blockquote>{coach.quote}</blockquote><p>{coach.reason}</p><b>{coach.question}</b><p>{coach.zh}</p>
        {coach.sources.length ? coach.sources.map(s => <p key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title || '知乎来源'} · {s.fromCache ? '检索缓存' : '本次检索'}</a></p>) : <p className="trade-hint">{coach.notice || '本次没有社区检索依据。'}</p>}
        <button className="btn" onClick={() => { setM({ ...m, en: coach.question, zh: coach.zh, basis: { quote: coach.quote, note: coach.reason, sources: coach.sources.map(s => ({ title: s.title, url: s.url, cached: s.fromCache })) } }); setCoach(null); }}>采用这句追问</button></div>}
    </div>
    <div className="trade-actions"><button className="btn btn-primary" disabled={!m.text.trim() || !m.en.trim() || !m.zh.trim() || !m.color.trim()} onClick={() => onSave({ ...m, text: m.text.trim(), en: m.en.trim(), zh: m.zh.trim(), color: m.color.trim() })}>保存为 V{version.rev + 1}</button>
      <button className="btn" onClick={onClose}>取消编辑</button></div>
  </section>;
}
