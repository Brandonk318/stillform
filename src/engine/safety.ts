import { CONTRAINDICATION_MAP } from '../data/contraindications';
import type { ContraindicationId, Exercise, RiskTag } from '../types/domain';

export type SafetyCheckResult = {
  safe: boolean;
  triggeredBy: ContraindicationId[];
  matchedTags: RiskTag[];
  reason: string;
};

export function getBlockedRiskTags(contraindications: ContraindicationId[]): Set<RiskTag> {
  const blocked = new Set<RiskTag>();
  for (const cid of contraindications) {
    const rule = CONTRAINDICATION_MAP[cid];
    if (!rule) continue;
    for (const tag of rule.blockedTags) {
      blocked.add(tag);
    }
  }
  return blocked;
}

export function checkExerciseSafety(
  exercise: Exercise,
  contraindications: ContraindicationId[],
): SafetyCheckResult {
  if (contraindications.length === 0) {
    return { safe: true, triggeredBy: [], matchedTags: [], reason: '' };
  }

  // Wheelchair users must only receive non-standing moves even if a tag were ever missed
  const isWheelchairBlocked =
    contraindications.includes('wheelchair') &&
    (exercise.posture === 'standing' || exercise.posture === 'wall');

  const triggeredBy: ContraindicationId[] = [];
  const matchedTags = new Set<RiskTag>();

  for (const cid of contraindications) {
    const rule = CONTRAINDICATION_MAP[cid];
    if (!rule) continue;
    let hit = false;
    for (const tag of exercise.riskTags) {
      if (rule.blockedTags.includes(tag)) {
        matchedTags.add(tag);
        hit = true;
      }
    }
    if (cid === 'wheelchair' && isWheelchairBlocked) {
      hit = true;
      matchedTags.add('standing_required');
    }
    if (hit) triggeredBy.push(cid);
  }

  if (triggeredBy.length === 0) {
    return { safe: true, triggeredBy: [], matchedTags: [], reason: '' };
  }

  const labels = triggeredBy.map((id) => CONTRAINDICATION_MAP[id]?.shortLabel ?? id);
  const firstRule = CONTRAINDICATION_MAP[triggeredBy[0]];
  return {
    safe: false,
    triggeredBy,
    matchedTags: Array.from(matchedTags),
    reason: `Filtered for ${labels.join(' & ')}: ${firstRule.guidanceNote}`,
  };
}

export function filterSafeExercises(
  pool: Exercise[],
  contraindications: ContraindicationId[],
  hiddenIds: string[] = [],
): Exercise[] {
  const hidden = new Set(hiddenIds);
  return pool.filter((ex) => !hidden.has(ex.id) && checkExerciseSafety(ex, contraindications).safe);
}

export function findBestSubstitutes(
  target: Exercise,
  pool: Exercise[],
  contraindications: ContraindicationId[],
  excludeIds: string[] = [],
  limit = 6,
): Exercise[] {
  const excluded = new Set([target.id, ...excludeIds]);
  const safe = pool.filter((ex) => !excluded.has(ex.id) && checkExerciseSafety(ex, contraindications).safe);

  const scored = safe.map((candidate) => {
    let score = 0;
    if (candidate.hub === target.hub) score += 35;
    if (candidate.modality === target.modality) score += 25;
    if (candidate.zone === target.zone) score += 40;
    if (target.facialZone && candidate.facialZone === target.facialZone) score += 35;
    if (candidate.posture === target.posture) score += 15;
    if (candidate.phase === target.phase) score += 10;
    if (candidate.sourceArchetype !== target.sourceArchetype) score += 20; // Prefer genuinely different movement
    for (const b of target.boosts) {
      if (candidate.boosts.includes(b)) score += 12;
    }
    if (candidate.isFreePreview) score += 3;
    return { candidate, score };
  });

  scored.sort((a, b) => b.score - a.score || a.candidate.title.localeCompare(b.candidate.title));

  // Deduplicate by archetype first for genuinely varied swap choices
  const picked: Exercise[] = [];
  const seenArchetypes = new Set<string>();
  for (const { candidate } of scored) {
    if (picked.length >= limit) break;
    if (!seenArchetypes.has(candidate.sourceArchetype)) {
      picked.push(candidate);
      seenArchetypes.add(candidate.sourceArchetype);
    }
  }
  if (picked.length < limit) {
    for (const { candidate } of scored) {
      if (picked.length >= limit) break;
      if (!picked.includes(candidate)) picked.push(candidate);
    }
  }
  return picked;
}
