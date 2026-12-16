import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  COACH_PROFILES,
  DEFAULT_REMINDERS,
  DEFAULT_SKINCARE_STEPS,
  INITIAL_COACH_MESSAGES,
  INITIAL_COMMUNITY_POSTS,
} from '../data/community';
import {
  cancelBilling,
  generateLocalCoachReply,
  pauseBilling,
  restoreSampleReceipt,
  resumeBilling,
  simulateWearableSync,
  switchBillingPlan,
} from '../services/adapters';
import { audioEngine } from '../services/audioEngine';
import { computeUpdatedStreak, makeId, todayIsoDate } from '../services/format';
import {
  clearAllOfflinePacks,
  clearAllPhotos,
  clearUserState,
  deleteOfflineRoutine,
  deletePhoto,
  listOfflinePacks,
  listPhotos,
  loadUserState,
  saveOfflineRoutine,
  savePhoto,
  saveUserState,
} from '../services/storage';
import type {
  AccessibilityPrefs,
  AudioPrefs,
  BillingPlanId,
  ContraindicationId,
  DailyCheckIn,
  DiagnosticScanResult,
  NavTab,
  OfflinePackMeta,
  PhotoJournalEntry,
  Routine,
  SkincareStep,
  UserState,
  WearableReading,
  WearableSource,
  WellnessDayLog,
} from '../types/domain';

function createDefaultWellnessLog(date: string): WellnessDayLog {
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
    todayCheckIn: null,
    streakDays: 0,
    longestStreak: 0,
    lastPracticeDate: null,
    totalMinutes: 0,
    totalSessions: 0,
    programProgress: {},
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

function hydrateState(): UserState {
  const base = createInitialUserState();
  const saved = loadUserState();
  if (!saved) return base;
  return {
    ...base,
    ...saved,
    accessibility: { ...base.accessibility, ...(saved.accessibility ?? {}) },
    audio: { ...base.audio, ...(saved.audio ?? {}) },
    skinProfile: { ...base.skinProfile, ...(saved.skinProfile ?? {}) },
    billing: { ...base.billing, ...(saved.billing ?? {}) },
    account: { ...base.account, ...(saved.account ?? {}) },
    wellnessLogs: { ...base.wellnessLogs, ...(saved.wellnessLogs ?? {}) },
  };
}

type ToastItem = { id: string; text: string; tone?: 'neutral' | 'sage' | 'clay' };

type AppContextValue = {
  user: UserState;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  practiceSection: 'hubs' | 'builder' | 'programs' | 'library';
  setPracticeSection: (s: 'hubs' | 'builder' | 'programs' | 'library') => void;
  libraryHubFilter: string;
  setLibraryHubFilter: (hub: string) => void;
  activeRoutine: Routine | null;
  activeRoutineEyesFree: boolean;
  startRoutine: (routine: Routine, eyesFree?: boolean) => void;
  closeRoutine: () => void;
  photos: PhotoJournalEntry[];
  offlinePacks: OfflinePackMeta[];
  toast: ToastItem | null;
  notify: (text: string, tone?: ToastItem['tone']) => void;
  todayLog: WellnessDayLog;
  // Mutations
  completeOnboarding: (payload: {
    focusGoals: string[];
    contraindications: ContraindicationId[];
    dailyGoalMin: number;
    eyesFreeDefault: boolean;
    largeText: boolean;
    skipped?: boolean;
  }) => void;
  reopenOnboarding: () => void;
  toggleContraindication: (id: ContraindicationId) => void;
  updateAccessibility: (patch: Partial<AccessibilityPrefs>) => void;
  updateAudio: (patch: Partial<AudioPrefs>) => void;
  updateDefaults: (patch: Partial<Pick<UserState, 'dailyGoalMin' | 'defaultDifficulty' | 'defaultRestSec'>>) => void;
  toggleReminder: (id: string, time?: string) => void;
  saveCheckIn: (checkIn: DailyCheckIn) => void;
  toggleFavorite: (exerciseId: string) => void;
  hideExercise: (exerciseId: string) => void;
  unhideAllExercises: () => void;
  recordSessionComplete: (routine: Routine, elapsedSec: number, feel?: 'lighter' | 'balanced' | 'tired', romDegrees?: number) => void;
  saveDiagnosticScan: (scan: DiagnosticScanResult, skinPatch?: Partial<UserState['skinProfile']>) => void;
  adjustWater: (delta: number) => void;
  updateSleep: (hours: number, quality: 1 | 2 | 3 | 4 | 5) => void;
  addMeal: (description: string) => void;
  removeMeal: (mealId: string) => void;
  toggleSkincareStep: (stepId: string) => void;
  addSkincareStep: (step: Omit<SkincareStep, 'id'>) => void;
  removeSkincareStep: (stepId: string) => void;
  addPhotoEntry: (entry: Omit<PhotoJournalEntry, 'id' | 'createdAt'>) => Promise<void>;
  removePhotoEntry: (id: string) => Promise<void>;
  downloadRoutineOffline: (routine: Routine) => Promise<void>;
  removeOfflinePack: (routineId: string) => Promise<void>;
  toggleRsvp: (sessionId: string) => void;
  addCommunityPost: (groupId: string, body: string) => void;
  toggleLikePost: (postId: string) => void;
  addCommunityReply: (postId: string, body: string) => void;
  sendCoachMessage: (coachId: string, body: string) => void;
  toggleShareSafetyWithCoach: () => void;
  connectWearablePreview: (source: WearableSource) => void;
  importWearableReading: (reading: WearableReading) => void;
  disconnectWearable: () => void;
  changePlan: (planId: BillingPlanId) => void;
  pausePlan: (months: 1 | 2 | 3) => void;
  resumePlan: () => void;
  cancelPlan: () => void;
  restoreReceipt: (platform: 'ios_app_store' | 'google_play' | 'web_local') => void;
  signInLocal: (displayName: string, email: string) => void;
  signOutLocal: () => void;
  importBackupJson: (raw: string) => boolean;
  wipePhotosOnly: () => Promise<void>;
  wipeAllLocalData: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserState>(() => hydrateState());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [practiceSection, setPracticeSection] = useState<'hubs' | 'builder' | 'programs' | 'library'>('hubs');
  const [libraryHubFilter, setLibraryHubFilter] = useState<string>('all');
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [activeRoutineEyesFree, setActiveRoutineEyesFree] = useState(false);
  const [photos, setPhotos] = useState<PhotoJournalEntry[]>([]);
  const [offlinePacks, setOfflinePacks] = useState<OfflinePackMeta[]>([]);
  const [toast, setToast] = useState<ToastItem | null>(null);

  const notify = useCallback((text: string, tone: ToastItem['tone'] = 'neutral') => {
    const id = makeId('toast');
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  // Persist user state
  useEffect(() => {
    saveUserState(user);
  }, [user]);

  // Sync audio prefs
  useEffect(() => {
    audioEngine.setPrefs(user.audio, false);
  }, [user.audio]);

  // Apply accessibility attributes to <html>
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.contrast = user.accessibility.highContrast ? 'high' : 'normal';
    el.dataset.scale = user.accessibility.textScale;
    el.dataset.targets = user.accessibility.largeTargets ? 'large' : 'standard';
    el.dataset.motion = user.accessibility.reducedMotion ? 'reduced' : 'normal';
    el.dataset.theme = user.accessibility.bedtimeDim ? 'dim' : 'light';
  }, [user.accessibility]);

  // Load IndexedDB items on mount
  useEffect(() => {
    listPhotos().then(setPhotos).catch(() => undefined);
    listOfflinePacks().then(setOfflinePacks).catch(() => undefined);
  }, []);

  const todayLog = useMemo(() => {
    const today = todayIsoDate();
    return user.wellnessLogs[today] ?? createDefaultWellnessLog(today);
  }, [user.wellnessLogs]);

  const startRoutine = useCallback(
    (routine: Routine, eyesFree?: boolean) => {
      setActiveRoutine(routine);
      setActiveRoutineEyesFree(eyesFree ?? (user.accessibility.eyesFreeDefault || routine.eyesFreeRecommended));
    },
    [user.accessibility.eyesFreeDefault],
  );

  const closeRoutine = useCallback(() => {
    audioEngine.stopAll();
    setActiveRoutine(null);
  }, []);

  const completeOnboarding: AppContextValue['completeOnboarding'] = useCallback(
    ({ focusGoals, contraindications, dailyGoalMin, eyesFreeDefault, largeText, skipped }) => {
      setUser((prev) => ({
        ...prev,
        onboardingDone: true,
        onboardingSkipped: Boolean(skipped),
        focusGoals: focusGoals.length > 0 ? focusGoals : prev.focusGoals,
        contraindications,
        dailyGoalMin,
        accessibility: {
          ...prev.accessibility,
          eyesFreeDefault,
          textScale: largeText ? 'large' : prev.accessibility.textScale,
          largeTargets: largeText ? true : prev.accessibility.largeTargets,
        },
      }));
      notify(skipped ? 'Welcome in — explore free routines anytime.' : 'Your safety profile and daily flow are ready.', 'sage');
    },
    [notify],
  );

  const reopenOnboarding = useCallback(() => {
    setUser((prev) => ({ ...prev, onboardingDone: false }));
  }, []);

  const toggleContraindication = useCallback(
    (id: ContraindicationId) => {
      setUser((prev) => {
        const exists = prev.contraindications.includes(id);
        const next = exists ? prev.contraindications.filter((x) => x !== id) : [...prev.contraindications, id];
        return { ...prev, contraindications: next };
      });
    },
    [],
  );

  const updateAccessibility = useCallback((patch: Partial<AccessibilityPrefs>) => {
    setUser((prev) => ({ ...prev, accessibility: { ...prev.accessibility, ...patch } }));
  }, []);

  const updateAudio = useCallback((patch: Partial<AudioPrefs>) => {
    setUser((prev) => ({ ...prev, audio: { ...prev.audio, ...patch } }));
  }, []);

  const updateDefaults = useCallback(
    (patch: Partial<Pick<UserState, 'dailyGoalMin' | 'defaultDifficulty' | 'defaultRestSec'>>) => {
      setUser((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const toggleReminder = useCallback((id: string, time?: string) => {
    setUser((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, enabled: time ? r.enabled : !r.enabled, time: time ?? r.time } : r)),
    }));
  }, []);

  const saveCheckIn = useCallback(
    (checkIn: DailyCheckIn) => {
      setUser((prev) => {
        const cur = prev.wellnessLogs[checkIn.date] ?? createDefaultWellnessLog(checkIn.date);
        return {
          ...prev,
          todayCheckIn: checkIn,
          wellnessLogs: {
            ...prev.wellnessLogs,
            [checkIn.date]: { ...cur, mood: checkIn.mood, energy: checkIn.energy },
          },
        };
      });
      notify('Today’s routine adapted to your check-in.', 'sage');
    },
    [notify],
  );

  const toggleFavorite = useCallback((exerciseId: string) => {
    setUser((prev) => {
      const exists = prev.favoriteExerciseIds.includes(exerciseId);
      return {
        ...prev,
        favoriteExerciseIds: exists
          ? prev.favoriteExerciseIds.filter((id) => id !== exerciseId)
          : [...prev.favoriteExerciseIds, exerciseId],
      };
    });
  }, []);

  const hideExercise = useCallback(
    (exerciseId: string) => {
      setUser((prev) => ({
        ...prev,
        hiddenExerciseIds: prev.hiddenExerciseIds.includes(exerciseId)
          ? prev.hiddenExerciseIds
          : [...prev.hiddenExerciseIds, exerciseId],
      }));
      notify('Move hidden from future generated routines.');
    },
    [notify],
  );

  const unhideAllExercises = useCallback(() => {
    setUser((prev) => ({ ...prev, hiddenExerciseIds: [] }));
    notify('All previously hidden moves restored.', 'sage');
  }, [notify]);

  const recordSessionComplete: AppContextValue['recordSessionComplete'] = useCallback(
    (routine, elapsedSec, feel, romDegrees) => {
      const today = todayIsoDate();
      const mins = Math.max(1, Math.round(elapsedSec / 60));
      const exIds = Array.from(new Set(routine.steps.map((s) => s.exercise.id)));

      setUser((prev) => {
        const streak = computeUpdatedStreak(prev.streakDays, prev.longestStreak, prev.lastPracticeDate, today);
        const curLog = prev.wellnessLogs[today] ?? createDefaultWellnessLog(today);
        const nextProgress = { ...prev.programProgress };
        if (routine.programId && routine.programDay) {
          const done = new Set(nextProgress[routine.programId] ?? []);
          done.add(routine.programDay);
          nextProgress[routine.programId] = Array.from(done).sort((a, b) => a - b);
        }
        const mergedRecent = [...exIds, ...prev.recentExerciseIds.filter((id) => !exIds.includes(id))].slice(0, 60);
        return {
          ...prev,
          ...streak,
          totalMinutes: prev.totalMinutes + mins,
          totalSessions: prev.totalSessions + 1,
          recentExerciseIds: mergedRecent,
          programProgress: nextProgress,
          wellnessLogs: {
            ...prev.wellnessLogs,
            [today]: {
              ...curLog,
              minutesPracticed: curLog.minutesPracticed + mins,
              sessionsCompleted: curLog.sessionsCompleted + 1,
              romDegrees: romDegrees ?? curLog.romDegrees,
            },
          },
          sessionHistory: [
            {
              id: makeId('sess'),
              routineId: routine.id,
              title: routine.title,
              completedAt: new Date().toISOString(),
              durationSec: elapsedSec,
              exerciseIds: exIds,
              feel,
              romDegrees,
            },
            ...prev.sessionHistory,
          ].slice(0, 50),
        };
      });
    },
    [],
  );

  const saveDiagnosticScan = useCallback(
    (scan: DiagnosticScanResult, skinPatch?: Partial<UserState['skinProfile']>) => {
      setUser((prev) => ({
        ...prev,
        latestScan: scan,
        skinProfile: skinPatch ? { ...prev.skinProfile, ...skinPatch } : prev.skinProfile,
      }));
      notify('Diagnostic snapshot saved locally & your daily focus updated.', 'sage');
    },
    [notify],
  );

  const patchTodayLog = useCallback((fn: (log: WellnessDayLog) => WellnessDayLog) => {
    const today = todayIsoDate();
    setUser((prev) => {
      const cur = prev.wellnessLogs[today] ?? createDefaultWellnessLog(today);
      return { ...prev, wellnessLogs: { ...prev.wellnessLogs, [today]: fn(cur) } };
    });
  }, []);

  const adjustWater = useCallback(
    (delta: number) => {
      patchTodayLog((l) => ({ ...l, waterGlasses: Math.max(0, Math.min(20, l.waterGlasses + delta)) }));
    },
    [patchTodayLog],
  );

  const updateSleep = useCallback(
    (hours: number, quality: 1 | 2 | 3 | 4 | 5) => {
      patchTodayLog((l) => ({ ...l, sleepHours: hours, sleepQuality: quality }));
      notify('Sleep log saved.', 'sage');
    },
    [patchTodayLog, notify],
  );

  const addMeal = useCallback(
    (description: string) => {
      const clean = description.trim();
      if (!clean) return;
      const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      patchTodayLog((l) => ({ ...l, meals: [{ id: makeId('meal'), time, description: clean }, ...l.meals] }));
    },
    [patchTodayLog],
  );

  const removeMeal = useCallback(
    (mealId: string) => {
      patchTodayLog((l) => ({ ...l, meals: l.meals.filter((m) => m.id !== mealId) }));
    },
    [patchTodayLog],
  );

  const toggleSkincareStep = useCallback(
    (stepId: string) => {
      patchTodayLog((l) => {
        const done = l.skincareDoneIds.includes(stepId);
        return {
          ...l,
          skincareDoneIds: done ? l.skincareDoneIds.filter((id) => id !== stepId) : [...l.skincareDoneIds, stepId],
        };
      });
    },
    [patchTodayLog],
  );

  const addSkincareStep = useCallback((step: Omit<SkincareStep, 'id'>) => {
    setUser((prev) => ({ ...prev, skincareSteps: [...prev.skincareSteps, { ...step, id: makeId('sk') }] }));
  }, []);

  const removeSkincareStep = useCallback((stepId: string) => {
    setUser((prev) => ({ ...prev, skincareSteps: prev.skincareSteps.filter((s) => s.id !== stepId) }));
  }, []);

  const addPhotoEntry = useCallback(
    async (entry: Omit<PhotoJournalEntry, 'id' | 'createdAt'>) => {
      const full: PhotoJournalEntry = { ...entry, id: makeId('ph'), createdAt: new Date().toISOString() };
      await savePhoto(full);
      setPhotos((prev) => [full, ...prev]);
      notify('Photo saved strictly on this device (0 bytes uploaded).', 'sage');
    },
    [notify],
  );

  const removePhotoEntry = useCallback(
    async (id: string) => {
      await deletePhoto(id);
      setPhotos((prev) => prev.filter((p) => p.id !== id));
      notify('Photo removed from device storage.');
    },
    [notify],
  );

  const downloadRoutineOffline = useCallback(
    async (routine: Routine) => {
      const meta = await saveOfflineRoutine(routine);
      setOfflinePacks((prev) => [meta, ...prev.filter((p) => p.routineId !== meta.routineId)]);
      notify(`Saved "${routine.title}" for offline playback.`, 'sage');
    },
    [notify],
  );

  const removeOfflinePack = useCallback(
    async (routineId: string) => {
      await deleteOfflineRoutine(routineId);
      setOfflinePacks((prev) => prev.filter((p) => p.routineId !== routineId));
      notify('Offline pack removed.');
    },
    [notify],
  );

  const toggleRsvp = useCallback(
    (sessionId: string) => {
      setUser((prev) => {
        const exists = prev.rsvpSessionIds.includes(sessionId);
        notify(exists ? 'RSVP canceled.' : 'Spot reserved in your schedule.', 'sage');
        return {
          ...prev,
          rsvpSessionIds: exists ? prev.rsvpSessionIds.filter((id) => id !== sessionId) : [...prev.rsvpSessionIds, sessionId],
        };
      });
    },
    [notify],
  );

  const addCommunityPost = useCallback(
    (groupId: string, body: string) => {
      const clean = body.trim();
      if (!clean) return;
      setUser((prev) => ({
        ...prev,
        communityPosts: [
          {
            id: makeId('post'),
            groupId,
            author: prev.account.signedIn ? prev.account.displayName : 'You (local)',
            badge: prev.streakDays > 0 ? `${prev.streakDays}-day streak` : 'Member',
            createdAt: 'Just now',
            body: clean,
            likes: 0,
            replies: [],
          },
          ...prev.communityPosts,
        ],
      }));
      notify('Note posted locally to the group.', 'sage');
    },
    [notify],
  );

  const toggleLikePost = useCallback((postId: string) => {
    setUser((prev) => ({
      ...prev,
      communityPosts: prev.communityPosts.map((p) =>
        p.id === postId
          ? { ...p, likedByMe: !p.likedByMe, likes: p.likedByMe ? Math.max(0, p.likes - 1) : p.likes + 1 }
          : p,
      ),
    }));
  }, []);

  const addCommunityReply = useCallback((postId: string, body: string) => {
    const clean = body.trim();
    if (!clean) return;
    setUser((prev) => ({
      ...prev,
      communityPosts: prev.communityPosts.map((p) =>
        p.id === postId
          ? {
              ...p,
              replies: [
                ...p.replies,
                {
                  id: makeId('rep'),
                  author: prev.account.signedIn ? prev.account.displayName : 'You (local)',
                  createdAt: 'Just now',
                  body: clean,
                },
              ],
            }
          : p,
      ),
    }));
  }, []);

  const sendCoachMessage = useCallback((coachId: string, body: string) => {
    const clean = body.trim();
    if (!clean) return;
    const coach = COACH_PROFILES.find((c) => c.id === coachId);
    const nowLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setUser((prev) => ({
      ...prev,
      coachMessages: {
        ...prev.coachMessages,
        [coachId]: [
          ...(prev.coachMessages[coachId] ?? []),
          { id: makeId('cm'), coachId, sender: 'user', body: clean, createdAt: `Today · ${nowLabel}` },
          {
            id: makeId('cm'),
            coachId,
            sender: 'coach',
            body: generateLocalCoachReply(coach?.name ?? 'Coach', clean),
            createdAt: `Today · ${nowLabel}`,
            isLocalPreviewReply: true,
          },
        ],
      },
    }));
  }, []);

  const toggleShareSafetyWithCoach = useCallback(() => {
    setUser((prev) => ({ ...prev, shareSafetyWithCoach: !prev.shareSafetyWithCoach }));
  }, []);

  const connectWearablePreview = useCallback(
    (source: WearableSource) => {
      const reading = simulateWearableSync(source);
      setUser((prev) => ({ ...prev, connectedWearable: source, wearable: reading }));
      notify('Sample wearable preview synced locally.', 'sage');
    },
    [notify],
  );

  const importWearableReading = useCallback(
    (reading: WearableReading) => {
      setUser((prev) => ({ ...prev, connectedWearable: reading.source, wearable: reading }));
      notify('Wearable JSON snapshot imported locally.', 'sage');
    },
    [notify],
  );

  const disconnectWearable = useCallback(() => {
    setUser((prev) => ({ ...prev, connectedWearable: null, wearable: null }));
    notify('Wearable preview disconnected.');
  }, [notify]);

  const changePlan = useCallback(
    (planId: BillingPlanId) => {
      setUser((prev) => ({ ...prev, billing: switchBillingPlan(prev.billing, planId) }));
      notify(planId === 'free' ? 'Switched to Free Forever.' : 'Plan updated (local sandbox billing).', 'sage');
    },
    [notify],
  );

  const pausePlan = useCallback(
    (months: 1 | 2 | 3) => {
      setUser((prev) => ({ ...prev, billing: pauseBilling(prev.billing, months) }));
      notify(`Membership paused for ${months} month${months > 1 ? 's' : ''}. Your streak and data stay safe.`, 'sage');
    },
    [notify],
  );

  const resumePlan = useCallback(() => {
    setUser((prev) => ({ ...prev, billing: resumeBilling(prev.billing) }));
    notify('Membership resumed.', 'sage');
  }, [notify]);

  const cancelPlan = useCallback(() => {
    setUser((prev) => ({ ...prev, billing: cancelBilling(prev.billing) }));
    notify('Membership canceled with one click. No further renewals.', 'neutral');
  }, [notify]);

  const restoreReceipt = useCallback(
    (platform: 'ios_app_store' | 'google_play' | 'web_local') => {
      setUser((prev) => ({ ...prev, billing: restoreSampleReceipt(prev.billing, platform) }));
      notify('Sample cross-platform receipt restored locally.', 'sage');
    },
    [notify],
  );

  const signInLocal = useCallback(
    (displayName: string, email: string) => {
      setUser((prev) => ({
        ...prev,
        account: {
          ...prev.account,
          signedIn: true,
          displayName: displayName.trim() || 'Member',
          email: email.trim(),
          lastSyncedAt: new Date().toISOString(),
        },
      }));
      notify('Local profile saved. Ready to connect a cloud sync backend later.', 'sage');
    },
    [notify],
  );

  const signOutLocal = useCallback(() => {
    setUser((prev) => ({
      ...prev,
      account: { ...prev.account, signedIn: false, displayName: 'Guest', email: '' },
    }));
    notify('Signed out of local profile.');
  }, [notify]);

  const importBackupJson = useCallback(
    (raw: string): boolean => {
      try {
        const parsed = JSON.parse(raw) as Partial<UserState>;
        if (!parsed || typeof parsed !== 'object') return false;
        const base = createInitialUserState();
        setUser({
          ...base,
          ...parsed,
          accessibility: { ...base.accessibility, ...(parsed.accessibility ?? {}) },
          audio: { ...base.audio, ...(parsed.audio ?? {}) },
          billing: { ...base.billing, ...(parsed.billing ?? {}) },
          account: { ...base.account, ...(parsed.account ?? {}) },
        });
        notify('Backup restored from JSON file.', 'sage');
        return true;
      } catch {
        notify('Could not read that backup file.', 'clay');
        return false;
      }
    },
    [notify],
  );

  const wipePhotosOnly = useCallback(async () => {
    await clearAllPhotos();
    setPhotos([]);
    notify('All local progress photos permanently deleted.');
  }, [notify]);

  const wipeAllLocalData = useCallback(async () => {
    await clearAllPhotos();
    await clearAllOfflinePacks();
    clearUserState();
    setPhotos([]);
    setOfflinePacks([]);
    setUser(createInitialUserState());
    notify('All local Stillform data wiped.');
  }, [notify]);

  const value: AppContextValue = {
    user,
    activeTab,
    setActiveTab,
    practiceSection,
    setPracticeSection,
    libraryHubFilter,
    setLibraryHubFilter,
    activeRoutine,
    activeRoutineEyesFree,
    startRoutine,
    closeRoutine,
    photos,
    offlinePacks,
    toast,
    notify,
    todayLog,
    completeOnboarding,
    reopenOnboarding,
    toggleContraindication,
    updateAccessibility,
    updateAudio,
    updateDefaults,
    toggleReminder,
    saveCheckIn,
    toggleFavorite,
    hideExercise,
    unhideAllExercises,
    recordSessionComplete,
    saveDiagnosticScan,
    adjustWater,
    updateSleep,
    addMeal,
    removeMeal,
    toggleSkincareStep,
    addSkincareStep,
    removeSkincareStep,
    addPhotoEntry,
    removePhotoEntry,
    downloadRoutineOffline,
    removeOfflinePack,
    toggleRsvp,
    addCommunityPost,
    toggleLikePost,
    addCommunityReply,
    sendCoachMessage,
    toggleShareSafetyWithCoach,
    connectWearablePreview,
    importWearableReading,
    disconnectWearable,
    changePlan,
    pausePlan,
    resumePlan,
    cancelPlan,
    restoreReceipt,
    signInLocal,
    signOutLocal,
    importBackupJson,
    wipePhotosOnly,
    wipeAllLocalData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
