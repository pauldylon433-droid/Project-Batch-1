export const fabric = (color:string) => color.startsWith('Oat') ? '#c7ac83' : color.startsWith('Moss') ? '#8b9d80' : '#e8dbc2';

/** Fixed blueprint coordinates for both roles: back at the top, front below. */
export function SofaPlan({ side, color = '' }: { side: 'A' | 'B'; color?: string }) {
  const chaise = side === 'A' ? 32 : 121;
  const seat = side === 'A' ? 121 : 32;
  const fill = fabric(color);
  return <svg className="sofa-plan" viewBox="0 0 244 170" role="img" aria-label={'工厂俯视图 ' + side + (side === 'A' ? '，从正面看长座在左' : '，从正面看长座在右')}>
    <path d="M15 24H229 M15 125H229 M25 15V143 M219 15V143" fill="none" stroke="#d2ded4" strokeDasharray="3 5" />
    <g stroke="#34574c" strokeWidth="2.2" strokeLinejoin="round">
      <rect x="23" y="34" width="198" height="65" rx="7" fill={fill}/>
      <rect x={chaise} y="51" width="89" height="77" rx="6" fill={fill}/>
      <rect x={seat} y="51" width="89" height="42" rx="6" fill={fill}/>
      <rect x="24" y="32" width="196" height="18" rx="6" fill="#b6bd9e"/>
      <rect x="18" y="47" width="14" height="52" rx="6" fill="#b6bd9e"/>
      <rect x="210" y="47" width="14" height="52" rx="6" fill="#b6bd9e"/>
    </g>
    <path d={'M' + (chaise + 8) + ' 98h73'} stroke="#8f826a" strokeDasharray="3 4" />
    <path d="M101 144h42" stroke="#839d8e" strokeWidth="1.3" />
  </svg>;
}
