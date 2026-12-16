import type { BoostId, CategoryHub, Exercise, FitnessLevel, Modality, RoutineStyle } from '../types/domain';
import { BODY_EXERCISES } from './bodyExercises';
import { FACIAL_EXERCISES } from './facialExercises';
import { MEDIA } from './media';

export { BODY_EXERCISES, FACIAL_EXERCISES };

export const ALL_EXERCISES: Exercise[] = [...FACIAL_EXERCISES, ...BODY_EXERCISES];

export const EXERCISE_MAP: Record<string, Exercise> = Object.fromEntries(
  ALL_EXERCISES.map((ex) => [ex.id, ex]),
);

export const HUB_META: Record<
  CategoryHub,
  {
    id: CategoryHub;
    title: string;
    shortTitle: string;
    tagline: string;
    description: string;
    image: string;
    defaultStyle: RoutineStyle;
  }
> = {
  facial: {
    id: 'facial',
    title: 'Facial Sculpting & Appearance',
    shortTitle: 'Facial Sculpt',
    tagline: '57-muscle toning, lymphatic drainage & tongue posture',
    description:
      'Guided jawline, double-chin, cheek-lift, nasolabial, eye, forehead, tongue-posture, and neck routines with optional on-device AR mirror cues.',
    image: MEDIA.hubFacial,
    defaultStyle: 'facial_sculpt',
  },
  bed: {
    id: 'bed',
    title: 'Bed Workouts & Bed Pilates',
    shortTitle: 'Bed Pilates',
    tagline: 'Morning wake-up & bedtime wind-down without leaving bed',
    description:
      'Gentle mattress-supported Pilates, side-lying hip work, and pillow-rested core flows designed for eyes-free audio coaching.',
    image: MEDIA.hubBed,
    defaultStyle: 'bed_morning',
  },
  chair: {
    id: 'chair',
    title: 'Chair, Desk & Wall Mobility',
    shortTitle: 'Chair & Wall',
    tagline: 'Chair yoga, Wall Pilates, Tai Chi walking & adaptive tracks',
    description:
      'Low-impact seated desk breaks, Wall Pilates posture resets, Tai Chi walking balance, wheelchair-ready flows, and senior mobility.',
    image: MEDIA.hubChair,
    defaultStyle: 'chair_desk',
  },
  yoga: {
    id: 'yoga',
    title: 'Restorative & Somatic Yoga',
    shortTitle: 'Restorative',
    tagline: 'Breath-led nervous system unwinding & tension release',
    description:
      'Slow somatic release, supported bolster poses, vagal breathing, and body scans that dissolve brow, jaw, and spinal tension.',
    image: MEDIA.hubYoga,
    defaultStyle: 'restorative_yoga',
  },
};

export const MODALITY_LABELS: Record<Modality, string> = {
  face_sculpt: 'Face Yoga & Sculpt',
  lymphatic: 'Lymphatic Massage',
  tongue_posture: 'Tongue Posture',
  neck_sculpt: 'Neck Sculpting',
  breath_somatic: 'Breath & Somatic',
  bed_pilates: 'Bed Pilates',
  chair_workout: 'Chair Workout',
  chair_yoga: 'Chair Yoga',
  wall_pilates: 'Wall Pilates',
  tai_chi_walking: 'Tai Chi Walking',
  restorative_yoga: 'Restorative Yoga',
  wheelchair_adaptive: 'Wheelchair Adaptive',
  senior_mobility: 'Senior & Recovery',
};

export const ROUTINE_STYLE_OPTIONS: {
  id: RoutineStyle;
  label: string;
  hub: CategoryHub;
  summary: string;
  eyesFree: boolean;
}[] = [
  { id: 'head_to_toe', label: 'Head-to-Toe Gentle Flow', hub: 'facial', summary: 'Face & neck release seamlessly linked with seated/bed mobility', eyesFree: false },
  { id: 'facial_sculpt', label: 'Facial Sculpt & Lymphatic', hub: 'facial', summary: 'Targeted 57-muscle toning, drainage & tongue posture', eyesFree: false },
  { id: 'bed_morning', label: 'Bed Pilates — Morning Wake-Up', hub: 'bed', summary: 'Energizing mattress mobility plus sunrise face refresh', eyesFree: true },
  { id: 'bed_winddown', label: 'Bed Pilates — Bedtime Wind-Down', hub: 'bed', summary: 'Sleep-ready supine release & warm jaw softening', eyesFree: true },
  { id: 'chair_desk', label: 'Chair Yoga & Desk Reset', hub: 'chair', summary: 'Upright spinal, wrist, neck & eye-strain breaks', eyesFree: false },
  { id: 'wall_pilates', label: 'Wall Pilates Posture & Tone', hub: 'chair', summary: 'Wall-guided alignment, core & low-impact strength', eyesFree: false },
  { id: 'tai_chi', label: 'Tai Chi Walking & Balance', hub: 'chair', summary: 'Slow-motion mindful weight shifts & grace', eyesFree: false },
  { id: 'restorative_yoga', label: 'Restorative & Somatic Yoga', hub: 'yoga', summary: 'Supported holds, sighing breath & deep release', eyesFree: true },
  { id: 'wheelchair_flow', label: 'Wheelchair Adaptive Flow', hub: 'chair', summary: '100% seated upper-body, core, Tai Chi & face care', eyesFree: false },
  { id: 'senior_mobility', label: 'Senior & Gentle Recovery', hub: 'chair', summary: 'Unhurried joint mobility, dexterity & steady balance', eyesFree: false },
  { id: 'breath_somatic', label: 'Stress-Relief Breath & Face Calm', hub: 'yoga', summary: 'Zero-equipment calming breath & micro-tension release', eyesFree: true },
];

export const BOOST_OPTIONS: { id: BoostId; label: string; group: 'face' | 'body' | 'state' }[] = [
  { id: 'none', label: 'Balanced (No extra boost)', group: 'state' },
  { id: 'jawline', label: 'Jawline & Masseter', group: 'face' },
  { id: 'double_chin', label: 'Double Chin / Submental', group: 'face' },
  { id: 'cheeks', label: 'Cheek Lift', group: 'face' },
  { id: 'nasolabial', label: 'Nasolabial / Smile Lines', group: 'face' },
  { id: 'eyes', label: 'Eye Area & Puffiness', group: 'face' },
  { id: 'forehead', label: 'Forehead & Frown Lines', group: 'face' },
  { id: 'tongue_posture', label: 'Tongue Posture (Mewing)', group: 'face' },
  { id: 'lymphatic', label: 'Lymphatic Drainage', group: 'face' },
  { id: 'neck_shoulders', label: 'Neck & Shoulders', group: 'body' },
  { id: 'posture', label: 'Posture & Chest Open', group: 'body' },
  { id: 'lower_back', label: 'Lower Back Relief', group: 'body' },
  { id: 'hips', label: 'Hips & Glutes', group: 'body' },
  { id: 'core', label: 'Gentle Core', group: 'body' },
  { id: 'wrists_hands', label: 'Wrists & Hands', group: 'body' },
  { id: 'balance', label: 'Balance & Ankles', group: 'body' },
  { id: 'morning_wake', label: 'Morning Wake-Up', group: 'state' },
  { id: 'evening_calm', label: 'Evening Calm & Sleep', group: 'state' },
];

export const DURATION_OPTIONS = [3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60] as const;
export const LEVEL_OPTIONS: { id: FitnessLevel; label: string }[] = [
  { id: 'gentle', label: 'Gentle' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'steady', label: 'Steady' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'energizing', label: 'Energizing' },
];
export const REST_OPTIONS = [0, 5, 10, 15, 20] as const;
