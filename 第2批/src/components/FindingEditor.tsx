import { useState } from 'react';
import { CheckMark } from '@/components/CheckMark';
import { FailureBox } from '@/components/Common';
import { focusSourceSpan } from '@/components/TextComparison';
import { useStore } from '@/state/store';
import { runLocalFactChecks } from '@shared/fact-check.mjs';
import { PRACTICE_CONTEXT } from '@shared/recheck.mjs';
import { diffSummary } from '@shared/revision.mjs';
import type { Finding, FindingField } from '@/types';
import './finding-editor.css';

const VERDICTS = {
  clearer: '这次表述更清楚',
  still_unclear: '仍有误读风险',
  unchanged: '本项未见改善',
  uncertain: '仍不确定',
};

interface Editor {
  field: FindingField;
  before: string;
  value: string;
  range: { start: number; end: number } | null;
}

function uniqueRange(text: string, span: string) {
  if (!span) return null;
  const start = text.indexOf(span);
  if (start === -1 || text.indexOf(span, start + 1) !== -1) return null;
  return { start, end: start + span.length };
}

function Diff({ before, after }: { before: string; after: string }) {
  const { changed, removed, added, prefix, suffix } = diffSummary(before, after);
  return changed ? (
    <p className="finding-diff" aria-label="修改差异">
      {prefix}{removed && <del className="diff-removed">{removed}</del>}
      {added && <ins className="diff-added">{added}</ins>}{suffix}
    </p>
  ) : <p className="field-hint">尚无改动。</p>;
}

export function FindingEditor({ finding }: { finding: Finding }) {
  const { state, currentEnglish, saveFinding, cancelFindingCheck, findingIsCurrent } = useStore();
  const [editor, setEditor] = useState<Editor | null>(null);
  const edit = state.findingEdits[finding.id];
  const editCurrent = !!edit && findingIsCurrent(edit);
  const practice = state.mode === 'demo' ? PRACTICE_CONTEXT[finding.id] : undefined;
  const currentValue = (field: FindingField) => field === 'english' ? currentEnglish : state[field];

  function open(field: FindingField) {
    const before = currentValue(field);
    const range = field === 'sourceText' ? uniqueRange(before, finding.span) : null;
    setEditor({ field, before, range, value: range ? before.slice(range.start, range.end) : before });
  }

  const editedText = editor ? editor.range
    ? editor.before.slice(0, editor.range.start) + editor.value + editor.before.slice(editor.range.end)
    : editor.value
    : '';
  const length = editor?.field === 'sourceText' ? [...editedText].length : editedText.length;
  const limit = editor?.field === 'english' ? 1200 : 600;
  const editChangedElsewhere = !!editor && editor.before !== currentValue(editor.field);
  const canSave = editor && !editChangedElsewhere && editedText !== editor.before && length <= limit
    && (editor.field === 'background' || !!editedText.trim());
  const liveFactChecks = editor?.field === 'english'
    ? runLocalFactChecks(state.facts, editedText).filter((check) => check.method === 'structural')
    : [];

  function commit(check: boolean) {
    if (!editor || !canSave) return;
    saveFinding(finding, editor.field, editedText, check);
    setEditor(null);
  }

  return (
    <div className="finding-editor stack stack-8">
      <div className="row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => focusSourceSpan(finding.span, finding.id)}>定位原文</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => open('background')}>
          {finding.kind === 'question' ? '确认我的意思' : '补充背景'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => open('sourceText')}>编辑这句</button>
        {currentEnglish && <button type="button" className="btn btn-ghost btn-sm" onClick={() => open('english')}>编辑英文</button>}
      </div>

      {editor && (
        <div className="finding-editor-form stack stack-8">
          <label className="stack stack-6">
            <strong>{editor.field === 'background' ? '背景与原意' : editor.field === 'english' ? '当前英文' : editor.range ? '修改原文片段' : '修改整段中文'}</strong>
            <textarea className="input" rows={editor.range ? 2 : 4} value={editor.value}
              onChange={(event) => setEditor({ ...editor, value: event.target.value })} />
          </label>
          {editor.field === 'sourceText' && !editor.range && (
            <p className="field-hint">这处无法唯一定位。请在整段中文中选择并修改对应文字。</p>
          )}
          {editor.field === 'background' && practice && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={editor.before.endsWith(practice)} onClick={() => setEditor({
              ...editor, value: [editor.before, practice].filter(Boolean).join('\n'),
            })}>填入演示说明</button>
          )}
          <Diff before={editor.before} after={editedText} />
          <p className="field-hint">修改后 {length} / {limit} 字符{editor.field !== 'background' && !editedText.trim() ? ' · 内容不能为空' : ''}</p>
          {editChangedElsewhere && <p className="field-hint" role="alert">当前稿已在别处更新，请重新打开编辑框。</p>}
          {liveFactChecks.map((check) => <p key={check.factId} className="field-hint">{check.note}</p>)}
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" disabled={!canSave} onClick={() => commit(false)}>保存</button>
            <button type="button" className="btn btn-primary btn-sm" disabled={!canSave} onClick={() => commit(true)}>保存并复查本项</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditor(null)}>取消编辑</button>
          </div>
        </div>
      )}

      {edit && (
        <div className="finding-feedback stack stack-8" aria-live="polite">
          <Diff before={edit.before} after={edit.after} />
          {!editCurrent && <p className="field-hint">稿件或条件已变动，这条记录对应之前的版本。</p>}
          {editCurrent && edit.phase === 'checking' && (
            <div className="row">
              <span>正在复查本项…</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancelFindingCheck(finding.id)}>取消复查</button>
            </div>
          )}
          {editCurrent && edit.phase === 'pending' && <p>已修改，待复查</p>}
          {editCurrent && edit.result?.status === 'ok' && edit.phase === 'ready' && (
            <>
              <p className="row"><CheckMark /> <strong>已复查 · {VERDICTS[edit.result.verdict]}</strong></p>
              <p>{edit.result.note}</p>
              {edit.result.understood && <p className="field-hint">试读复述　{edit.result.understood}</p>}
              <p className="field-hint">{edit.result.provider === 'demo' ? '预设演示复查' : '本次 AI 复查'}</p>
            </>
          )}
          {editCurrent && edit.result?.status === 'failed' && edit.phase === 'failed' && (
            <FailureBox error={edit.result.error} onRetry={() => saveFinding(finding, edit.field, currentValue(edit.field), true)} />
          )}
          <div className="row">
            {edit.phase !== 'checking' && (edit.phase === 'pending' || !editCurrent) && (
              <button type="button" className="btn btn-sm" onClick={() => saveFinding(finding, edit.field, currentValue(edit.field), true)}>复查本项</button>
            )}
            {edit.after === currentValue(edit.field) && edit.before !== edit.after && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveFinding(finding, edit.field, edit.before, false)}>撤销这处修改</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
