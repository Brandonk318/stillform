import { describe, expect, it, vi } from 'vitest';
import { ALL_EXERCISES, BODY_EXERCISES, EXERCISE_MAP, FACIAL_EXERCISES } from '../src/data/exercises';
import { MUSCLE_MAP, MUSCLES_57, TOTAL_FACIAL_MUSCLE_COUNT } from '../src/data/muscles57';
import { checkExerciseSafety, findBestSubstitutes } from '../src/engine/safety';
import {
  buildAdaptiveDailyRoutine,
  buildProgramDayRoutine,
  buildRoutineFromIds,
  countUniqueConfigurations,
  generateSequence,
  swapStepInRoutine,
} from '../src/engine/sequenceEngine';
import { cancelBilling, pauseBilling, resumeBilling, switchBillingPlan } from '../src/services/adapters';
import { computeUpdatedStreak } from '../src/services/format';
import type { BillingState, ContraindicationId, DailyCheckIn, UserState } from '../src/types/domain';

describe('Catalog & 57-Muscle Integrity', () => {
  it('contains exactly 57 individual facial and neck muscles', () => {
    expect(TOTAL_FACIAL_MUSCLE_COUNT).toBe(57);
    const ids = new Set(MUSCLES_57.map((m) => m.id));
    expect(ids.size).toBe(MUSCLES_57.length);
  });

  it('meets competitor-benchmarked catalog volume (120+ facial, 600+ body, 700+ total)', () => {
    expect(FACIAL_EXERCISES.length).toBeGreaterThanOrEqual(120);
    expect(BODY_EXERCISES.length).toBeGreaterThanOrEqual(600);
    expect(ALL_EXERCISES.length).toBeGreaterThanOrEqual(720);
  });

  it('has 100% unique exercise IDs and unique titles', () => {
    const ids = new Set(ALL_EXERCISES.map((e) => e.id));
    const titles = new Set(ALL_EXERCISES.map((e) => e.title));
    expect(ids.size).toBe(ALL_EXERCISES.length);
    expect(titles.size).toBe(ALL_EXERCISES.length);
  });

  it('links every facial exercise to valid 57-muscle IDs', () => {
    for (const ex of FACIAL_EXERCISES) {
      expect(ex.muscleIds.length).toBeGreaterThan(0);
      for (const mid of ex.muscleIds) {
        expect(MUSCLE_MAP[mid]).toBeDefined();
      }
    }
  });
});

describe('Automated Contraindication Guardrails', () => {
  it('blocks head-lifting bed crunches when neck_pain is active and auto-substitutes safely', () => {
    const crunch = EXERCISE_MAP['bx_bed_head_lift_crunch'];
    expect(crunch).toBeDefined();
    expect(checkExerciseSafety(crunch, ['neck_pain']).safe).toBe(false);

    const routine = buildRoutineFromIds('test_bed', 'Bed Core', 'Test', ['bx_bed_head_lift_crunch'], {
      style: 'bed_morning',
      eyesFreeRecommended: true,
      contraindications: ['neck_pain'],
    });
    expect(routine.adaptedCount).toBe(1);
    expect(routine.steps.every((s) => checkExerciseSafety(s.exercise, ['neck_pain']).safe)).toBe(true);
    expect(routine.steps[0].substitutedFromTitle).toBe(crunch.title);
  });

  it('blocks heavy jaw resistance for TMJ and deep wall sits for knee pain', () => {
    expect(checkExerciseSafety(EXERCISE_MAP['fx_jaw_isometric_palm'], ['tmj']).safe).toBe(false);
    expect(checkExerciseSafety(EXERCISE_MAP['bx_wall_sit_deep'], ['knee_pain']).safe).toBe(false);
    expect(checkExerciseSafety(EXERCISE_MAP['fx_full_breath_box'], ['glaucoma']).safe).toBe(false);
  });

  it('ensures wheelchair filter excludes every standing or wall exercise', () => {
    const seq = generateSequence(
      {
        style: 'wall_pilates',
        durationMin: 15,
        level: 'beginner',
        primaryBoost: 'posture',
        secondaryBoost: 'jawline',
        pace: 'steady',
        restSec: 8,
        seed: 42,
      },
      { contraindications: ['wheelchair'] },
    );
    expect(seq.style).toBe('wheelchair_flow');
    for (const step of seq.steps) {
      expect(step.exercise.posture).not.toBe('standing');
      expect(step.exercise.posture).not.toBe('wall');
    }
  });
});

describe('Algorithmic Sequence Generator & Pose Swaps', () => {
  it('supports well over 60,000 unique routine configurations', () => {
    expect(countUniqueConfigurations([])).toBeGreaterThan(60000);
    expect(countUniqueConfigurations(['neck_pain', 'tmj', 'knee_pain', 'wheelchair'])).toBeGreaterThan(60000);
  });

  it('never leaks contraindicated moves across combined filters and generates varied sequences', () => {
    const filters: ContraindicationId[] = ['neck_pain', 'tmj', 'vertigo', 'knee_pain', 'back_pain'];
    const r1 = generateSequence(
      { style: 'head_to_toe', durationMin: 12, level: 'gentle', primaryBoost: 'cheeks', secondaryBoost: 'posture', pace: 'steady', restSec: 5, seed: 101 },
      { contraindications: filters },
    );
    const r2 = generateSequence(
      { style: 'head_to_toe', durationMin: 12, level: 'gentle', primaryBoost: 'cheeks', secondaryBoost: 'posture', pace: 'steady', restSec: 5, seed: 202 },
      { contraindications: filters, recentIds: r1.steps.map((s) => s.exercise.id) },
    );
    expect(r1.steps.length).toBeGreaterThanOrEqual(5);
    for (const s of [...r1.steps, ...r2.steps]) {
      expect(checkExerciseSafety(s.exercise, filters).safe).toBe(true);
    }
    const overlap = r2.steps.filter((s) => r1.steps.some((a) => a.exercise.id === s.exercise.id)).length;
    expect(overlap).toBeLessThan(r2.steps.length);
  });

  it('swaps a step in place without disturbing earlier completed steps or introducing unsafe moves', () => {
    const routine = buildRoutineFromIds(
      'swap_test',
      'Swap Test',
      'Sub',
      ['fx_neck_clavicle_pump', 'fx_jaw_v_glide', 'fx_full_lymph_flush'],
      { style: 'facial_sculpt', eyesFreeRecommended: false, contraindications: ['tmj'] },
    );
    // Index 1 is left of bilateral jaw_v_glide, index 2 is right
    const current = routine.steps[1].exercise;
    const subs = findBestSubstitutes(current, ALL_EXERCISES, ['tmj'], [current.id], 4);
    expect(subs.length).toBe(4);
    expect(subs.every((s) => checkExerciseSafety(s, ['tmj']).safe)).toBe(true);

    const updated = swapStepInRoutine(routine.steps, 1, subs[0]);
    expect(updated[0].exercise.id).toBe('fx_neck_clavicle_pump');
    expect(updated[1].exercise.id).toBe(subs[0].id);
    expect(updated[updated.length - 1].exercise.id).toBe('fx_full_lymph_flush');
  });

  it('generates 100% unique routine IDs and varied sequences across every bootcamp day (no hash overflow)', () => {
    const userPrefs: Pick<UserState, 'contraindications' | 'hiddenExerciseIds' | 'recentExerciseIds' | 'defaultDifficulty' | 'defaultRestSec'> = {
      contraindications: [],
      hiddenExerciseIds: [],
      recentExerciseIds: [],
      defaultDifficulty: 'standard',
      defaultRestSec: 8,
    };

    const eyeIds = new Set<string>();
    const eyeSignatures = new Set<string>();
    for (let day = 1; day <= 15; day++) {
      const rt = buildProgramDayRoutine('prog_eye_lift_15', day, userPrefs);
      expect(rt).not.toBeNull();
      if (!rt) continue;
      expect(rt.id).toBe(`rt_prog_eye_lift_15_d${day}`);
      eyeIds.add(rt.id);
      eyeSignatures.add(rt.steps.map((s) => s.exercise.id).join(','));
    }
    expect(eyeIds.size).toBe(15);
    expect(eyeSignatures.size).toBeGreaterThanOrEqual(10);

    const fullFaceIds = new Set<string>();
    const fullFaceSignatures = new Set<string>();
    for (let day = 1; day <= 42; day++) {
      const rt = buildProgramDayRoutine('prog_full_face_42', day, userPrefs);
      expect(rt).not.toBeNull();
      if (!rt) continue;
      expect(rt.id).toBe(`rt_prog_full_face_42_d${day}`);
      fullFaceIds.add(rt.id);
      fullFaceSignatures.add(rt.steps.map((s) => s.exercise.id).join(','));
    }
    expect(fullFaceIds.size).toBe(42);
    expect(fullFaceSignatures.size).toBeGreaterThanOrEqual(25);
  });

  it('varies adaptive daily routines across energy and mood check-in combinations', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 16, 14, 0, 0));
      const user = {
        contraindications: [],
        hiddenExerciseIds: [],
        recentExerciseIds: [],
        defaultDifficulty: 'standard',
        defaultRestSec: 8,
        dailyGoalMin: 12,
        focusGoals: ['jawline'],
        latestScan: null,
      } as unknown as UserState;

      const combos: DailyCheckIn[] = [
        { date: '2026-12-16', energy: 'low', mood: 'tired', timeAvailableMin: 12 },
        { date: '2026-12-16', energy: 'steady', mood: 'tense', timeAvailableMin: 12 },
        { date: '2026-12-16', energy: 'steady', mood: 'calm', timeAvailableMin: 12 },
        { date: '2026-12-16', energy: 'energized', mood: 'calm', timeAvailableMin: 12 },
      ];
      const results = combos.map((c) => buildAdaptiveDailyRoutine(user, c));
      const signatures = new Set(results.map((r) => `${r.style}:${r.steps.map((s) => s.exercise.id).join(',')}`));
      expect(results[0].style).toBe('bed_winddown');
      expect(results[1].title.toLowerCase()).toContain('tension');
      expect(signatures.size).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Transparent Billing & Streak Logic', () => {
  it('supports instant pause, resume, and one-click cancel', () => {
    const empty: BillingState = { planId: 'free', status: 'free', renewalDate: null, pausedUntil: null, pauseMonths: 0, canceledAt: null, receipts: [] };
    const active = switchBillingPlan(empty, 'studio_monthly');
    expect(active.status).toBe('active');
    expect(active.receipts.length).toBe(1);

    const paused = pauseBilling(active, 2);
    expect(paused.status).toBe('paused');
    expect(paused.pauseMonths).toBe(2);

    const resumed = resumeBilling(paused);
    expect(resumed.status).toBe('active');

    const canceled = cancelBilling(resumed);
    expect(canceled.status).toBe('canceled');
    expect(canceled.canceledAt).not.toBeNull();
  });

  it('increments streak on consecutive days and stays idempotent on same day', () => {
    const s1 = computeUpdatedStreak(3, 5, '2026-12-15', '2026-12-16', '2026-12-15');
    expect(s1.streakDays).toBe(4);
    const s2 = computeUpdatedStreak(s1.streakDays, s1.longestStreak, s1.lastPracticeDate, '2026-12-16', '2026-12-15');
    expect(s2.streakDays).toBe(4);
    const s3 = computeUpdatedStreak(4, 5, '2026-12-10', '2026-12-16', '2026-12-15');
    expect(s3.streakDays).toBe(1);
    expect(s3.longestStreak).toBe(5);
  });
});
