export const SAMPLE_INQUIRY: string;
export const EXPLICIT_INQUIRY: string;
export const GENERIC_INQUIRY: string;
export function readInquiry(text: string): {kind: 'open' | 'explicit' | 'ambiguous'; diagram: 'A' | 'B' | null; view: 'facing' | 'seated' | null; side: 'left' | 'right' | null};
export function diagramText(choice: string | null, en?: boolean): string;
