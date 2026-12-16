import { createContext, useContext } from 'react';
import type { OfflineDiagnostics } from '../services/offlineManager';
import type {
  AccessibilityPrefs,
  AudioPrefs,
  BillingPlanId,
  ContraindicationId,
  CustomWorkout,
  DailyCheckIn,
  DiagnosticScanResult,
  NavTab,
  OfflinePackMeta,
  OfflineProgress,
  PhotoJournalEntry,
  Routine,
  SessionHistoryItem,
  SkincareStep,
  UserState,
  WearableReading,
  WearableSource,
  WellnessDayLog,
} from '../types/domain';

export type ToastItem = { id: string; text: string; tone?: 'neutral' | 'sage' | 'clay' };
export type PracticeSection = 'hubs' | 'builder' | 'programs' | 'library' | 'guides';
export type ArchiveSection = 'workouts' | 'history' | 'offline' | 'saved';

export type AppContextValue = {
  user: UserState;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  practiceSection: PracticeSection;
  setPracticeSection: (s: PracticeSection) => void;
  archiveSection: ArchiveSection;
  setArchiveSection: (s: ArchiveSection) => void;
  libraryHubFilter: string;
  setLibraryHubFilter: (hub: string) => void;
  // Maker routing draft
  makerDraft: CustomWorkout | null;
  openMakerNew: (folder?: string) => void;
  openMakerEdit: (workoutId: string) => void;
  openMakerFromRoutine: (routine: Routine) => void;
  openMakerFromDraft: (workout: CustomWorkout) => void;
  clearMakerDraft: () => void;
  // Active player
  activeRoutine: Routine | null;
  activeRoutineEyesFree: boolean;
  startRoutine: (routine: Routine, eyesFree?: boolean) => void;
  closeRoutine: () => void;
  // IndexedDB collections & offline PWA diagnostics
  photos: PhotoJournalEntry[];
  offlinePacks: OfflinePackMeta[];
  offlineDiag: OfflineDiagnostics;
  offlineProgress: OfflineProgress | null;
  refreshOfflineDiagnostics: () => Promise<void>;
  precacheAppOffline: () => Promise<void>;
  downloadVisionModelOffline: () => Promise<void>;
  removeVisionModelOffline: () => Promise<void>;
  clearCachesOffline: () => Promise<void>;
  installAppPrompt: () => Promise<void>;
  applyAppUpdate: () => void;
  requestPersistStorage: () => Promise<void>;
  // Feedback & today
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
  recordSessionComplete: (
    routine: Routine,
    elapsedSec: number,
    feel?: 'lighter' | 'balanced' | 'tired',
    romDegrees?: number,
    note?: string,
  ) => string;
  updateSessionReflection: (
    sessionId: string,
    patch: Partial<Pick<SessionHistoryItem, 'feel' | 'note' | 'pinned'>>,
  ) => void;
  deleteSessionHistory: (sessionId: string) => void;
  // Custom workouts & archive CRUD
  saveCustomWorkout: (workout: CustomWorkout, silent?: boolean) => CustomWorkout;
  saveRoutineAsCustomWorkout: (routine: Routine, folder?: string) => CustomWorkout;
  duplicateCustomWorkout: (workoutId: string) => CustomWorkout | null;
  togglePinCustomWorkout: (workoutId: string) => void;
  archiveCustomWorkout: (workoutId: string) => void;
  restoreCustomWorkout: (workoutId: string) => void;
  deleteCustomWorkoutPermanent: (workoutId: string) => void;
  addArchiveFolder: (name: string) => void;
  importSharedWorkout: (rawCodeOrJson: string) => CustomWorkout | null;
  // Scans & wellness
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
  downloadRoutineOffline: (routine: Routine, source?: OfflinePackMeta['source']) => Promise<void>;
  downloadBootcampOffline: (programId: string) => Promise<void>;
  removeOfflinePack: (routineId: string) => Promise<void>;
  // Community & coach
  toggleRsvp: (sessionId: string) => void;
  addCommunityPost: (groupId: string, body: string) => void;
  toggleLikePost: (postId: string) => void;
  addCommunityReply: (postId: string, body: string) => void;
  sendCoachMessage: (coachId: string, body: string) => void;
  toggleShareSafetyWithCoach: () => void;
  // Wearables, billing, account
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

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
