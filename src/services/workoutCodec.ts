import { ALL_EXERCISES, EXERCISE_MAP } from '../data/exercises';
import { MUSCLE_MAP } from '../data/muscles57';
import { checkExerciseSafety, findBestSubstitutes } from '../engine/safety';
import { makeId } from './format';
import type {
  CategoryHub,
  ContraindicationId,
  CustomWorkout,
  CustomWorkoutBlock,
  Exercise,
  Routine,
  RoutineStep,
  RoutineStyle,
  SessionHistoryItem,
  WorkoutAnalysis,
} from '../types/domain';

const REST_SYNTHETIC_EXERCISE: Exercise = {
  id: 'sys_custom_rest',
  title: 'Transition & Pause',
  hub: 'yoga',
  modality: 'breath_somatic',
  zone: 'breath',
  posture: 'any',
  sideMode: 'center',
  durationSec: 20,
  defaultLevel: 'gentle',
  phase: 'cooldown',
  summary: 'Custom transition or mindful rest pause.',
  steps: ['Pause gently, take a slow nasal breath, and prepare for the next block.'],
  eyesFreeCue: 'Take a quiet unhurried breath and settle comfortably before the next movement.',
  variants: {
    easier: { summary: 'Relaxed pause', cue: 'Breathe softly.', durationMultiplier: 1 },
    standard: { summary: 'Relaxed pause', cue: 'Breathe softly.', durationMultiplier: 1 },
    harder: { summary: 'Relaxed pause', cue: 'Breathe softly.', durationMultiplier: 1 },
  },
  muscleIds: [],
  muscleLabels: [],
  riskTags: [],
  equipment: 'None',
  breath: { inhale: 4, hold: 0, exhale: 6, rest: 0, label: '4-6 calm' },
  visualGuide: 'face_breath',
  scienceNote: 'Unhurried transitions keep your nervous system calm and protect joint alignment.',
  boosts: ['evening_calm'],
  isFreePreview: true,
  sourceArchetype: 'sys_custom_rest',
};

function resolveSides(ex: Exercise, override: 'auto' | 'center' | 'both' | 'left' | 'right'): ('center' | 'left' | 'right')[] {
  if (override === 'both') return ['left', 'right'];
  if (override === 'left') return ['left'];
  if (override === 'right') return ['right'];
  if (override === 'center') return ['center'];
  return ex.sideMode === 'bilateral' ? ['left', 'right'] : ['center'];
}

export function analyzeCustomWorkout(
  blocks: CustomWorkoutBlock[],
  contraindications: ContraindicationId[] = [],
): WorkoutAnalysis {
  let activeSec = 0;
  let restSec = 0;
  let exerciseCount = 0;
  let expandedStepCount = 0;
  let customRestCount = 0;
  let facialCount = 0;
  let bodyCount = 0;
  let slipRecommended = false;
  const muscleIds = new Set<string>();
  const equipment = new Set<string>();
  const blockedBlockIds: string[] = [];

  blocks.forEach((block, idx) => {
    const isLast = idx === blocks.length - 1;
    if (block.kind === 'rest') {
      customRestCount++;
      expandedStepCount++;
      restSec += Math.max(5, block.durationSec);
      return;
    }
    const ex = EXERCISE_MAP[block.exerciseId];
    if (!ex) return;
    exerciseCount++;
    const sides = resolveSides(ex, block.sideOverride);
    expandedStepCount += sides.length;
    const dur = Math.max(10, block.durationSec);
    activeSec += dur * sides.length;
    if (sides.length === 2) {
      restSec += Math.min(block.restAfterSec, 5);
    }
    if (!isLast) {
      restSec += Math.max(0, block.restAfterSec);
    }
    if (ex.hub === 'facial') facialCount++;
    else bodyCount++;
    if (ex.slipRecommended) slipRecommended = true;
    for (const mid of ex.muscleIds) muscleIds.add(mid);
    if (ex.equipment && ex.equipment !== 'None') equipment.add(ex.equipment);
    if (!checkExerciseSafety(ex, contraindications).safe) {
      blockedBlockIds.push(block.id);
    }
  });

  if (Array.from(equipment).some((item) => item.toLowerCase().startsWith('clean hands +'))) {
    for (const item of Array.from(equipment)) {
      if (item.trim().toLowerCase() === 'clean hands') equipment.delete(item);
    }
  }

  const uniqueMuscleCount = Array.from(muscleIds).reduce((sum, id) => sum + (MUSCLE_MAP[id]?.count ?? 0), 0);
  const totalSec = activeSec + restSec;
  const totalMoves = Math.max(1, facialCount + bodyCount);

  return {
    totalSec,
    activeSec,
    restSec,
    totalMinutes: Math.max(1, Math.round(totalSec / 60)),
    exerciseCount,
    expandedStepCount,
    customRestCount,
    facialCount,
    bodyCount,
    facialPct: exerciseCount === 0 ? 0 : Math.round((facialCount / totalMoves) * 100),
    uniqueMuscleIds: Array.from(muscleIds),
    uniqueMuscleCount: Math.min(57, uniqueMuscleCount),
    equipmentList: Array.from(equipment),
    slipRecommended,
    blockedBlockIds,
    blockedCount: blockedBlockIds.length,
  };
}

export function autoFixCustomWorkout(
  blocks: CustomWorkoutBlock[],
  contraindications: ContraindicationId[],
): { blocks: CustomWorkoutBlock[]; replacedCount: number } {
  if (contraindications.length === 0) return { blocks, replacedCount: 0 };
  const usedIds = blocks.filter((b): b is Extract<CustomWorkoutBlock, { kind: 'exercise' }> => b.kind === 'exercise').map((b) => b.exerciseId);
  let replacedCount = 0;
  const next = blocks.map((block) => {
    if (block.kind === 'rest') return block;
    const ex = EXERCISE_MAP[block.exerciseId];
    if (!ex || checkExerciseSafety(ex, contraindications).safe) return block;
    const subs = findBestSubstitutes(ex, ALL_EXERCISES, contraindications, usedIds, 1);
    if (!subs[0]) return block;
    usedIds.push(subs[0].id);
    replacedCount++;
    return {
      ...block,
      exerciseId: subs[0].id,
      durationSec: subs[0].durationSec,
      sideOverride: 'auto' as const,
      note: block.note ? block.note : `Auto-substituted from ${ex.title} for your safety profile.`,
    };
  });
  return { blocks: next, replacedCount };
}

function hubToStyle(hub: CategoryHub, eyesFree: boolean): RoutineStyle {
  if (hub === 'facial') return 'facial_sculpt';
  if (hub === 'bed') return eyesFree ? 'bed_winddown' : 'bed_morning';
  if (hub === 'chair') return 'chair_desk';
  return 'restorative_yoga';
}

export function buildRoutineFromCustomWorkout(
  workout: CustomWorkout,
  contraindications: ContraindicationId[] = [],
  options?: { adaptUnsafe?: boolean },
): Routine {
  const adaptUnsafe = options?.adaptUnsafe ?? true;
  const steps: RoutineStep[] = [];
  let adaptedCount = 0;
  const usedIds: string[] = [];

  workout.blocks.forEach((block, idx) => {
    const isLast = idx === workout.blocks.length - 1;
    if (block.kind === 'rest') {
      steps.push({
        instanceId: `cw_${block.id}_rest`,
        exercise: {
          ...REST_SYNTHETIC_EXERCISE,
          title: block.label || 'Mindful Pause',
          eyesFreeCue: block.note || `${block.label || 'Take a mindful pause'}. Breathe slowly through your nose.`,
        },
        side: 'center',
        durationSec: Math.max(5, block.durationSec),
        restSec: 0,
        difficulty: 'standard',
        phaseLabel: block.phase,
        customNote: block.note,
        isCustomRest: true,
        restLabel: block.label || 'Mindful Pause',
      });
      return;
    }

    const raw = EXERCISE_MAP[block.exerciseId];
    if (!raw) return;
    let chosen = raw;
    let subMeta: { substitutedFromTitle?: string; substitutionReason?: string } | undefined;

    if (adaptUnsafe) {
      const check = checkExerciseSafety(raw, contraindications);
      if (!check.safe) {
        const subs = findBestSubstitutes(raw, ALL_EXERCISES, contraindications, usedIds, 1);
        if (subs[0]) {
          chosen = subs[0];
          adaptedCount++;
          subMeta = { substitutedFromTitle: raw.title, substitutionReason: check.reason };
        }
      }
    }
    usedIds.push(chosen.id);
    const sides = resolveSides(chosen, subMeta ? 'auto' : block.sideOverride);
    sides.forEach((side, sIdx) => {
      const isLastSide = sIdx === sides.length - 1;
      steps.push({
        instanceId: `cw_${block.id}_${side}`,
        exercise: chosen,
        side,
        durationSec: Math.max(10, block.durationSec),
        restSec: !isLastSide ? Math.min(block.restAfterSec, 5) : isLast ? 0 : Math.max(0, block.restAfterSec),
        difficulty: block.difficulty,
        phaseLabel: block.phase,
        customNote: block.note,
        ...subMeta,
      });
    });
  });

  const estimatedSec = steps.reduce((sum, s) => sum + s.durationSec + s.restSec, 0);
  return {
    id: `rt_custom_${workout.id}`,
    title: workout.title || 'Untitled Custom Workout',
    subtitle: workout.description || `Custom routine · ${workout.folder || 'Personal archive'}`,
    style: hubToStyle(workout.hub, workout.eyesFreeRecommended),
    hub: workout.hub,
    totalMinutes: Math.max(1, Math.round(estimatedSec / 60)),
    estimatedSec,
    steps,
    eyesFreeRecommended: workout.eyesFreeRecommended,
    adaptedCount,
    isFreePreview: true,
    customWorkoutId: workout.id,
    coverKey: workout.coverKey,
    preferredSoundscape: workout.soundscape,
    createdAt: new Date().toISOString(),
  };
}

export function convertRoutineToCustomBlocks(routine: Routine): CustomWorkoutBlock[] {
  const blocks: CustomWorkoutBlock[] = [];
  for (let i = 0; i < routine.steps.length; i++) {
    const s = routine.steps[i];
    if (s.isCustomRest) {
      blocks.push({
        id: makeId('blk'),
        kind: 'rest',
        phase: s.phaseLabel ?? 'main',
        label: s.restLabel ?? s.exercise.title,
        durationSec: s.durationSec,
        note: s.customNote,
      });
      continue;
    }
    // Collapse L+R pair back into one clean bilateral block
    const next = routine.steps[i + 1];
    if (s.side === 'left' && next && next.exercise.id === s.exercise.id && next.side === 'right') {
      blocks.push({
        id: makeId('blk'),
        kind: 'exercise',
        exerciseId: s.exercise.id,
        phase: s.phaseLabel ?? s.exercise.phase,
        durationSec: s.durationSec,
        restAfterSec: next.restSec || 5,
        difficulty: s.difficulty,
        sideOverride: 'auto',
        note: s.customNote,
      });
      i++;
    } else {
      blocks.push({
        id: makeId('blk'),
        kind: 'exercise',
        exerciseId: s.exercise.id,
        phase: s.phaseLabel ?? s.exercise.phase,
        durationSec: s.durationSec,
        restAfterSec: s.restSec || 5,
        difficulty: s.difficulty,
        sideOverride: s.side === 'center' ? 'center' : s.side,
        note: s.customNote,
      });
    }
  }
  return blocks;
}

export function createBlankCustomWorkout(folder = 'Morning Rituals', defaultRestSec = 8): CustomWorkout {
  const now = new Date().toISOString();
  return {
    id: makeId('cw'),
    title: '',
    description: '',
    hub: 'facial',
    coverKey: 'makerStudio',
    folder,
    tags: [],
    eyesFreeRecommended: false,
    defaultRestSec,
    defaultDifficulty: 'standard',
    soundscape: 'warm_linen',
    blocks: [],
    pinned: false,
    archived: false,
    playCount: 0,
    lastPlayedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

// Compact URL-safe base64 encoding/decoding (UTF-8 safe, zero backend required)
type CompactShare = {
  v: 1;
  t: string;
  d?: string;
  h: CategoryHub;
  c: string;
  f?: string;
  e?: 1;
  r?: number;
  b: (
    | [0, string, 'w' | 'm' | 'c', number, number, 'e' | 's' | 'h', 'a' | 'c' | 'b' | 'l' | 'r', string?]
    | [1, 'w' | 'm' | 'c', string, number, string?]
  )[];
};

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(code: string): string {
  const padded = code.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((code.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const PHASE_ENC = { warmup: 'w', main: 'm', cooldown: 'c' } as const;
const PHASE_DEC = { w: 'warmup', m: 'main', c: 'cooldown' } as const;
const DIFF_ENC = { easier: 'e', standard: 's', harder: 'h' } as const;
const DIFF_DEC = { e: 'easier', s: 'standard', h: 'harder' } as const;
const SIDE_ENC = { auto: 'a', center: 'c', both: 'b', left: 'l', right: 'r' } as const;
const SIDE_DEC = { a: 'auto', c: 'center', b: 'both', l: 'left', r: 'right' } as const;

export function encodeWorkoutShareCode(workout: CustomWorkout): string {
  const payload: CompactShare = {
    v: 1,
    t: workout.title.slice(0, 90),
    d: workout.description ? workout.description.slice(0, 220) : undefined,
    h: workout.hub,
    c: workout.coverKey,
    f: workout.folder || undefined,
    e: workout.eyesFreeRecommended ? 1 : undefined,
    r: workout.defaultRestSec,
    b: workout.blocks.map((blk) =>
      blk.kind === 'rest'
        ? [1, PHASE_ENC[blk.phase], blk.label.slice(0, 80), blk.durationSec, blk.note?.slice(0, 140)]
        : [
            0,
            blk.exerciseId,
            PHASE_ENC[blk.phase],
            blk.durationSec,
            blk.restAfterSec,
            DIFF_ENC[blk.difficulty],
            SIDE_ENC[blk.sideOverride],
            blk.note?.slice(0, 140),
          ],
    ),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeWorkoutShareCode(input: string): CustomWorkout | null {
  try {
    const trimmed = input.trim();
    const hashMatch = trimmed.match(/workout=([A-Za-z0-9_-]+)/);
    const code = hashMatch ? hashMatch[1] : trimmed;

    // Also allow pasting raw JSON of a CustomWorkout
    if (trimmed.startsWith('{')) {
      const obj = JSON.parse(trimmed) as Partial<CustomWorkout>;
      if (!obj.title || !Array.isArray(obj.blocks)) return null;
      const now = new Date().toISOString();
      const validBlocks: CustomWorkoutBlock[] = [];
      for (const blk of obj.blocks) {
        if (blk && blk.kind === 'rest') {
          validBlocks.push({
            id: makeId('blk'),
            kind: 'rest',
            phase: blk.phase ?? 'main',
            label: String(blk.label ?? 'Pause'),
            durationSec: Math.max(5, Math.min(600, Number(blk.durationSec ?? 20))),
            note: blk.note ? String(blk.note) : undefined,
          });
        } else if (blk && blk.kind === 'exercise' && EXERCISE_MAP[blk.exerciseId]) {
          validBlocks.push({
            id: makeId('blk'),
            kind: 'exercise',
            exerciseId: blk.exerciseId,
            phase: blk.phase ?? 'main',
            durationSec: Math.max(10, Math.min(600, Number(blk.durationSec ?? 45))),
            restAfterSec: Math.max(0, Math.min(180, Number(blk.restAfterSec ?? 8))),
            difficulty: blk.difficulty ?? 'standard',
            sideOverride: blk.sideOverride ?? 'auto',
            note: blk.note ? String(blk.note) : undefined,
          });
        }
      }
      if (validBlocks.length === 0) return null;
      return {
        ...createBlankCustomWorkout(obj.folder ?? 'Morning Rituals', Number(obj.defaultRestSec ?? 8)),
        title: String(obj.title),
        description: String(obj.description ?? ''),
        hub: obj.hub ?? 'facial',
        coverKey: obj.coverKey ?? 'makerStudio',
        tags: Array.isArray(obj.tags) ? obj.tags.map(String).slice(0, 8) : ['Imported'],
        eyesFreeRecommended: Boolean(obj.eyesFreeRecommended),
        blocks: validBlocks,
        createdAt: now,
        updatedAt: now,
      };
    }

    const parsed = JSON.parse(fromBase64Url(code)) as CompactShare;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.b)) return null;
    const blocks: CustomWorkoutBlock[] = [];
    for (const row of parsed.b) {
      if (row[0] === 1) {
        blocks.push({
          id: makeId('blk'),
          kind: 'rest',
          phase: PHASE_DEC[row[1]] ?? 'main',
          label: row[2] || 'Mindful Pause',
          durationSec: Math.max(5, Math.min(600, Number(row[3] ?? 20))),
          note: row[4],
        });
      } else if (row[0] === 0 && EXERCISE_MAP[row[1]]) {
        blocks.push({
          id: makeId('blk'),
          kind: 'exercise',
          exerciseId: row[1],
          phase: PHASE_DEC[row[2]] ?? 'main',
          durationSec: Math.max(10, Math.min(600, Number(row[3] ?? 45))),
          restAfterSec: Math.max(0, Math.min(180, Number(row[4] ?? 8))),
          difficulty: DIFF_DEC[row[5]] ?? 'standard',
          sideOverride: SIDE_DEC[row[6]] ?? 'auto',
          note: row[7],
        });
      }
    }
    if (blocks.length === 0) return null;
    const now = new Date().toISOString();
    return {
      ...createBlankCustomWorkout(parsed.f ?? 'Morning Rituals', parsed.r ?? 8),
      title: parsed.t || 'Shared Workout',
      description: parsed.d ?? '',
      hub: parsed.h ?? 'facial',
      coverKey: parsed.c ?? 'makerStudio',
      tags: ['Imported'],
      eyesFreeRecommended: parsed.e === 1,
      blocks,
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

export function exportSessionHistoryCsv(history: SessionHistoryItem[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'Title', 'Hub', 'Duration (min)', 'Moves', 'Feel', 'ROM (deg)', 'Note'].join(',');
  const rows = history.map((h) =>
    [
      esc(h.completedAt.slice(0, 10)),
      esc(h.title),
      esc(h.hub ?? 'facial'),
      esc(Math.max(1, Math.round(h.durationSec / 60))),
      esc(h.exerciseIds.length),
      esc(h.feel ?? ''),
      esc(h.romDegrees ?? ''),
      esc(h.note ?? ''),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
