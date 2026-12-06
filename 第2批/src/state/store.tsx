/**
 * 全局状态容器
 * ------------------------------------------------------------------
 * 可追踪性：输入 / 发布身份 / 事实申报 / 意图 / 所用来源 / 生成版本 /
 *          选定版本 / 试读输入 / 试读快照 / 修订 / 核对结果 分别保存。
 *
 * 失效规则（按用户要求区分两种粒度）：
 *   A. 输入、身份、事实、意图或来源改变 -> 改写与试读都失效（analysisKey 变化）
 *   B. 只修改候选英文                  -> 保留分析与改写，仅试读与核对失效（readingKey 变化）
 *
 * 快照不可变：
 *   snapshots 中的每条记录在生成时深拷贝，后续任何编辑都不会回写历史。
 *   过期的试读结果不会进入通行证（见 passportReading）。
 *
 * 失败不清空已有成功结果；每次试读绑定当时的实际文本与读者设置。
 */
import { createContext, useContext, useReducer, useRef, useCallback, useEffect, type ReactNode } from 'react';
import type {
  AsyncState, FamiliarityId, SceneId, StrategyKey, StageId, RunMode, PublisherId,
  InspectResult, StrategyResult, ReadingResult, RevisionResult,
  Strategy, Source, IntentOption, FactItem, AdjustableItem,
  ReadingSnapshot, RevisionProposal, SnapshotComparison, ReadingOk, PipelineError,
  Finding, FindingField, RecheckResult, InspectOk, StrategyOk,
} from '@/types';
import * as api from '@/services/api';
import { recheckFinding } from '@/services/recheck';
import { saveDraft, loadDraft, markFixtureDone } from '@/services/storage';
import { createSnapshot, compareSnapshots, applyRevision } from '@shared/revision.mjs';

export type Screen = 'hall' | 'bench' | 'passport';

interface FindingEdit {
  field: FindingField;
  before: string;
  after: string;
  phase: 'pending' | 'checking' | 'ready' | 'failed';
  key: string;
  result?: RecheckResult;
}

export interface State {
  screen: Screen;
  stage: StageId;
  mode: RunMode | 'local';
  selfMeaning: string;
  selfThrough: number;

  // ---- 输入 ----
  sourceText: string;
  originalSourceText: string;
  originalDraftEnglish: string;
  background: string;
  includeBackgroundInPass: boolean;
  familiarity: FamiliarityId;
  scene: SceneId;

  // ---- V3 · A. 品牌场景申报 ----
  publisher: PublisherId;
  /** 发布者身份是否实际展示给读者 */
  showPublisherToReader: boolean;
  /** 面向谁：补充的简短可编辑说明 */
  audienceNote: string;
  /** 必须保留的信息 */
  facts: FactItem[];
  /** 已有英文初稿（选填） */
  draftEnglish: string;
  /** 是否使用初稿作为当前英文 */
  useDraftEnglish: boolean;

  // ---- 意图 ----
  selectedIntents: string[];
  intentOverrides: Record<string, string>;
  customIntents: IntentOption[];
  /** V3：可以调整的部分 */
  adjustable: AdjustableItem[];

  // ---- 来源采用状态 ----
  rejectedSourceNos: number[];

  // ---- 版本 ----
  strategyKey: StrategyKey | null;
  editedEnglish: string | null;
  includeGlossForReader: boolean;

  // ---- 异步结果 ----
  inspect: AsyncState<InspectResult>;
  strategies: AsyncState<StrategyResult>;
  reading: AsyncState<ReadingResult>;
  revision: AsyncState<RevisionResult>;
  lastInspect: InspectOk | null;
  lastStrategies: StrategyOk | null;
  findingEdits: Record<string, FindingEdit>;

  // ---- V3 · E. 试读快照与修订 ----
  /** 不可变的历史试读快照，按时间顺序 */
  snapshots: ReadingSnapshot[];
  /** 当前选中的对照基线快照 id */
  baseSnapshotId: string | null;
  /** 用户已采用的修订 */
  appliedRevisions: { id: string; label: string; before: string; after: string; reason: string }[];
  /** 正在编辑的修订草稿（确认前不覆盖原稿） */
  pendingProposal: RevisionProposal | null;
  pendingEdited: string | null;

  // ---- 过期追踪 ----
  analysisKeyAtInspect: string | null;
  analysisKeyAtStrategies: string | null;
  readingKeyAtReading: string | null;

  activeFixtureId: string | null;
  /** A practice session never replaces the author's own copy. In memory only. */
  ownBeforeExample?: State;
  expandedWhy: string[];
  passportIssuedAt: string | null;
}

export const initialState: State = {
  screen: 'hall', stage: 'declare', mode: 'live', selfMeaning: '', selfThrough: 0,
  sourceText: '', originalSourceText: '', originalDraftEnglish: '', background: '', includeBackgroundInPass: false,
  familiarity: 'some', scene: 'social',
  publisher: 'brand', showPublisherToReader: false, audienceNote: '',
  facts: [], draftEnglish: '', useDraftEnglish: false,
  selectedIntents: [], intentOverrides: {}, customIntents: [], adjustable: [],
  rejectedSourceNos: [],
  strategyKey: null, editedEnglish: null, includeGlossForReader: false,
  inspect: { phase: 'idle' }, strategies: { phase: 'idle' },
  reading: { phase: 'idle' }, revision: { phase: 'idle' },
  lastInspect: null, lastStrategies: null, findingEdits: {},
  snapshots: [], baseSnapshotId: null, appliedRevisions: [],
  pendingProposal: null, pendingEdited: null,
  analysisKeyAtInspect: null, analysisKeyAtStrategies: null, readingKeyAtReading: null,
  activeFixtureId: null, expandedWhy: [], passportIssuedAt: null,
};

/* ---------- 指纹计算 ---------- */

/** 影响分析的输入：原文 + 背景 + 读者设置 + 发布身份 + 读者说明 */
export function inputKey(s: State): string {
  return JSON.stringify([
    s.sourceText, s.background, s.familiarity, s.scene, s.mode,
    s.publisher, s.audienceNote,
  ]);
}

/** 影响改写的全部因素：输入 + 意图 + 事实 + 可调整项 + 采用的来源 */
export function analysisKey(s: State): string {
  return JSON.stringify([
    inputKey(s),
    [...s.selectedIntents].sort(),
    s.intentOverrides,
    s.customIntents,
    s.facts.map((f) => `${f.id}:${f.text}:${f.kind}`),
    s.adjustable.map((a) => `${a.id}:${a.allowed}`),
    [...s.rejectedSourceNos].sort(),
  ]);
}

/** 影响试读的因素：实际英文 + 读者条件 + 意图 + 随文展示内容 */
export function readingKey(s: State, english: string, gloss: string | null = null): string {
  return JSON.stringify([
    analysisKey(s), english, s.customIntents, s.useDraftEnglish, s.strategyKey,
    s.includeGlossForReader ? gloss : null, s.showPublisherToReader,
  ]);
}

type Action =
  | { type: 'hydrate'; payload: Partial<State> }
  | { type: 'setMode'; value: RunMode | 'local' }
  | { type: 'continueLocally'; english: string; meaning: string }
  | { type: 'selfMeaning'; value: string }
  | { type: 'setField'; key: 'sourceText' | 'background' | 'audienceNote' | 'draftEnglish'; value: string }
  | { type: 'setFamiliarity'; value: FamiliarityId }
  | { type: 'setScene'; value: SceneId }
  | { type: 'setPublisher'; value: PublisherId }
  | { type: 'toggleShowPublisher' }
  | { type: 'addFact'; text: string; kind: FactItem['kind'] }
  | { type: 'editFact'; id: string; text: string }
  | { type: 'setFactKind'; id: string; kind: FactItem['kind'] }
  | { type: 'removeFact'; id: string }
  | { type: 'toggleAdjustable'; id: string }
  | { type: 'setAdjustable'; items: AdjustableItem[] }
  | { type: 'toggleUseDraft' }
  | { type: 'toggleIntent'; id: string }
  | { type: 'editIntentLabel'; id: string; label: string }
  | { type: 'addCustomIntent'; label: string }
  | { type: 'toggleSource'; no: number }
  | { type: 'setStrategy'; key: StrategyKey }
  | { type: 'setEditedEnglish'; value: string }
  | { type: 'resetEditedEnglish' }
  | { type: 'toggleGlossForReader' }
  | { type: 'goScreen'; screen: Screen }
  | { type: 'goStage'; stage: StageId }
  | { type: 'loadFixture'; id: string; sourceText: string; mode: RunMode; preset?: Partial<State> }
  | { type: 'startOwn' }
  | { type: 'async'; key: 'inspect' | 'strategies' | 'reading' | 'revision'; value: AsyncState<never> }
  | { type: 'inspectDone'; data: InspectResult; key: string }
  | { type: 'strategiesDone'; data: StrategyResult; key: string }
  | { type: 'readingDone'; data: ReadingResult; key: string; snapshot: ReadingSnapshot | null }
  | { type: 'revisionDone'; data: RevisionResult }
  | { type: 'choosePending'; proposal: RevisionProposal }
  | { type: 'editPending'; value: string }
  | { type: 'cancelPendingProposal' }
  | { type: 'applyPending'; english: string; record: State['appliedRevisions'][number] }
  | { type: 'saveFinding'; id: string; edit: FindingEdit; record?: State['appliedRevisions'][number] }
  | { type: 'findingFeedback'; id: string; edit: FindingEdit }
  | { type: 'setBaseSnapshot'; id: string }
  | { type: 'toggleWhy'; id: string }
  | { type: 'toggleIncludeBackground' }
  | { type: 'issuePassport' }
  | { type: 'resetAll' };

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrate':
      return { ...state, ...action.payload };

    case 'setMode': {
      if (action.value === state.mode) return state;
      const meaning = state.mode === 'local' && action.value === 'live' ? state.selfMeaning.trim() : '';
      // 切换模式等于换了一条处理链，分析结果全部作废
      return {
        ...state, mode: action.value, selfThrough: 0,
        useDraftEnglish: !!state.draftEnglish.trim(), editedEnglish: null,
        inspect: { phase: 'idle' }, strategies: { phase: 'idle' },
        reading: { phase: 'idle' }, revision: { phase: 'idle' },
        lastInspect: null, lastStrategies: null, findingEdits: {},
        analysisKeyAtInspect: null, analysisKeyAtStrategies: null, readingKeyAtReading: null,
        selectedIntents: meaning ? ['own-meaning'] : [], intentOverrides: {},
        customIntents: meaning ? [{id:'own-meaning',label:meaning,editable:true}] : [],
        strategyKey: null, rejectedSourceNos: [],
        // 历史快照属于上一条处理链，不混入新模式
        snapshots: [], baseSnapshotId: null, appliedRevisions: [],
        pendingProposal: null, pendingEdited: null,
      };

    }
    case 'continueLocally': {
      if (state.activeFixtureId) return state;
      const switched = reducer(state, { type:'setMode', value:'local' });
      // Keep the exact text on screen, never copy a model's verdict into a self-check.
      return { ...switched,
        draftEnglish: action.english || state.draftEnglish,
        selfMeaning: action.meaning || state.selfMeaning,
        selfThrough: ['declare','inspect','strategy','reading'].indexOf(state.stage),
      };
    }

    case 'selfMeaning':
      return { ...state, selfMeaning: action.value };

    case 'setField': {
      const next = { ...state, [action.key]: action.value };
      if (action.key === 'sourceText' && state.sourceText !== action.value) {
        next.selfThrough = 0;
        // A new original in the hall must not inherit any previous run or receipt.
        if (state.screen === 'hall' && state.originalSourceText) {
          return { ...initialState, mode:state.mode, sourceText:action.value,
            draftEnglish:state.draftEnglish, background:state.background, publisher:state.publisher,
            scene:state.scene, familiarity:state.familiarity, showPublisherToReader:state.showPublisherToReader,
            audienceNote:state.audienceNote, facts:state.facts };
        }
      }
      if (action.key === 'draftEnglish' && state.draftEnglish !== action.value) {
        if (state.screen === 'hall' || state.useDraftEnglish) next.editedEnglish = null;
        if (!action.value.trim()) next.useDraftEnglish = false;
      }
      return next;
    }

    case 'setFamiliarity':
      return action.value === state.familiarity ? state : { ...state, familiarity: action.value };

    case 'setScene':
      return action.value === state.scene ? state : { ...state, scene: action.value };

    case 'setPublisher':
      return action.value === state.publisher ? state : { ...state, publisher: action.value };

    case 'toggleShowPublisher':
      return { ...state, showPublisherToReader: !state.showPublisherToReader };

    case 'addFact': {
      if (state.facts.length >= 6) return state;
      const id = `fact-${Date.now()}-${state.facts.length}`;
      return { ...state, facts: [...state.facts, { id, text: action.text, kind: action.kind }] };
    }

    case 'editFact':
      return { ...state, facts: state.facts.map((f) => (f.id === action.id ? { ...f, text: action.text } : f)) };

    case 'setFactKind':
      return { ...state, facts: state.facts.map((f) => (f.id === action.id ? { ...f, kind: action.kind } : f)) };

    case 'removeFact':
      return { ...state, facts: state.facts.filter((f) => f.id !== action.id) };

    case 'toggleAdjustable':
      return {
        ...state,
        adjustable: state.adjustable.map((a) => (a.id === action.id ? { ...a, allowed: !a.allowed } : a)),
      };

    case 'setAdjustable':
      return { ...state, adjustable: action.items };

    case 'toggleUseDraft':
      // 使用初稿等于换了候选英文：保留分析，试读按 readingKey 自然失效
      return { ...state, useDraftEnglish: !state.useDraftEnglish, editedEnglish: null };

    case 'toggleIntent': {
      const has = state.selectedIntents.includes(action.id);
      let next: string[];
      if (has) next = state.selectedIntents.filter((x) => x !== action.id);
      else if (state.selectedIntents.length >= 2) next = [state.selectedIntents[1], action.id];
      else next = [...state.selectedIntents, action.id];
      return { ...state, selectedIntents: next };
    }

    case 'editIntentLabel':
      return { ...state, intentOverrides: { ...state.intentOverrides, [action.id]: action.label } };

    case 'addCustomIntent': {
      const id = `custom-${Date.now()}`;
      return {
        ...state,
        customIntents: [...state.customIntents, { id, label: action.label, editable: true }],
        selectedIntents: state.selectedIntents.length < 2 ? [...state.selectedIntents, id] : state.selectedIntents,
      };
    }

    case 'toggleSource':
      return {
        ...state,
        rejectedSourceNos: state.rejectedSourceNos.includes(action.no)
          ? state.rejectedSourceNos.filter((x) => x !== action.no)
          : [...state.rejectedSourceNos, action.no],
      };

    case 'setStrategy':
      // 换策略等于换候选英文：保留分析与改写，试读失效（由 readingKey 比对体现）
      return action.key === state.strategyKey
        ? state
        : { ...state, strategyKey: action.key, editedEnglish: null, useDraftEnglish: false };

    case 'setEditedEnglish':
      return { ...state, editedEnglish: action.value };

    case 'resetEditedEnglish':
      return { ...state, editedEnglish: null };

    case 'toggleGlossForReader':
      return { ...state, includeGlossForReader: !state.includeGlossForReader };

    case 'goScreen':
      if (action.screen === 'hall' && state.activeFixtureId) {
        return { ...(state.ownBeforeExample ?? initialState), screen: 'hall' };
      }
      return { ...state, screen: action.screen };

    case 'goStage':
      return { ...state, stage: action.stage,
        selfThrough: state.mode === 'local'
          ? Math.max(state.selfThrough, ['declare','inspect','strategy','reading'].indexOf(action.stage))
          : state.selfThrough,
        originalSourceText: state.originalSourceText || state.sourceText,
        originalDraftEnglish: state.originalDraftEnglish || (action.stage === 'inspect' ? state.draftEnglish.trim() : ''),
      };

    case 'loadFixture':
      return {
        ...initialState,
        ownBeforeExample: state.ownBeforeExample ?? state,
        familiarity: state.familiarity, scene: state.scene,
        mode: action.mode,
        activeFixtureId: action.id, sourceText: action.sourceText, originalSourceText: action.sourceText,
        screen: 'bench', stage: 'declare',
        ...(action.preset ?? {}),
      };

    case 'startOwn':
      return { ...state, screen: 'bench', stage: 'declare', activeFixtureId: null,
        originalDraftEnglish: state.originalDraftEnglish || state.draftEnglish.trim(),
        useDraftEnglish: state.useDraftEnglish || (!!state.draftEnglish.trim() && !state.strategyKey),
        originalSourceText: state.activeFixtureId ? state.sourceText : state.originalSourceText || state.sourceText,
      };

    case 'async':
      return { ...state, [action.key]: action.value } as State;

    case 'inspectDone': {
      if (action.data.status !== 'ok') return { ...state, inspect: { phase: 'ready', data: action.data } };
      const findings = new Map(state.lastInspect?.findings.map((finding) => [finding.id, finding.span]));
      const findingEdits = Object.fromEntries(Object.entries(state.findingEdits).filter(([id]) =>
        action.data.status === 'ok' && action.data.findings.some((finding) => finding.id === id && finding.span === findings.get(id)),
      ));
      const rejectedUrls = new Set(state.lastInspect?.sources.filter((item) => state.rejectedSourceNos.includes(item.no)).map((item) => item.url));
      const next: State = { ...state, inspect: { phase: 'ready', data: action.data }, lastInspect: action.data,
        analysisKeyAtInspect: action.key, originalSourceText: state.originalSourceText || state.sourceText,
        originalDraftEnglish: state.originalDraftEnglish || state.draftEnglish.trim(),
        findingEdits,
        rejectedSourceNos: action.data.sources.filter((item) => rejectedUrls.has(item.url)).map((item) => item.no),
      };
      if (action.data.status === 'ok') {
        if (state.selectedIntents.length === 0) {
          next.selectedIntents = action.data.intentOptions.filter((o) => o.preset).slice(0, 2).map((o) => o.id);
        }
        // 首次拿到可调整项时写入；用户后续的勾选不被覆盖
        if (state.adjustable.length === 0 && action.data.adjustableOptions?.length) {
          next.adjustable = action.data.adjustableOptions;
        }
      }
      return next;
    }

    case 'strategiesDone': {
      if (action.data.status !== 'ok') return { ...state, strategies: { phase: 'ready', data: action.data } };
      const next: State = { ...state, strategies: { phase: 'ready', data: action.data }, lastStrategies: action.data, analysisKeyAtStrategies: action.key };
      // 首次拿到改写时默认选第一版，便于直接试读；使用初稿时不自动改选
      if (action.data.status === 'ok' && !state.strategyKey && !state.useDraftEnglish && action.data.strategies.length > 0) {
        next.strategyKey = action.data.strategies[0].key;
      }
      return next;
    }

    case 'readingDone': {
      const next: State = {
        ...state,
        reading: { phase: 'ready', data: action.data },
        readingKeyAtReading: action.key,
      };
      if (action.snapshot) {
        // 追加不可变快照；历史记录永不被后续编辑污染
        next.snapshots = [...state.snapshots, action.snapshot];
        // 第一张快照自动成为对照基线
        if (!state.baseSnapshotId) next.baseSnapshotId = action.snapshot.id;
      }
      // 新试读完成后，上一轮的修订建议不再适用
      next.revision = { phase: 'idle' };
      next.pendingProposal = null;
      next.pendingEdited = null;
      return next;
    }

    case 'revisionDone':
      return { ...state, revision: { phase: 'ready', data: action.data } };

    case 'choosePending':
      // 选中建议只进入草稿区，确认前不覆盖原稿
      return { ...state, pendingProposal: action.proposal, pendingEdited: action.proposal.proposedEnglish };

    case 'editPending':
      return { ...state, pendingEdited: action.value };

    case 'cancelPendingProposal':
      return { ...state, pendingProposal: null, pendingEdited: null };

    case 'applyPending':
      return {
        ...state,
        editedEnglish: action.english,
        appliedRevisions: [...state.appliedRevisions, action.record],
        pendingProposal: null,
        pendingEdited: null,
      };

    case 'saveFinding':
      return {
        ...state,
        ...(action.edit.field === 'english' ? { editedEnglish: action.edit.after } : { [action.edit.field]: action.edit.after }),
        appliedRevisions: action.record ? [...state.appliedRevisions, action.record] : state.appliedRevisions,
        pendingProposal: null,
        pendingEdited: null,
        findingEdits: { ...state.findingEdits, [action.id]: action.edit },
      };

    case 'findingFeedback':
      return state.findingEdits[action.id]?.key === action.edit.key
        ? { ...state, findingEdits: { ...state.findingEdits, [action.id]: action.edit } }
        : state;

    case 'setBaseSnapshot':
      return { ...state, baseSnapshotId: action.id };

    case 'toggleWhy':
      return {
        ...state,
        expandedWhy: state.expandedWhy.includes(action.id)
          ? state.expandedWhy.filter((x) => x !== action.id) : [...state.expandedWhy, action.id],
      };

    case 'toggleIncludeBackground':
      return { ...state, includeBackgroundInPass: !state.includeBackgroundInPass };

    case 'issuePassport':
      return { ...state, screen: 'passport', passportIssuedAt: new Date().toISOString() };

    case 'resetAll':
      return { ...initialState, mode: state.mode, familiarity: state.familiarity, scene: state.scene };

    default:
      return state;
  }
}

/* ============================================================
 * Context + 竞态安全的动作
 * ============================================================ */

const PUBLISHER_LABEL: Record<PublisherId, string> = {
  brand: '品牌官方账号',
  creator: '创作者个人',
  consumer: '消费者分享',
};

interface StoreValue {
  state: State;
  dispatch: React.Dispatch<Action>;
  currentEnglish: string;
  visibleGloss: string | null;
  currentStrategy: Strategy | null;
  allSources: Source[];
  acceptedSources: Source[];
  intentList: { id: string; label: string }[];
  intentLabel: (id: string) => string;
  strategiesStale: boolean;
  readingStale: boolean;
  inspectStale: boolean;
  /** V3：当前对照基线快照 */
  baseSnapshot: ReadingSnapshot | null;
  /** V3：最新一张快照 */
  latestSnapshot: ReadingSnapshot | null;
  /** V3：基线与最新快照的并排对照；不足两张时为 null */
  comparison: SnapshotComparison | null;
  /** V3：本次试读中未传达好的项 */
  readingIssues: { intentId: string; status: string; note: string }[];
  /** V3：当前有效的试读结果（过期则为 null，不进入通行证） */
  passportReading: ReadingOk | null;
  runInspect: (override?: Partial<api.PipelinePayload>) => void;
  runStrategies: () => void;
  runReading: () => void;
  runRevision: () => void;
  applyProposal: () => void;
  saveFinding: (finding: Finding, field: FindingField, value: string, check: boolean) => void;
  cancelFindingCheck: (id: string) => void;
  findingIsCurrent: (edit: FindingEdit) => boolean;
  cancelPending: (key?: 'inspect' | 'strategies' | 'reading' | 'revision') => void;
}

const StoreContext = createContext<StoreValue | null>(null);

// Load before the first render, so a deep link cannot trigger an empty save
// or be replaced by a late hydration from an unrelated example.
function restoreOwn(): State {
    const d = loadDraft<Partial<State>>();
    if (d && !d.activeFixtureId) {
      return reducer(initialState, {
        type: 'hydrate',
        payload: {
          sourceText: d.sourceText ?? '', background: d.background ?? '',
          originalSourceText: d.originalSourceText ?? '',
          originalDraftEnglish: d.originalDraftEnglish ?? '',
          editedEnglish: d.editedEnglish ?? null, activeFixtureId: d.activeFixtureId ?? null,
          familiarity: (d.familiarity as FamiliarityId) ?? 'some',
          scene: (d.scene as SceneId) ?? 'social',
          mode: d.mode === 'local' ? 'local' : 'live',
          selfMeaning: d.selfMeaning ?? '',
          publisher: (d.publisher as PublisherId) ?? 'brand',
          showPublisherToReader: d.showPublisherToReader ?? false,
          audienceNote: d.audienceNote ?? '',
          facts: Array.isArray(d.facts) ? d.facts : [],
          draftEnglish: d.draftEnglish ?? '',
          useDraftEnglish: d.useDraftEnglish ?? false,
          // Auto-generated ids have no saved labels after a reload.
          selectedIntents: (d.selectedIntents ?? []).filter(id => d.customIntents?.some(o => o.id === id)),
          intentOverrides: d.intentOverrides ?? {},
          customIntents: d.customIntents ?? [],
          includeBackgroundInPass: d.includeBackgroundInPass ?? false,
        },
      });
    }
    return initialState;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState, restoreOwn);
  const seqRef = useRef<Record<string, number>>({ inspect: 0, strategies: 0, reading: 0, revision: 0 });
  const abortRef = useRef<Record<string, AbortController | null>>({ inspect: null, strategies: null, reading: null, revision: null });
  const snapshotSeq = useRef(0);
  const inFlight = useRef<Partial<Record<string, string>>>({});
  const inlineChecks = useRef(new Map<string, { controller: AbortController; edit: FindingEdit }>());
  const lastSaved = useRef(state);

  useEffect(() => {
    if (state.activeFixtureId || state === lastSaved.current) return;
    lastSaved.current = state;
    saveDraft({
      sourceText: state.sourceText, background: state.background,
      selfMeaning: state.selfMeaning,
      originalSourceText: state.originalSourceText, originalDraftEnglish: state.originalDraftEnglish,
      familiarity: state.familiarity, scene: state.scene, mode: state.mode,
      publisher: state.publisher, showPublisherToReader: state.showPublisherToReader,
      audienceNote: state.audienceNote, facts: state.facts,
      draftEnglish: state.draftEnglish, useDraftEnglish: state.useDraftEnglish, editedEnglish: state.editedEnglish,
      activeFixtureId: state.activeFixtureId,
      selectedIntents: state.selectedIntents, intentOverrides: state.intentOverrides,
      customIntents: state.customIntents, includeBackgroundInPass: state.includeBackgroundInPass,
    });
  }, [
    state.sourceText, state.originalSourceText, state.originalDraftEnglish, state.background, state.familiarity, state.scene, state.mode, state.selfMeaning,
    state.publisher, state.showPublisherToReader, state.audienceNote, state.facts,
    state.draftEnglish, state.useDraftEnglish, state.editedEnglish, state.activeFixtureId,
    state.selectedIntents, state.intentOverrides, state.customIntents, state.includeBackgroundInPass,
  ]);

  /* ---------- 派生数据 ---------- */

  const inspectOk = state.lastInspect;
  const allSources: Source[] = inspectOk?.sources ?? [];
  const acceptedSources = allSources.filter((s) => !state.rejectedSourceNos.includes(s.no));

  const intentLabel = useCallback((id: string): string => {
    if (state.intentOverrides[id] !== undefined) return state.intentOverrides[id];
    const custom = state.customIntents.find((c) => c.id === id);
    if (custom) return custom.label;
    if (inspectOk) return inspectOk.intentOptions.find((o) => o.id === id)?.label ?? id;
    return id;
  }, [state.intentOverrides, state.customIntents, inspectOk]);

  const intentList = state.mode === 'local'
    ? [{ id:'self', label: state.selfMeaning.trim() || '保留整句原意' }]
    : state.selectedIntents.map((id) => ({ id, label: intentLabel(id) }));

  const strategiesOk = state.lastStrategies;
  const currentStrategy: Strategy | null = strategiesOk && state.strategyKey
    ? strategiesOk.strategies.find((s) => s.key === state.strategyKey) ?? null
    : null;

  // 使用初稿时，初稿就是当前英文；用户手动编辑优先级最高
  const baseEnglish = state.useDraftEnglish ? state.draftEnglish : (currentStrategy?.english ?? '');
  const currentEnglish = state.mode === 'local' ? state.draftEnglish : (state.editedEnglish ?? baseEnglish);

  // 过期判定：对比生成时的指纹与当前指纹
  const curInput = inputKey(state);
  const curAnalysis = analysisKey(state);
  const visibleGloss = !state.useDraftEnglish && currentStrategy?.glossary
    ? `${currentStrategy.glossary.term}: ${currentStrategy.glossary.gloss}`
    : null;
  const curReading = readingKey(state, currentEnglish, visibleGloss);

  const inspectStale = state.analysisKeyAtInspect !== null && state.analysisKeyAtInspect !== curInput;
  const strategiesStale = state.analysisKeyAtStrategies !== null && state.analysisKeyAtStrategies !== curAnalysis;
  const readingStale = state.readingKeyAtReading !== null && state.readingKeyAtReading !== curReading;

  const readingOk = state.reading.phase === 'ready' && state.reading.data.status === 'ok' ? state.reading.data : null;

  // 过期的试读结果不得进入通行证
  const passportReading = readingOk && !readingStale ? readingOk : null;

  const readingIssues = (readingOk?.checks ?? [])
    .filter((c) => c.status !== 'reflected')
    .map((c) => ({ intentId: c.intentId, status: c.status, note: c.note }));

  const baseSnapshot = state.snapshots.find((s) => s.id === state.baseSnapshotId) ?? null;
  const latestSnapshot = state.snapshots.length > 0 ? state.snapshots[state.snapshots.length - 1] : null;

  const comparison: SnapshotComparison | null =
    baseSnapshot && latestSnapshot && baseSnapshot.id !== latestSnapshot.id
      ? (compareSnapshots(baseSnapshot, latestSnapshot) as SnapshotComparison)
      : null;

  /* ---------- 请求执行 ---------- */

  const buildPayload = useCallback((): api.PipelinePayload => ({
    mode: state.mode === 'live' ? 'live' : 'demo',
    sourceText: state.sourceText,
    background: state.background,
    familiarity: state.familiarity,
    scene: state.scene,
    publisher: state.publisher,
    publisherLabel: PUBLISHER_LABEL[state.publisher],
    showPublisherToReader: state.showPublisherToReader,
    audienceNote: state.audienceNote,
    facts: state.facts,
    adjustable: state.adjustable,
    draftEnglish: state.draftEnglish || null,
    readingIssues,
    intentList,
    acceptedSources: acceptedSources.map((s) => ({ no: s.no, title: s.title, snippet: s.snippet, url: s.url })),
    strategyKey: state.strategyKey,
    finalEnglish: currentEnglish,
    visibleGloss,
    includeGlossForReader: state.includeGlossForReader,
  }), [
    state.mode, state.sourceText, state.background, state.familiarity, state.scene,
    state.publisher, state.showPublisherToReader, state.audienceNote, state.facts,
    state.adjustable, state.draftEnglish, state.strategyKey, state.includeGlossForReader,
    intentList, acceptedSources, currentEnglish, visibleGloss, readingIssues,
  ]);

  const cancelPending = useCallback((key?: 'inspect' | 'strategies' | 'reading' | 'revision') => {
    const keys = key ? [key] : (['inspect', 'strategies', 'reading', 'revision'] as const);
    for (const k of keys) {
      const running = !!abortRef.current[k];
      abortRef.current[k]?.abort();
      abortRef.current[k] = null;
      delete inFlight.current[k];
      seqRef.current[k] += 1;
      if (key || running) dispatch({ type: 'async', key: k, value: { phase: 'idle' } });
    }
    if (!key) {
      for (const [id, request] of inlineChecks.current) {
        request.controller.abort();
        dispatch({ type: 'findingFeedback', id, edit: { ...request.edit, phase: 'pending' } });
      }
      inlineChecks.current.clear();
    }
  }, []);

  const run = useCallback(
    async <T,>(
      key: 'inspect' | 'strategies' | 'reading' | 'revision',
      caller: (p: api.PipelinePayload, id: number, s: AbortSignal) => Promise<T>,
      done: (data: T) => Action,
      override?: Partial<api.PipelinePayload>,
    ) => {
      // Opening a bundled example from a local draft is the only permitted override.
      if (state.mode === 'local' && override?.mode !== 'demo') return;
      const payload = { ...buildPayload(), ...override };
      const requestKey = JSON.stringify(payload);
      if (inFlight.current[key] === requestKey) return;
      abortRef.current[key]?.abort();
      inFlight.current[key] = requestKey;
      const controller = new AbortController();
      abortRef.current[key] = controller;
      const mySeq = ++seqRef.current[key];

      dispatch({ type: 'async', key, value: { phase: 'loading' } });
      try {
        const data = await caller(payload, mySeq, controller.signal);
        if (seqRef.current[key] !== mySeq) return; // 过期响应丢弃，不覆盖新结果
        dispatch(done(data));
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if (seqRef.current[key] !== mySeq) return;
        const e = err as Partial<PipelineError>;
        dispatch({
          type: 'async', key,
          value: { phase: 'failed', error: {
            code: e.code ?? 'REQUEST_FAILED', message: e.message || '请求失败。', action: e.action ?? '可以点击重试。',
            capability: e.capability, transport: e.transport, upstreamCode: e.upstreamCode,
            upstreamStatus: e.upstreamStatus, retryAt: e.retryAt,
          } },
        });
      } finally {
        if (abortRef.current[key] === controller) {
          abortRef.current[key] = null;
          delete inFlight.current[key];
        }
      }
    },
    [buildPayload],
  );

  const runInspect = useCallback((override?: Partial<api.PipelinePayload>) => {
    // 指纹必须与 inputKey 的构造方式完全一致，否则会误报过期
    const fp = override
      ? JSON.stringify([
        override.sourceText ?? state.sourceText,
        override.background ?? state.background,
        override.familiarity ?? state.familiarity,
        override.scene ?? state.scene,
        override.mode ?? state.mode,
        override.publisher ?? state.publisher,
        override.audienceNote ?? state.audienceNote,
      ])
      : curInput;
    void run('inspect', api.inspectContext, (data) => ({ type: 'inspectDone', data, key: fp }), override);
  }, [run, curInput, state.sourceText, state.background, state.familiarity, state.scene, state.mode, state.publisher, state.audienceNote]);

  const runStrategies = useCallback(() => {
    void run('strategies', api.fetchStrategies, (data) => ({ type: 'strategiesDone', data, key: curAnalysis }));
  }, [run, curAnalysis]);

  const runReading = useCallback(() => {
    // 生成快照所需的上下文必须在请求发出时固定，避免被后续编辑影响
    const englishAtRequest = currentEnglish;
    const famAtRequest = state.familiarity;
    const sceneAtRequest = state.scene;
    const glossAtRequest = state.includeGlossForReader ? visibleGloss : null;
    const publisherAtRequest = state.showPublisherToReader ? PUBLISHER_LABEL[state.publisher] : null;
    const intentsAtRequest = intentList.map((i) => ({ ...i }));
    const factsAtRequest = state.facts.map((f) => ({ ...f }));
    const revisionId = state.appliedRevisions.length > 0
      ? state.appliedRevisions[state.appliedRevisions.length - 1].id
      : null;

    void run('reading', api.simulateReading, (data) => {
      let snapshot: ReadingSnapshot | null = null;
      if (data.status === 'ok') {
        snapshotSeq.current += 1;
        snapshot = createSnapshot({
          id: `snap-${snapshotSeq.current}`,
          versionLabel: `v${snapshotSeq.current}`,
          result: data,
          englishText: data.readerInput?.englishText ?? englishAtRequest,
          visibleGloss: data.readerInput ? data.readerInput.visibleGloss : glossAtRequest,
          visiblePublisher: data.readerInput ? data.readerInput.visiblePublisher ?? null : publisherAtRequest,
          familiarity: famAtRequest,
          scene: sceneAtRequest,
          intents: intentsAtRequest,
          factChecks: data.factChecks ?? [],
          fromRevisionId: snapshotSeq.current > 1 ? revisionId : null,
        });
      }
      return { type: 'readingDone', data, key: curReading, snapshot };
    });
    void factsAtRequest;
  }, [run, curReading, currentEnglish, state.familiarity, state.scene, state.includeGlossForReader,
    state.showPublisherToReader, state.publisher, state.facts, state.appliedRevisions, visibleGloss, intentList]);

  const runRevision = useCallback(() => {
    void run('revision', api.fetchRevision, (data) => ({ type: 'revisionDone', data }));
  }, [run]);

  function findingIsCurrent(edit: FindingEdit) {
    return edit.key === findingKey(buildPayload(), edit.field);
  }

  useEffect(() => {
    if (!inlineChecks.current.size) return;
    const payload = buildPayload();
    for (const [id, request] of inlineChecks.current) {
      if (request.edit.key === findingKey(payload, request.edit.field)) continue;
      request.controller.abort();
      inlineChecks.current.delete(id);
      dispatch({ type: 'findingFeedback', id, edit: { ...request.edit, phase: 'pending' } });
    }
  }, [buildPayload]);

  function cancelFindingCheck(id: string) {
    const request = inlineChecks.current.get(id);
    if (!request) return;
    request.controller.abort();
    inlineChecks.current.delete(id);
    dispatch({ type: 'findingFeedback', id, edit: { ...request.edit, phase: 'pending' } });
  }

  function saveFinding(finding: Finding, field: FindingField, value: string, check: boolean) {
    const before = field === 'english' ? currentEnglish : state[field];
    const limit = field === 'english' ? 1200 : 600;
    if ((field === 'sourceText' ? [...value].length : value.length) > limit || (field !== 'background' && !value.trim())) return;
    const payload = {
      ...buildPayload(),
      originalSourceText: state.originalSourceText || state.sourceText,
      beforeText: state.findingEdits[finding.id]?.field === field && before === value
        ? state.findingEdits[finding.id].before : before,
      ...(field === 'english' ? { finalEnglish: value } : { [field]: value }),
    };
    const key = findingKey(payload, field);
    if (inlineChecks.current.get(finding.id)?.edit.key === key) return;
    if (value === before && !check) return;
    cancelFindingCheck(finding.id);
    const previous = state.findingEdits[finding.id];
    const edit: FindingEdit = {
      field, before: before === value && previous?.field === field ? previous.before : before,
      after: value, key, phase: check ? 'checking' : 'pending',
    };
    const record = field === 'english' && value !== before
      ? { id: `inline-${finding.id}-${Date.now()}`, label: finding.span, before, after: value, reason: '作者就地修改' }
      : undefined;
    dispatch({ type: 'saveFinding', id: finding.id, edit, record });
    if (!check) return;
    const request = { controller: new AbortController(), edit };
    inlineChecks.current.set(finding.id, request);
    recheckFinding(payload, finding, field, request.controller.signal).then((result) => {
      if (inlineChecks.current.get(finding.id) !== request) return;
      inlineChecks.current.delete(finding.id);
      dispatch({ type: 'findingFeedback', id: finding.id,
        edit: { ...edit, result, phase: result.status === 'ok' ? 'ready' : 'failed' },
      });
    });
  }

  /** 确认采用当前草稿：此时才覆盖英文，并记录实际差异。 */
  const applyProposal = useCallback(() => {
    const p = state.pendingProposal;
    if (!p) return;
    const before = currentEnglish;
    // 用户手动编辑过就用编辑结果；否则按片段替换
    const after = state.pendingEdited !== null
      ? state.pendingEdited
      : applyRevision(before, p).text;
    if (!after || after === before) {
      dispatch({ type: 'cancelPendingProposal' });
      return;
    }
    dispatch({
      type: 'applyPending',
      english: after,
      record: { id: p.id, label: p.addressesLabel || '手动修订', before, after, reason: p.reason },
    });
  }, [state.pendingProposal, state.pendingEdited, currentEnglish]);

  useEffect(() => {
    if (state.reading.phase === 'ready' && state.reading.data.status === 'ok' && state.activeFixtureId) {
      markFixtureDone(state.activeFixtureId);
    }
  }, [state.reading, state.activeFixtureId]);

  return (
    <StoreContext.Provider
      value={{
        state, dispatch, currentEnglish, currentStrategy, visibleGloss,
        allSources, acceptedSources, intentList, intentLabel,
        inspectStale, strategiesStale, readingStale,
        baseSnapshot, latestSnapshot, comparison, readingIssues, passportReading,
        runInspect, runStrategies, runReading, runRevision, applyProposal, cancelPending,
        saveFinding, cancelFindingCheck, findingIsCurrent,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore 必须在 StoreProvider 内使用');
  return ctx;
}

function findingKey(payload: api.PipelinePayload, field: FindingField) {
  return JSON.stringify([
    payload.mode, payload.sourceText, payload.background, payload.publisher, payload.audienceNote,
    payload.familiarity, payload.scene, payload.intentList, payload.acceptedSources, payload.facts,
    field === 'english' ? [payload.finalEnglish, payload.showPublisherToReader, payload.includeGlossForReader, payload.visibleGloss] : null,
  ]);
}
