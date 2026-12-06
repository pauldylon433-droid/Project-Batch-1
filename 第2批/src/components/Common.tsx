/** 共享基础组件 */
import { useEffect, useState, type ReactNode } from 'react';
import type { PipelineError, Source } from '@/types';
import { Checkbox } from '@/components/CheckMark';
import { KanshanMotion } from '@/components/KanshanMotion';

import { KANSHAN } from '@/content/inspector';
import { useStore } from '@/state/store';

/**
 * 刘看山头像（官方素材）
 * 固定宽高比，避免加载时页面跳动；加载失败时回退为文字徽记。
 */
export function KanshanAvatar({ size = 48 }: { size?: number }) {
  const [failed, setFailed] = useState(false);
  const h = Math.round(size / KANSHAN.aspect);
  if (failed) {
    return <span className="inspector-avatar-fallback" style={{ width: size, height: size }} aria-hidden="true">看山</span>;
  }
  return (
    <span className="inspector-avatar" style={{ width: size, height: h }}>
      <img
        src={KANSHAN.src.full}
        width={size}
        height={h}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

/**
 * 刘看山 · 语境查验员提示条
 * 使用赛事官方素材（见 src/content/inspector.ts 的来源说明）。
 */
export function Inspector({ line }: { line: string }) {
  return (
    <div className="inspector">
      <KanshanAvatar size={44} />
      <div className="inspector-body">
        <div className="inspector-name">语境查验员 · 刘看山</div>
        <p className="inspector-line">{line}</p>
      </div>
    </div>
  );
}

export function Loading({ text, detail, scanning = false, onCancel, inspector }:
  { text: string; detail?: string; scanning?: boolean; onCancel?: () => void; inspector?: string }) {
  return (
    <div className={`state-box${scanning ? ' scanning' : ''}`} role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="state-title">{text}</p>
      <p className="state-desc">{detail ?? '正在调用知乎开放平台，你已填写的内容不会丢失。'}</p>
      {/* 加载中只说明正在做什么，不显示任何结论 */}
      {inspector && (
        <p className="state-inspector">
          <KanshanMotion className="desk-reading-officer" pose="read"/>
          <span>「{inspector}」</span>
        </p>
      )}
      {onCancel && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>取消</button>}
    </div>
  );
}

/** 失败态：给出具体原因与可用操作，不暴露任何内部凭据 */
export function FailureBox({ error, onRetry, onCancel, extra }: { error: PipelineError; onRetry?: () => void; onCancel?: () => void; extra?: ReactNode }) {
  const {state, currentEnglish, intentList, cancelPending, dispatch} = useStore();
  const [now, setNow] = useState(Date.now);
  const until = error.retryAt ? Date.parse(error.retryAt) : 0;
  const wait = Math.max(0, Math.ceil((until - now) / 1000)) || 0;
  useEffect(() => {
    if (!until || until <= Date.now()) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  const capability = { zhihuSearch: '知乎搜索', zhida: '知乎直答', quota: '知乎用量查询' }[error.capability ?? 'quota'];
  const quota = error.code === 'QUOTA_LIMITED';
  const retryAllowed = error.code !== 'DEMO_OUT_OF_SCOPE';
  return (
    <div className="state-box state-box-error" role="alert">
      <span className="tag tag-warn">处理未完成</span>
      <p className="state-title">{error.message}</p>
      <p className="state-desc">{error.action}</p>
      <p className="state-inspector">
        <KanshanAvatar size={26} />
        <span>「这次没办完，已保存的材料还在。」</span>
      </p>
      <p className="field-hint">
        {error.capability && capability} {error.transport && '· ' + error.transport.toUpperCase()} · 错误码 {error.code}
        {error.upstreamCode !== undefined && ' · 上游代码 ' + error.upstreamCode}
        {error.upstreamStatus !== undefined && ' · HTTP ' + error.upstreamStatus}
      </p>
      <div className="row" style={{ justifyContent: 'center' }}>
        {state.mode === 'live' && !state.activeFixtureId && <button className="btn btn-primary btn-sm" onClick={()=>{
          cancelPending();
          dispatch({type:'continueLocally',english:currentEnglish,meaning:intentList.map(i=>i.label).join('、')});
        }}>保留这版，改用本地自查</button>}
        {quota && <a href="https://developer.zhihu.com/profile" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">查看知乎用量</a>}
        {onRetry && retryAllowed && <button type="button" className="btn btn-stamp btn-sm" disabled={wait > 0} onClick={onRetry}>
          {wait ? wait + ' 秒后可重试' : quota ? '额度恢复后重试' : '重试'}
        </button>}
        {onCancel && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>取消</button>}
      </div>
      {extra}
    </div>
  );
}

/** 数据来源标签：实时 / 缓存（含真实获取时间）/ 演示样例 */
export function ProvenanceTag({ provider, providerLabel, generatedAt, cached }: { provider: string; providerLabel: string; generatedAt?: string; cached?: boolean }) {
  if (provider === 'demo') return <span className="tag tag-demo">{providerLabel}</span>;
  return (
    <span className={cached ? 'tag' : 'tag tag-ok'} title={generatedAt ? `生成时间 ${fmtTime(generatedAt)}` : undefined}>
      {cached ? '含缓存结果' : providerLabel}
      {generatedAt && ` · ${fmtTime(generatedAt)}`}
    </span>
  );
}

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 单条来源卡片：可取消采用；字段缺失即留空，不补造 */
export function SourceCard({ source, rejected, onToggle }: { source: Source; rejected: boolean; onToggle: () => void }) {
  return (
    <article className="source-card" data-rejected={rejected}>
      <div className="source-card-head">
        <span className="source-no">{source.no}</span>
        <a className="source-title" href={source.url} target="_blank" rel="noopener noreferrer nofollow">
          {source.title || '(无标题)'}
        </a>
        <label className="row source-acceptance">
          <Checkbox checked={!rejected} onChange={onToggle} aria-label={`保留为参考资料：${source.title || source.no}`} />
          <span>{rejected ? '未勾选' : '已勾选'}</span>
        </label>
      </div>
      <p className="source-snippet">{source.snippet || '(该结果未返回摘要)'}</p>
      <div className="source-meta">
        <span>作者：{source.author || '—'}</span>
        {source.voteUpCount !== null && <span>赞同 {source.voteUpCount}</span>}
        {source.publishedAt && <span>发布 {source.publishedAt.slice(0, 10)}</span>}
        <span>{source.contentType || '内容'}</span>
        <span className="source-fetch">
          {source.fromCache ? '缓存命中' : '本次检索'} · 获取于 {fmtTime(source.fetchedAt)}
        </span>
      </div>
      <p className="source-disclaimer">
        以上为检索返回的摘要，不是全文；单条内容只代表其作者本人的观点。
      </p>
    </article>
  );
}

export function EmptyBox({ title, desc, action }: { title: string; desc: string; action?: ReactNode }) {
  return (
    <div className="state-box">
      <p className="state-title">{title}</p>
      <p className="state-desc">{desc}</p>
      {action}
    </div>
  );
}
