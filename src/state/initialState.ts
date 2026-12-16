import {
  DEFAULT_REMINDERS,
  DEFAULT_SKINCARE_STEPS,
  INITIAL_COACH_MESSAGES,
  INITIAL_COMMUNITY_POSTS,
} from '../data/community';
import { DEFAULT_ARCHIVE_FOLDERS, STARTER_CUSTOM_WORKOUTS } from '../data/guides';
import { todayIsoDate } from '../services/format';
import { loadUserState } from '../services/storage';
import type { UserState, WellnessDayLog } from '../types/domain';

export function createDefaultWellnessLog(date: string): WellnessDayLog {
  return {
    date,
    waterGlasses: 3,
    waterGoal: 8,
    sleepHours: 7.5,
    sleepQuality: 4,
    meals: [],
    skincareDoneIds: ['sk_am_cleanse'],
    minutesPracticed: 0,
    sessionsCompleted: 0,
  };
}

export function createInitialUserState(): UserState {
  const today = todayIsoDate();
  return {
    onboardingDone: false,
    onboardingSkipped: false,
    focusGoals: ['jawline', 'cheeks', 'bed_routines'],
    contraindications: [],
    dailyGoalMin: 10,
    defaultDifficulty: 'standard',
    defaultRestSec: 8,
    hiddenExerciseIds: [],
    favoriteExerciseIds: ['fx_jaw_v_glide', 'fx_cheek_squat_koko', 'bx_bed_heel_slide', 'bx_chair_cat_cow'],
    recentExerciseIds: [],
    accessibility: {
      highContrast: false,
      textScale: 'standard',
      largeTargets: false,
      reducedMotion: false,
      bedtimeDim: false,
      eyesFreeDefault: false,
    },
    audio: {
      voiceEnabled: true,
      voiceVolume: 0.9,
      voiceRate: 0.92,
      voiceName: '',
      musicEnabled: true,
      musicVolume: 0.35,
      soundscape: 'warm_linen',
      spatialChimes: true,
    },
    reminders: DEFAULT_REMINDERS,
    skinProfile: {
      skinType: 'balanced',
      sleepHoursAvg: 7,
      screenHoursAvg: 6,
      jawClenching: false,
      primaryConcerns: ['jawline', 'cheeks'],
    },
    latestScan: null,
    scanHistory: [],
    todayCheckIn: null,
    streakDays: 0,
    longestStreak: 0,
    lastPracticeDate: null,
    totalMinutes: 0,
    totalSessions: 0,
    programProgress: {},
    customWorkouts: STARTER_CUSTOM_WORKOUTS.map((w) => ({ ...w, blocks: w.blocks.map((b) => ({ ...b })) })),
    archiveFolders: [...DEFAULT_ARCHIVE_FOLDERS],
    skincareSteps: DEFAULT_SKINCARE_STEPS,
    wellnessLogs: {
      [today]: createDefaultWellnessLog(today),
    },
    sessionHistory: [],
    rsvpSessionIds: [],
    shareSafetyWithCoach: false,
    communityPosts: INITIAL_COMMUNITY_POSTS,
    coachMessages: INITIAL_COACH_MESSAGES,
    wearable: null,
    connectedWearable: null,
    billing: {
      planId: 'free',
      status: 'free',
      renewalDate: null,
      pausedUntil: null,
      pauseMonths: 0,
      canceledAt: null,
      receipts: [],
    },
    account: {
      signedIn: false,
      displayName: 'Guest',
      email: '',
      syncMode: 'local_only',
      lastSyncedAt: null,
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`,
    },
  };
}

export function hydrateUserState(): UserState {
  const base = createInitialUserState();
  const saved = loadUserState();
  if (!saved) return base;
  const mergedFolders = Array.isArray(saved.archiveFolders) && saved.archiveFolders.length > 0
    ? saved.archiveFolders
    : base.archiveFolders;
  const mergedWorkouts = Array.isArray(saved.customWorkouts) ? saved.customWorkouts : base.customWorkouts;
  const mergedScans = Array.isArray(saved.scanHistory)
    ? saved.scanHistory
    : saved.latestScan
      ? [saved.latestScan]
      : [];
  return {
    ...base,
    ...saved,
    archiveFolders: mergedFolders,
    customWorkouts: mergedWorkouts,
    scanHistory: mergedScans,
    accessibility: { ...base.accessibility, ...(saved.accessibility ?? {}) },
    audio: { ...base.audio, ...(saved.audio ?? {}) },
    skinProfile: { ...base.skinProfile, ...(saved.skinProfile ?? {}) },
    billing: { ...base.billing, ...(saved.billing ?? {}) },
    account: { ...base.account, ...(saved.account ?? {}) },
    wellnessLogs: { ...base.wellnessLogs, ...(saved.wellnessLogs ?? {}) },
  };
}
