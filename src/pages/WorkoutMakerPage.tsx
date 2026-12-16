import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Droplets,
  EyeOff,
  FileJson,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Heart,
  Info,
  LayoutTemplate,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { ALL_EXERCISES, EXERCISE_MAP, HUB_META, MODALITY_LABELS } from '../data/exercises';
import { MAKER_QUICK_TEMPLATES } from '../data/guides';
import { COVER_OPTIONS, MEDIA, type CoverKey } from '../data/media';
import { checkExerciseSafety, findBestSubstitutes, type SafetyCheckResult } from '../engine/safety';
import { SOUNDSCAPE_OPTIONS } from '../services/audioEngine';
import { formatClock, makeId } from '../services/format';
import {
  analyzeCustomWorkout,
  autoFixCustomWorkout,
  buildRoutineFromCustomWorkout,
  createBlankCustomWorkout,
  encodeWorkoutShareCode,
} from '../services/workoutCodec';
import { useApp } from '../state/useApp';
import type {
  CategoryHub,
  CustomSideOverride,
  CustomWorkout,
  CustomWorkoutBlock,
  DifficultyLevel,
  Exercise,
  Modality,
  SoundscapeId,
} from '../types/domain';

type PickerHubFilter = 'all' | CategoryHub | 'saved';
type BlockPhase = 'warmup' | 'main' | 'cooldown';

const PAGE_SIZE = 40;
const HUB_ORDER: CategoryHub[] = ['facial', 'bed', 'chair', 'yoga'];
const REST_AFTER_OPTIONS = [0, 5, 8, 10, 15, 20, 30] as const;

const PHASE_OPTIONS: { id: BlockPhase; label: string }[] = [
  { id: 'warmup', label: 'Warm-up' },
  { id: 'main', label: 'Main' },
  { id: 'cooldown', label: 'Cool-down' },
];

const DIFFICULTY_OPTIONS: { id: DifficultyLevel; label: string }[] = [
  { id: 'easier', label: 'Easier' },
  { id: 'standard', label: 'Standard' },
  { id: 'harder', label: 'Harder' },
];

const REST_PRESETS: { id: string; label: string; durationSec: number; note: string }[] = [
  {
    id: 'oil_slip',
    label: 'Apply facial oil slip',
    durationSec: 20,
    note: 'Warm two to three drops of facial oil or moisturizer between clean palms.',
  },
  {
    id: 'water_pause',
    label: 'Drink water & pause',
    durationSec: 30,
    note: 'Take an unhurried sip of water and let your shoulders soften downward.',
  },
  {
    id: 'breath_pause',
    label: 'Deep 4-6 breath pause',
    durationSec: 45,
    note: 'Inhale gently through your nose for four counts and exhale slowly for six.',
  },
  {
    id: 'custom_transition',
    label: 'Custom transition',
    durationSec: 15,
    note: 'Settle comfortably and check your posture before the next movement.',
  },
];

const COVER_KEY_SET = new Set<string>(COVER_OPTIONS.map((opt) => opt.key));

function isCoverKey(key: string): key is CoverKey {
  return COVER_KEY_SET.has(key);
}

function getCoverSrc(key: string): string {
  return isCoverKey(key) ? MEDIA[key] : MEDIA.makerStudio;
}

function getCoverLabel(key: string): string {
  return COVER_OPTIONS.find((opt) => opt.key === key)?.label ?? 'Sunlit Studio';
}

function cloneWorkout(workout: CustomWorkout): CustomWorkout {
  return {
    ...workout,
    tags: [...workout.tags],
    blocks: workout.blocks.map((block) => ({ ...block })),
  };
}

function buildDraftKey(workout: CustomWorkout | null): string {
  return workout ? `${workout.id}::${workout.updatedAt}` : 'none';
}

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'stillform-routine';
}

function clampSeconds(value: number, min: number, max = 600): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function describeBlockSide(exercise: Exercise, override: CustomSideOverride): string {
  if (override === 'both') return 'Left & Right (2 steps)';
  if (override === 'left') return 'Left side only';
  if (override === 'right') return 'Right side only';
  if (override === 'center') return 'Center';
  return exercise.sideMode === 'bilateral' ? 'Left & Right (2 steps)' : 'Center';
}

function isBilateralBlock(exercise: Exercise, override: CustomSideOverride): boolean {
  return override === 'both' || (override === 'auto' && exercise.sideMode === 'bilateral');
}

function blocksFromExerciseIds(
  exerciseIds: string[],
  defaultRestSec: number,
  defaultDifficulty: DifficultyLevel,
): CustomWorkoutBlock[] {
  const validExercises = exerciseIds
    .map((id) => EXERCISE_MAP[id])
    .filter((ex): ex is Exercise => Boolean(ex));

  return validExercises.map((ex, idx) => ({
    id: makeId('blk'),
    kind: 'exercise',
    exerciseId: ex.id,
    phase: ex.phase,
    durationSec: ex.durationSec,
    restAfterSec: idx === validExercises.length - 1 ? 0 : defaultRestSec,
    difficulty: defaultDifficulty,
    sideOverride: 'auto',
  }));
}

export function WorkoutMakerPage() {
  const {
    user,
    makerDraft,
    openMakerFromDraft,
    setActiveTab,
    saveCustomWorkout,
    addArchiveFolder,
    downloadRoutineOffline,
    offlinePacks,
    startRoutine,
    notify,
  } = useApp();

  const defaultFolder = user.archiveFolders[0] ?? 'Morning Rituals';
  const incomingDraftKey = buildDraftKey(makerDraft);

  const [syncedDraftKey, setSyncedDraftKey] = useState<string>(incomingDraftKey);
  const [draft, setDraft] = useState<CustomWorkout>(() =>
    makerDraft ? cloneWorkout(makerDraft) : createBlankCustomWorkout(defaultFolder, user.defaultRestSec),
  );
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [justSaved, setJustSaved] = useState<boolean>(false);
  const [isSavingOffline, setIsSavingOffline] = useState<boolean>(false);

  // Metadata panel & inline controls
  const [metaExpanded, setMetaExpanded] = useState<boolean>(true);
  const [addingFolder, setAddingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [tagInput, setTagInput] = useState<string>('');

  // Quick menus & overlays
  const [templateMenuOpen, setTemplateMenuOpen] = useState<boolean>(false);
  const [restMenuOpen, setRestMenuOpen] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  // Exercise picker state
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerHub, setPickerHub] = useState<PickerHubFilter>('all');
  const [pickerModality, setPickerModality] = useState<'all' | Modality>('all');
  const [showGuarded, setShowGuarded] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Timeline expand & drag-and-drop state
  const [expandedBlockIds, setExpandedBlockIds] = useState<string[]>([]);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dropInsertIndex, setDropInsertIndex] = useState<number | null>(null);

  const pickerSearchRef = useRef<HTMLInputElement | null>(null);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);
  const restMenuRef = useRef<HTMLDivElement | null>(null);
  const shareInputRef = useRef<HTMLInputElement | null>(null);
  const blockRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const justAddedTimerRef = useRef<number | null>(null);
  const justSavedTimerRef = useRef<number | null>(null);
  const shareCopiedTimerRef = useRef<number | null>(null);

  // Sync cleanly when an external makerDraft arrives without set-state-in-effect
  if (incomingDraftKey !== syncedDraftKey && makerDraft) {
    setSyncedDraftKey(incomingDraftKey);
    setDraft(cloneWorkout(makerDraft));
    setIsDirty(false);
    setJustSaved(false);
    setExpandedBlockIds([]);
    setConfirmClear(false);
    setTemplateMenuOpen(false);
    setRestMenuOpen(false);
  }

  // Dismiss popovers & fallback modal on outside click or Escape
  useEffect(() => {
    if (!templateMenuOpen && !restMenuOpen && !shareFallbackUrl) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setTemplateMenuOpen(false);
      setRestMenuOpen(false);
      setShareFallbackUrl(null);
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (templateMenuOpen && templateMenuRef.current && target && !templateMenuRef.current.contains(target)) {
        setTemplateMenuOpen(false);
      }
      if (restMenuOpen && restMenuRef.current && target && !restMenuRef.current.contains(target)) {
        setRestMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [templateMenuOpen, restMenuOpen, shareFallbackUrl]);

  // Clear feedback timers on unmount
  useEffect(() => {
    return () => {
      if (justAddedTimerRef.current !== null) window.clearTimeout(justAddedTimerRef.current);
      if (justSavedTimerRef.current !== null) window.clearTimeout(justSavedTimerRef.current);
      if (shareCopiedTimerRef.current !== null) window.clearTimeout(shareCopiedTimerRef.current);
    };
  }, []);

  const updateDraft = (updater: (prev: CustomWorkout) => CustomWorkout) => {
    setDraft((prev) => updater(prev));
    setIsDirty(true);
    setJustSaved(false);
  };

  const isEditingSaved = useMemo(
    () => user.customWorkouts.some((w) => w.id === draft.id),
    [user.customWorkouts, draft.id],
  );

  const isOfflineCached = useMemo(
    () => offlinePacks.some((pack) => pack.routineId === `rt_custom_${draft.id}` || pack.customWorkoutId === draft.id),
    [offlinePacks, draft.id],
  );

  const analysis = useMemo(
    () => analyzeCustomWorkout(draft.blocks, user.contraindications),
    [draft.blocks, user.contraindications],
  );

  const folderOptions = useMemo(() => {
    const unique = new Set<string>(user.archiveFolders);
    if (draft.folder.trim()) unique.add(draft.folder.trim());
    return Array.from(unique);
  }, [user.archiveFolders, draft.folder]);

  const favoriteSet = useMemo(() => new Set<string>(user.favoriteExerciseIds), [user.favoriteExerciseIds]);

  const safetyByExerciseId = useMemo(() => {
    const map = new Map<string, SafetyCheckResult>();
    if (user.contraindications.length === 0) return map;
    for (const ex of ALL_EXERCISES) {
      map.set(ex.id, checkExerciseSafety(ex, user.contraindications));
    }
    return map;
  }, [user.contraindications]);

  const blockCountsByExerciseId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const block of draft.blocks) {
      if (block.kind === 'exercise') {
        counts.set(block.exerciseId, (counts.get(block.exerciseId) ?? 0) + 1);
      }
    }
    return counts;
  }, [draft.blocks]);

  const availableModalities = useMemo(() => {
    const set = new Set<Modality>();
    for (const ex of ALL_EXERCISES) {
      if (pickerHub === 'saved' && !favoriteSet.has(ex.id)) continue;
      if (pickerHub !== 'all' && pickerHub !== 'saved' && ex.hub !== pickerHub) continue;
      set.add(ex.modality);
    }
    return Array.from(set).sort((a, b) => MODALITY_LABELS[a].localeCompare(MODALITY_LABELS[b]));
  }, [pickerHub, favoriteSet]);

  const { filteredExercises, hiddenGuardedCount } = useMemo(() => {
    const query = pickerSearch.trim().toLowerCase();
    const matched: Exercise[] = [];
    let guardedHidden = 0;

    for (const ex of ALL_EXERCISES) {
      if (pickerHub === 'saved' && !favoriteSet.has(ex.id)) continue;
      if (pickerHub !== 'all' && pickerHub !== 'saved' && ex.hub !== pickerHub) continue;
      if (pickerModality !== 'all' && ex.modality !== pickerModality) continue;

      if (query) {
        const modalityText = MODALITY_LABELS[ex.modality].toLowerCase();
        const zoneText = ex.zone.replace(/_/g, ' ').toLowerCase();
        const postureText = ex.posture.replace(/_/g, ' ').toLowerCase();
        const hit =
          ex.title.toLowerCase().includes(query) ||
          modalityText.includes(query) ||
          zoneText.includes(query) ||
          postureText.includes(query) ||
          ex.summary.toLowerCase().includes(query) ||
          ex.muscleLabels.some((m) => m.toLowerCase().includes(query));
        if (!hit) continue;
      }

      const safety = safetyByExerciseId.get(ex.id);
      if (safety && !safety.safe && !showGuarded) {
        guardedHidden++;
        continue;
      }

      matched.push(ex);
    }

    return { filteredExercises: matched, hiddenGuardedCount: guardedHidden };
  }, [pickerSearch, pickerHub, pickerModality, showGuarded, favoriteSet, safetyByExerciseId]);

  const visibleExercises = useMemo(
    () => filteredExercises.slice(0, visibleCount),
    [filteredExercises, visibleCount],
  );

  const remainingExercises = Math.max(0, filteredExercises.length - visibleExercises.length);
  const soundscapeLabel =
    SOUNDSCAPE_OPTIONS.find((opt) => opt.id === (draft.soundscape ?? 'warm_linen'))?.label ?? 'Warm Linen Drone';
  const coverSrc = getCoverSrc(draft.coverKey);
  const coverLabel = getCoverLabel(draft.coverKey);
  const hasAnyContent = draft.blocks.length > 0 || draft.title.trim().length > 0 || draft.description.trim().length > 0;
  const facialPct = analysis.exerciseCount === 0 ? 0 : analysis.facialPct;
  const bodyPct = analysis.exerciseCount === 0 ? 0 : 100 - analysis.facialPct;
  const musclePct = Math.round((analysis.uniqueMuscleCount / 57) * 100);
  const expandedSet = useMemo(() => new Set(expandedBlockIds), [expandedBlockIds]);

  const persistDraftToArchive = (silent = false): CustomWorkout => {
    const saved = saveCustomWorkout(draft, silent);
    const nextKey = buildDraftKey(saved);
    setSyncedDraftKey(nextKey);
    setDraft(cloneWorkout(saved));
    setIsDirty(false);
    setJustSaved(true);
    if (justSavedTimerRef.current !== null) window.clearTimeout(justSavedTimerRef.current);
    justSavedTimerRef.current = window.setTimeout(() => setJustSaved(false), 2400);
    openMakerFromDraft(saved);
    return saved;
  };

  const handleSave = () => {
    persistDraftToArchive(false);
  };

  const handleSaveOffline = async () => {
    if (draft.blocks.length === 0) {
      notify('Add at least one movement before saving for offline playback.', 'clay');
      return;
    }
    setIsSavingOffline(true);
    try {
      const saved = persistDraftToArchive(true);
      const routine = buildRoutineFromCustomWorkout(saved, user.contraindications);
      await downloadRoutineOffline(routine, 'custom');
    } catch {
      notify('Saved to Archive, though offline caching could not complete.', 'clay');
    } finally {
      setIsSavingOffline(false);
    }
  };

  const handlePlay = (eyesFree: boolean) => {
    if (draft.blocks.length === 0) {
      notify('Add at least one movement before playing your routine.', 'clay');
      return;
    }
    const routine = buildRoutineFromCustomWorkout(draft, user.contraindications);
    if (routine.steps.length === 0) {
      notify('No playable steps found in this routine yet.', 'clay');
      return;
    }
    startRoutine(routine, eyesFree);
  };

  const handleNewBlank = () => {
    const blank = createBlankCustomWorkout(defaultFolder, user.defaultRestSec);
    setSyncedDraftKey(buildDraftKey(blank));
    setDraft(blank);
    setIsDirty(false);
    setJustSaved(false);
    setExpandedBlockIds([]);
    setConfirmClear(false);
    setTemplateMenuOpen(false);
    setRestMenuOpen(false);
    setTagInput('');
    openMakerFromDraft(blank);
    notify('Started a fresh blank routine.');
  };

  const handleApplyTemplate = (templateId: string) => {
    const template = MAKER_QUICK_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    const blocks = blocksFromExerciseIds(template.exerciseIds, draft.defaultRestSec, draft.defaultDifficulty);
    updateDraft((prev) => ({
      ...prev,
      title: template.label,
      description: template.summary,
      hub: template.hub,
      coverKey: template.coverKey,
      folder: template.folder,
      eyesFreeRecommended: template.eyesFree,
      blocks,
    }));
    setExpandedBlockIds([]);
    setConfirmClear(false);
    setTemplateMenuOpen(false);
    notify(`Loaded "${template.label}" — customize any step below.`, 'sage');
  };

  const handleStartFromFavorites = () => {
    const validIds = user.favoriteExerciseIds.filter((id) => Boolean(EXERCISE_MAP[id])).slice(0, 16);
    if (validIds.length === 0) {
      notify('Save a few favorite movements first to build from them.');
      return;
    }
    const blocks = blocksFromExerciseIds(validIds, draft.defaultRestSec, draft.defaultDifficulty);
    const firstEx = EXERCISE_MAP[validIds[0]];
    const hub = firstEx?.hub ?? 'facial';
    updateDraft((prev) => ({
      ...prev,
      title: 'My Saved Favorites Flow',
      description: `Hand-picked from ${validIds.length} saved movements in your personal library.`,
      hub,
      coverKey: hub === 'bed' ? 'hubBed' : hub === 'chair' ? 'hubChair' : hub === 'yoga' ? 'hubYoga' : 'heroSculpt',
      blocks,
    }));
    setExpandedBlockIds([]);
    setConfirmClear(false);
    setTemplateMenuOpen(false);
    notify(`Loaded ${validIds.length} saved favorite movements.`, 'sage');
  };

  const handleAddFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    addArchiveFolder(clean);
    updateDraft((prev) => ({ ...prev, folder: clean }));
    setNewFolderName('');
    setAddingFolder(false);
  };

  const commitTags = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    updateDraft((prev) => {
      const existingLower = new Set(prev.tags.map((t) => t.toLowerCase()));
      const next = [...prev.tags];
      for (const item of incoming) {
        if (next.length >= 10) break;
        if (!existingLower.has(item.toLowerCase())) {
          existingLower.add(item.toLowerCase());
          next.push(item.slice(0, 28));
        }
      }
      return { ...prev, tags: next };
    });
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    updateDraft((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
  };

  const handleAddExercise = (exercise: Exercise) => {
    const block: CustomWorkoutBlock = {
      id: makeId('blk'),
      kind: 'exercise',
      exerciseId: exercise.id,
      phase: exercise.phase,
      durationSec: exercise.durationSec,
      restAfterSec: draft.defaultRestSec,
      difficulty: draft.defaultDifficulty,
      sideOverride: 'auto',
    };
    updateDraft((prev) => ({
      ...prev,
      blocks: [...prev.blocks, block],
    }));
    setConfirmClear(false);
    setJustAddedId(exercise.id);
    if (justAddedTimerRef.current !== null) window.clearTimeout(justAddedTimerRef.current);
    justAddedTimerRef.current = window.setTimeout(() => setJustAddedId(null), 700);
  };

  const handleAddRestPreset = (preset: (typeof REST_PRESETS)[number]) => {
    const lastPhase: BlockPhase = draft.blocks[draft.blocks.length - 1]?.phase ?? 'main';
    const block: CustomWorkoutBlock = {
      id: makeId('blk'),
      kind: 'rest',
      phase: lastPhase,
      label: preset.label,
      durationSec: preset.durationSec,
      note: preset.note,
    };
    updateDraft((prev) => ({
      ...prev,
      blocks: [...prev.blocks, block],
    }));
    setConfirmClear(false);
    setRestMenuOpen(false);
    notify(`Added "${preset.label}" pause (${preset.durationSec}s).`, 'sage');
  };

  const updateBlock = (blockId: string, updater: (block: CustomWorkoutBlock) => CustomWorkoutBlock) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((block) => (block.id === blockId ? updater(block) : block)),
    }));
  };

  const handleDuplicateBlock = (index: number) => {
    const source = draft.blocks[index];
    if (!source) return;
    const copy: CustomWorkoutBlock = { ...source, id: makeId('blk') };
    updateDraft((prev) => {
      const next = [...prev.blocks];
      next.splice(index + 1, 0, copy);
      return { ...prev, blocks: next };
    });
  };

  const handleRemoveBlock = (blockId: string) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((block) => block.id !== blockId),
    }));
    setExpandedBlockIds((prev) => prev.filter((id) => id !== blockId));
  };

  const handleMoveBlockBy = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.blocks.length) return;
    updateDraft((prev) => {
      const next = [...prev.blocks];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const handleReorderToSlot = (sourceId: string, insertIndex: number) => {
    updateDraft((prev) => {
      const fromIndex = prev.blocks.findIndex((b) => b.id === sourceId);
      if (fromIndex === -1) return prev;
      if (insertIndex === fromIndex || insertIndex === fromIndex + 1) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return prev;
      const adjusted = fromIndex < insertIndex ? insertIndex - 1 : insertIndex;
      next.splice(adjusted, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const handleToggleExpandBlock = (blockId: string) => {
    setExpandedBlockIds((prev) =>
      prev.includes(blockId) ? prev.filter((id) => id !== blockId) : [...prev, blockId],
    );
  };

  const handleSwapSafe = (blockId: string, currentExercise: Exercise) => {
    const usedIds = draft.blocks
      .filter((b): b is Extract<CustomWorkoutBlock, { kind: 'exercise' }> => b.kind === 'exercise')
      .map((b) => b.exerciseId);
    const substitutes = findBestSubstitutes(currentExercise, ALL_EXERCISES, user.contraindications, usedIds, 1);
    const replacement = substitutes[0];
    if (!replacement) {
      notify('No unused safe substitute matched right now — try picking another from the library.', 'clay');
      return;
    }
    updateBlock(blockId, (block) => {
      if (block.kind !== 'exercise') return block;
      return {
        ...block,
        exerciseId: replacement.id,
        durationSec: replacement.durationSec,
        sideOverride: 'auto',
        note: block.note ? block.note : `Swapped from ${currentExercise.title} for your safety profile.`,
      };
    });
    notify(`Swapped "${currentExercise.title}" for "${replacement.title}".`, 'sage');
  };

  const handleAutoFixAll = () => {
    const result = autoFixCustomWorkout(draft.blocks, user.contraindications);
    if (result.replacedCount === 0) {
      notify('Could not find automatic substitutes for the remaining guarded movements.', 'clay');
      return;
    }
    updateDraft((prev) => ({ ...prev, blocks: result.blocks }));
    notify(
      `Replaced ${result.replacedCount} guarded ${result.replacedCount === 1 ? 'movement' : 'movements'} with safe alternatives.`,
      'sage',
    );
  };

  const handleApplyDefaultRestToAll = () => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((block, idx) => {
        if (block.kind !== 'exercise') return block;
        return {
          ...block,
          restAfterSec: idx === prev.blocks.length - 1 ? 0 : prev.defaultRestSec,
        };
      }),
    }));
    notify(`Updated rest between exercises to ${draft.defaultRestSec}s.`);
  };

  const handleCopyShareLink = async () => {
    if (draft.blocks.length === 0) {
      notify('Add at least one movement before copying a share link.', 'clay');
      return;
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}#workout=${encodeWorkoutShareCode(draft)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      if (shareCopiedTimerRef.current !== null) window.clearTimeout(shareCopiedTimerRef.current);
      shareCopiedTimerRef.current = window.setTimeout(() => setShareCopied(false), 2400);
      notify('Share link copied to clipboard.', 'sage');
    } catch {
      setShareFallbackUrl(shareUrl);
    }
  };

  const handleFallbackSelectCopy = () => {
    const input = shareInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
    try {
      document.execCommand('copy');
      notify('Share link copied.', 'sage');
    } catch {
      notify('Link selected — press Ctrl+C or Cmd+C to copy.');
    }
  };

  const handleExportJson = () => {
    const payload = {
      ...draft,
      title: draft.title.trim() || 'Untitled Custom Workout',
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slugifyFilename(payload.title)}.stillform-workout.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(`Exported "${payload.title}" as JSON.`, 'sage');
  };

  const handleFocusPicker = () => {
    pickerSearchRef.current?.scrollIntoView({ behavior: user.accessibility.reducedMotion ? 'auto' : 'smooth', block: 'center' });
    pickerSearchRef.current?.focus({ preventScroll: true });
  };

  const handleResetPickerFilters = () => {
    setPickerSearch('');
    setPickerHub('all');
    setPickerModality('all');
    setShowGuarded(false);
    setVisibleCount(PAGE_SIZE);
  };

  const draggedIndex = draggedBlockId ? draft.blocks.findIndex((b) => b.id === draggedBlockId) : -1;
  const shouldShowDropLineAt = (slotIndex: number) =>
    draggedIndex !== -1 &&
    dropInsertIndex === slotIndex &&
    slotIndex !== draggedIndex &&
    slotIndex !== draggedIndex + 1;

  return (
    <div className="maker-page animate-in">
      {/* 1. Top Editorial Header */}
      <header className="maker-header">
        <div className="maker-header-copy">
          <div className="maker-eyebrow-row">
            <p className="eyebrow">Workout Maker · Saved locally &amp; offline-ready</p>
            {justSaved && (
              <span className="tag tag-sage maker-status-pill" role="status">
                <Check size={12} aria-hidden="true" />
                Saved
              </span>
            )}
            {!justSaved && isDirty && hasAnyContent && (
              <span className="tag maker-status-pill">Unsaved edits</span>
            )}
          </div>
          <h1>{isEditingSaved ? 'Edit routine' : 'Create a custom routine'}</h1>
          <p className="maker-lead">
            {`Compose a bespoke sequence from ${ALL_EXERCISES.length} guided movements, mindful transitions, and spoken coaching cues—stored privately on this device.`}
          </p>
        </div>

        <div className="maker-header-actions" role="group" aria-label="Routine actions">
          <button
            id="maker-save-btn"
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
          >
            {justSaved ? <Check size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
            Save to Archive
          </button>
          <button
            id="maker-save-offline-btn"
            type="button"
            className="btn btn-sage"
            disabled={isSavingOffline}
            onClick={() => {
              void handleSaveOffline();
            }}
          >
            <Download size={16} aria-hidden="true" />
            {isSavingOffline ? 'Saving offline…' : 'Save & Offline'}
          </button>
          <button
            id="maker-play-btn"
            type="button"
            className="btn btn-dark"
            onClick={() => handlePlay(false)}
          >
            <Play size={16} aria-hidden="true" />
            Play now
          </button>
          <button
            id="maker-play-eyesfree-btn"
            type="button"
            className="btn btn-secondary"
            onClick={() => handlePlay(true)}
          >
            <EyeOff size={16} aria-hidden="true" />
            Eyes-free
          </button>
        </div>
      </header>

      {/* Live Architectural Preview Banner */}
      <section className="maker-banner" aria-label="Live routine preview">
        <div className="maker-banner-media">
          <img src={coverSrc} alt={`${coverLabel} routine cover`} />
          <span className="maker-banner-hub">{HUB_META[draft.hub].shortTitle}</span>
        </div>

        <div className="maker-banner-body">
          <div className="maker-banner-pills">
            <span className="tag">
              <FolderOpen size={12} aria-hidden="true" />
              {draft.folder.trim() || defaultFolder}
            </span>
            <span className="tag tabular">
              {draft.blocks.length === 0 ? '0:00' : formatClock(analysis.totalSec)}
            </span>
            <span className="tag tag-sage tabular">
              {`${analysis.uniqueMuscleCount} / 57 muscles`}
            </span>
            {draft.eyesFreeRecommended && (
              <span className="tag tag-accent">
                <EyeOff size={12} aria-hidden="true" />
                Eyes-free
              </span>
            )}
            {isOfflineCached && (
              <span className="tag tag-sage">
                <Check size={12} aria-hidden="true" />
                Offline cached
              </span>
            )}
          </div>

          <h2 className={`maker-banner-title ${draft.title.trim() ? '' : 'is-placeholder'}`}>
            {draft.title.trim() || 'Untitled studio routine'}
          </h2>
          <p className="maker-banner-sub">
            {draft.description.trim() ||
              `${analysis.exerciseCount} ${analysis.exerciseCount === 1 ? 'movement' : 'movements'} · ${analysis.customRestCount} ${analysis.customRestCount === 1 ? 'pause' : 'pauses'} · ${soundscapeLabel}`}
          </p>
        </div>

        <div className="maker-banner-tools">
          {draft.blocks.length > 0 && (
            <div className="maker-popover-anchor" ref={templateMenuRef}>
              <button
                id="maker-load-template-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                aria-expanded={templateMenuOpen}
                aria-haspopup="menu"
                onClick={() => setTemplateMenuOpen((open) => !open)}
              >
                <LayoutTemplate size={14} aria-hidden="true" />
                Load template
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              {templateMenuOpen && (
                <div className="maker-popover maker-popover-right" role="menu" aria-label="Quick start templates">
                  <p className="maker-popover-note">Replaces current steps in this draft</p>
                  {MAKER_QUICK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      role="menuitem"
                      className="maker-popover-item"
                      onClick={() => handleApplyTemplate(tpl.id)}
                    >
                      <strong>{tpl.label}</strong>
                      <span>{`${HUB_META[tpl.hub].shortTitle} · ${tpl.exerciseIds.length} moves`}</span>
                    </button>
                  ))}
                  {user.favoriteExerciseIds.length > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      className="maker-popover-item is-accent"
                      onClick={handleStartFromFavorites}
                    >
                      <strong>Start from Favorites</strong>
                      <span>{`${Math.min(16, user.favoriteExerciseIds.length)} saved movements`}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {(hasAnyContent || isEditingSaved) && (
            <button
              id="maker-new-blank-btn"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleNewBlank}
            >
              <FilePlus2 size={14} aria-hidden="true" />
              New blank
            </button>
          )}
        </div>
      </section>

      {/* Quick Start Strip when empty */}
      {draft.blocks.length === 0 && (
        <section className="maker-quickstart" aria-labelledby="maker-quickstart-heading">
          <div className="maker-quickstart-head">
            <div>
              <p className="eyebrow">Quick start</p>
              <h2 id="maker-quickstart-heading">Begin with a one-tap template</h2>
            </div>
            <button type="button" className="btn-link" onClick={handleFocusPicker}>
              Start blank below
              <ArrowDown size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="maker-template-grid">
            {MAKER_QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className="maker-template-card"
                onClick={() => handleApplyTemplate(tpl.id)}
              >
                <div className="maker-template-thumb">
                  <img src={getCoverSrc(tpl.coverKey)} alt="" loading="lazy" />
                  <span className="maker-template-count tabular">{`${tpl.exerciseIds.length} moves`}</span>
                </div>
                <div className="maker-template-body">
                  <strong>{tpl.label}</strong>
                  <span>{tpl.summary}</span>
                  <div className="maker-template-meta">
                    <span>{HUB_META[tpl.hub].shortTitle}</span>
                    {tpl.eyesFree && <span>· Eyes-free</span>}
                  </div>
                </div>
              </button>
            ))}

            {user.favoriteExerciseIds.length > 0 && (
              <button
                type="button"
                className="maker-template-card is-favorites"
                onClick={handleStartFromFavorites}
              >
                <div className="maker-template-fav-art" aria-hidden="true">
                  <Heart size={24} />
                </div>
                <div className="maker-template-body">
                  <strong>Start from Favorites</strong>
                  <span>{`Queue ${Math.min(16, user.favoriteExerciseIds.length)} of your hearted movements into a custom flow.`}</span>
                  <div className="maker-template-meta">
                    <span>{`${user.favoriteExerciseIds.length} saved`}</span>
                  </div>
                </div>
              </button>
            )}
          </div>
        </section>
      )}

      {/* 2. Metadata & Atmosphere Controls */}
      <section className="maker-meta surface" aria-label="Routine details and atmosphere">
        <div className="maker-meta-primary">
          <div className="field">
            <label htmlFor="maker-title-input">Routine title</label>
            <input
              id="maker-title-input"
              type="text"
              className="input maker-title-field"
              maxLength={90}
              placeholder="e.g. Morning Glow & Jawline Sculpt"
              value={draft.title}
              onChange={(e) => {
                const value = e.target.value;
                updateDraft((prev) => ({ ...prev, title: value }));
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="maker-desc-input">Intention / description</label>
            <input
              id="maker-desc-input"
              type="text"
              className="input"
              maxLength={220}
              placeholder="e.g. Feather-light lymphatic wake-up and soft jaw release"
              value={draft.description}
              onChange={(e) => {
                const value = e.target.value;
                updateDraft((prev) => ({ ...prev, description: value }));
              }}
            />
          </div>

          <button
            type="button"
            className="btn btn-soft btn-sm maker-meta-toggle"
            aria-expanded={metaExpanded}
            aria-controls="maker-meta-details"
            onClick={() => setMetaExpanded((open) => !open)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            {metaExpanded ? 'Hide atmosphere' : 'Atmosphere & cover'}
            {metaExpanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
          </button>
        </div>

        {!metaExpanded && (
          <p className="maker-meta-collapsed-summary">
            {`${HUB_META[draft.hub].shortTitle} · ${draft.folder || defaultFolder} · ${soundscapeLabel} · ${draft.defaultDifficulty} · ${draft.defaultRestSec}s rest · Cover: ${coverLabel}`}
          </p>
        )}

        {metaExpanded && (
          <div id="maker-meta-details" className="maker-meta-details">
            <div className="maker-meta-grid">
              <div className="field">
                <label htmlFor="maker-hub-select">Category hub</label>
                <select
                  id="maker-hub-select"
                  className="select"
                  value={draft.hub}
                  onChange={(e) => {
                    const hub = e.target.value as CategoryHub;
                    updateDraft((prev) => ({ ...prev, hub }));
                  }}
                >
                  {HUB_ORDER.map((hub) => (
                    <option key={hub} value={hub}>
                      {HUB_META[hub].shortTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <div className="maker-label-row">
                  <label htmlFor="maker-folder-select">Archive folder</label>
                  <button
                    type="button"
                    className="maker-inline-action"
                    onClick={() => setAddingFolder((open) => !open)}
                  >
                    <FolderPlus size={13} aria-hidden="true" />
                    {addingFolder ? 'Cancel' : '+ New folder'}
                  </button>
                </div>
                {addingFolder ? (
                  <div className="maker-new-folder-row">
                    <input
                      id="maker-new-folder-input"
                      type="text"
                      className="input"
                      maxLength={40}
                      placeholder="Folder name…"
                      aria-label="New folder name"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFolder();
                        } else if (e.key === 'Escape') {
                          setAddingFolder(false);
                          setNewFolderName('');
                        }
                      }}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAddFolder}>
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    id="maker-folder-select"
                    className="select"
                    value={draft.folder}
                    onChange={(e) => {
                      const folder = e.target.value;
                      updateDraft((prev) => ({ ...prev, folder }));
                    }}
                  >
                    {folderOptions.map((folder) => (
                      <option key={folder} value={folder}>
                        {folder}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="field">
                <label htmlFor="maker-soundscape-select">Ambient soundscape</label>
                <select
                  id="maker-soundscape-select"
                  className="select"
                  value={draft.soundscape ?? 'warm_linen'}
                  onChange={(e) => {
                    const soundscape = e.target.value as SoundscapeId;
                    updateDraft((prev) => ({ ...prev, soundscape }));
                  }}
                >
                  {SOUNDSCAPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {`${opt.label} — ${opt.detail}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="maker-difficulty-select">Default difficulty</label>
                <select
                  id="maker-difficulty-select"
                  className="select"
                  value={draft.defaultDifficulty}
                  onChange={(e) => {
                    const defaultDifficulty = e.target.value as DifficultyLevel;
                    updateDraft((prev) => ({ ...prev, defaultDifficulty }));
                  }}
                >
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <div className="maker-label-row">
                  <label htmlFor="maker-default-rest-select">Default rest (s)</label>
                  {analysis.exerciseCount > 0 && (
                    <button type="button" className="maker-inline-action" onClick={handleApplyDefaultRestToAll}>
                      Apply to steps
                    </button>
                  )}
                </div>
                <select
                  id="maker-default-rest-select"
                  className="select tabular"
                  value={draft.defaultRestSec}
                  onChange={(e) => {
                    const defaultRestSec = Number(e.target.value);
                    updateDraft((prev) => ({ ...prev, defaultRestSec }));
                  }}
                >
                  {REST_AFTER_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec === 0 ? '0s (continuous)' : `${sec}s`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="maker-switch-cell">
                <div>
                  <span className="field-label" id="maker-eyesfree-label">
                    Eyes-free bed mode
                  </span>
                  <span className="maker-switch-hint">Recommended for audio-only playback</span>
                </div>
                <button
                  id="maker-eyesfree-switch"
                  type="button"
                  role="switch"
                  aria-checked={draft.eyesFreeRecommended}
                  aria-labelledby="maker-eyesfree-label"
                  className="switch"
                  onClick={() =>
                    updateDraft((prev) => ({ ...prev, eyesFreeRecommended: !prev.eyesFreeRecommended }))
                  }
                />
              </div>
            </div>

            <div className="maker-tags-row">
              <div className="field">
                <label htmlFor="maker-tags-input">{`Tags (${draft.tags.length} / 10)`}</label>
                <div className="maker-tag-editor">
                  {draft.tags.map((tag) => (
                    <span key={tag} className="tag maker-tag-pill">
                      <span>{tag}</span>
                      <button
                        type="button"
                        className="maker-tag-remove"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => handleRemoveTag(tag)}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                  {draft.tags.length < 10 && (
                    <input
                      id="maker-tags-input"
                      type="text"
                      className="maker-tag-input"
                      maxLength={32}
                      placeholder={draft.tags.length === 0 ? 'Add tag (Enter or comma)…' : 'Add tag…'}
                      value={tagInput}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value.includes(',')) {
                          commitTags(value);
                        } else {
                          setTagInput(value);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          commitTags(tagInput);
                        } else if (e.key === 'Backspace' && tagInput === '' && draft.tags.length > 0) {
                          handleRemoveTag(draft.tags[draft.tags.length - 1]);
                        }
                      }}
                      onBlur={() => {
                        if (tagInput.trim()) commitTags(tagInput);
                      }}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="maker-cover-field">
              <div className="maker-label-row">
                <span className="field-label">Cover mood</span>
                <span className="maker-switch-hint">{coverLabel}</span>
              </div>
              <div className="maker-cover-strip" role="group" aria-label="Choose cover mood photo">
                {COVER_OPTIONS.map((opt) => {
                  const active = draft.coverKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`maker-cover-option ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateDraft((prev) => ({ ...prev, coverKey: opt.key }))}
                    >
                      <span className="maker-cover-thumb">
                        <img src={MEDIA[opt.key]} alt="" loading="lazy" />
                        {active && (
                          <span className="maker-cover-check" aria-hidden="true">
                            <Check size={12} />
                          </span>
                        )}
                      </span>
                      <span className="maker-cover-label">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. Two-Column Studio Workspace */}
      <div className="maker-workspace">
        {/* Left: Smart Exercise Picker */}
        <aside className="maker-picker surface" aria-labelledby="maker-picker-heading">
          <div className="maker-picker-head">
            <div className="row-between">
              <h2 id="maker-picker-heading" className="maker-pane-title">
                Movement library
              </h2>
              <span className="tag tabular">
                {`${filteredExercises.length} of ${ALL_EXERCISES.length}`}
              </span>
            </div>

            <div className="search-wrap maker-search-wrap">
              <Search size={16} aria-hidden="true" />
              <input
                ref={pickerSearchRef}
                id="maker-picker-search"
                type="search"
                className="input"
                placeholder={`Search ${ALL_EXERCISES.length} moves, zones, or muscles…`}
                value={pickerSearch}
                onChange={(e) => {
                  setPickerSearch(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
              />
              {pickerSearch && (
                <button
                  type="button"
                  className="maker-search-clear"
                  aria-label="Clear movement search"
                  onClick={() => {
                    setPickerSearch('');
                    setVisibleCount(PAGE_SIZE);
                    pickerSearchRef.current?.focus();
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="maker-hub-chips" role="group" aria-label="Filter by category hub">
              {(
                [
                  ['all', 'All'],
                  ['facial', 'Facial'],
                  ['bed', 'Bed'],
                  ['chair', 'Chair'],
                  ['yoga', 'Yoga'],
                  ['saved', user.favoriteExerciseIds.length > 0 ? `Saved (${user.favoriteExerciseIds.length})` : 'Saved'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`chip maker-hub-chip ${pickerHub === id ? 'selected' : ''}`}
                  aria-pressed={pickerHub === id}
                  onClick={() => {
                    setPickerHub(id);
                    setPickerModality('all');
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="maker-picker-subfilters">
              <select
                id="maker-modality-select"
                className="select maker-select-compact"
                aria-label="Filter by modality"
                value={pickerModality}
                onChange={(e) => {
                  setPickerModality(e.target.value as 'all' | Modality);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                <option value="all">All modalities</option>
                {availableModalities.map((mod) => (
                  <option key={mod} value={mod}>
                    {MODALITY_LABELS[mod]}
                  </option>
                ))}
              </select>

              <label className="maker-check">
                <input
                  id="maker-show-guarded-checkbox"
                  type="checkbox"
                  checked={showGuarded}
                  onChange={(e) => {
                    setShowGuarded(e.target.checked);
                    setVisibleCount(PAGE_SIZE);
                  }}
                />
                <span>
                  {hiddenGuardedCount > 0 && !showGuarded
                    ? `Show guarded moves (${hiddenGuardedCount})`
                    : 'Show guarded moves'}
                </span>
              </label>
            </div>
          </div>

          <div className="maker-picker-list" role="region" aria-label="Available movements">
            {visibleExercises.length === 0 ? (
              <div className="maker-picker-empty">
                <p>No movements match your current filters.</p>
                {hiddenGuardedCount > 0 && !showGuarded && (
                  <p className="maker-picker-empty-sub">
                    {`${hiddenGuardedCount} matching ${hiddenGuardedCount === 1 ? 'movement is' : 'movements are'} hidden by your active safety guardrails.`}
                  </p>
                )}
                <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetPickerFilters}>
                    Reset filters
                  </button>
                  {hiddenGuardedCount > 0 && !showGuarded && (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => {
                        setShowGuarded(true);
                        setVisibleCount(PAGE_SIZE);
                      }}
                    >
                      Show guarded
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {visibleExercises.map((ex) => {
                  const safety = safetyByExerciseId.get(ex.id);
                  const isGuarded = Boolean(safety && !safety.safe);
                  const countInDraft = blockCountsByExerciseId.get(ex.id) ?? 0;
                  const wasJustAdded = justAddedId === ex.id;
                  const durationText = ex.sideMode === 'bilateral' ? `${ex.durationSec}s / side` : `${ex.durationSec}s`;

                  return (
                    <div key={ex.id} className={`maker-picker-row ${isGuarded ? 'is-guarded' : ''}`}>
                      <div className="maker-picker-info">
                        <div className="maker-picker-title-row">
                          <span className="maker-picker-title">{ex.title}</span>
                          {countInDraft > 0 && (
                            <span className="maker-count-dot tabular" aria-label={`Added ${countInDraft} times`}>
                              {`×${countInDraft}`}
                            </span>
                          )}
                        </div>
                        <div className="maker-picker-meta">
                          <span>{MODALITY_LABELS[ex.modality]}</span>
                          <span>·</span>
                          <span className="tabular">{durationText}</span>
                          {isGuarded && (
                            <span className="tag tag-amber maker-mini-tag" title={safety?.reason}>
                              <ShieldAlert size={11} aria-hidden="true" />
                              Guarded
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="maker-picker-actions">
                        <button
                          type="button"
                          className="maker-icon-btn"
                          aria-label={`Inspect ${ex.title}`}
                          title="Inspect movement"
                          onClick={() => setInspectedExercise(ex)}
                        >
                          <Info size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm maker-add-btn ${wasJustAdded ? 'btn-sage' : 'btn-soft'}`}
                          aria-label={`Add ${ex.title}`}
                          onClick={() => handleAddExercise(ex)}
                        >
                          {wasJustAdded ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                          {wasJustAdded ? 'Added' : 'Add'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {remainingExercises > 0 && (
                  <div className="maker-picker-more">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    >
                      {`Load more (${Math.min(PAGE_SIZE, remainingExercises)} of ${remainingExercises} left)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="maker-picker-foot" ref={restMenuRef}>
            {restMenuOpen && (
              <div className="maker-rest-tray" role="menu" aria-label="Rest and transition presets">
                <p className="maker-popover-note">Insert a calm transition block</p>
                {REST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitem"
                    className="maker-rest-preset"
                    onClick={() => handleAddRestPreset(preset)}
                  >
                    <Wind size={14} aria-hidden="true" />
                    <span className="maker-rest-preset-label">{preset.label}</span>
                    <span className="tag tag-sage tabular">{`${preset.durationSec}s`}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              id="maker-add-rest-btn"
              type="button"
              className="btn btn-sage maker-add-rest-btn"
              aria-expanded={restMenuOpen}
              aria-haspopup="menu"
              onClick={() => setRestMenuOpen((open) => !open)}
            >
              <Plus size={16} aria-hidden="true" />
              Add Rest / Transition
              {restMenuOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronUp size={15} aria-hidden="true" />}
            </button>
          </div>
        </aside>

        {/* Right: Interactive Block Timeline */}
        <section className="maker-timeline surface" aria-labelledby="maker-timeline-heading">
          <div className="maker-timeline-head">
            <div>
              <h2 id="maker-timeline-heading" className="maker-pane-title">
                Routine sequence
              </h2>
              <p className="maker-timeline-sub tabular">
                {draft.blocks.length === 0
                  ? 'Drag blocks or use arrow controls to order your flow'
                  : `${draft.blocks.length} ${draft.blocks.length === 1 ? 'block' : 'blocks'} · ${analysis.expandedStepCount} ${analysis.expandedStepCount === 1 ? 'timed step' : 'timed steps'} · ${formatClock(analysis.totalSec)}`}
              </p>
            </div>

            {draft.blocks.length > 0 && (
              <div className="maker-timeline-tools">
                {user.contraindications.length > 0 && analysis.blockedCount === 0 && (
                  <span className="tag tag-sage">
                    <ShieldCheck size={13} aria-hidden="true" />
                    All guardrails clear
                  </span>
                )}
                {confirmClear ? (
                  <div className="maker-confirm-row">
                    <button
                      type="button"
                      className="btn btn-danger-soft btn-sm"
                      onClick={() => {
                        updateDraft((prev) => ({ ...prev, blocks: [] }));
                        setExpandedBlockIds([]);
                        setConfirmClear(false);
                        notify('Cleared all blocks from this draft.');
                      }}
                    >
                      Clear sequence
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmClear(true)}
                  >
                    Clear all
                  </button>
                )}
              </div>
            )}
          </div>

          {analysis.blockedCount > 0 && (
            <div className="maker-safety-banner" role="alert">
              <div className="maker-safety-copy">
                <ShieldAlert size={19} aria-hidden="true" />
                <div>
                  <strong>
                    {`${analysis.blockedCount} ${analysis.blockedCount === 1 ? 'movement conflicts' : 'movements conflict'} with your active safety guardrails`}
                  </strong>
                  <span>
                    Swap individual moves below or replace them all with gentle, profile-matched substitutes.
                  </span>
                </div>
              </div>
              <button
                id="maker-autofix-btn"
                type="button"
                className="btn btn-sage btn-sm"
                onClick={handleAutoFixAll}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Auto-fix all safely
              </button>
            </div>
          )}

          {draft.blocks.length === 0 ? (
            <div className="maker-timeline-empty">
              <div className="maker-empty-mark" aria-hidden="true">
                <Wind size={24} />
              </div>
              <h3>Your studio canvas is ready</h3>
              <p>
                Tap <strong>Add</strong> on any movement in the library, insert a transition pause for oil slip or water, or pick a quick-start template above.
              </p>
              <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleFocusPicker}>
                  <Search size={14} aria-hidden="true" />
                  Browse library
                </button>
                <button
                  type="button"
                  className="btn btn-sage btn-sm"
                  onClick={() => handleAddRestPreset(REST_PRESETS[2])}
                >
                  <Plus size={14} aria-hidden="true" />
                  Start with 4-6 breath
                </button>
              </div>
            </div>
          ) : (
            <ol
              className="maker-block-list"
              onDragOver={(e) => {
                if (!draggedBlockId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (e.target === e.currentTarget) {
                  setDropInsertIndex(draft.blocks.length);
                }
              }}
              onDrop={(e) => {
                const sourceId = draggedBlockId ?? e.dataTransfer.getData('text/plain');
                if (!sourceId) return;
                e.preventDefault();
                if (dropInsertIndex !== null) {
                  handleReorderToSlot(sourceId, dropInsertIndex);
                }
                setDraggedBlockId(null);
                setDropInsertIndex(null);
              }}
            >
              {draft.blocks.map((block, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === draft.blocks.length - 1;
                const isDragging = draggedBlockId === block.id;
                const isExpanded = expandedSet.has(block.id);

                const handleGripDragStart = (e: React.DragEvent<HTMLDivElement>) => {
                  setDraggedBlockId(block.id);
                  setDropInsertIndex(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', block.id);
                  const rowEl = blockRefs.current[block.id];
                  if (rowEl && typeof e.dataTransfer.setDragImage === 'function') {
                    e.dataTransfer.setDragImage(rowEl, 28, 24);
                  }
                };

                const handleDragEnd = () => {
                  setDraggedBlockId(null);
                  setDropInsertIndex(null);
                };

                const handleItemDragOver = (e: React.DragEvent<HTMLLIElement>) => {
                  if (!draggedBlockId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const insertAt = e.clientY < rect.top + rect.height / 2 ? idx : idx + 1;
                  if (dropInsertIndex !== insertAt) setDropInsertIndex(insertAt);
                };

                if (block.kind === 'rest') {
                  return (
                    <li
                      key={block.id}
                      ref={(el) => {
                        blockRefs.current[block.id] = el;
                      }}
                      className={`maker-block is-rest ${isDragging ? 'is-dragging' : ''} ${shouldShowDropLineAt(idx) ? 'drop-before' : ''} ${isLast && shouldShowDropLineAt(draft.blocks.length) ? 'drop-after' : ''}`}
                      onDragOver={handleItemDragOver}
                    >
                      <div className="maker-block-top">
                        <div className="maker-block-lead">
                          <div
                            className="maker-grip"
                            draggable
                            title="Drag to reorder"
                            aria-hidden="true"
                            onDragStart={handleGripDragStart}
                            onDragEnd={handleDragEnd}
                          >
                            <GripVertical size={16} />
                          </div>
                          <span className="step-index maker-step-rest tabular">{idx + 1}</span>

                          <div className="maker-block-main">
                            <div className="maker-block-heading-row">
                              <select
                                className={`maker-phase-select phase-${block.phase}`}
                                aria-label={`Phase for step ${idx + 1}`}
                                value={block.phase}
                                onChange={(e) => {
                                  const phase = e.target.value as BlockPhase;
                                  updateBlock(block.id, (b) => ({ ...b, phase }));
                                }}
                              >
                                {PHASE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <span className="tag tag-sage maker-mini-tag">
                                <Wind size={11} aria-hidden="true" />
                                Pause
                              </span>
                            </div>

                            <input
                              type="text"
                              className="maker-rest-label-input"
                              maxLength={80}
                              placeholder="e.g. Apply evening oil & dim lamp"
                              aria-label={`Transition label for step ${idx + 1}`}
                              value={block.label}
                              onChange={(e) => {
                                const label = e.target.value;
                                updateBlock(block.id, (b) => (b.kind === 'rest' ? { ...b, label } : b));
                              }}
                            />

                            {!isExpanded && block.note?.trim() && (
                              <p className="maker-note-preview">{block.note}</p>
                            )}
                          </div>
                        </div>

                        <div className="maker-block-actions">
                          <button
                            type="button"
                            className="maker-icon-btn"
                            disabled={isFirst}
                            aria-label={`Move ${block.label || 'pause'} up`}
                            title="Move up"
                            onClick={() => handleMoveBlockBy(idx, -1)}
                          >
                            <ArrowUp size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="maker-icon-btn"
                            disabled={isLast}
                            aria-label={`Move ${block.label || 'pause'} down`}
                            title="Move down"
                            onClick={() => handleMoveBlockBy(idx, 1)}
                          >
                            <ArrowDown size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="maker-icon-btn"
                            aria-label={`Duplicate ${block.label || 'pause'}`}
                            title="Duplicate"
                            onClick={() => handleDuplicateBlock(idx)}
                          >
                            <Copy size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="maker-icon-btn is-danger"
                            aria-label={`Remove ${block.label || 'pause'}`}
                            title="Remove"
                            onClick={() => handleRemoveBlock(block.id)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="maker-block-controls">
                        <div className="maker-control-group">
                          <span className="maker-control-label">Duration</span>
                          <div className="maker-stepper">
                            <button
                              type="button"
                              className="maker-step-btn"
                              aria-label={`Decrease pause ${idx + 1} by 5 seconds`}
                              onClick={() =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  durationSec: clampSeconds(b.durationSec - 5, 5),
                                }))
                              }
                            >
                              <Minus size={13} aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              className="maker-step-input tabular"
                              min={5}
                              max={600}
                              step={5}
                              aria-label={`Duration in seconds for pause ${idx + 1}`}
                              value={block.durationSec}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (Number.isFinite(parsed) && parsed > 0) {
                                  updateBlock(block.id, (b) => ({ ...b, durationSec: Math.min(600, Math.round(parsed)) }));
                                }
                              }}
                              onBlur={() =>
                                updateBlock(block.id, (b) => ({ ...b, durationSec: clampSeconds(b.durationSec, 5) }))
                              }
                            />
                            <span className="maker-step-unit" aria-hidden="true">s</span>
                            <button
                              type="button"
                              className="maker-step-btn"
                              aria-label={`Increase pause ${idx + 1} by 5 seconds`}
                              onClick={() =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  durationSec: clampSeconds(b.durationSec + 5, 5),
                                }))
                              }
                            >
                              <Plus size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          className={`maker-cue-toggle ${isExpanded || block.note?.trim() ? 'is-active' : ''}`}
                          aria-expanded={isExpanded}
                          onClick={() => handleToggleExpandBlock(block.id)}
                        >
                          <SlidersHorizontal size={13} aria-hidden="true" />
                          {block.note?.trim() ? 'Edit spoken note' : 'Add spoken note'}
                          {isExpanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="maker-block-drawer">
                          <div className="field">
                            <label htmlFor={`maker-note-${block.id}`}>
                              Spoken transition note · Read aloud in Eyes-Free mode
                            </label>
                            <textarea
                              id={`maker-note-${block.id}`}
                              className="textarea maker-note-textarea"
                              maxLength={200}
                              placeholder="Optional calm reminder read aloud during this pause…"
                              value={block.note ?? ''}
                              onChange={(e) => {
                                const note = e.target.value;
                                updateBlock(block.id, (b) => ({ ...b, note }));
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </li>
                  );
                }

                const exercise = EXERCISE_MAP[block.exerciseId];
                if (!exercise) {
                  return (
                    <li key={block.id} className="maker-block is-missing">
                      <div className="row-between">
                        <span>{`Movement unavailable (${block.exerciseId})`}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleRemoveBlock(block.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                }

                const safety = safetyByExerciseId.get(exercise.id);
                const isGuarded = Boolean(safety && !safety.safe);
                const bilateral = isBilateralBlock(exercise, block.sideOverride);
                const hasCustomCue =
                  Boolean(block.note?.trim()) ||
                  block.difficulty !== draft.defaultDifficulty ||
                  block.sideOverride !== 'auto';

                return (
                  <li
                    key={block.id}
                    ref={(el) => {
                      blockRefs.current[block.id] = el;
                    }}
                    className={`maker-block ${isGuarded ? 'is-guarded' : ''} ${isDragging ? 'is-dragging' : ''} ${shouldShowDropLineAt(idx) ? 'drop-before' : ''} ${isLast && shouldShowDropLineAt(draft.blocks.length) ? 'drop-after' : ''}`}
                    onDragOver={handleItemDragOver}
                  >
                    <div className="maker-block-top">
                      <div className="maker-block-lead">
                        <div
                          className="maker-grip"
                          draggable
                          title="Drag to reorder"
                          aria-hidden="true"
                          onDragStart={handleGripDragStart}
                          onDragEnd={handleDragEnd}
                        >
                          <GripVertical size={16} />
                        </div>
                        <span className="step-index tabular">{idx + 1}</span>

                        <div className="maker-block-main">
                          <div className="maker-block-heading-row">
                            <select
                              className={`maker-phase-select phase-${block.phase}`}
                              aria-label={`Phase for ${exercise.title}`}
                              value={block.phase}
                              onChange={(e) => {
                                const phase = e.target.value as BlockPhase;
                                updateBlock(block.id, (b) => ({ ...b, phase }));
                              }}
                            >
                              {PHASE_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              className="maker-block-title"
                              onClick={() => setInspectedExercise(exercise)}
                            >
                              {exercise.title}
                            </button>
                          </div>

                          <div className="maker-block-meta">
                            <span>{MODALITY_LABELS[exercise.modality]}</span>
                            <span>·</span>
                            <span>{describeBlockSide(exercise, block.sideOverride)}</span>
                            {block.difficulty !== 'standard' && (
                              <>
                                <span>·</span>
                                <span className="maker-cap">{block.difficulty}</span>
                              </>
                            )}
                            {exercise.slipRecommended && (
                              <span className="tag tag-accent maker-mini-tag">
                                <Droplets size={11} aria-hidden="true" />
                                Slip
                              </span>
                            )}
                          </div>

                          {isGuarded && (
                            <div className="maker-block-guard">
                              <span className="tag tag-amber maker-mini-tag" title={safety?.reason}>
                                <ShieldAlert size={11} aria-hidden="true" />
                                Guarded
                              </span>
                              <button
                                type="button"
                                className="maker-swap-btn"
                                onClick={() => handleSwapSafe(block.id, exercise)}
                              >
                                <RefreshCw size={12} aria-hidden="true" />
                                Swap safe
                              </button>
                              {safety?.reason && (
                                <span className="maker-guard-reason">{safety.reason}</span>
                              )}
                            </div>
                          )}

                          {!isExpanded && block.note?.trim() && (
                            <p className="maker-note-preview">{`“${block.note.trim()}”`}</p>
                          )}
                        </div>
                      </div>

                      <div className="maker-block-actions">
                        <button
                          type="button"
                          className="maker-icon-btn"
                          disabled={isFirst}
                          aria-label={`Move ${exercise.title} up`}
                          title="Move up"
                          onClick={() => handleMoveBlockBy(idx, -1)}
                        >
                          <ArrowUp size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="maker-icon-btn"
                          disabled={isLast}
                          aria-label={`Move ${exercise.title} down`}
                          title="Move down"
                          onClick={() => handleMoveBlockBy(idx, 1)}
                        >
                          <ArrowDown size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="maker-icon-btn"
                          aria-label={`Duplicate ${exercise.title}`}
                          title="Duplicate"
                          onClick={() => handleDuplicateBlock(idx)}
                        >
                          <Copy size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="maker-icon-btn is-danger"
                          aria-label={`Remove ${exercise.title}`}
                          title="Remove"
                          onClick={() => handleRemoveBlock(block.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="maker-block-controls">
                      <div className="maker-control-group">
                        <span className="maker-control-label">{bilateral ? 'Per side' : 'Duration'}</span>
                        <div className="maker-stepper">
                          <button
                            type="button"
                            className="maker-step-btn"
                            aria-label={`Decrease ${exercise.title} by 5 seconds`}
                            onClick={() =>
                              updateBlock(block.id, (b) => ({
                                ...b,
                                durationSec: clampSeconds(b.durationSec - 5, 10),
                              }))
                            }
                          >
                            <Minus size={13} aria-hidden="true" />
                          </button>
                          <input
                            type="number"
                            className="maker-step-input tabular"
                            min={10}
                            max={600}
                            step={5}
                            aria-label={`Duration in seconds for ${exercise.title}`}
                            value={block.durationSec}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (Number.isFinite(parsed) && parsed > 0) {
                                updateBlock(block.id, (b) => ({ ...b, durationSec: Math.min(600, Math.round(parsed)) }));
                              }
                            }}
                            onBlur={() =>
                              updateBlock(block.id, (b) => ({ ...b, durationSec: clampSeconds(b.durationSec, 10) }))
                            }
                          />
                          <span className="maker-step-unit" aria-hidden="true">s</span>
                          <button
                            type="button"
                            className="maker-step-btn"
                            aria-label={`Increase ${exercise.title} by 5 seconds`}
                            onClick={() =>
                              updateBlock(block.id, (b) => ({
                                ...b,
                                durationSec: clampSeconds(b.durationSec + 5, 10),
                              }))
                            }
                          >
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>
                        {bilateral && (
                          <span className="maker-bilateral-total tabular">
                            {`${block.durationSec * 2}s total`}
                          </span>
                        )}
                      </div>

                      <div className="maker-control-group">
                        <label className="maker-control-label" htmlFor={`maker-rest-${block.id}`}>
                          Rest after
                        </label>
                        <select
                          id={`maker-rest-${block.id}`}
                          className="maker-mini-select tabular"
                          value={block.restAfterSec}
                          onChange={(e) => {
                            const restAfterSec = Number(e.target.value);
                            updateBlock(block.id, (b) => (b.kind === 'exercise' ? { ...b, restAfterSec } : b));
                          }}
                        >
                          {REST_AFTER_OPTIONS.map((sec) => (
                            <option key={sec} value={sec}>
                              {`${sec}s`}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        className={`maker-cue-toggle ${isExpanded || hasCustomCue ? 'is-active' : ''}`}
                        aria-expanded={isExpanded}
                        onClick={() => handleToggleExpandBlock(block.id)}
                      >
                        <SlidersHorizontal size={13} aria-hidden="true" />
                        Customize cue
                        {isExpanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="maker-block-drawer">
                        <div className="maker-drawer-grid">
                          <div className="field">
                            <label htmlFor={`maker-diff-${block.id}`}>Difficulty tier</label>
                            <select
                              id={`maker-diff-${block.id}`}
                              className="select maker-select-compact"
                              value={block.difficulty}
                              onChange={(e) => {
                                const difficulty = e.target.value as DifficultyLevel;
                                updateBlock(block.id, (b) => (b.kind === 'exercise' ? { ...b, difficulty } : b));
                              }}
                            >
                              {DIFFICULTY_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <span className="maker-variant-hint">
                              {exercise.variants[block.difficulty].summary}
                            </span>
                          </div>

                          <div className="field">
                            <label htmlFor={`maker-side-${block.id}`}>Side override</label>
                            <select
                              id={`maker-side-${block.id}`}
                              className="select maker-select-compact"
                              value={block.sideOverride}
                              onChange={(e) => {
                                const sideOverride = e.target.value as CustomSideOverride;
                                updateBlock(block.id, (b) => (b.kind === 'exercise' ? { ...b, sideOverride } : b));
                              }}
                            >
                              <option value="auto">
                                {`Auto (${exercise.sideMode === 'bilateral' ? 'Left & Right' : 'Center'})`}
                              </option>
                              <option value="both">Both sides (Left &amp; Right)</option>
                              <option value="left">Left side only</option>
                              <option value="right">Right side only</option>
                              <option value="center">Center</option>
                            </select>
                          </div>
                        </div>

                        <div className="field" style={{ marginTop: 12 }}>
                          <label htmlFor={`maker-note-${block.id}`}>
                            Personal coaching note · Spoken aloud in Eyes-Free mode
                          </label>
                          <textarea
                            id={`maker-note-${block.id}`}
                            className="textarea maker-note-textarea"
                            maxLength={200}
                            placeholder="Spoken aloud in Eyes-Free mode (e.g. Keep forehead soft and unclench back teeth)"
                            value={block.note ?? ''}
                            onChange={(e) => {
                              const note = e.target.value;
                              updateBlock(block.id, (b) => ({ ...b, note }));
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* 4. Live Analytics & Export Bar */}
      <section className="maker-analytics surface" aria-label="Live routine analytics and export">
        <div className="maker-analytics-metrics">
          <div className="maker-metric">
            <span className="maker-metric-value tabular">{formatClock(analysis.activeSec)}</span>
            <span className="maker-metric-label">Active time</span>
            <span className="maker-metric-sub tabular">
              {`${analysis.exerciseCount} ${analysis.exerciseCount === 1 ? 'move' : 'moves'} · ${analysis.expandedStepCount} ${analysis.expandedStepCount === 1 ? 'step' : 'steps'}`}
            </span>
          </div>

          <div className="maker-metric">
            <span className="maker-metric-value tabular">{formatClock(analysis.restSec)}</span>
            <span className="maker-metric-label">Rest &amp; transitions</span>
            <span className="maker-metric-sub tabular">
              {`${analysis.customRestCount} custom ${analysis.customRestCount === 1 ? 'pause' : 'pauses'}`}
            </span>
          </div>

          <div className="maker-metric">
            <span className="maker-metric-value tabular">{formatClock(analysis.totalSec)}</span>
            <span className="maker-metric-label">Total time</span>
            <span className="maker-metric-sub tabular">
              {draft.blocks.length === 0 ? 'Add steps to estimate' : `~${analysis.totalMinutes} min session`}
            </span>
          </div>

          <div className="maker-metric">
            <span className="maker-metric-value tabular">{`${analysis.uniqueMuscleCount} / 57`}</span>
            <span className="maker-metric-label">Facial muscles covered</span>
            <div className="progress-track maker-muscle-bar" aria-hidden="true">
              <div className="progress-fill sage" style={{ width: `${musclePct}%` }} />
            </div>
          </div>
        </div>

        <div className="maker-analytics-detail">
          <div className="maker-balance">
            <div className="maker-balance-labels tabular">
              <span>{`Facial ${analysis.facialCount} (${facialPct}%)`}</span>
              <span>Facial vs. body balance</span>
              <span>{`Body ${analysis.bodyCount} (${bodyPct}%)`}</span>
            </div>
            <div className="maker-balance-track" aria-hidden="true">
              {facialPct > 0 && (
                <div className="maker-balance-facial" style={{ width: `${facialPct}%` }} />
              )}
              {bodyPct > 0 && (
                <div className="maker-balance-body" style={{ width: `${bodyPct}%` }} />
              )}
            </div>
          </div>

          <div className="maker-prep">
            {analysis.slipRecommended && (
              <span className="tag tag-accent">
                <Droplets size={13} aria-hidden="true" />
                Slip recommended (oil, serum, or moisturizer)
              </span>
            )}
            <span className="maker-prep-text">
              {analysis.equipmentList.length > 0
                ? `Equipment: ${analysis.equipmentList.join(', ')}`
                : 'Equipment: None required'}
            </span>
          </div>
        </div>

        <div className="maker-analytics-actions">
          <div className="row">
            <button
              id="maker-share-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                void handleCopyShareLink();
              }}
            >
              {shareCopied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
              {shareCopied ? 'Link copied' : 'Copy share link'}
            </button>
            <button
              id="maker-export-json-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportJson}
            >
              <FileJson size={15} aria-hidden="true" />
              Export JSON
            </button>
          </div>

          <button
            type="button"
            className="btn-link"
            onClick={() => setActiveTab('archive')}
          >
            View Archive
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Exercise Detail Modal */}
      {inspectedExercise && (
        <ExerciseDetailModal
          exercise={inspectedExercise}
          onClose={() => setInspectedExercise(null)}
        />
      )}

      {/* Share Link Fallback Modal */}
      {shareFallbackUrl && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="maker-share-modal-title"
          onClick={() => setShareFallbackUrl(null)}
        >
          <div className="modal-panel maker-share-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Share routine</p>
                <h2 id="maker-share-modal-title" style={{ marginTop: 4 }}>
                  Copy your share link
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close share dialog"
                onClick={() => setShareFallbackUrl(null)}
              >
                <X size={20} />
              </button>
            </div>
            <p style={{ marginBottom: 14 }}>
              Your entire sequence is encoded directly inside this link—no account or cloud upload needed.
            </p>
            <div className="maker-share-copy-row">
              <input
                ref={shareInputRef}
                type="text"
                readOnly
                className="input"
                aria-label="Routine share link"
                value={shareFallbackUrl}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" className="btn btn-primary" onClick={handleFallbackSelectCopy}>
                <Copy size={15} aria-hidden="true" />
                Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WorkoutMakerPage;
