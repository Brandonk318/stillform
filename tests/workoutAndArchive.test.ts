import { describe, expect, it } from 'vitest';
import { EXERCISE_MAP, FACIAL_EXERCISES } from '../src/data/exercises';
import { GUIDE_ARTICLES, STARTER_CUSTOM_WORKOUTS } from '../src/data/guides';
import { MEDIA } from '../src/data/media';
import { MUSCLE_MAP, TOTAL_FACIAL_MUSCLE_COUNT } from '../src/data/muscles57';
import { checkExerciseSafety } from '../src/engine/safety';
import {
  analyzeCustomWorkout,
  autoFixCustomWorkout,
  buildRoutineFromCustomWorkout,
  convertRoutineToCustomBlocks,
  createBlankCustomWorkout,
  decodeWorkoutShareCode,
  encodeWorkoutShareCode,
  exportSessionHistoryCsv,
} from '../src/services/workoutCodec';
import type { CustomWorkout, CustomWorkoutBlock, SessionHistoryItem } from '../src/types/domain';

describe('Starter Custom Workouts & Editorial Guides', () => {
  it('provides 3 valid starter custom workouts with resolvable exercises and unique block IDs', () => {
    expect(STARTER_CUSTOM_WORKOUTS).toHaveLength(3);
    const workoutIds = new Set<string>();
    const allBlockIds = new Set<string>();

    for (const workout of STARTER_CUSTOM_WORKOUTS) {
      expect(workoutIds.has(workout.id)).toBe(false);
      workoutIds.add(workout.id);
      expect(workout.blocks.length).toBeGreaterThan(0);
      expect(Object.prototype.hasOwnProperty.call(MEDIA, workout.coverKey)).toBe(true);

      const perWorkoutBlockIds = new Set<string>();
      for (const block of workout.blocks) {
        expect(perWorkoutBlockIds.has(block.id)).toBe(false);
        expect(allBlockIds.has(block.id)).toBe(false);
        perWorkoutBlockIds.add(block.id);
        allBlockIds.add(block.id);

        if (block.kind === 'exercise') {
          expect(EXERCISE_MAP[block.exerciseId]).toBeDefined();
        } else {
          expect(block.label.trim().length).toBeGreaterThan(0);
          expect(block.durationSec).toBeGreaterThan(0);
        }
      }
    }
  });

  it('provides 6 editorial guide articles with non-empty sections and valid MEDIA cover keys', () => {
    expect(GUIDE_ARTICLES).toHaveLength(6);
    const articleIds = new Set<string>();

    for (const article of GUIDE_ARTICLES) {
      expect(articleIds.has(article.id)).toBe(false);
      articleIds.add(article.id);
      expect(article.title.trim().length).toBeGreaterThan(0);
      expect(article.summary.trim().length).toBeGreaterThan(0);
      expect(article.readMinutes).toBeGreaterThan(0);
      expect(Object.prototype.hasOwnProperty.call(MEDIA, article.coverKey)).toBe(true);
      expect(article.sections.length).toBeGreaterThan(0);

      for (const section of article.sections) {
        expect(section.heading.trim().length).toBeGreaterThan(0);
        expect(section.body.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Custom Workout Analysis & Safety Auto-Fix', () => {
  it('computes active/rest durations, bilateral expansion, rest blocks, single-side override, facial %, and slip', () => {
    const centerFacial = EXERCISE_MAP['fx_full_oil_press'];
    const bilateralFacial = EXERCISE_MAP['fx_jaw_v_glide'];
    const bodyMove = EXERCISE_MAP['bx_bed_pelvic_tilt'];

    expect(centerFacial.sideMode).toBe('center');
    expect(centerFacial.hub).toBe('facial');
    expect(bilateralFacial.sideMode).toBe('bilateral');
    expect(bilateralFacial.hub).toBe('facial');
    expect(bodyMove.sideMode).toBe('center');
    expect(bodyMove.hub).toBe('bed');

    const blocks: CustomWorkoutBlock[] = [
      // center facial: 30s active, 10s restAfter (not last) -> 1 step
      { id: 'b1', kind: 'exercise', exerciseId: 'fx_full_oil_press', phase: 'warmup', durationSec: 30, restAfterSec: 10, difficulty: 'standard', sideOverride: 'auto' },
      // bilateral facial auto -> L+R: 2*25=50s active, min(12,5)=5s between sides + 12s restAfter = 17s rest -> 2 steps
      { id: 'b2', kind: 'exercise', exerciseId: 'fx_jaw_v_glide', phase: 'main', durationSec: 25, restAfterSec: 12, difficulty: 'standard', sideOverride: 'auto' },
      // custom rest: 15s rest -> 1 step
      { id: 'b3', kind: 'rest', phase: 'main', label: 'Sip of water', durationSec: 15 },
      // bilateral facial overridden to left: 20s active, 8s restAfter (not last, no intra-side rest) -> 1 step
      { id: 'b4', kind: 'exercise', exerciseId: 'fx_jaw_v_glide', phase: 'main', durationSec: 20, restAfterSec: 8, difficulty: 'easier', sideOverride: 'left' },
      // body move (last): 40s active, 0s rest (last block) -> 1 step
      { id: 'b5', kind: 'exercise', exerciseId: 'bx_bed_pelvic_tilt', phase: 'cooldown', durationSec: 40, restAfterSec: 15, difficulty: 'standard', sideOverride: 'auto' },
    ];

    const analysis = analyzeCustomWorkout(blocks, []);
    expect(analysis.exerciseCount).toBe(4);
    expect(analysis.customRestCount).toBe(1);
    expect(analysis.expandedStepCount).toBe(6);
    expect(analysis.activeSec).toBe(30 + 50 + 20 + 40);
    expect(analysis.restSec).toBe(10 + 17 + 15 + 8);
    expect(analysis.totalSec).toBe(140 + 50);
    expect(analysis.facialCount).toBe(3);
    expect(analysis.bodyCount).toBe(1);
    expect(analysis.facialPct).toBe(75);
    expect(analysis.slipRecommended).toBe(
      Boolean(centerFacial.slipRecommended || bilateralFacial.slipRecommended),
    );
    expect(analysis.blockedCount).toBe(0);

    // Slip-free check & explicit slip-recommended exercise check
    const dryAnalysis = analyzeCustomWorkout(
      [{ id: 'dry', kind: 'exercise', exerciseId: 'bx_bed_pelvic_tilt', phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' }],
      [],
    );
    expect(dryAnalysis.slipRecommended).toBe(false);

    const slipEx = FACIAL_EXERCISES.find((e) => e.slipRecommended);
    expect(slipEx).toBeDefined();
    if (slipEx) {
      const slipAnalysis = analyzeCustomWorkout(
        [{ id: 'slip', kind: 'exercise', exerciseId: slipEx.id, phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' }],
        [],
      );
      expect(slipAnalysis.slipRecommended).toBe(true);
    }

    // Deduplicated muscle count stays exact even though fx_jaw_v_glide appears twice
    const expectedMuscleIds = new Set([...centerFacial.muscleIds, ...bilateralFacial.muscleIds, ...bodyMove.muscleIds]);
    const expectedMuscleCount = Array.from(expectedMuscleIds).reduce((sum, id) => sum + (MUSCLE_MAP[id]?.count ?? 0), 0);
    expect(analysis.uniqueMuscleCount).toBe(expectedMuscleCount);
  });

  it('deduplicates across the entire facial catalog to the exact 57-muscle count', () => {
    const allFacialBlocks: CustomWorkoutBlock[] = FACIAL_EXERCISES.map((ex, idx) => ({
      id: `mf_${idx}`,
      kind: 'exercise',
      exerciseId: ex.id,
      phase: ex.phase,
      durationSec: 20,
      restAfterSec: 0,
      difficulty: 'standard',
      sideOverride: 'center',
    }));
    const analysis = analyzeCustomWorkout(allFacialBlocks, []);
    expect(TOTAL_FACIAL_MUSCLE_COUNT).toBe(57);
    expect(analysis.uniqueMuscleCount).toBe(57);
    if (analysis.equipmentList.some((e) => e.toLowerCase().startsWith('clean hands +'))) {
      expect(analysis.equipmentList.some((e) => e.trim().toLowerCase() === 'clean hands')).toBe(false);
    }
  });

  it('keeps bare "Clean hands" when no slip-enhanced hand item is present and omits it otherwise', () => {
    const bareEx = FACIAL_EXERCISES.find((e) => e.equipment.trim().toLowerCase() === 'clean hands');
    const plusEx = FACIAL_EXERCISES.find((e) => e.equipment.toLowerCase().startsWith('clean hands +'));
    expect(bareEx).toBeDefined();
    expect(plusEx).toBeDefined();
    if (!bareEx || !plusEx) return;

    const bareOnly = analyzeCustomWorkout(
      [{ id: 'b1', kind: 'exercise', exerciseId: bareEx.id, phase: 'main', durationSec: 30, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' }],
      [],
    );
    expect(bareOnly.equipmentList).toContain(bareEx.equipment);

    const combined = analyzeCustomWorkout(
      [
        { id: 'b1', kind: 'exercise', exerciseId: bareEx.id, phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
        { id: 'b2', kind: 'exercise', exerciseId: plusEx.id, phase: 'main', durationSec: 30, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
      ],
      [],
    );
    expect(combined.equipmentList).toContain(plusEx.equipment);
    expect(combined.equipmentList).not.toContain('Clean hands');
  });

  it('flags blocked blocks for neck_pain and tmj', () => {
    const blocks: CustomWorkoutBlock[] = [
      { id: 'crunch', kind: 'exercise', exerciseId: 'bx_bed_head_lift_crunch', phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'jaw', kind: 'exercise', exerciseId: 'fx_jaw_vowel_sculpt', phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'safe', kind: 'exercise', exerciseId: 'bx_bed_pelvic_tilt', phase: 'cooldown', durationSec: 30, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
    ];

    const neckOnly = analyzeCustomWorkout(blocks, ['neck_pain']);
    expect(neckOnly.blockedCount).toBe(1);
    expect(neckOnly.blockedBlockIds).toEqual(['crunch']);

    const tmjOnly = analyzeCustomWorkout(blocks, ['tmj']);
    expect(tmjOnly.blockedCount).toBe(1);
    expect(tmjOnly.blockedBlockIds).toEqual(['jaw']);

    const both = analyzeCustomWorkout(blocks, ['neck_pain', 'tmj']);
    expect(both.blockedCount).toBe(2);
    expect(both.blockedBlockIds).toEqual(['crunch', 'jaw']);

    // Dual-risk move (cervical_flexion_load + jaw_resistance_heavy) is flagged under either guardrail
    const dualBlock: CustomWorkoutBlock[] = [
      { id: 'iso', kind: 'exercise', exerciseId: 'fx_jaw_isometric_palm', phase: 'main', durationSec: 30, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
    ];
    expect(analyzeCustomWorkout(dualBlock, ['neck_pain']).blockedCount).toBe(1);
    expect(analyzeCustomWorkout(dualBlock, ['tmj']).blockedCount).toBe(1);
  });

  it('auto-fixes bx_bed_head_lift_crunch under neck_pain while preserving safe and rest blocks', () => {
    const safeBlock: CustomWorkoutBlock = {
      id: 'keep_safe',
      kind: 'exercise',
      exerciseId: 'bx_bed_pelvic_tilt',
      phase: 'warmup',
      durationSec: 40,
      restAfterSec: 6,
      difficulty: 'easier',
      sideOverride: 'center',
      note: 'Keep breathing softly.',
    };
    const restBlock: CustomWorkoutBlock = {
      id: 'keep_rest',
      kind: 'rest',
      phase: 'main',
      label: 'Adjust pillow',
      durationSec: 15,
      note: 'Low support under skull.',
    };
    const unsafeBlock: CustomWorkoutBlock = {
      id: 'fix_crunch',
      kind: 'exercise',
      exerciseId: 'bx_bed_head_lift_crunch',
      phase: 'main',
      durationSec: 35,
      restAfterSec: 8,
      difficulty: 'standard',
      sideOverride: 'auto',
    };

    const noop = autoFixCustomWorkout([safeBlock, restBlock, unsafeBlock], []);
    expect(noop.replacedCount).toBe(0);

    const fixed = autoFixCustomWorkout([safeBlock, restBlock, unsafeBlock], ['neck_pain']);
    expect(fixed.replacedCount).toBe(1);
    expect(fixed.blocks[0]).toEqual(safeBlock);
    expect(fixed.blocks[1]).toEqual(restBlock);

    const replaced = fixed.blocks[2];
    expect(replaced.kind).toBe('exercise');
    if (replaced.kind === 'exercise') {
      expect(replaced.id).toBe('fix_crunch');
      expect(replaced.exerciseId).not.toBe('bx_bed_head_lift_crunch');
      const subEx = EXERCISE_MAP[replaced.exerciseId];
      expect(subEx).toBeDefined();
      expect(checkExerciseSafety(subEx, ['neck_pain']).safe).toBe(true);
    }
  });
});

describe('Routine Building & Reverse Conversion', () => {
  it('builds routines preserving customNote, bilateral pairs, custom rest steps, customWorkoutId, and unsafe adaptation', () => {
    const workout: CustomWorkout = {
      ...createBlankCustomWorkout('Bedtime', 8),
      id: 'cw_test_build',
      title: 'Evening Custom Flow',
      hub: 'bed',
      eyesFreeRecommended: true,
      blocks: [
        {
          id: 'b_bilat',
          kind: 'exercise',
          exerciseId: 'fx_jaw_v_glide',
          phase: 'warmup',
          durationSec: 25,
          restAfterSec: 10,
          difficulty: 'standard',
          sideOverride: 'auto',
          note: 'Feather-light knuckles.',
        },
        {
          id: 'b_pause',
          kind: 'rest',
          phase: 'main',
          label: 'Apply facial oil',
          durationSec: 20,
          note: 'Two warm drops.',
        },
        {
          id: 'b_unsafe',
          kind: 'exercise',
          exerciseId: 'bx_bed_head_lift_crunch',
          phase: 'main',
          durationSec: 30,
          restAfterSec: 5,
          difficulty: 'standard',
          sideOverride: 'auto',
        },
      ],
    };

    const adapted = buildRoutineFromCustomWorkout(workout, ['neck_pain'], { adaptUnsafe: true });
    expect(adapted.customWorkoutId).toBe('cw_test_build');
    expect(adapted.adaptedCount).toBe(1);

    // Bilateral L+R expanded
    expect(adapted.steps[0].side).toBe('left');
    expect(adapted.steps[0].customNote).toBe('Feather-light knuckles.');
    expect(adapted.steps[1].side).toBe('right');
    expect(adapted.steps[1].customNote).toBe('Feather-light knuckles.');

    // Custom rest step
    expect(adapted.steps[2].isCustomRest).toBe(true);
    expect(adapted.steps[2].restLabel).toBe('Apply facial oil');
    expect(adapted.steps[2].customNote).toBe('Two warm drops.');
    expect(adapted.steps[2].durationSec).toBe(20);

    // Unsafe move adapted safely
    const adaptedTail = adapted.steps.slice(3);
    expect(adaptedTail.length).toBeGreaterThan(0);
    for (const step of adaptedTail) {
      expect(step.exercise.id).not.toBe('bx_bed_head_lift_crunch');
      expect(checkExerciseSafety(step.exercise, ['neck_pain']).safe).toBe(true);
      expect(step.substitutedFromTitle).toBe(EXERCISE_MAP['bx_bed_head_lift_crunch'].title);
    }

    // Without adaptation
    const unadapted = buildRoutineFromCustomWorkout(workout, ['neck_pain'], { adaptUnsafe: false });
    expect(unadapted.adaptedCount).toBe(0);
    expect(unadapted.steps.some((s) => s.exercise.id === 'bx_bed_head_lift_crunch')).toBe(true);
  });

  it('converts a routine back to custom blocks, collapsing bilateral L+R pairs and keeping rest blocks', () => {
    const workout: CustomWorkout = {
      ...createBlankCustomWorkout('Morning Rituals', 5),
      id: 'cw_roundtrip_blocks',
      title: 'Collapse Check',
      blocks: [
        { id: 'r1', kind: 'exercise', exerciseId: 'fx_jaw_v_glide', phase: 'warmup', durationSec: 30, restAfterSec: 7, difficulty: 'standard', sideOverride: 'auto', note: 'Slow sweep' },
        { id: 'r2', kind: 'rest', phase: 'main', label: 'Settle shoulders', durationSec: 12, note: 'Exhale twice' },
        { id: 'r3', kind: 'exercise', exerciseId: 'fx_full_oil_press', phase: 'cooldown', durationSec: 35, restAfterSec: 0, difficulty: 'easier', sideOverride: 'center' },
      ],
    };

    const routine = buildRoutineFromCustomWorkout(workout, []);
    expect(routine.steps).toHaveLength(4); // L, R, rest, center

    const blocks = convertRoutineToCustomBlocks(routine);
    expect(blocks).toHaveLength(3);

    expect(blocks[0].kind).toBe('exercise');
    if (blocks[0].kind === 'exercise') {
      expect(blocks[0].exerciseId).toBe('fx_jaw_v_glide');
      expect(blocks[0].sideOverride).toBe('auto');
      expect(blocks[0].durationSec).toBe(30);
      expect(blocks[0].restAfterSec).toBe(7);
      expect(blocks[0].note).toBe('Slow sweep');
    }

    expect(blocks[1].kind).toBe('rest');
    if (blocks[1].kind === 'rest') {
      expect(blocks[1].label).toBe('Settle shoulders');
      expect(blocks[1].durationSec).toBe(12);
      expect(blocks[1].note).toBe('Exhale twice');
    }

    expect(blocks[2].kind).toBe('exercise');
    if (blocks[2].kind === 'exercise') {
      expect(blocks[2].exerciseId).toBe('fx_full_oil_press');
      expect(blocks[2].sideOverride).toBe('center');
    }
  });
});

describe('Share Code Codec & CSV Export', () => {
  it('round-trips Unicode titles, descriptions, notes, rest blocks, difficulty, and side overrides', () => {
    const original: CustomWorkout = {
      ...createBlankCustomWorkout('Travel & Offline', 10),
      id: 'cw_unicode',
      title: 'Élan — 朝のフェイスケア ✨',
      description: 'Doux rituel café-matin · 100% hors-ligne & apaisant.',
      hub: 'facial',
      coverKey: 'eyeRitual',
      eyesFreeRecommended: true,
      blocks: [
        { id: 'u1', kind: 'exercise', exerciseId: 'fx_full_oil_press', phase: 'warmup', durationSec: 35, restAfterSec: 5, difficulty: 'easier', sideOverride: 'center', note: 'Mains propres — 2 gouttes d’huile.' },
        { id: 'u2', kind: 'rest', phase: 'main', label: 'Respirez lentement 🌿', durationSec: 18, note: '4s inspire, 6s expire' },
        { id: 'u3', kind: 'exercise', exerciseId: 'fx_jaw_v_glide', phase: 'cooldown', durationSec: 40, restAfterSec: 0, difficulty: 'harder', sideOverride: 'right', note: 'Côté droit seulement.' },
      ],
    };

    const code = encodeWorkoutShareCode(original);
    expect(code.length).toBeGreaterThan(10);
    expect(/^[A-Za-z0-9_-]+$/.test(code)).toBe(true);

    const decoded = decodeWorkoutShareCode(code);
    expect(decoded).not.toBeNull();
    if (decoded) {
      expect(decoded.title).toBe(original.title);
      expect(decoded.description).toBe(original.description);
      expect(decoded.hub).toBe('facial');
      expect(decoded.coverKey).toBe('eyeRitual');
      expect(decoded.folder).toBe('Travel & Offline');
      expect(decoded.eyesFreeRecommended).toBe(true);
      expect(decoded.defaultRestSec).toBe(10);
      expect(decoded.blocks).toHaveLength(3);

      expect(decoded.blocks[0]).toMatchObject({
        kind: 'exercise',
        exerciseId: 'fx_full_oil_press',
        phase: 'warmup',
        durationSec: 35,
        restAfterSec: 5,
        difficulty: 'easier',
        sideOverride: 'center',
        note: 'Mains propres — 2 gouttes d’huile.',
      });
      expect(decoded.blocks[1]).toMatchObject({
        kind: 'rest',
        phase: 'main',
        label: 'Respirez lentement 🌿',
        durationSec: 18,
        note: '4s inspire, 6s expire',
      });
      expect(decoded.blocks[2]).toMatchObject({
        kind: 'exercise',
        exerciseId: 'fx_jaw_v_glide',
        phase: 'cooldown',
        durationSec: 40,
        restAfterSec: 0,
        difficulty: 'harder',
        sideOverride: 'right',
        note: 'Côté droit seulement.',
      });
    }

    // Full URL with #workout=... hash
    const fromUrl = decodeWorkoutShareCode(`https://stillform.app/studio/#workout=${code}`);
    expect(fromUrl?.title).toBe(original.title);
    expect(fromUrl?.blocks).toHaveLength(3);

    // Raw JSON import
    const fromJson = decodeWorkoutShareCode(JSON.stringify(original));
    expect(fromJson?.title).toBe(original.title);
    expect(fromJson?.blocks).toHaveLength(3);
  });

  it('rejects malformed share codes and invalid JSON cleanly with null', () => {
    expect(decodeWorkoutShareCode('')).toBeNull();
    expect(decodeWorkoutShareCode('not-valid-base64!!!@@@')).toBeNull();
    expect(decodeWorkoutShareCode('e30')).toBeNull(); // {}
    expect(decodeWorkoutShareCode('{"title":"Missing blocks"}')).toBeNull();
    expect(
      decodeWorkoutShareCode(
        JSON.stringify({
          title: 'Unknown Moves Only',
          blocks: [{ id: 'x', kind: 'exercise', exerciseId: 'does_not_exist' }],
        }),
      ),
    ).toBeNull();
    expect(decodeWorkoutShareCode('{broken json')).toBeNull();
  });

  it('exports session history CSV with a valid header and escaped commas and quotes', () => {
    const history: SessionHistoryItem[] = [
      {
        id: 'sh_1',
        routineId: 'rt_1',
        title: 'Morning "Glass-Skin", Lift & Calm',
        hub: 'facial',
        completedAt: '2026-12-16T08:30:00.000Z',
        durationSec: 600,
        exerciseIds: ['fx_full_oil_press', 'fx_jaw_v_glide'],
        feel: 'lighter',
        romDegrees: 62,
        note: 'Felt "super calm", zero jaw tension.',
      },
      {
        id: 'sh_2',
        routineId: 'rt_2',
        title: 'Quick Reset',
        completedAt: '2026-12-15T18:00:00.000Z',
        durationSec: 180,
        exerciseIds: ['bx_bed_pelvic_tilt'],
      },
    ];

    const csv = exportSessionHistoryCsv(history);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Date,Title,Hub,Duration (min),Moves,Feel,ROM (deg),Note');
    expect(lines[1]).toBe(
      '"2026-12-16","Morning ""Glass-Skin"", Lift & Calm","facial","10","2","lighter","62","Felt ""super calm"", zero jaw tension."',
    );
    expect(lines[2]).toBe('"2026-12-15","Quick Reset","facial","3","1","","",""');

    expect(exportSessionHistoryCsv([])).toBe('Date,Title,Hub,Duration (min),Moves,Feel,ROM (deg),Note');
  });
});
