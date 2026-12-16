export type NavTab = 'today' | 'practice' | 'maker' | 'archive' | 'mirror' | 'journal' | 'community' | 'settings';

export type CategoryHub = 'facial' | 'bed' | 'chair' | 'yoga';

export type Modality =
  | 'face_sculpt'
  | 'lymphatic'
  | 'tongue_posture'
  | 'neck_sculpt'
  | 'breath_somatic'
  | 'bed_pilates'
  | 'chair_workout'
  | 'chair_yoga'
  | 'wall_pilates'
  | 'tai_chi_walking'
  | 'restorative_yoga'
  | 'wheelchair_adaptive'
  | 'senior_mobility';

export type FacialZone =
  | 'forehead'
  | 'eyes'
  | 'cheeks'
  | 'nasolabial'
  | 'jawline'
  | 'double_chin'
  | 'lips'
  | 'tongue'
  | 'neck'
  | 'full_face';

export type BodyZone =
  | 'neck_shoulders'
  | 'upper_back'
  | 'lower_back'
  | 'core'
  | 'hips'
  | 'legs_knees'
  | 'ankles_feet'
  | 'arms_wrists'
  | 'full_body'
  | 'breath';

export type TargetZone = FacialZone | BodyZone;

export type DifficultyLevel = 'easier' | 'standard' | 'harder';

export type FitnessLevel = 'gentle' | 'beginner' | 'steady' | 'intermediate' | 'energizing';

export type Posture = 'supine' | 'seated' | 'standing' | 'wall' | 'side_lying' | 'any';

export type SideMode = 'center' | 'bilateral';

export type ContraindicationId =
  | 'neck_pain'
  | 'tmj'
  | 'vertigo'
  | 'knee_pain'
  | 'back_pain'
  | 'shoulder_pain'
  | 'wrist_pain'
  | 'wheelchair'
  | 'post_op_facial'
  | 'glaucoma'
  | 'pregnancy_supine';

export type RiskTag =
  | 'cervical_flexion_load'
  | 'cervical_extension_deep'
  | 'neck_rotation_endrange'
  | 'jaw_resistance_heavy'
  | 'jaw_wide_open'
  | 'fast_head_change'
  | 'inversion_head_low'
  | 'deep_knee_flexion'
  | 'knee_weight_bearing'
  | 'lumbar_extension_deep'
  | 'lumbar_flexion_loaded'
  | 'overhead_arm_load'
  | 'wrist_weight_bearing'
  | 'standing_required'
  | 'floor_transfer'
  | 'deep_facial_pressure'
  | 'strong_eye_squeeze'
  | 'breath_hold_strain'
  | 'flat_supine_long'
  | 'lower_body_standing_balance';

export type VisualGuideKey =
  | 'face_jawline'
  | 'face_double_chin'
  | 'face_cheeks'
  | 'face_nasolabial'
  | 'face_eyes'
  | 'face_forehead'
  | 'face_lips'
  | 'face_tongue'
  | 'face_neck'
  | 'face_lymphatic'
  | 'face_breath'
  | 'body_supine'
  | 'body_bridge'
  | 'body_chair_twist'
  | 'body_chair_reach'
  | 'body_chair_leg'
  | 'body_wall'
  | 'body_taichi'
  | 'body_yoga_breath'
  | 'body_side_lying'
  | 'body_wrist_hand';

export type BreathPattern = {
  inhale: number;
  hold: number;
  exhale: number;
  rest: number;
  label: string;
};

export type ExerciseVariant = {
  summary: string;
  cue: string;
  durationMultiplier: number;
};

export type Exercise = {
  id: string;
  title: string;
  hub: CategoryHub;
  modality: Modality;
  zone: TargetZone;
  facialZone?: FacialZone;
  posture: Posture;
  sideMode: SideMode;
  durationSec: number;
  defaultLevel: FitnessLevel;
  phase: 'warmup' | 'main' | 'cooldown';
  summary: string;
  steps: string[];
  eyesFreeCue: string;
  leftCue?: string;
  rightCue?: string;
  variants: Record<DifficultyLevel, ExerciseVariant>;
  muscleIds: string[];
  muscleLabels: string[];
  riskTags: RiskTag[];
  slipRecommended?: boolean;
  cleanHandsRequired?: boolean;
  equipment: string;
  breath: BreathPattern;
  visualGuide: VisualGuideKey;
  scienceNote: string;
  boosts: BoostId[];
  isFreePreview: boolean;
  sourceArchetype: string;
};

export type MuscleGroup = {
  id: string;
  name: string;
  latinName: string;
  zone: FacialZone;
  count: 1 | 2; // 1 = midline unpaired, 2 = paired left & right; total sum === 57
  x: number; // SVG x (0..300)
  y: number; // SVG y (0..380)
  tendency: 'release' | 'tone' | 'balance';
  functionSummary: string;
  aestheticNote: string;
  careTip: string;
};

export type ContraindicationRule = {
  id: ContraindicationId;
  label: string;
  shortLabel: string;
  description: string;
  blockedTags: RiskTag[];
  exampleBlocked: string;
  exampleSubstitute: string;
  guidanceNote: string;
};

export type BoostId =
  | 'none'
  | 'jawline'
  | 'double_chin'
  | 'cheeks'
  | 'nasolabial'
  | 'eyes'
  | 'forehead'
  | 'tongue_posture'
  | 'neck_shoulders'
  | 'posture'
  | 'lower_back'
  | 'hips'
  | 'core'
  | 'wrists_hands'
  | 'lymphatic'
  | 'balance'
  | 'evening_calm'
  | 'morning_wake';

export type RoutineStyle =
  | 'head_to_toe'
  | 'facial_sculpt'
  | 'bed_morning'
  | 'bed_winddown'
  | 'chair_desk'
  | 'wall_pilates'
  | 'tai_chi'
  | 'restorative_yoga'
  | 'wheelchair_flow'
  | 'senior_mobility'
  | 'breath_somatic';

export type SequenceConfig = {
  style: RoutineStyle;
  durationMin: number;
  level: FitnessLevel;
  primaryBoost: BoostId;
  secondaryBoost: BoostId;
  pace: 'slow' | 'steady' | 'flowing';
  restSec: number;
  seed?: number;
};

export type RoutineStep = {
  instanceId: string;
  exercise: Exercise;
  side: 'center' | 'left' | 'right';
  durationSec: number;
  restSec: number;
  difficulty: DifficultyLevel;
  phaseLabel?: 'warmup' | 'main' | 'cooldown';
  customNote?: string;
  isCustomRest?: boolean;
  restLabel?: string;
  substitutedFromTitle?: string;
  substitutionReason?: string;
};

export type Routine = {
  id: string;
  title: string;
  subtitle: string;
  style: RoutineStyle;
  hub: CategoryHub;
  totalMinutes: number;
  estimatedSec: number;
  steps: RoutineStep[];
  eyesFreeRecommended: boolean;
  adaptedCount: number;
  isFreePreview: boolean;
  programId?: string;
  programDay?: number;
  customWorkoutId?: string;
  coverKey?: string;
  preferredSoundscape?: SoundscapeId;
  createdAt: string;
  config?: SequenceConfig;
};

export type ProgramTrack = {
  id: string;
  title: string;
  subtitle: string;
  durationDays: number;
  minutesPerDay: string;
  hub: CategoryHub;
  style: RoutineStyle;
  primaryBoost: BoostId;
  secondaryBoost: BoostId;
  level: FitnessLevel;
  image: string;
  inspiredBy: string;
  description: string;
  highlights: string[];
  scienceExpectation: string;
  isAdaptive?: boolean;
  isFreePreview: boolean;
};

export type MicroRoutine = {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  hub: CategoryHub;
  style: RoutineStyle;
  boost: BoostId;
  exerciseIds: string[];
  eyesFreeRecommended: boolean;
  isFreePreview: boolean;
};

export type SoundscapeId = 'silence' | 'warm_linen' | 'soft_rain' | 'singing_bowl' | 'evening_wind';

export type AccessibilityPrefs = {
  highContrast: boolean;
  textScale: 'standard' | 'large' | 'xlarge';
  largeTargets: boolean;
  reducedMotion: boolean;
  bedtimeDim: boolean;
  eyesFreeDefault: boolean;
};

export type AudioPrefs = {
  voiceEnabled: boolean;
  voiceVolume: number; // 0..1
  voiceRate: number; // 0.75..1.25
  voiceName: string;
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  soundscape: SoundscapeId;
  spatialChimes: boolean;
};

export type ReminderItem = {
  id: string;
  label: string;
  time: string;
  enabled: boolean;
  message: string;
};

export type EnergyLevel = 'low' | 'steady' | 'energized';
export type MoodLevel = 'tense' | 'calm' | 'tired' | 'bright';

export type DailyCheckIn = {
  date: string;
  energy: EnergyLevel;
  mood: MoodLevel;
  timeAvailableMin: number;
  note?: string;
};

export type SkinProfile = {
  skinType: 'balanced' | 'dry' | 'combination' | 'sensitive' | 'oily';
  sleepHoursAvg: number;
  screenHoursAvg: number;
  jawClenching: boolean;
  primaryConcerns: FacialZone[];
};

export type DiagnosticScanResult = {
  id: string;
  createdAt: string;
  source: 'on_device_landmarks' | 'camera_alignment' | 'studio_preview';
  symmetryScore: number; // 0..100
  browTensionScore: number; // 0..100 (lower = calmer)
  headTiltDeg: number;
  jawBalanceRatio: number;
  focusZones: FacialZone[];
  recommendedProgramId: string;
  recommendedStyle: RoutineStyle;
  summary: string;
  realisticNote: string;
};

export type SkincareStep = {
  id: string;
  period: 'am' | 'pm';
  label: string;
  note?: string;
  massageSlip?: boolean;
};

export type WellnessDayLog = {
  date: string;
  waterGlasses: number;
  waterGoal: number;
  sleepHours: number;
  sleepQuality: 1 | 2 | 3 | 4 | 5;
  meals: { id: string; time: string; description: string }[];
  skincareDoneIds: string[];
  minutesPracticed: number;
  sessionsCompleted: number;
  mood?: MoodLevel;
  energy?: EnergyLevel;
  romDegrees?: number;
};

export type PhotoJournalEntry = {
  id: string;
  createdAt: string;
  angle: 'front' | 'left_profile' | 'right_profile' | 'posture';
  dataUrl: string;
  lightingScore: number;
  headTiltDeg: number;
  note: string;
};

export type OfflinePackMeta = {
  routineId: string;
  title: string;
  savedAt: string;
  stepCount: number;
  totalMinutes: number;
  approxKb: number;
  source?: 'daily' | 'builder' | 'custom' | 'micro' | 'bootcamp' | 'history';
  hub?: CategoryHub;
  programId?: string;
  programDay?: number;
  customWorkoutId?: string;
};

export type LiveSession = {
  id: string;
  title: string;
  instructor: string;
  instructorRole: string;
  hub: CategoryHub;
  style: RoutineStyle;
  boost: BoostId;
  durationMin: number;
  startsLabel: string;
  isLiveNow: boolean;
  twoWayCameraOptional: boolean;
  spotsOpen: number;
  description: string;
  image: string;
};

export type CommunityPost = {
  id: string;
  groupId: string;
  author: string;
  badge: string;
  createdAt: string;
  body: string;
  likes: number;
  likedByMe?: boolean;
  replies: { id: string; author: string; createdAt: string; body: string }[];
};

export type CommunityGroup = {
  id: string;
  name: string;
  topic: string;
  memberCount: number;
  description: string;
};

export type CoachProfile = {
  id: string;
  name: string;
  specialty: string;
  credentials: string;
  bio: string;
  responseNote: string;
};

export type CoachMessage = {
  id: string;
  coachId: string;
  sender: 'user' | 'coach';
  body: string;
  createdAt: string;
  isLocalPreviewReply?: boolean;
};

export type WearableSource = 'apple_health' | 'google_fit' | 'garmin';

export type WearableReading = {
  source: WearableSource;
  syncedAt: string;
  restingHrBpm: number;
  stepsToday: number;
  mindfulMin: number;
  sleepHours: number;
  isSimulated: boolean;
};

export type BillingPlanId = 'free' | 'studio_monthly' | 'studio_annual';
export type SubscriptionStatus = 'free' | 'active' | 'paused' | 'canceled';

export type ReceiptRecord = {
  id: string;
  date: string;
  platform: 'web_local' | 'ios_app_store' | 'google_play';
  description: string;
  amountUsd: number;
  status: 'paid' | 'paused' | 'refunded' | 'restored';
};

export type BillingState = {
  planId: BillingPlanId;
  status: SubscriptionStatus;
  renewalDate: string | null;
  pausedUntil: string | null;
  pauseMonths: number;
  canceledAt: string | null;
  receipts: ReceiptRecord[];
};

export type AccountState = {
  signedIn: boolean;
  displayName: string;
  email: string;
  syncMode: 'local_only';
  lastSyncedAt: string | null;
  deviceId: string;
};

export type CustomSideOverride = 'auto' | 'center' | 'both' | 'left' | 'right';

export type CustomWorkoutBlock =
  | {
      id: string;
      kind: 'exercise';
      exerciseId: string;
      phase: 'warmup' | 'main' | 'cooldown';
      durationSec: number;
      restAfterSec: number;
      difficulty: DifficultyLevel;
      sideOverride: CustomSideOverride;
      note?: string;
    }
  | {
      id: string;
      kind: 'rest';
      phase: 'warmup' | 'main' | 'cooldown';
      label: string;
      durationSec: number;
      note?: string;
    };

export type CustomWorkout = {
  id: string;
  title: string;
  description: string;
  hub: CategoryHub;
  coverKey: string;
  folder: string;
  tags: string[];
  eyesFreeRecommended: boolean;
  defaultRestSec: number;
  defaultDifficulty: DifficultyLevel;
  soundscape?: SoundscapeId;
  blocks: CustomWorkoutBlock[];
  pinned: boolean;
  archived: boolean;
  isStarterTemplate?: boolean;
  playCount: number;
  lastPlayedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkoutAnalysis = {
  totalSec: number;
  activeSec: number;
  restSec: number;
  totalMinutes: number;
  exerciseCount: number;
  expandedStepCount: number;
  customRestCount: number;
  facialCount: number;
  bodyCount: number;
  facialPct: number;
  uniqueMuscleIds: string[];
  uniqueMuscleCount: number; // out of 57
  equipmentList: string[];
  slipRecommended: boolean;
  blockedBlockIds: string[];
  blockedCount: number;
};

export type GuideArticle = {
  id: string;
  eyebrow: string;
  title: string;
  readMinutes: number;
  summary: string;
  coverKey: string;
  keyTakeaway: string;
  sections: { heading: string; body: string }[];
  relatedStyle?: RoutineStyle;
};

export type OfflineProgress = {
  active: boolean;
  label: string;
  completed: number;
  total: number;
};

export type SessionHistoryItem = {
  id: string;
  routineId: string;
  title: string;
  hub?: CategoryHub;
  completedAt: string;
  durationSec: number;
  exerciseIds: string[];
  feel?: 'lighter' | 'balanced' | 'tired';
  note?: string;
  pinned?: boolean;
  customWorkoutId?: string;
  programId?: string;
  programDay?: number;
  romDegrees?: number;
};

export type UserState = {
  onboardingDone: boolean;
  onboardingSkipped: boolean;
  focusGoals: string[];
  contraindications: ContraindicationId[];
  dailyGoalMin: number;
  defaultDifficulty: DifficultyLevel;
  defaultRestSec: number;
  hiddenExerciseIds: string[];
  favoriteExerciseIds: string[];
  recentExerciseIds: string[];
  accessibility: AccessibilityPrefs;
  audio: AudioPrefs;
  reminders: ReminderItem[];
  skinProfile: SkinProfile;
  latestScan: DiagnosticScanResult | null;
  scanHistory: DiagnosticScanResult[];
  todayCheckIn: DailyCheckIn | null;
  streakDays: number;
  longestStreak: number;
  lastPracticeDate: string | null;
  totalMinutes: number;
  totalSessions: number;
  programProgress: Record<string, number[]>; // programId -> completed day numbers
  customWorkouts: CustomWorkout[];
  archiveFolders: string[];
  skincareSteps: SkincareStep[];
  wellnessLogs: Record<string, WellnessDayLog>;
  sessionHistory: SessionHistoryItem[];
  rsvpSessionIds: string[];
  shareSafetyWithCoach: boolean;
  communityPosts: CommunityPost[];
  coachMessages: Record<string, CoachMessage[]>;
  wearable: WearableReading | null;
  connectedWearable: WearableSource | null;
  billing: BillingState;
  account: AccountState;
};
