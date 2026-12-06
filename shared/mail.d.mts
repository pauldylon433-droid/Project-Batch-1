export interface PublicPost { byline: string; title: string; body: string; photo: boolean }
export interface Letter { reply: string; quote: string }
export function publicPost(p: unknown): PublicPost | null;
export function sampleLetter(p: PublicPost): Letter | null;
export const GZ_TITLE: string, GZ_BODY: string, GZ_CARD: string, FS_LINES: string[], SZ_LINES: string[], EMPLOYEE: string, BRAND: string;
export const GZ_FOLLOW: string[], GZ_REPLIES: string[][];
