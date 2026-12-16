import type { CustomWorkout, GuideArticle } from '../types/domain';

export const DEFAULT_ARCHIVE_FOLDERS: string[] = [
  'Morning Rituals',
  'Desk Breaks',
  'Bedtime',
  'Travel & Offline',
  'Low-Energy Days',
];

export const DAILY_INSIGHTS: { title: string; body: string; tag: string }[] = [
  {
    tag: 'The 40/60 Rule',
    title: 'Most facial muscles need release, not harder squeezing.',
    body: 'Frontalis, corrugator, masseter, and mentalis often work overtime while you focus on screens or sleep. Softening overactive muscles pairs better with gentle cheek and submental toning than straining.',
  },
  {
    tag: 'Lymphatic Pressure',
    title: 'Lighter than a coin resting on your skin.',
    body: 'Superficial lymphatic vessels sit directly beneath the epidermis. Feather-light skin-stretch glides toward the ears and collarbones are more effective—and kinder to your skin barrier—than pressing deep.',
  },
  {
    tag: 'Posture & Profile',
    title: 'Head position shapes the under-chin line immediately.',
    body: 'Forward-head posture folds soft tissue beneath the mandible and shortens the sternocleidomastoids. Gliding your ears gently back over your shoulders lifts the profile with zero strain.',
  },
  {
    tag: 'Realistic Timelines',
    title: 'Consistency beats intensity over 8–20 weeks.',
    body: 'Morning drainage can refresh puffiness right away; subtle cheek-fullness changes in small clinical facial-exercise studies appeared after steady daily practice across roughly 20 weeks.',
  },
  {
    tag: 'Skin Barrier Care',
    title: 'Always add slip before gliding across skin.',
    body: 'Use clean hands and 2–3 drops of a gentle facial oil, serum, or moisturizer for sweeping strokes so fingertips glide smoothly without dragging delicate skin.',
  },
  {
    tag: 'Tongue Posture',
    title: 'Effortless suction—never aggressive pressing.',
    body: 'In adults, resting the tongue lightly at the N-spot supports calm nasal breathing and elevates the floor of the mouth. Forceful pushing risks TMJ soreness and headaches without reshaping bone.',
  },
  {
    tag: 'Eyes-Free Recovery',
    title: 'Let your pillow carry 100% of your head weight.',
    body: 'Checking a screen during bed Pilates torques the neck. Switch to Eyes-Free mode with stereo left/right chimes so your cervical spine stays truly neutral while you move.',
  },
];

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: 'guide_slip_lymph',
    eyebrow: 'Technique · 2 min read',
    title: 'The Gentle Guide to Lymphatic Slip & Pressure',
    readMinutes: 2,
    summary: 'How much pressure to use, why collarbones come first, and how to pair sweeps with your AM/PM skincare.',
    coverKey: 'hubFacial',
    keyTakeaway: 'Open the collarbone hollows first, add 2–3 drops of moisturizer or oil, and keep gliding touch feather-light.',
    relatedStyle: 'facial_sculpt',
    sections: [
      {
        heading: '1. Start proximal (collarbones first)',
        body: 'Before sweeping the eyes, cheeks, or jawline, spend 20–30 seconds doing gentle pulses in the soft hollows just above both collarbones. This traditional sequence clears the pathway first and cues slow breathing.',
      },
      {
        heading: '2. Feather-light skin stretch, not kneading',
        body: 'Because superficial lymphatic vessels lie right under the skin surface, firm pressure actually compresses them. Aim for the weight of a nickel resting softly on your cheek—slow, unhurried, and lifted cleanly before repeating.',
      },
      {
        heading: '3. Pair with your skincare slip step',
        body: 'In the Journal tab, mark your moisturizer or facial oil as “Slip ready.” Avoid gliding dry fingers over the under-eye area or forehead, and skip gliding right after strong exfoliating acids if your skin is reactive.',
      },
    ],
  },
  {
    id: 'guide_57_balance',
    eyebrow: 'Anatomy · 3 min read',
    title: 'Release vs. Tone: Balancing All 57 Face & Neck Muscles',
    readMinutes: 3,
    summary: 'Why random intense grimacing can deepen dynamic creases—and how to isolate cheeks without recruiting your brow.',
    coverKey: 'foreheadCalm',
    keyTakeaway: 'Relax overactive depressors & clenchers (brow, masseter, chin pad); gently tone underused elevators (cheeks, upper lids, submental floor).',
    relatedStyle: 'facial_sculpt',
    sections: [
      {
        heading: 'Overactive muscles that prefer softness',
        body: 'Habitual screen focus, squinting, and stress keep the corrugator (“11” lines), frontalis (horizontal forehead), masseter (jaw), and mentalis (chin pad) chronically contracted. Gentle warmth, outward sweeps, and slow humming reset their resting length.',
      },
      {
        heading: 'Underactive muscles that welcome gentle lift',
        body: 'Zygomaticus major and minor (cheeks), levator palpebrae (upper eyelids), and the suprahyoid sling under the chin benefit from calm, isolated holds—paired with soft eyes and a smooth forehead.',
      },
      {
        heading: 'Use Mirror AI to spot sneaky compensation',
        body: 'Many beginners raise their eyebrows during cheek squats or squint during lip exercises. Our on-device Micro-Tension Guard watches your inner brows locally (zero bytes uploaded) so you can catch and release compensation instantly.',
      },
    ],
  },
  {
    id: 'guide_tongue_posture',
    eyebrow: 'Myofunctional · 2 min read',
    title: 'Safe Tongue Posture (“Mewing”) Without TMJ Strain',
    readMinutes: 2,
    summary: 'An honest, science-grounded walkthrough of the N-spot, soft suction hold, and realistic adult expectations.',
    coverKey: 'heroSculpt',
    keyTakeaway: 'Lips softly closed, back teeth slightly apart, flat tongue resting gently on the palate—tip just behind (never pushing) front teeth.',
    relatedStyle: 'facial_sculpt',
    sections: [
      {
        heading: 'Find the N-spot effortlessly',
        body: 'Say the letter “N” softly and notice where your tongue tip lands on the ridged tissue behind your upper front teeth. Keep it right there—not pressing into the backs of your teeth.',
      },
      {
        heading: 'Use a gentle swallow, not force',
        body: 'Close your lips softly and swallow once. That tiny natural vacuum floats the broad tongue onto the roof of your mouth while your jaw stays relaxed. Confirm you can breathe smoothly through your nose.',
      },
      {
        heading: 'Skip “hard mewing”',
        body: 'In adults, fused cranial bones do not remodel from pushing your tongue hard, and aggressive clenching can trigger TMJ pain or headaches. The real, honest benefits are calm nasal breathing, an elevated soft-tissue submental floor, and less neck fatigue.',
      },
    ],
  },
  {
    id: 'guide_bed_eyesfree',
    eyebrow: 'Sleep & Mobility · 2 min read',
    title: 'Setting Up Your Bed for Eyes-Free Pilates & Wind-Down',
    readMinutes: 2,
    summary: 'Pillow heights, stereo chimes, and why gentle mattress movement beats skipping exercise on tired days.',
    coverKey: 'eveningBed',
    keyTakeaway: 'Use one low pillow behind the skull for supine work, keep an extra cushion for between the knees, and let stereo chimes cue left vs. right.',
    relatedStyle: 'bed_winddown',
    sections: [
      {
        heading: 'Check your pillow height',
        body: 'A towering stack of pillows pushes your chin down and strains the front of the neck during supine glides. Drop to one soft, supportive pillow so your forehead and chin sit roughly level.',
      },
      {
        heading: 'Let stereo audio replace your screen',
        body: 'Turn on Eyes-Free Bed Mode and lower screen brightness (or tap the header moon icon for Bedtime Dim theme). Left-side cues chime gently in your left ear and right-side cues in your right ear.',
      },
      {
        heading: 'Honoring low-energy days protects consistency',
        body: 'A 4-minute wake-up of ankle circles, pelvic tilts, and sunrise tapping counts as a full streak day. Gentle consistency keeps the habit effortless across busy or low-energy weeks.',
      },
    ],
  },
  {
    id: 'guide_standard_photos',
    eyebrow: 'Tracking · 2 min read',
    title: 'How to Take Honest, Standardized Progress Photos',
    readMinutes: 2,
    summary: 'Eliminate lighting, angle, and lens-distortion tricks so your before/after slider shows true gradual changes.',
    coverKey: 'eyeRitual',
    keyTakeaway: 'Same window, same time of day, arm’s-length distance, neutral relaxed expression—saved strictly on your device.',
    relatedStyle: 'facial_sculpt',
    sections: [
      {
        heading: 'Face soft frontal daylight',
        body: 'Overhead bathroom lighting exaggerates shadows under the eyes and along nasolabial folds. Stand facing a window (not with your back to it) around the same time of day.',
      },
      {
        heading: 'Match distance and head angle',
        body: 'Use the Mirror AI oval and eye-horizon line. Keep your head tilt near 0° and hold your camera roughly at eye height rather than tilting down.',
      },
      {
        heading: 'Compare every 2–4 weeks, not daily',
        body: 'Normal daily shifts in sleep, salt intake, and hydration affect subtle facial puffiness. Checking every few weeks gives a calmer, fairer signal.',
      },
    ],
  },
  {
    id: 'guide_adaptive_care',
    eyebrow: 'Inclusivity · 2 min read',
    title: 'Designing Around Neck, TMJ, Knee & Wheelchair Comfort',
    readMinutes: 2,
    summary: 'How Stillform’s 11 automated contraindication guardrails work—and when to pause or swap a move.',
    coverKey: 'hubAdaptive',
    keyTakeaway: 'Movement should feel gentle, steady, and pinch-free. Use the 11 safety toggles, 1-tap Swap, and Easier tier freely.',
    relatedStyle: 'wheelchair_flow',
    sections: [
      {
        heading: 'Always stay below sharp pain',
        body: 'Mild pleasant stretch or warm muscle fatigue is fine; sharp pinching, jaw clicking, dizziness, or numbness is a stop sign. Tap Swap Move mid-session without losing your place or streak.',
      },
      {
        heading: 'Auto-adaptation across every screen',
        body: 'Enabling a guardrail in Settings filters the 913-exercise library, adjusts the algorithmic Sequence Builder, auto-substitutes unsafe moves inside bootcamps, and flags blocked blocks inside your saved Custom Workouts.',
      },
    ],
  },
];

const SEED_ISO = '2026-12-10T08:00:00.000Z';

export const STARTER_CUSTOM_WORKOUTS: CustomWorkout[] = [
  {
    id: 'cw_starter_morning_glow',
    title: 'Morning Glass-Skin & Lift',
    description: 'Clean-hands oil press, collarbone opening, gentle de-puff sweeps, isolated cheek squats, and tall-crown tongue posture.',
    hub: 'facial',
    coverKey: 'heroSculpt',
    folder: 'Morning Rituals',
    tags: ['Starter template', 'Lymphatic', 'Cheeks', 'Jawline'],
    eyesFreeRecommended: false,
    defaultRestSec: 5,
    defaultDifficulty: 'standard',
    soundscape: 'warm_linen',
    pinned: true,
    archived: false,
    isStarterTemplate: true,
    playCount: 0,
    lastPlayedAt: null,
    createdAt: SEED_ISO,
    updatedAt: SEED_ISO,
    blocks: [
      { id: 'b_mg_1', kind: 'exercise', exerciseId: 'fx_full_oil_press', phase: 'warmup', durationSec: 35, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto', note: 'Warm 2 drops of facial oil or moisturizer between clean palms.' },
      { id: 'b_mg_2', kind: 'exercise', exerciseId: 'fx_neck_clavicle_pump', phase: 'warmup', durationSec: 35, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_mg_3', kind: 'exercise', exerciseId: 'fx_eye_ring_drain', phase: 'main', durationSec: 40, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto', note: 'Stay on the bony rim—ring fingers only.' },
      { id: 'b_mg_4', kind: 'exercise', exerciseId: 'fx_cheek_squat_koko', phase: 'main', durationSec: 45, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto', note: 'Keep forehead and outer eyes completely smooth.' },
      { id: 'b_mg_5', kind: 'exercise', exerciseId: 'fx_jaw_v_glide', phase: 'main', durationSec: 30, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_mg_6', kind: 'exercise', exerciseId: 'fx_tongue_suction_hold', phase: 'cooldown', durationSec: 40, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
    ],
  },
  {
    id: 'cw_starter_desk_tmj',
    title: 'Desk Tech-Neck & TMJ Melt',
    description: '100% seated, hands-clean reset easing clenched jaws, tight shoulders, typing wrists, and screen-tired eyes.',
    hub: 'chair',
    coverKey: 'foreheadCalm',
    folder: 'Desk Breaks',
    tags: ['Starter template', 'TMJ-safe', 'Neck-safe', 'Seated'],
    eyesFreeRecommended: false,
    defaultRestSec: 5,
    defaultDifficulty: 'standard',
    soundscape: 'soft_rain',
    pinned: false,
    archived: false,
    isStarterTemplate: true,
    playCount: 0,
    lastPlayedAt: null,
    createdAt: SEED_ISO,
    updatedAt: SEED_ISO,
    blocks: [
      { id: 'b_dt_1', kind: 'exercise', exerciseId: 'fx_neck_shoulder_drop', phase: 'warmup', durationSec: 35, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_dt_2', kind: 'exercise', exerciseId: 'bx_chair_cat_cow', phase: 'warmup', durationSec: 45, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_dt_3', kind: 'exercise', exerciseId: 'fx_chin_tuck_glide', phase: 'main', durationSec: 40, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_dt_4', kind: 'exercise', exerciseId: 'fx_jaw_masseter_melt', phase: 'main', durationSec: 45, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto', note: 'Unclench back teeth and let shoulders drop heavy.' },
      { id: 'b_dt_5', kind: 'exercise', exerciseId: 'bx_chair_wrist_glide', phase: 'main', durationSec: 35, restAfterSec: 5, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_dt_6', kind: 'exercise', exerciseId: 'fx_eye_warm_palm', phase: 'cooldown', durationSec: 45, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
    ],
  },
  {
    id: 'cw_starter_bedtime',
    title: 'Bedtime Eyes-Free Unwind',
    description: 'Climb under the covers and close your eyes. Gentle mattress mobility, a custom sip-of-water pause, forehead calm, and 4-2-7 breath.',
    hub: 'bed',
    coverKey: 'eveningBed',
    folder: 'Bedtime',
    tags: ['Starter template', 'Eyes-free', 'Sleep', 'Bed'],
    eyesFreeRecommended: true,
    defaultRestSec: 10,
    defaultDifficulty: 'easier',
    soundscape: 'evening_wind',
    pinned: true,
    archived: false,
    isStarterTemplate: true,
    playCount: 0,
    lastPlayedAt: null,
    createdAt: SEED_ISO,
    updatedAt: SEED_ISO,
    blocks: [
      { id: 'b_bt_1', kind: 'exercise', exerciseId: 'bx_bed_pelvic_tilt', phase: 'warmup', durationSec: 45, restAfterSec: 8, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_bt_2', kind: 'exercise', exerciseId: 'bx_bed_double_knee_sway', phase: 'main', durationSec: 50, restAfterSec: 8, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_bt_3', kind: 'exercise', exerciseId: 'bx_bed_butterfly_recline', phase: 'main', durationSec: 60, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto', note: 'Tuck a cozy pillow under each outer knee.' },
      { id: 'b_bt_rest', kind: 'rest', phase: 'main', label: 'Apply evening moisturizer & settle pillow', durationSec: 20, note: 'Dim your lamp and rest the back of your head heavily.' },
      { id: 'b_bt_4', kind: 'exercise', exerciseId: 'fx_fore_palm_still', phase: 'cooldown', durationSec: 45, restAfterSec: 8, difficulty: 'standard', sideOverride: 'auto' },
      { id: 'b_bt_5', kind: 'exercise', exerciseId: 'fx_full_478_soft', phase: 'cooldown', durationSec: 60, restAfterSec: 0, difficulty: 'standard', sideOverride: 'auto' },
    ],
  },
];

export const MAKER_QUICK_TEMPLATES: {
  id: string;
  label: string;
  summary: string;
  hub: CustomWorkout['hub'];
  coverKey: string;
  folder: string;
  eyesFree: boolean;
  exerciseIds: string[];
}[] = [
  {
    id: 'tpl_jaw_sculpt',
    label: '5-Min Jawline & Double Chin',
    summary: 'Lymphatic V-glide, NG floor lift, chin glide & clavicle clear.',
    hub: 'facial',
    coverKey: 'heroSculpt',
    folder: 'Morning Rituals',
    eyesFree: false,
    exerciseIds: ['fx_neck_clavicle_pump', 'fx_jaw_v_glide', 'fx_chin_ng_lift', 'fx_chin_tuck_glide', 'fx_chin_collar_drain'],
  },
  {
    id: 'tpl_cheek_eye',
    label: '6-Min Cheek & Bright Eye',
    summary: 'Orbital drain, cheek squats, Mona Lisa lift & warm palming.',
    hub: 'facial',
    coverKey: 'eyeRitual',
    folder: 'Morning Rituals',
    eyesFree: false,
    exerciseIds: ['fx_full_oil_press', 'fx_eye_orbital_tap', 'fx_eye_ring_drain', 'fx_cheek_squat_koko', 'fx_cheek_mona_lisa', 'fx_eye_warm_palm'],
  },
  {
    id: 'tpl_bed_wake',
    label: '6-Min Morning Bed Wake-Up',
    summary: 'Ankle circles, heel slides, open-book twist & sunrise tapping.',
    hub: 'bed',
    coverKey: 'hubBed',
    folder: 'Morning Rituals',
    eyesFree: true,
    exerciseIds: ['bx_bed_ankle_circles', 'bx_bed_pelvic_tilt', 'bx_bed_heel_slide', 'bx_bed_book_opener', 'fx_full_morning_tap'],
  },
  {
    id: 'tpl_wheelchair',
    label: '7-Min Wheelchair Posture & Sculpt',
    summary: '100% seated reverse flies, Cloud Hands, wrist care & brow calm.',
    hub: 'chair',
    coverKey: 'hubAdaptive',
    folder: 'Desk Breaks',
    eyesFree: false,
    exerciseIds: ['bx_wc_neck_shoulder_glide', 'bx_wc_reverse_fly', 'bx_wc_external_rotate', 'bx_taichi_seated_clouds', 'bx_wc_wrist_shake_drain', 'fx_fore_palm_smooth'],
  },
  {
    id: 'tpl_flight_offline',
    label: '5-Min Airplane & Travel Reset',
    summary: 'Discreet seated neck, calf pump, eye refresh & calm breath.',
    hub: 'yoga',
    coverKey: 'makerStudio',
    folder: 'Travel & Offline',
    eyesFree: true,
    exerciseIds: ['bx_chair_heel_toe_rock', 'fx_neck_micro_yes', 'fx_jaw_masseter_melt', 'fx_eye_warm_palm', 'bx_yoga_butterfly_hug', 'fx_full_physio_sigh'],
  },
];
