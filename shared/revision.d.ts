import type {
  ReadingSnapshot, SnapshotComparison, RevisionProposal, ReadingOk,
  FamiliarityId, SceneId, FactCheck,
} from '@/types';

export function createSnapshot(params: {
  id: string;
  versionLabel: string;
  result: ReadingOk;
  englishText: string;
  visibleGloss: string | null;
  visiblePublisher: string | null;
  familiarity: FamiliarityId;
  scene: SceneId;
  intents: { id: string; label: string }[];
  factChecks: FactCheck[];
  fromRevisionId?: string | null;
}): ReadingSnapshot;

export function compareSnapshots(base: ReadingSnapshot, revised: ReadingSnapshot): SnapshotComparison;

export function applyRevision(
  englishText: string,
  proposal: RevisionProposal,
): { ok: boolean; text: string; reason: string | null };

export function diffSummary(before: string, after: string): {
  changed: boolean; removed: string; added: string; prefix: string; suffix: string;
};
