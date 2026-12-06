import type {
  InspectResult, StrategyResult, ReadingResult, RevisionResult,
} from '@/types';
import type { PipelinePayload } from '@/services/api';

export const DEMO_META: { provider: 'demo'; providerLabel: string; evidenceNotice: string };
export function matchFixture(sourceText: string): { fixture: unknown; variantMatched: boolean } | null;
export function demoInspect(input: PipelinePayload): InspectResult | null;
export function demoStrategies(input: PipelinePayload): StrategyResult | null;
export function demoReading(input: PipelinePayload): ReadingResult | null;
export function matchesDemoEnglish(input: PipelinePayload): boolean;
export function demoRevision(input: PipelinePayload): RevisionResult | null;
