import {
  ALL_EXERCISES,
  BOOST_OPTIONS,
  DURATION_OPTIONS,
  EXERCISE_MAP,
  LEVEL_OPTIONS,
  REST_OPTIONS,
  ROUTINE_STYLE_OPTIONS,
} from '../data/exercises';
import { MICRO_ROUTINES, PROGRAM_TRACKS } from '../data/programs';
import type {
  BoostId,
  ContraindicationId,
  DailyCheckIn,
  DifficultyLevel,
  Exercise,
  FitnessLevel,
  Modality,
  Routine,
  RoutineStep,
  RoutineStyle,
  SequenceConfig,
  UserState,
} from '../types/domain';
import { checkExerciseSafety, filterSafeExercises, findBestSubstitutes } from './safety';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PACE_MULT: Record<SequenceConfig['pace'], number> = {
  slow: 1.2,
  steady: 1.0,
  flowing: 0.85,
};

const LEVEL_RANK: Record<FitnessLevel, number> = {
  gentle: 0,
  beginner: 1,
  steady: 2,
  intermediate: 3,
  energizing: 4,
};

const STYLE_MODALITIES: Record<RoutineStyle, Modality[]> = {
  head_to_toe: [
    'lymphatic',
    'face_sculpt',
    'tongue_posture',
    'neck_sculpt',
    'chair_yoga',
    'chair_workout',
    'bed_pilates',
    'restorative_yoga',
    'breath_somatic',
  ],
  facial_sculpt: ['lymphatic', 'face_sculpt', 'tongue_posture', 'neck_sculpt', 'breath_somatic'],
  bed_morning: ['bed_pilates', 'lymphatic', 'face_sculpt', 'breath_somatic'],
  bed_winddown: ['bed_pilates', 'restorative_yoga', 'lymphatic', 'breath_somatic'],
  chair_desk: ['chair_yoga', 'chair_workout', 'neck_sculpt', 'face_sculpt', 'breath_somatic'],
  wall_pilates: ['wall_pilates', 'neck_sculpt', 'breath_somatic', 'chair_workout'],
  tai_chi: ['tai_chi_walking', 'wheelchair_adaptive', 'breath_somatic'],
  restorative_yoga: ['restorative_yoga', 'breath_somatic', 'chair_yoga', 'lymphatic'],
  wheelchair_flow: ['wheelchair_adaptive', 'chair_yoga', 'chair_workout', 'face_sculpt', 'lymphatic', 'breath_somatic'],
  senior_mobility: ['senior_mobility', 'chair_yoga', 'chair_workout', 'face_sculpt', 'breath_somatic'],
  breath_somatic: ['breath_somatic', 'restorative_yoga', 'lymphatic', 'tongue_posture'],
};

export function countUniqueConfigurations(contraindications: ContraindicationId[]): number {
  const safePool = filterSafeExercises(ALL_EXERCISES, contraindications);
  const availableStyles = ROUTINE_STYLE_OPTIONS.filter((s) => {
    if (contraindications.includes('wheelchair') && s.id === 'wall_pilates') return false;
    return true;
  }).length;
  const durations = DURATION_OPTIONS.length;
  const levels = LEVEL_OPTIONS.length;
  const primaryBoosts = BOOST_OPTIONS.length;
  const secondaryBoosts = 10;
  const paces = 3;
  const rests = REST_OPTIONS.length;
  const paramSpace = availableStyles * durations * levels * primaryBoosts * secondaryBoosts * paces * rests;
  // Scale modestly when pool is narrowed while always remaining truthful to exact parameter combinations
  return safePool.length > 0 ? paramSpace : 0;
}

export function expandExerciseToSteps(
  exercise: Exercise,
  restSec: number,
  difficulty: DifficultyLevel,
  paceMult = 1,
  prefix = 'step',
  meta?: { substitutedFromTitle?: string; substitutionReason?: string },
): RoutineStep[] {
  const dur = Math.max(
    15,
    Math.round((exercise.durationSec * exercise.variants[difficulty].durationMultiplier * paceMult) / 5) * 5,
  );
  if (exercise.sideMode === 'bilateral') {
    return [
      {
        instanceId: `${prefix}_${exercise.id}_L`,
        exercise,
        side: 'left',
        durationSec: dur,
        restSec: Math.min(restSec, 5),
        difficulty,
        ...meta,
      },
      {
        instanceId: `${prefix}_${exercise.id}_R`,
        exercise,
        side: 'right',
        durationSec: dur,
        restSec,
        difficulty,
        ...meta,
      },
    ];
  }
  return [
    {
      instanceId: `${prefix}_${exercise.id}_C`,
      exercise,
      side: 'center',
      durationSec: dur,
      restSec,
      difficulty,
      ...meta,
    },
  ];
}

function estimateExerciseCost(ex: Exercise, restSec: number, paceMult: number): number {
  const single = Math.max(15, Math.round((ex.durationSec * paceMult) / 5) * 5);
  return ex.sideMode === 'bilateral' ? single * 2 + Math.min(restSec, 5) + restSec : single + restSec;
}

function scoreCandidate(
  ex: Exercise,
  config: SequenceConfig,
  recentSet: Set<string>,
  rand: () => number,
  targetPhase: 'warmup' | 'main' | 'cooldown',
): number {
  let score = 10 + rand() * 18;
  const preferredModalities = STYLE_MODALITIES[config.style];
  const modIdx = preferredModalities.indexOf(ex.modality);
  if (modIdx >= 0) {
    score += 48 - modIdx * 3;
  }
  if (ex.phase === targetPhase) score += 26;
  if (config.primaryBoost !== 'none' && ex.boosts.includes(config.primaryBoost)) score += 44;
  if (config.secondaryBoost !== 'none' && ex.boosts.includes(config.secondaryBoost)) score += 24;

  // Match requested fitness level gently
  const levelDiff = Math.abs(LEVEL_RANK[ex.defaultLevel] - LEVEL_RANK[config.level]);
  score += Math.max(0, 18 - levelDiff * 5);
  if (LEVEL_RANK[ex.defaultLevel] > LEVEL_RANK[config.level] + 1) {
    score -= 22;
  }

  // Style-specific nuance
  if (config.style === 'bed_winddown' && ex.boosts.includes('evening_calm')) score += 22;
  if (config.style === 'bed_morning' && ex.boosts.includes('morning_wake')) score += 20;
  if (config.style === 'head_to_toe' && ex.hub === 'facial') score += 10;

  // Strong penalty for recently completed exercises to ensure non-repetitive sessions
  if (recentSet.has(ex.id)) score -= 55;
  return score;
}

export function generateSequence(
  config: SequenceConfig,
  options: {
    contraindications: ContraindicationId[];
    hiddenIds?: string[];
    recentIds?: string[];
    defaultDifficulty?: DifficultyLevel;
    title?: string;
    subtitle?: string;
    programId?: string;
    programDay?: number;
  },
): Routine {
  const effectiveStyle: RoutineStyle =
    options.contraindications.includes('wheelchair') && config.style === 'wall_pilates'
      ? 'wheelchair_flow'
      : config.style;
  const effectiveConfig: SequenceConfig = { ...config, style: effectiveStyle };

  const safePool = filterSafeExercises(ALL_EXERCISES, options.contraindications, options.hiddenIds ?? []);
  const recentSet = new Set(options.recentIds ?? []);
  const paceMult = PACE_MULT[effectiveConfig.pace];
  const difficulty = options.defaultDifficulty ?? 'standard';
  const targetSec = Math.max(120, effectiveConfig.durationMin * 60);
  const rand = mulberry32(effectiveConfig.seed ?? Date.now());

  const chosen: Exercise[] = [];
  const usedIds = new Set<string>();
  const usedArchetypes = new Set<string>();
  let elapsed = 0;

  const pickOne = (
    phase: 'warmup' | 'main' | 'cooldown',
    predicate?: (ex: Exercise) => boolean,
    allowSameArchetype = false,
  ): Exercise | null => {
    const candidates = safePool.filter((ex) => {
      if (usedIds.has(ex.id)) return false;
      if (!allowSameArchetype && usedArchetypes.has(ex.sourceArchetype)) return false;
      if (predicate && !predicate(ex)) return false;
      return true;
    });
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) =>
        scoreCandidate(b, effectiveConfig, recentSet, rand, phase) -
        scoreCandidate(a, effectiveConfig, recentSet, rand, phase),
    );
    const pick = candidates[0];
    usedIds.add(pick.id);
    usedArchetypes.add(pick.sourceArchetype);
    return pick;
  };

  const addIfFound = (ex: Exercise | null) => {
    if (!ex) return false;
    chosen.push(ex);
    elapsed += estimateExerciseCost(ex, effectiveConfig.restSec, paceMult);
    return true;
  };

  // Phase 1: Warm-up (1 move for short, 2 for >= 10 min, 3 for >= 25 min)
  const warmupTarget = effectiveConfig.durationMin >= 25 ? 3 : effectiveConfig.durationMin >= 10 ? 2 : 1;
  for (let i = 0; i < warmupTarget && elapsed < targetSec * 0.3; i++) {
    if (effectiveStyle === 'facial_sculpt' && i === 0) {
      addIfFound(
        pickOne('warmup', (e) => e.id === 'fx_neck_clavicle_pump') ??
          pickOne('warmup', (e) => e.hub === 'facial'),
      );
    } else if (effectiveStyle === 'head_to_toe' && i === 0) {
      addIfFound(pickOne('warmup', (e) => e.hub === 'facial' && e.phase === 'warmup'));
    } else {
      addIfFound(
        pickOne('warmup', (e) => STYLE_MODALITIES[effectiveStyle].includes(e.modality)) ??
          pickOne('warmup'),
      );
    }
  }

  // Reserve cooldown budget
  const cooldownBudget = effectiveConfig.durationMin >= 15 ? 110 : effectiveConfig.durationMin >= 8 ? 60 : 40;
  const mainLimit = Math.max(elapsed + 60, targetSec - cooldownBudget);

  // Phase 2: Main (for head_to_toe, seamlessly weave facial/neck first half -> gentle body second half!)
  let guard = 0;
  while (elapsed < mainLimit && guard < 120) {
    guard++;
    const allowDupArchetype = guard > 35;
    let pick: Exercise | null = null;

    if (effectiveStyle === 'head_to_toe') {
      const progress = elapsed / mainLimit;
      if (progress < 0.52) {
        pick = pickOne('main', (e) => e.hub === 'facial', allowDupArchetype);
      } else {
        pick = pickOne('main', (e) => e.hub !== 'facial' && STYLE_MODALITIES.head_to_toe.includes(e.modality), allowDupArchetype);
      }
    } else {
      pick = pickOne('main', (e) => STYLE_MODALITIES[effectiveStyle].includes(e.modality), allowDupArchetype);
    }
    if (!pick) {
      pick = pickOne('main', undefined, true);
    }
    if (!addIfFound(pick)) break;
  }

  // Phase 3: Cooldown / integration
  const cooldownTarget = effectiveConfig.durationMin >= 20 ? 2 : 1;
  for (let i = 0; i < cooldownTarget; i++) {
    const pick =
      pickOne('cooldown', (e) => STYLE_MODALITIES[effectiveStyle].includes(e.modality) && e.phase === 'cooldown') ??
      pickOne('cooldown', (e) => e.phase === 'cooldown') ??
      pickOne('cooldown');
    addIfFound(pick);
  }

  const steps: RoutineStep[] = chosen.flatMap((ex, idx) =>
    expandExerciseToSteps(ex, idx === chosen.length - 1 ? 0 : effectiveConfig.restSec, difficulty, paceMult, `s${idx}`),
  );
  const estimatedSec = steps.reduce((sum, s) => sum + s.durationSec + s.restSec, 0);
  const styleMeta = ROUTINE_STYLE_OPTIONS.find((s) => s.id === effectiveStyle) ?? ROUTINE_STYLE_OPTIONS[0];
  const boostLabel =
    effectiveConfig.primaryBoost !== 'none'
      ? BOOST_OPTIONS.find((b) => b.id === effectiveConfig.primaryBoost)?.label
      : null;

  return {
    id: `rt_${effectiveStyle}_${effectiveConfig.durationMin}_${effectiveConfig.seed ?? 1}`,
    title: options.title ?? (boostLabel ? `${styleMeta.label} · ${boostLabel}` : styleMeta.label),
    subtitle:
      options.subtitle ??
      `${effectiveConfig.level[0].toUpperCase()}${effectiveConfig.level.slice(1)} pace · ${chosen.length} movements · Safety-filtered`,
    style: effectiveStyle,
    hub: styleMeta.hub,
    totalMinutes: Math.max(1, Math.round(estimatedSec / 60)),
    estimatedSec,
    steps,
    eyesFreeRecommended: styleMeta.eyesFree || effectiveConfig.primaryBoost === 'evening_calm',
    adaptedCount: effectiveStyle !== config.style ? 1 : 0,
    isFreePreview: true,
    programId: options.programId,
    programDay: options.programDay,
    createdAt: new Date().toISOString(),
    config: effectiveConfig,
  };
}

export function buildRoutineFromIds(
  id: string,
  title: string,
  subtitle: string,
  exerciseIds: string[],
  meta: {
    style: RoutineStyle;
    eyesFreeRecommended: boolean;
    contraindications: ContraindicationId[];
    restSec?: number;
    difficulty?: DifficultyLevel;
    isFreePreview?: boolean;
  },
): Routine {
  const restSec = meta.restSec ?? 8;
  const difficulty = meta.difficulty ?? 'standard';
  const steps: RoutineStep[] = [];
  let adaptedCount = 0;
  const usedIds: string[] = [];

  exerciseIds.forEach((eid, idx) => {
    const raw = EXERCISE_MAP[eid];
    if (!raw) return;
    const check = checkExerciseSafety(raw, meta.contraindications);
    let chosen = raw;
    let subMeta: { substitutedFromTitle?: string; substitutionReason?: string } | undefined;

    if (!check.safe) {
      const subs = findBestSubstitutes(raw, ALL_EXERCISES, meta.contraindications, usedIds, 1);
      if (subs[0]) {
        chosen = subs[0];
        adaptedCount++;
        subMeta = {
          substitutedFromTitle: raw.title,
          substitutionReason: check.reason,
        };
      } else {
        return;
      }
    }
    usedIds.push(chosen.id);
    const expanded = expandExerciseToSteps(
      chosen,
      idx === exerciseIds.length - 1 ? 0 : restSec,
      difficulty,
      1,
      `m${idx}`,
      subMeta,
    );
    steps.push(...expanded);
  });

  const estimatedSec = steps.reduce((sum, s) => sum + s.durationSec + s.restSec, 0);
  const styleMeta = ROUTINE_STYLE_OPTIONS.find((s) => s.id === meta.style) ?? ROUTINE_STYLE_OPTIONS[0];
  return {
    id,
    title,
    subtitle,
    style: meta.style,
    hub: styleMeta.hub,
    totalMinutes: Math.max(1, Math.round(estimatedSec / 60)),
    estimatedSec,
    steps,
    eyesFreeRecommended: meta.eyesFreeRecommended,
    adaptedCount,
    isFreePreview: meta.isFreePreview ?? true,
    createdAt: new Date().toISOString(),
  };
}

export function buildMicroRoutine(
  microId: string,
  contraindications: ContraindicationId[],
  restSec = 8,
  difficulty: DifficultyLevel = 'standard',
): Routine | null {
  const micro = MICRO_ROUTINES.find((m) => m.id === microId);
  if (!micro) return null;
  return buildRoutineFromIds(`rt_${micro.id}`, micro.title, micro.subtitle, micro.exerciseIds, {
    style: micro.style,
    eyesFreeRecommended: micro.eyesFreeRecommended,
    contraindications,
    restSec,
    difficulty,
    isFreePreview: micro.isFreePreview,
  });
}

export function buildProgramDayRoutine(
  programId: string,
  dayNumber: number,
  user: Pick<UserState, 'contraindications' | 'hiddenExerciseIds' | 'recentExerciseIds' | 'defaultDifficulty' | 'defaultRestSec'>,
): Routine | null {
  const program = PROGRAM_TRACKS.find((p) => p.id === programId);
  if (!program) return null;
  const baseHash = Array.from(programId).reduce((acc, ch) => (Math.imul(acc, 31) + ch.charCodeAt(0)) | 0, 17);
  const seed = (baseHash + Math.imul(dayNumber, 2654435761)) >>> 0;
  const baseMin = parseInt(program.minutesPerDay, 10) || 10;
  // Gentle weekly progression without sudden spikes
  const week = Math.floor((dayNumber - 1) / 7);
  const durationMin = Math.min(25, baseMin + (week >= 2 ? 2 : 0) + (dayNumber % 5 === 0 ? 1 : 0));

  // For Bed Pilates program, alternate morning and evening wind-down smoothly
  const style: RoutineStyle =
    programId === 'prog_bed_28' && dayNumber % 2 === 0 ? 'bed_winddown' : program.style;

  // For 6-Week Full-Face, rotate focus across all facial zones
  const fullFaceBoosts: BoostId[] = ['jawline', 'cheeks', 'eyes', 'forehead', 'double_chin', 'nasolabial', 'lymphatic'];
  const primaryBoost = programId === 'prog_full_face_42' ? fullFaceBoosts[(dayNumber - 1) % fullFaceBoosts.length] : program.primaryBoost;

  const built = generateSequence(
    {
      style,
      durationMin,
      level: week >= 3 && program.level === 'beginner' ? 'steady' : program.level,
      primaryBoost,
      secondaryBoost: program.secondaryBoost,
      pace: style === 'bed_winddown' ? 'slow' : 'steady',
      restSec: program.id === 'prog_senior_30' ? Math.max(10, user.defaultRestSec) : user.defaultRestSec,
      seed,
    },
    {
      contraindications: user.contraindications,
      hiddenIds: user.hiddenExerciseIds,
      recentIds: user.recentExerciseIds,
      defaultDifficulty: user.defaultDifficulty,
      title: `${program.title} · Day ${dayNumber}`,
      subtitle: `Day ${dayNumber} of ${program.durationDays} · ${program.subtitle}`,
      programId,
      programDay: dayNumber,
    },
  );
  return { ...built, id: `rt_${programId}_d${dayNumber}` };
}

export function buildAdaptiveDailyRoutine(user: UserState, checkIn: DailyCheckIn | null): Routine {
  const hour = new Date().getHours();
  const energy = checkIn?.energy ?? 'steady';
  const mood = checkIn?.mood ?? 'calm';
  const mins = checkIn?.timeAvailableMin ?? user.dailyGoalMin ?? 10;

  let style: RoutineStyle = 'head_to_toe';
  let level: FitnessLevel = 'beginner';
  let primaryBoost: BoostId = 'jawline';
  let secondaryBoost: BoostId = 'posture';
  let pace: SequenceConfig['pace'] = 'steady';
  let title = 'Today’s Head-to-Toe Gentle Flow';
  let subtitle = 'Facial sculpting, neck release & low-impact mobility';

  if (user.contraindications.includes('wheelchair')) {
    style = 'wheelchair_flow';
    title = 'Today’s Seated Adaptive & Face Flow';
    subtitle = 'Wheelchair-ready upper body, posture & facial sculpting';
  } else if (energy === 'low' || mood === 'tired' || hour >= 20) {
    style = 'bed_winddown';
    level = 'gentle';
    pace = 'slow';
    primaryBoost = 'evening_calm';
    secondaryBoost = 'jawline';
    title = 'Today’s Restorative Bed & Jaw Unwind';
    subtitle = 'Adapted for lower energy · Eyes-free audio ready';
  } else if (mood === 'tense') {
    style = 'head_to_toe';
    level = 'gentle';
    pace = 'slow';
    primaryBoost = 'forehead';
    secondaryBoost = 'neck_shoulders';
    title = 'Today’s Tension-Release Sculpt & Flow';
    subtitle = 'Softening brow, jaw & shoulders before gentle movement';
  } else if (hour < 11 && user.focusGoals.includes('bed_routines')) {
    style = 'bed_morning';
    primaryBoost = 'morning_wake';
    secondaryBoost = 'lymphatic';
    title = 'Today’s Morning Bed Pilates & Refresh';
    subtitle = 'Gentle wake-up on your mattress + lymphatic brightening';
  } else if (user.focusGoals.includes('cheeks')) {
    primaryBoost = 'cheeks';
    secondaryBoost = 'nasolabial';
  } else if (user.focusGoals.includes('eyes_forehead')) {
    primaryBoost = 'eyes';
    secondaryBoost = 'forehead';
  } else if (user.focusGoals.includes('posture_tongue')) {
    primaryBoost = 'tongue_posture';
    secondaryBoost = 'posture';
  } else if (user.focusGoals.includes('jawline')) {
    primaryBoost = 'jawline';
    secondaryBoost = 'double_chin';
  }

  // Honor latest diagnostic scan gently if energy isn't low
  if (user.latestScan && energy !== 'low' && mood !== 'tense') {
    const z = user.latestScan.focusZones[0];
    if (z === 'forehead' || z === 'eyes' || z === 'cheeks' || z === 'jawline' || z === 'double_chin' || z === 'nasolabial') {
      primaryBoost = z;
    }
  }

  if (energy === 'energized' && level !== 'gentle') {
    level = 'steady';
    pace = 'flowing';
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  const seed = Array.from(todayKey + energy + mood + mins).reduce((a, c) => (Math.imul(a, 33) + c.charCodeAt(0)) | 0, 5381) >>> 0;

  return generateSequence(
    {
      style,
      durationMin: mins,
      level,
      primaryBoost,
      secondaryBoost,
      pace,
      restSec: user.defaultRestSec,
      seed,
    },
    {
      contraindications: user.contraindications,
      hiddenIds: user.hiddenExerciseIds,
      recentIds: user.recentExerciseIds,
      defaultDifficulty: user.defaultDifficulty,
      title,
      subtitle,
    },
  );
}

/**
 * Replaces the active step (and its paired right side if currently on left of a bilateral pair)
 * without restarting the workout or disturbing completed steps or the user's streak.
 */
export function swapStepInRoutine(
  steps: RoutineStep[],
  currentIndex: number,
  replacement: Exercise,
): RoutineStep[] {
  const current = steps[currentIndex];
  if (!current) return steps;

  const isPairedLeft =
    current.side === 'left' &&
    steps[currentIndex + 1]?.exercise.id === current.exercise.id &&
    steps[currentIndex + 1]?.side === 'right';

  const replaceCount = isPairedLeft ? 2 : 1;
  const trailingRest = steps[currentIndex + replaceCount - 1]?.restSec ?? current.restSec;
  const newSteps = expandExerciseToSteps(
    replacement,
    trailingRest,
    current.difficulty,
    1,
    `swap_${Date.now()}`,
  );

  return [...steps.slice(0, currentIndex), ...newSteps, ...steps.slice(currentIndex + replaceCount)];
}
