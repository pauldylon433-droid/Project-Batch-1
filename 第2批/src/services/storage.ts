/**
 * 本地草稿与关卡进度持久化
 * ------------------------------------------------------------------
 * 安全约束：只保存用户自己输入的内容与界面进度。
 * 绝不保存任何凭据（Access Secret 只存在于服务端的 zhihu-cli 中）。
 */
import { ORDER_KEY } from '@/trade/order';
import { clearMail, hasMail } from '@/mail/store';
import { forgetOrder } from '@/trade/useOrder';
const DRAFT_KEY = 'mhg.draft.v1';
const PROGRESS_KEY = 'mhg.progress.v1';
/** 封面「下次不再显示」偏好，独立字段 */
const COVER_KEY = 'mhg.cover.skip.v1';
let temporaryDraft: string | null = null;

/** 防止误存凭据的字段黑名单 */
const FORBIDDEN = /secret|token|password|credential|apikey|api_key/i;

function sanitize<T extends Record<string, unknown>>(obj: T): T {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN.test(k)) continue;
    out[k] = v;
  }
  return out as T;
}

export function saveDraft(draft: Record<string, unknown>): void {
  const packed = JSON.stringify({ ...sanitize(draft), savedAt: Date.now() });
  try {
    localStorage.setItem(DRAFT_KEY, packed);
    temporaryDraft = null;
  } catch { temporaryDraft = packed; }
}

export const draftInMemory = () => temporaryDraft !== null;

export function loadDraft<T>(): (T & { savedAt?: number }) | null {
  try {
    const raw = temporaryDraft ?? localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function markFixtureDone(id: string): void {
  try {
    const done = loadProgress();
    if (!done.includes(id)) {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify([...done, id]));
    }
  } catch { /* 忽略 */ }
}

export function loadProgress(): string[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

/** 读取封面跳过偏好；本地存储不可用时返回 false（即正常显示封面，不阻塞进入） */
export function loadCoverSkip(): boolean {
  try {
    return localStorage.getItem(COVER_KEY) === '1';
  } catch { return false; }
}

/** 保存封面跳过偏好；写入失败不影响使用 */
export function saveCoverSkip(skip: boolean): void {
  try {
    if (skip) localStorage.setItem(COVER_KEY, '1');
    else localStorage.removeItem(COVER_KEY);
  } catch { /* 隐私模式等：忽略，不阻塞 */ }
}

export function clearAllLocalData(): void {
  temporaryDraft = null;
  clearMail();
  try {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(COVER_KEY);
    forgetOrder();
  } catch { /* 忽略 */ }
}

export function hasLocalData(): boolean {
  if (temporaryDraft || hasMail()) return true;
  try {
    return Boolean(localStorage.getItem(DRAFT_KEY) || localStorage.getItem(PROGRESS_KEY) || localStorage.getItem(COVER_KEY) || localStorage.getItem(ORDER_KEY));
  } catch { return false; }
}
