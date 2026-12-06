import type { Finding, FindingField, PipelineError, RecheckResult } from '@/types';
import { postPipeline, type PipelinePayload } from '@/services/api';
import { demoRecheck } from '@shared/recheck.mjs';

interface RecheckPayload extends PipelinePayload {
  originalSourceText: string;
  beforeText: string;
}

export async function recheckFinding(payload: RecheckPayload, finding: Finding, field: FindingField, signal: AbortSignal): Promise<RecheckResult> {
  const issue = {
    id: finding.id, span: finding.span, question: finding.question ?? '',
    note: finding.missing || finding.suggestion, field,
  };
  const request = { ...payload, issue };
  if (payload.mode === 'demo') return demoRecheck(request, issue);
  try {
    return await postPipeline<RecheckResult>('/api/recheck', request, 0, signal);
  } catch (err) {
    const error = err as Partial<PipelineError>;
    return {
      status: 'failed', stage: 'recheck',
      error: {
        code: error.code ?? 'RECHECK_FAILED', message: error.message || '复查未完成。',
        action: error.action ?? '改动已保存，可以稍后复查。',
        capability: error.capability, transport: error.transport, upstreamCode: error.upstreamCode,
        upstreamStatus: error.upstreamStatus, retryAt: error.retryAt,
      },
    };
  }
}
