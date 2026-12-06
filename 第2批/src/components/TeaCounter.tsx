import { useEffect, useState } from 'react';
import { KanshanMotion, useMotion, type KanshanPose } from './KanshanMotion';

export function TeaCounter({ pose, line, stamped }: { pose: KanshanPose; line: string; stamped: boolean }) {
  const { reduced } = useMotion();
  const [playing, setPlaying] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  useEffect(() => {
    if (pose !== 'greet' || reduced) return;
    const timer = window.setTimeout(() => setWelcomed(true), 4300);
    return () => window.clearTimeout(timer);
  }, [pose, reduced]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setPlaying(false), 4100);
    return () => window.clearTimeout(timer);
  }, [playing]);
  const action = playing ? 'bounce' : pose === 'greet' && welcomed ? 'idle' : pose;
  return <aside className="postal-art" aria-label="广州早茶与刘看山互动邮票">
    <div className="postal-display">
      <span className="stamp-backing" aria-hidden="true"/>
      <div className="postage-shadow"><button type="button" className="postage" aria-label="抛个梗给刘看山"
        aria-disabled={playing} onClick={() => { if (!playing) setPlaying(true); }}>
        <span className="stamp-head"><span>广州早茶</span><span lang="en">Guangzhou</span></span>
        <span className="stamp-picture">
          <span className="tea-photo"><img src="/images/guangzhou-tea-counter.webp" alt="" width="1200" height="900" draggable={false}/></span>
          <span className="table-shadow" aria-hidden="true"/>
          <KanshanMotion className="tea-officer" pose={action} alt="刘看山"/>
          {playing && <span className="toss-word" aria-hidden="true">搭子</span>}</span>
        <span className="stamp-foot"><strong>刘看山的早茶档</strong><span>{playing ? '接住了！' : '抛个梗'} <b aria-hidden="true">↗</b></span></span>
      </button></div>
      <svg className={'postal-cancel' + (stamped ? ' imprinted' : '')} viewBox="0 0 150 86" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="1.9"><circle cx="44" cy="43" r="37"/><circle cx="44" cy="43" r="31"/>
          <path d="M16 35h56m-56 16h56M79 30c19-10 28 10 48 0l16-7m-63 20c19-10 28 10 48 0l16-7m-66 20c19-10 28 10 48 0l16-7"/></g>
        <g fill="currentColor" textAnchor="middle" fontFamily="sans-serif" fontWeight="700">
          <text x="44" y="29" fontSize="10.5" letterSpacing="2">广州</text>
          <text x="44" y="47" fontSize="12.5" letterSpacing="1.5">{stamped ? '已回信' : '早茶档'}</text>
          <text x="44" y="63" fontSize="7.5" letterSpacing="1.5">CANTON</text></g>
      </svg>
    </div>
    <p className="postal-voice" aria-live="polite"><b>刘看山</b><span>{playing ? '接住了！这回换你拆信。' : line}</span></p>
  </aside>;
}
