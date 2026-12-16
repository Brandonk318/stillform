import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { COACH_PROFILES } from '../data/community';
import { PROGRAM_TRACKS } from '../data/programs';
import { buildProgramDayRoutine } from '../engine/sequenceEngine';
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
import { offlineManager, type OfflineDiagnostics } from '../services/offlineManager';
import {
  clearAllOfflinePacks,
  clearAllPhotos,
  clearUserState,
  deleteOfflineRoutine,
  deletePhoto,
  listOfflinePacks,
  listPhotos,
  saveOfflineRoutine,
  saveOfflineRoutinesBatch,
  savePhoto,
  saveUserState,
} from '../services/storage';
import {
  convertRoutineToCustomBlocks,
  createBlankCustomWorkout,
  decodeWorkoutShareCode,
} from '../services/workoutCodec';
import type {
  CustomWorkout,
  NavTab,
  OfflinePackMeta,
  OfflineProgress,
  PhotoJournalEntry,
  Routine,
  UserState,
} from '../types/domain';
import { createDefaultWellnessLog, createInitialUserState, hydrateUserState } from './initialState';
import { AppContext, type AppContextValue, type ArchiveSection, type PracticeSection, type ToastItem } from './useApp';

const INITIAL_OFFLINE_DIAG: OfflineDiagnostics = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  swState: 'registering',
  canInstall: false,
  isStandalone: false,
  isIos: false,
  persisted: false,
  cachedShellCount: 0,
  modelCached: false,
  modelApproxMb: 3.7,
  usedKb: 0,
  quotaMb: null,
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserState>(() => hydrateUserState());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [practiceSection, setPracticeSection] = useState<PracticeSection>('hubs');
  const [archiveSection, setArchiveSection] = useState<ArchiveSection>('workouts');
  const [libraryHubFilter, setLibraryHubFilter] = useState<string>('all');
  const [makerDraft, setMakerDraft] = useState<CustomWorkout | null>(null);
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [activeRoutineEyesFree, setActiveRoutineEyesFree] = useState(false);
  const [photos, setPhotos] = useState<PhotoJournalEntry[]>([]);
  const [offlinePacks, setOfflinePacks] = useState<OfflinePackMeta[]>([]);
  const [offlineDiag, setOfflineDiag] = useState<OfflineDiagnostics>(INITIAL_OFFLINE_DIAG);
  const [offlineProgress, setOfflineProgress] = useState<OfflineProgress | null>(null);
  const [toast, setToast] = useState<ToastItem | null>(null);

  const notify = useCallback((text: string, tone: ToastItem['tone'] = 'neutral') => {
    const id = makeId('toast');
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  const refreshOfflineDiagnostics = useCallback(async () => {
    const diag = await offlineManager.getDiagnostics();
    setOfflineDiag(diag);
  }, []);

  // Persist user state to localStorage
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

  // Load IndexedDB items & subscribe to offline manager events on mount
  useEffect(() => {
    listPhotos().then(setPhotos).catch(() => undefined);
    listOfflinePacks().then(setOfflinePacks).catch(() => undefined);
    offlineManager.getDiagnostics().then(setOfflineDiag).catch(() => undefined);
    const unsub = offlineManager.subscribe(() => {
      offlineManager.getDiagnostics().then(setOfflineDiag).catch(() => undefined);
    });
    return () => unsub();
  }, []);

  // Handle incoming share link hash (#workout=...) and shortcut hash (#tab=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyHash = () => {
      const hash = window.location.hash;
      if (!hash) return;
      const tabMatch = hash.match(/tab=(today|practice|maker|archive|mirror|journal|community|settings)/);
      if (tabMatch) {
        setActiveTab(tabMatch[1] as NavTab);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (hash.includes('workout=')) {
        const decoded = decodeWorkoutShareCode(hash);
        if (decoded) {
          setMakerDraft(decoded);
          setActiveTab('maker');
          notify(`Loaded shared workout "${decoded.title}" — save it to your archive!`, 'sage');
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [notify]);

  const todayLog = useMemo(() => {
    const today = todayIsoDate();
    return user.wellnessLogs[today] ?? createDefaultWellnessLog(today);
  }, [user.wellnessLogs]);

  // Maker navigation helpers
  const openMakerNew = useCallback(
    (folder?: string) => {
      setMakerDraft(createBlankCustomWorkout(folder ?? user.archiveFolders[0] ?? 'Morning Rituals', user.defaultRestSec));
      setActiveTab('maker');
    },
    [user.archiveFolders, user.defaultRestSec],
  );

  const openMakerEdit = useCallback(
    (workoutId: string) => {
      const found = user.customWorkouts.find((w) => w.id === workoutId);
      if (!found) return;
      setMakerDraft({ ...found, blocks: found.blocks.map((b) => ({ ...b })) });
      setActiveTab('maker');
    },
    [user.customWorkouts],
  );

  const openMakerFromRoutine = useCallback(
    (routine: Routine) => {
      const base = createBlankCustomWorkout(user.archiveFolders[0] ?? 'Morning Rituals', user.defaultRestSec);
      const draft: CustomWorkout = {
        ...base,
        title: routine.title.replace(/\s*\(On-Demand\)$/i, ''),
        description: routine.subtitle,
        hub: routine.hub,
        coverKey:
          routine.coverKey ??
          (routine.hub === 'bed'
            ? 'hubBed'
            : routine.hub === 'chair'
              ? 'hubChair'
              : routine.hub === 'yoga'
                ? 'hubYoga'
                : 'hubFacial'),
        eyesFreeRecommended: routine.eyesFreeRecommended,
        soundscape: routine.preferredSoundscape ?? user.audio.soundscape,
        blocks: convertRoutineToCustomBlocks(routine),
      };
      setMakerDraft(draft);
      setActiveTab('maker');
      notify('Opened in Workout Maker — customize any step & save to your archive.', 'sage');
    },
    [user.archiveFolders, user.defaultRestSec, user.audio.soundscape, notify],
  );

  const openMakerFromDraft = useCallback((workout: CustomWorkout) => {
    setMakerDraft({ ...workout, blocks: workout.blocks.map((b) => ({ ...b })) });
    setActiveTab('maker');
  }, []);

  const clearMakerDraft = useCallback(() => setMakerDraft(null), []);

  // Player
  const startRoutine = useCallback(
    (routine: Routine, eyesFree?: boolean) => {
      if (routine.preferredSoundscape && routine.preferredSoundscape !== user.audio.soundscape) {
        setUser((prev) => ({
          ...prev,
          audio: { ...prev.audio, soundscape: routine.preferredSoundscape! },
        }));
      }
      setActiveRoutine(routine);
      setActiveRoutineEyesFree(eyesFree ?? (user.accessibility.eyesFreeDefault || routine.eyesFreeRecommended));
    },
    [user.accessibility.eyesFreeDefault, user.audio.soundscape],
  );

  const closeRoutine = useCallback(() => {
    audioEngine.stopAll();
    setActiveRoutine(null);
  }, []);

  // PWA offline actions
  const precacheAppOffline = useCallback(async () => {
    setOfflineProgress({ active: true, label: 'Caching app shell & imagery…', completed: 0, total: 1 });
    const res = await offlineManager.precacheFullApp((cached, total) => {
      setOfflineProgress({ active: true, label: 'Caching app shell & imagery…', completed: cached, total });
    });
    setOfflineProgress(null);
    await refreshOfflineDiagnostics();
    if (res.cached === res.total && res.total > 0) {
      notify(`Cached all ${res.cached} core files for offline use.`, 'sage');
    } else if (res.cached > 0) {
      notify(`Cached ${res.cached} of ${res.total} core files (${res.total - res.cached} unreachable right now).`, 'neutral');
    } else {
      notify(`Could not cache core files right now (0 of ${res.total} reachable).`, 'clay');
    }
  }, [notify, refreshOfflineDiagnostics]);

  const downloadVisionModelOffline = useCallback(async () => {
    setOfflineProgress({ active: true, label: 'Downloading on-device landmark model (~3.7 MB)…', completed: 0, total: 1 });
    const res = await offlineManager.downloadVisionModel();
    setOfflineProgress(null);
    await refreshOfflineDiagnostics();
    if (res.ok) notify('478-point landmark model saved for airplane-mode use.', 'sage');
    else notify(res.reason ?? 'Could not cache landmark model.', 'clay');
  }, [notify, refreshOfflineDiagnostics]);

  const removeVisionModelOffline = useCallback(async () => {
    await offlineManager.removeVisionModel();
    await refreshOfflineDiagnostics();
    notify('Cached landmark model removed.');
  }, [notify, refreshOfflineDiagnostics]);

  const clearCachesOffline = useCallback(async () => {
    await offlineManager.clearAllAppCaches();
    await refreshOfflineDiagnostics();
    notify('Browser app caches cleared. Saved workouts & IndexedDB photos remain intact.');
  }, [notify, refreshOfflineDiagnostics]);

  const installAppPrompt = useCallback(async () => {
    const res = await offlineManager.promptInstall();
    if (res === 'accepted') notify('Stillform is being installed to your device.', 'sage');
    else if (res === 'unavailable') notify('Use your browser menu → “Install app” or “Add to Home Screen”.');
  }, [notify]);

  const applyAppUpdate = useCallback(() => {
    offlineManager.applyUpdate();
  }, []);

  const requestPersistStorage = useCallback(async () => {
    const ok = await offlineManager.requestPersistentStorage();
    await refreshOfflineDiagnostics();
    notify(
      ok
        ? 'Persistent storage granted — the browser will protect your offline workouts and photos.'
        : 'Browser declined persistent storage automatically (often granted after installing as a PWA).',
      ok ? 'sage' : 'neutral',
    );
  }, [notify, refreshOfflineDiagnostics]);

  // Core mutations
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

  const toggleContraindication = useCallback((id: UserState['contraindications'][number]) => {
    setUser((prev) => {
      const exists = prev.contraindications.includes(id);
      return {
        ...prev,
        contraindications: exists ? prev.contraindications.filter((x) => x !== id) : [...prev.contraindications, id],
      };
    });
  }, []);

  const updateAccessibility: AppContextValue['updateAccessibility'] = useCallback((patch) => {
    setUser((prev) => ({ ...prev, accessibility: { ...prev.accessibility, ...patch } }));
  }, []);

  const updateAudio: AppContextValue['updateAudio'] = useCallback((patch) => {
    setUser((prev) => ({ ...prev, audio: { ...prev.audio, ...patch } }));
  }, []);

  const updateDefaults: AppContextValue['updateDefaults'] = useCallback((patch) => {
    setUser((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleReminder = useCallback((id: string, time?: string) => {
    setUser((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, enabled: time ? r.enabled : !r.enabled, time: time ?? r.time } : r)),
    }));
  }, []);

  const saveCheckIn: AppContextValue['saveCheckIn'] = useCallback(
    (checkIn) => {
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
    (routine, elapsedSec, feel, romDegrees, note) => {
      const sessionId = makeId('sess');
      const today = todayIsoDate();
      const nowIso = new Date().toISOString();
      const mins = Math.max(1, Math.round(elapsedSec / 60));
      const exIds = Array.from(new Set(routine.steps.filter((s) => !s.isCustomRest).map((s) => s.exercise.id)));

      setUser((prev) => {
        const streak = computeUpdatedStreak(prev.streakDays, prev.longestStreak, prev.lastPracticeDate, today);
        const curLog = prev.wellnessLogs[today] ?? createDefaultWellnessLog(today);
        const nextProgress = { ...prev.programProgress };
        if (routine.programId && routine.programDay) {
          const done = new Set(nextProgress[routine.programId] ?? []);
          done.add(routine.programDay);
          nextProgress[routine.programId] = Array.from(done).sort((a, b) => a - b);
        }
        const nextCustom = routine.customWorkoutId
          ? prev.customWorkouts.map((w) =>
              w.id === routine.customWorkoutId ? { ...w, playCount: w.playCount + 1, lastPlayedAt: nowIso } : w,
            )
          : prev.customWorkouts;
        const mergedRecent = [...exIds, ...prev.recentExerciseIds.filter((id) => !exIds.includes(id))].slice(0, 60);
        return {
          ...prev,
          ...streak,
          totalMinutes: prev.totalMinutes + mins,
          totalSessions: prev.totalSessions + 1,
          recentExerciseIds: mergedRecent,
          programProgress: nextProgress,
          customWorkouts: nextCustom,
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
              id: sessionId,
              routineId: routine.id,
              title: routine.title,
              hub: routine.hub,
              completedAt: nowIso,
              durationSec: elapsedSec,
              exerciseIds: exIds,
              feel,
              note,
              pinned: false,
              customWorkoutId: routine.customWorkoutId,
              programId: routine.programId,
              programDay: routine.programDay,
              romDegrees,
            },
            ...prev.sessionHistory,
          ].slice(0, 200),
        };
      });
      return sessionId;
    },
    [],
  );

  const updateSessionReflection: AppContextValue['updateSessionReflection'] = useCallback((sessionId, patch) => {
    setUser((prev) => ({
      ...prev,
      sessionHistory: prev.sessionHistory.map((item) => (item.id === sessionId ? { ...item, ...patch } : item)),
    }));
  }, []);

  const deleteSessionHistory = useCallback(
    (sessionId: string) => {
      setUser((prev) => ({
        ...prev,
        sessionHistory: prev.sessionHistory.filter((item) => item.id !== sessionId),
      }));
      notify('Session removed from archive history.');
    },
    [notify],
  );

  // Custom workouts & Archive CRUD
  const saveCustomWorkout = useCallback(
    (workout: CustomWorkout, silent = false): CustomWorkout => {
      const now = new Date().toISOString();
      const cleaned: CustomWorkout = {
        ...workout,
        title: workout.title.trim() || 'Untitled Custom Workout',
        description: workout.description.trim(),
        folder: workout.folder.trim() || 'Morning Rituals',
        tags: Array.from(new Set(workout.tags.map((t) => t.trim()).filter(Boolean))).slice(0, 10),
        updatedAt: now,
        createdAt: workout.createdAt || now,
        isStarterTemplate: false,
      };
      setUser((prev) => {
        const exists = prev.customWorkouts.some((w) => w.id === cleaned.id);
        const folders = prev.archiveFolders.includes(cleaned.folder)
          ? prev.archiveFolders
          : [...prev.archiveFolders, cleaned.folder];
        return {
          ...prev,
          archiveFolders: folders,
          customWorkouts: exists
            ? prev.customWorkouts.map((w) => (w.id === cleaned.id ? cleaned : w))
            : [cleaned, ...prev.customWorkouts],
        };
      });
      if (!silent) notify(`Saved "${cleaned.title}" to your Archive.`, 'sage');
      return cleaned;
    },
    [notify],
  );

  const saveRoutineAsCustomWorkout = useCallback(
    (routine: Routine, folder = 'Morning Rituals'): CustomWorkout => {
      const base = createBlankCustomWorkout(folder, user.defaultRestSec);
      const created: CustomWorkout = {
        ...base,
        title: routine.title,
        description: routine.subtitle,
        hub: routine.hub,
        coverKey:
          routine.coverKey ??
          (routine.hub === 'bed'
            ? 'hubBed'
            : routine.hub === 'chair'
              ? 'hubChair'
              : routine.hub === 'yoga'
                ? 'hubYoga'
                : 'hubFacial'),
        eyesFreeRecommended: routine.eyesFreeRecommended,
        tags: ['Saved from flow'],
        blocks: convertRoutineToCustomBlocks(routine),
      };
      return saveCustomWorkout(created);
    },
    [user.defaultRestSec, saveCustomWorkout],
  );

  const duplicateCustomWorkout = useCallback(
    (workoutId: string): CustomWorkout | null => {
      const found = user.customWorkouts.find((w) => w.id === workoutId);
      if (!found) return null;
      const now = new Date().toISOString();
      const copy: CustomWorkout = {
        ...found,
        id: makeId('cw'),
        title: `${found.title} (Copy)`,
        pinned: false,
        archived: false,
        isStarterTemplate: false,
        playCount: 0,
        lastPlayedAt: null,
        createdAt: now,
        updatedAt: now,
        blocks: found.blocks.map((b) => ({ ...b, id: makeId('blk') })),
      };
      setUser((prev) => ({ ...prev, customWorkouts: [copy, ...prev.customWorkouts] }));
      notify(`Duplicated as "${copy.title}".`, 'sage');
      return copy;
    },
    [user.customWorkouts, notify],
  );

  const togglePinCustomWorkout = useCallback((workoutId: string) => {
    setUser((prev) => ({
      ...prev,
      customWorkouts: prev.customWorkouts.map((w) => (w.id === workoutId ? { ...w, pinned: !w.pinned } : w)),
    }));
  }, []);

  const archiveCustomWorkout = useCallback(
    (workoutId: string) => {
      setUser((prev) => ({
        ...prev,
        customWorkouts: prev.customWorkouts.map((w) => (w.id === workoutId ? { ...w, archived: true, pinned: false } : w)),
      }));
      notify('Moved to Archived — you can restore it anytime.');
    },
    [notify],
  );

  const restoreCustomWorkout = useCallback(
    (workoutId: string) => {
      setUser((prev) => ({
        ...prev,
        customWorkouts: prev.customWorkouts.map((w) => (w.id === workoutId ? { ...w, archived: false } : w)),
      }));
      notify('Workout restored to active library.', 'sage');
    },
    [notify],
  );

  const deleteCustomWorkoutPermanent = useCallback(
    (workoutId: string) => {
      setUser((prev) => ({
        ...prev,
        customWorkouts: prev.customWorkouts.filter((w) => w.id !== workoutId),
      }));
      notify('Workout permanently deleted.');
    },
    [notify],
  );

  const addArchiveFolder = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setUser((prev) => ({
        ...prev,
        archiveFolders: prev.archiveFolders.includes(clean) ? prev.archiveFolders : [...prev.archiveFolders, clean],
      }));
      notify(`Folder "${clean}" created.`, 'sage');
    },
    [notify],
  );

  const importSharedWorkout = useCallback(
    (rawCodeOrJson: string): CustomWorkout | null => {
      const decoded = decodeWorkoutShareCode(rawCodeOrJson);
      if (!decoded) {
        notify('Could not recognize that workout share link, code, or JSON file.', 'clay');
        return null;
      }
      return saveCustomWorkout(decoded);
    },
    [notify, saveCustomWorkout],
  );

  const saveDiagnosticScan: AppContextValue['saveDiagnosticScan'] = useCallback(
    (scan, skinPatch) => {
      setUser((prev) => ({
        ...prev,
        latestScan: scan,
        scanHistory: [scan, ...prev.scanHistory].slice(0, 30),
        skinProfile: skinPatch ? { ...prev.skinProfile, ...skinPatch } : prev.skinProfile,
      }));
      notify('Diagnostic snapshot archived locally & your daily focus updated.', 'sage');
    },
    [notify],
  );

  const patchTodayLog = useCallback((fn: (log: UserState['wellnessLogs'][string]) => UserState['wellnessLogs'][string]) => {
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

  const addSkincareStep: AppContextValue['addSkincareStep'] = useCallback((step) => {
    setUser((prev) => ({ ...prev, skincareSteps: [...prev.skincareSteps, { ...step, id: makeId('sk') }] }));
  }, []);

  const removeSkincareStep = useCallback((stepId: string) => {
    setUser((prev) => ({ ...prev, skincareSteps: prev.skincareSteps.filter((s) => s.id !== stepId) }));
  }, []);

  const addPhotoEntry: AppContextValue['addPhotoEntry'] = useCallback(
    async (entry) => {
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
    async (routine: Routine, source: OfflinePackMeta['source'] = 'daily') => {
      const meta = await saveOfflineRoutine(routine, source);
      setOfflinePacks((prev) => [meta, ...prev.filter((p) => p.routineId !== meta.routineId)]);
      notify(`Saved "${routine.title}" for offline playback.`, 'sage');
      refreshOfflineDiagnostics().catch(() => undefined);
    },
    [notify, refreshOfflineDiagnostics],
  );

  const downloadBootcampOffline = useCallback(
    async (programId: string) => {
      const program = PROGRAM_TRACKS.find((p) => p.id === programId);
      if (!program) return;
      setOfflineProgress({
        active: true,
        label: `Saving all ${program.durationDays} days of ${program.title}…`,
        completed: 0,
        total: program.durationDays,
      });
      const routines: Routine[] = [];
      for (let d = 1; d <= program.durationDays; d++) {
        const rt = buildProgramDayRoutine(programId, d, user);
        if (rt) routines.push(rt);
        if (d % 5 === 0 || d === program.durationDays) {
          setOfflineProgress({
            active: true,
            label: `Saving all ${program.durationDays} days of ${program.title}…`,
            completed: d,
            total: program.durationDays,
          });
        }
      }
      const metas = await saveOfflineRoutinesBatch(routines, 'bootcamp');
      const newIds = new Set(metas.map((m) => m.routineId));
      setOfflinePacks((prev) => [...metas, ...prev.filter((p) => !newIds.has(p.routineId))]);
      setOfflineProgress(null);
      await refreshOfflineDiagnostics();
      notify(`Saved ${metas.length} days of "${program.title}" to your Offline Vault.`, 'sage');
    },
    [user, notify, refreshOfflineDiagnostics],
  );

  const removeOfflinePack = useCallback(
    async (routineId: string) => {
      await deleteOfflineRoutine(routineId);
      setOfflinePacks((prev) => prev.filter((p) => p.routineId !== routineId));
      notify('Offline pack removed.');
      refreshOfflineDiagnostics().catch(() => undefined);
    },
    [notify, refreshOfflineDiagnostics],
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
    (source: NonNullable<UserState['connectedWearable']>) => {
      const reading = simulateWearableSync(source);
      setUser((prev) => ({ ...prev, connectedWearable: source, wearable: reading }));
      notify('Sample wearable preview synced locally.', 'sage');
    },
    [notify],
  );

  const importWearableReading: AppContextValue['importWearableReading'] = useCallback(
    (reading) => {
      setUser((prev) => ({ ...prev, connectedWearable: reading.source, wearable: reading }));
      notify('Wearable JSON snapshot imported locally.', 'sage');
    },
    [notify],
  );

  const disconnectWearable = useCallback(() => {
    setUser((prev) => ({ ...prev, connectedWearable: null, wearable: null }));
    notify('Wearable preview disconnected.');
  }, [notify]);

  const changePlan: AppContextValue['changePlan'] = useCallback(
    (planId) => {
      setUser((prev) => ({ ...prev, billing: switchBillingPlan(prev.billing, planId) }));
      notify(planId === 'free' ? 'Switched to Free Forever.' : 'Plan updated (local sandbox billing).', 'sage');
    },
    [notify],
  );

  const pausePlan: AppContextValue['pausePlan'] = useCallback(
    (months) => {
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

  const restoreReceipt: AppContextValue['restoreReceipt'] = useCallback(
    (platform) => {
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
          customWorkouts: Array.isArray(parsed.customWorkouts) ? parsed.customWorkouts : base.customWorkouts,
          archiveFolders: Array.isArray(parsed.archiveFolders) ? parsed.archiveFolders : base.archiveFolders,
          scanHistory: Array.isArray(parsed.scanHistory) ? parsed.scanHistory : base.scanHistory,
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
    refreshOfflineDiagnostics().catch(() => undefined);
  }, [notify, refreshOfflineDiagnostics]);

  const wipeAllLocalData = useCallback(async () => {
    await clearAllPhotos();
    await clearAllOfflinePacks();
    clearUserState();
    setPhotos([]);
    setOfflinePacks([]);
    setUser(createInitialUserState());
    notify('All local Stillform data wiped.');
    refreshOfflineDiagnostics().catch(() => undefined);
  }, [notify, refreshOfflineDiagnostics]);

  const value: AppContextValue = {
    user,
    activeTab,
    setActiveTab,
    practiceSection,
    setPracticeSection,
    archiveSection,
    setArchiveSection,
    libraryHubFilter,
    setLibraryHubFilter,
    makerDraft,
    openMakerNew,
    openMakerEdit,
    openMakerFromRoutine,
    openMakerFromDraft,
    clearMakerDraft,
    activeRoutine,
    activeRoutineEyesFree,
    startRoutine,
    closeRoutine,
    photos,
    offlinePacks,
    offlineDiag,
    offlineProgress,
    refreshOfflineDiagnostics,
    precacheAppOffline,
    downloadVisionModelOffline,
    removeVisionModelOffline,
    clearCachesOffline,
    installAppPrompt,
    applyAppUpdate,
    requestPersistStorage,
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
    updateSessionReflection,
    deleteSessionHistory,
    saveCustomWorkout,
    saveRoutineAsCustomWorkout,
    duplicateCustomWorkout,
    togglePinCustomWorkout,
    archiveCustomWorkout,
    restoreCustomWorkout,
    deleteCustomWorkoutPermanent,
    addArchiveFolder,
    importSharedWorkout,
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
    downloadBootcampOffline,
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
