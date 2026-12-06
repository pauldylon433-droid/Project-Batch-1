import type { ComponentPropsWithoutRef } from 'react';
import '@/styles/check-mark.css';

export const CHECK_POINTS = [[3.5, 8.25], [6.5, 11.25], [12.5, 5.25]] as const;
export const CHECK_VIEWBOX = 16;
export const CHECK_STROKE_WIDTH = 2;

export function CheckMark() {
  return (
    <svg
      className="check-icon"
      viewBox={`0 0 ${CHECK_VIEWBOX} ${CHECK_VIEWBOX}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <polyline
        points={CHECK_POINTS.map(([x, y]) => `${x},${y}`).join(' ')}
        stroke="currentColor"
        strokeWidth={CHECK_STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SelectionBox({ checked }: { checked: boolean }) {
  return (
    <span className="check-box" aria-hidden="true" data-checked={checked}>
      <CheckMark />
    </span>
  );
}

export function Checkbox(props: Omit<ComponentPropsWithoutRef<'input'>, 'type'>) {
  return (
    <span className="check-control">
      <input {...props} type="checkbox" />
      <span className="check-box" aria-hidden="true"><CheckMark /></span>
    </span>
  );
}
