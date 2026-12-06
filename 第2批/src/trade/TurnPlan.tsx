import { memo, useLayoutEffect, useRef, useState } from 'react';
import { useMotion } from '@/components/KanshanMotion';
import { fabric } from './SofaPlan';

// The plan never rotates. p=0 faces the backrest, p=1 faces the room.
// Reversing a tap starts at the current position, not an animation endpoint.
function ease(t:number) {
  const x = Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
}

export function useSeatProgress(seated:boolean) {
  const { reduced } = useMotion();
  const goal = Number(seated);
  const current = useRef(goal);
  const [p, set] = useState(goal);
  useLayoutEffect(()=>{
    const from = current.current;
    if (goal === from) return;
    if (reduced) { current.current=goal; set(goal); return; }
    const start=performance.now(), duration=Math.max(160,910*Math.abs(goal-from));
    let frame:number;
    const animate=(time:number)=>{
      const ratio = Math.min((time-start)/duration,1);
      current.current = ratio>=1 ? goal : from+(goal-from)*ease(ratio);
      set(current.current);
      if (ratio<1) frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
    return ()=>cancelAnimationFrame(frame);
  },[goal,reduced]);
  return reduced ? goal : p;
}

// One unchanged official sheet, shown through three windows in the compass.
// The masks hide the background of the model sheet inside the circular badge.
const PORTRAITS = [
  {cx:1346, mask:'M1167 601L1167 551Q1175 454 1220 416L1234 277Q1245 177 1280 180Q1301 180 1322 240L1372 242Q1393 182 1420 182Q1455 182 1465 278L1477 418Q1520 449 1527 560L1527 601Z'},
  {cx:819, mask:'M720 606L720 503L731 422Q735 394 712 377L650 342Q615 323 616 285Q616 251 651 249L837 241Q847 238 851 224Q882 170 898 175Q924 176 936 258Q966 305 975 486Q1029 477 1031 535L1031 605Z'},
  {cx:329,mask:'M145 597L146 552Q152 460 198 417L214 274Q228 181 259 180Q282 178 306 236L358 235Q383 181 405 182Q437 183 448 274L460 418Q502 448 506 560L506 597Z'},
];
const Fixtures = memo(function Fixtures(){
  return <defs>
    <pattern id="turn-hatch" patternUnits="userSpaceOnUse" width="6" height="6">
      <path d="M-1 1L1-1 M0 6L6 0 M5 7L7 5" stroke="#725531" strokeWidth=".75" opacity=".44"/>
    </pattern>
    <clipPath id="turn-pin"><circle r="24"/></clipPath>
    <image id="turn-views" href="/images/kanshan/views.jpg" width="1672" height="941"/>
    {PORTRAITS.map(({cx,mask}, i)=><g key={i} id={'pose-'+i}>
      <clipPath id={'turn-mask-'+i}><path d={mask}/></clipPath>
      <svg x="-24" y="-24" width="48" height="48" viewBox={`${cx-230} 133 460 460`}>
        <use href="#turn-views" clipPath={`url(#turn-mask-${i})`}/>
      </svg>
    </g>)}
  </defs>;
});

export function TurnPlan({progress:p,hand,color}:{progress:number;hand:'left'|'right';color:string}) {
  const sideA=(p<.5)===(hand==='left');
  const turn=ease((p-.28)/.6), lift=Math.sin(Math.PI*p);
  const x=150+22*lift, y=163-107*p;
  // A small rise and a final settling motion keep the ground shadow on the paper.
  const hop=lift*(4+1.9*Math.sin(p*6*Math.PI));
  const rotation=-180*turn;
  const a=ease((turn-.2)/.19), b=ease((turn-.64)/.18);
  const strength=1-Math.sin(Math.PI*turn);
  const arrow=32+37*strength;
  return <svg className="turn-plan" viewBox="0 0 300 203" aria-hidden="true" data-at={p===0?'facing':p===1?'seated':'turning'}>
    <Fixtures/>
    <g stroke="#295344" strokeWidth="1.6" fill={fabric(color)}>
      <rect x="39" y="25" width="222" height="57" rx="8"/>
      {['A','B'].map((side,i)=>{
        const left=49+101*i, selected=sideA === (i===0);
        return <g key={side} className="turn-option" data-picked={selected}>
          <rect x={left} y="40" width="101" height="40" rx="6"/>
          <rect x={left} y="81" width="101" height="48" rx="6" fill="none" strokeDasharray="4 4" stroke="#748878"/>
          <g opacity={selected ? strength : 0}>
            <rect x={left} y="40" width="101" height="89" rx="6"/>
            <path d={`M${left+2} 80h97`} stroke="#8d8268" strokeDasharray="2 4"/>
            <rect x={left+2} y="83" rx="5" width="97" height="43" fill="url(#turn-hatch)" stroke="none"/>
          </g>
          <g transform={`translate(${i ? 231 : 69} 105)`} stroke="none">
            <circle r="13" className="diagram-tag"/>
            <text className="diagram-letter" textAnchor="middle" y="5">{side}</text>
          </g>
        </g>;
      })}
      <rect x="41" y="22" width="218" height="18" rx="6" fill="#acba9c"/>
      {[35,251].map(n=><rect key={n} x={n} y="37" width="14" height="47" rx="5" fill="#acba9c"/>)}
    </g>
    <g fill="none" stroke="#5f7e68" opacity=".58">
      <path d="M150 163 C180 120 180 96 150 56" strokeWidth="1.8" strokeDasharray="1 5" strokeLinecap="round"/>
      {[163,56].map(n=><circle key={n} cx="150" cy={n} r="5" fill="#fffbea"/>)}
    </g>
    <circle cx={x} cy={y+3} r={27-lift} fill="#24372c" opacity=".22"/>
    <g transform={`translate(${x} ${y-hop}) scale(${1+.07*lift})`}>
      <g transform={`rotate(${rotation})`}>
        <path d="M-6-25 L0-36 6-25" fill="#194536" stroke="#fffff5" strokeWidth="1.5"/>
      </g>
      <g className="hand-pointer" transform={`rotate(${(hand==='left'?180:0)+rotation})`} opacity={.42+.58*strength}>
        <path d={`M25 -3H${arrow-2}v-5l13 8-13 8V3H25Z`} fill="#982f44" stroke="#fffcef" strokeLinejoin="round" strokeWidth="1.3"/>
      </g>
      <circle r="27" fill="#285e50" stroke="#fffcef" strokeWidth="2"/>
      <g clipPath="url(#turn-pin)">
        {[1-a, a*(1-b), b].map((opacity,i)=><use key={i} href={'#pose-'+i} opacity={opacity}/>)}
      </g>
    </g>
  </svg>;
}
