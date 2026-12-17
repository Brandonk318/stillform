import {
  Archive,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  Folder,
  FolderPlus,
  Heart,
  Lock,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ScanFace,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ModalitySplitBar, MuscleCoverageRing, WeeklyMinutesChart } from '../components/AnalyticsCharts';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { OfflinePanel } from '../components/OfflinePanel';
import { EXERCISE_MAP, HUB_META, MODALITY_LABELS } from '../data/exercises';
import { MEDIA } from '../data/media';
import { MUSCLE_MAP, TOTAL_FACIAL_MUSCLE_COUNT } from '../data/muscles57';
import { PROGRAM_TRACKS } from '../data/programs';
import { buildRoutineFromIds } from '../engine/sequenceEngine';
import { formatClock, formatShortDate, makeId, todayIsoDate } from '../services/format';
import { getOfflineRoutine } from '../services/storage';
import {
  analyzeCustomWorkout,
  buildRoutineFromCustomWorkout,
  createBlankCustomWorkout,
  encodeWorkoutShareCode,
  exportSessionHistoryCsv,
} from '../services/workoutCodec';
import { useApp, type ArchiveSection } from '../state/useApp';
import type {
  CategoryHub,
  CustomWorkout,
  CustomWorkoutBlock,
  DiagnosticScanResult,
  Exercise,
  FacialZone,
  OfflinePackMeta,
  SessionHistoryItem,
  WorkoutAnalysis,
} from '../types/domain';

type WorkoutSort = 'pinned_recent' | 'most_played' | 'shortest' | 'longest' | 'az';
type FeelFilter = 'all' | 'lighter' | 'balanced' | 'tired';
type PackSourceFilter = 'all' | 'custom' | 'bootcamp' | 'daily_builder';

const HUB_OPTIONS: CategoryHub[] = ['facial', 'bed', 'chair', 'yoga'];

const FACIAL_ZONE_LABELS: Record<FacialZone, string> = {
  forehead: 'Forehead',
  eyes: 'Eyes',
  cheeks: 'Cheeks',
  nasolabial: 'Smile lines',
  jawline: 'Jawline',
  double_chin: 'Under-chin',
  lips: 'Lips',
  tongue: 'Tongue posture',
  neck: 'Neck',
  full_face: 'Full face',
};

const FEEL_LABELS: Record<'lighter' | 'balanced' | 'tired', { label: string; tagClass: string }> = {
  lighter: { label: 'Lighter', tagClass: 'tag-sage' },
  balanced: { label: 'Balanced', tagClass: '' },
  tired: { label: 'Tired', tagClass: 'tag-amber' },
};

const SCAN_SOURCE_META: Record<DiagnosticScanResult['source'], { label: string; tagClass: string }> = {
  on_device_landmarks: { label: 'On-device landmarks', tagClass: 'tag-sage' },
  camera_alignment: { label: 'Camera alignment', tagClass: '' },
  studio_preview: { label: 'Studio preview', tagClass: '' },
};

const PACK_SOURCE_LABELS: Record<NonNullable<OfflinePackMeta['source']>, string> = {
  custom: 'Custom',
  bootcamp: 'Bootcamp',
  daily: 'Daily',
  builder: 'Builder',
  micro: 'Quick flow',
  history: 'History',
};

function slugifyFilename(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'workout';
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function resolveSessionHub(item: SessionHistoryItem): CategoryHub {
  if (item.hub && HUB_META[item.hub]) return item.hub;
  const first = item.exerciseIds[0] ? EXERCISE_MAP[item.exerciseIds[0]] : undefined;
  return first?.hub ?? 'facial';
}

function coverKeyForHub(hub: CategoryHub): keyof typeof MEDIA {
  if (hub === 'bed') return 'hubBed';
  if (hub === 'chair') return 'hubChair';
  if (hub === 'yoga') return 'hubYoga';
  return 'hubFacial';
}

function buildShareUrl(workout: CustomWorkout): string {
  const code = encodeWorkoutShareCode(workout);
  if (typeof window === 'undefined') return `#workout=${code}`;
  return `${window.location.origin}${window.location.pathname}${window.location.search}#workout=${code}`;
}

export function ArchivePage() {
  const {
    user,
    archiveSection,
    setArchiveSection,
    setActiveTab,
    setPracticeSection,
    offlinePacks,
    offlineProgress,
    openMakerNew,
    openMakerEdit,
    openMakerFromDraft,
    startRoutine,
    toggleFavorite,
    updateSessionReflection,
    deleteSessionHistory,
    saveRoutineAsCustomWorkout,
    duplicateCustomWorkout,
    togglePinCustomWorkout,
    archiveCustomWorkout,
    restoreCustomWorkout,
    deleteCustomWorkoutPermanent,
    addArchiveFolder,
    importSharedWorkout,
    downloadRoutineOffline,
    downloadBootcampOffline,
    removeOfflinePack,
    notify,
  } = useApp();

  // Saved Workouts filters
  const [workoutQuery, setWorkoutQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [workoutHub, setWorkoutHub] = useState<'all' | CategoryHub>('all');
  const [workoutSort, setWorkoutSort] = useState<WorkoutSort>('pinned_recent');
  const [showArchived, setShowArchived] = useState(false);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Session History filters & inline reflection
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyHub, setHistoryHub] = useState<'all' | CategoryHub>('all');
  const [historyFeel, setHistoryFeel] = useState<FeelFilter>('all');
  const [historyPinnedOnly, setHistoryPinnedOnly] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Offline Vault pack filter
  const [packSourceFilter, setPackSourceFilter] = useState<PackSourceFilter>('all');

  // Modals
  const [importOpen, setImportOpen] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [importError, setImportError] = useState('');
  const [shareWorkout, setShareWorkout] = useState<CustomWorkout | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!importOpen && !shareWorkout && !inspectedExercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectedExercise) setInspectedExercise(null);
      else if (shareWorkout) setShareWorkout(null);
      else if (importOpen) setImportOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importOpen, shareWorkout, inspectedExercise]);

  const activeWorkouts = useMemo(
    () => user.customWorkouts.filter((w) => !w.archived),
    [user.customWorkouts],
  );
  const archivedWorkouts = useMemo(
    () => user.customWorkouts.filter((w) => w.archived),
    [user.customWorkouts],
  );

  const allFolders = useMemo(() => {
    const set = new Set<string>(user.archiveFolders);
    for (const w of user.customWorkouts) {
      if (w.folder.trim()) set.add(w.folder.trim());
    }
    return Array.from(set);
  }, [user.archiveFolders, user.customWorkouts]);

  const analysisById = useMemo(() => {
    const map: Record<string, WorkoutAnalysis> = {};
    for (const w of user.customWorkouts) {
      map[w.id] = analyzeCustomWorkout(w.blocks, user.contraindications);
    }
    return map;
  }, [user.customWorkouts, user.contraindications]);

  const offlineCustomIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of offlinePacks) {
      if (p.customWorkoutId) ids.add(p.customWorkoutId);
      if (p.routineId.startsWith('rt_custom_')) ids.add(p.routineId.slice('rt_custom_'.length));
    }
    return ids;
  }, [offlinePacks]);

  const filteredWorkouts = useMemo(() => {
    const q = workoutQuery.trim().toLowerCase();
    const list = user.customWorkouts.filter((w) => {
      if (w.archived !== showArchived) return false;
      if (folderFilter !== 'all' && w.folder !== folderFilter) return false;
      if (workoutHub !== 'all' && w.hub !== workoutHub) return false;
      if (!q) return true;
      const inMeta =
        w.title.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.folder.toLowerCase().includes(q) ||
        HUB_META[w.hub].shortTitle.toLowerCase().includes(q) ||
        w.tags.some((t) => t.toLowerCase().includes(q));
      if (inMeta) return true;
      return w.blocks.some((blk) => {
        if (blk.kind === 'rest') return blk.label.toLowerCase().includes(q);
        return EXERCISE_MAP[blk.exerciseId]?.title.toLowerCase().includes(q) ?? false;
      });
    });

    list.sort((a, b) => {
      if (workoutSort === 'most_played') {
        if (b.playCount !== a.playCount) return b.playCount - a.playCount;
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (workoutSort === 'shortest') {
        return (analysisById[a.id]?.totalSec ?? 0) - (analysisById[b.id]?.totalSec ?? 0);
      }
      if (workoutSort === 'longest') {
        return (analysisById[b.id]?.totalSec ?? 0) - (analysisById[a.id]?.totalSec ?? 0);
      }
      if (workoutSort === 'az') {
        return a.title.localeCompare(b.title);
      }
      // Pinned & recent
      if (!showArchived && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return list;
  }, [
    user.customWorkouts,
    showArchived,
    folderFilter,
    workoutHub,
    workoutQuery,
    workoutSort,
    analysisById,
  ]);

  const lifetimeMuscleStats = useMemo(() => {
    const muscleIds = new Set<string>();
    for (const item of user.sessionHistory) {
      for (const eid of item.exerciseIds) {
        const ex = EXERCISE_MAP[eid];
        if (!ex) continue;
        for (const mid of ex.muscleIds) {
          if (MUSCLE_MAP[mid]) muscleIds.add(mid);
        }
      }
    }
    let count = 0;
    for (const mid of muscleIds) {
      count += MUSCLE_MAP[mid]?.count ?? 0;
    }
    return {
      groups: muscleIds.size,
      count: Math.min(TOTAL_FACIAL_MUSCLE_COUNT, count),
    };
  }, [user.sessionHistory]);

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return user.sessionHistory.filter((item) => {
      const hub = resolveSessionHub(item);
      if (historyHub !== 'all' && hub !== historyHub) return false;
      if (historyFeel !== 'all' && item.feel !== historyFeel) return false;
      if (historyPinnedOnly && !item.pinned) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        HUB_META[hub].shortTitle.toLowerCase().includes(q) ||
        (item.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [user.sessionHistory, historyQuery, historyHub, historyFeel, historyPinnedOnly]);

  const cachedDaysByProgram = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const pack of offlinePacks) {
      if (!pack.programId || !pack.programDay) continue;
      let set = map.get(pack.programId);
      if (!set) {
        set = new Set<number>();
        map.set(pack.programId, set);
      }
      set.add(pack.programDay);
    }
    return map;
  }, [offlinePacks]);

  const filteredPacks = useMemo(() => {
    if (packSourceFilter === 'all') return offlinePacks;
    if (packSourceFilter === 'custom') return offlinePacks.filter((p) => p.source === 'custom');
    if (packSourceFilter === 'bootcamp') return offlinePacks.filter((p) => p.source === 'bootcamp');
    return offlinePacks.filter((p) => p.source !== 'custom' && p.source !== 'bootcamp');
  }, [offlinePacks, packSourceFilter]);

  const totalPackKb = useMemo(
    () => offlinePacks.reduce((sum, p) => sum + Math.max(0, p.approxKb || 0), 0),
    [offlinePacks],
  );

  const favoriteExercises = useMemo(
    () => user.favoriteExerciseIds.map((id) => EXERCISE_MAP[id]).filter((ex): ex is Exercise => Boolean(ex)),
    [user.favoriteExerciseIds],
  );

  const shareUrl = useMemo(() => (shareWorkout ? buildShareUrl(shareWorkout) : ''), [shareWorkout]);

  // Handlers
  const handleCreateFolder = (e: FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    addArchiveFolder(clean);
    setFolderFilter(clean);
    setNewFolderName('');
    setAddingFolder(false);
  };

  const handlePlayWorkout = (workout: CustomWorkout, eyesFree: boolean) => {
    const rt = buildRoutineFromCustomWorkout(workout, user.contraindications);
    if (rt.steps.length === 0) {
      notify('Add at least one movement before starting this workout.', 'clay');
      return;
    }
    startRoutine(rt, eyesFree);
  };

  const handleSaveWorkoutOffline = (workout: CustomWorkout) => {
    const rt = buildRoutineFromCustomWorkout(workout, user.contraindications);
    if (rt.steps.length === 0) {
      notify('Add at least one movement before saving offline.', 'clay');
      return;
    }
    void downloadRoutineOffline(rt, 'custom');
  };

  const handleExportWorkoutJson = (workout: CustomWorkout) => {
    const filename = `stillform-${slugifyFilename(workout.title)}.json`;
    triggerDownload(filename, JSON.stringify(workout, null, 2), 'application/json');
    notify(`Exported "${workout.title}" as JSON.`, 'sage');
  };

  const openShareModal = (workout: CustomWorkout) => {
    setShareCopied(false);
    setShareWorkout(workout);
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      notify('Share link copied to clipboard.', 'sage');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setShareCopied(true);
        notify('Share link copied to clipboard.', 'sage');
      } catch {
        notify('Select the link above to copy it manually.');
      }
      document.body.removeChild(ta);
    }
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportInput(reader.result);
        setImportError('');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportSubmit = (openInMaker: boolean) => {
    const raw = importInput.trim();
    if (!raw) {
      setImportError('Paste a share URL, share code, or upload a .json workout file first.');
      return;
    }
    const imported = importSharedWorkout(raw);
    if (!imported) {
      setImportError('Could not recognize that workout share link, code, or JSON file.');
      return;
    }
    setImportOpen(false);
    setImportInput('');
    setImportError('');
    if (openInMaker) {
      openMakerFromDraft(imported);
    } else {
      setShowArchived(false);
      setFolderFilter('all');
      setWorkoutHub('all');
      setWorkoutQuery('');
      setArchiveSection('workouts');
    }
  };

  const reconstructHistoryRoutine = (item: SessionHistoryItem) => {
    const hub = resolveSessionHub(item);
    const hubMeta = HUB_META[hub];
    return buildRoutineFromIds(
      `rt_hist_${item.id}`,
      item.title,
      `Reconstructed from ${formatShortDate(item.completedAt)} · Safety-filtered`,
      item.exerciseIds,
      {
        style: hubMeta.defaultStyle,
        eyesFreeRecommended: hub === 'bed' || hub === 'yoga',
        contraindications: user.contraindications,
        restSec: user.defaultRestSec,
        difficulty: user.defaultDifficulty,
      },
    );
  };

  const handleRepeatSession = (item: SessionHistoryItem) => {
    const rt = reconstructHistoryRoutine(item);
    if (rt.steps.length === 0) {
      notify('None of the recorded moves could be rebuilt with your current safety profile.', 'clay');
      return;
    }
    startRoutine(rt);
  };

  const handleSaveSessionToArchive = (item: SessionHistoryItem) => {
    const rt = reconstructHistoryRoutine(item);
    if (rt.steps.length === 0) {
      notify('No playable moves found to save from that session.', 'clay');
      return;
    }
    saveRoutineAsCustomWorkout(rt);
  };

  const handleSaveNote = (e: FormEvent, sessionId: string) => {
    e.preventDefault();
    const cleaned = noteDraft.trim();
    updateSessionReflection(sessionId, { note: cleaned || undefined });
    setEditingNoteId(null);
    setNoteDraft('');
    notify(cleaned ? 'Reflection note saved.' : 'Reflection note cleared.', 'sage');
  };

  const handleExportCsv = () => {
    if (filteredHistory.length === 0) return;
    const csv = exportSessionHistoryCsv(filteredHistory);
    triggerDownload(`stillform-history-${todayIsoDate()}.csv`, csv, 'text/csv;charset=utf-8;');
    notify(`Exported ${filteredHistory.length} ${filteredHistory.length === 1 ? 'session' : 'sessions'} to CSV.`, 'sage');
  };

  const handlePlayOfflinePack = async (pack: OfflinePackMeta) => {
    const rt = await getOfflineRoutine(pack.routineId);
    if (rt) startRoutine(rt);
    else notify('Could not load that offline pack from local IndexedDB.', 'clay');
  };

  const handleCreateFromFavorites = () => {
    if (favoriteExercises.length === 0) return;
    const hubCounts: Record<CategoryHub, number> = { facial: 0, bed: 0, chair: 0, yoga: 0 };
    for (const ex of favoriteExercises) hubCounts[ex.hub] += 1;
    const dominantHub = HUB_OPTIONS.reduce((best, h) => (hubCounts[h] > hubCounts[best] ? h : best), 'facial' as CategoryHub);

    const blocks: CustomWorkoutBlock[] = favoriteExercises.map((ex, idx) => ({
      id: makeId('blk'),
      kind: 'exercise',
      exerciseId: ex.id,
      phase: ex.phase,
      durationSec: ex.durationSec,
      restAfterSec: idx === favoriteExercises.length - 1 ? 0 : user.defaultRestSec,
      difficulty: user.defaultDifficulty,
      sideOverride: 'auto',
    }));

    const draft: CustomWorkout = {
      ...createBlankCustomWorkout(user.archiveFolders[0] ?? 'Morning Rituals', user.defaultRestSec),
      title: 'My Favorited Ritual',
      description: `${favoriteExercises.length} bookmarked movements gathered from your archive.`,
      hub: dominantHub,
      coverKey: coverKeyForHub(dominantHub),
      tags: ['Favorites'],
      eyesFreeRecommended: dominantHub === 'bed' || dominantHub === 'yoga',
      blocks,
    };
    openMakerFromDraft(draft);
    notify('Opened your favorites in the Workout Maker — reorder and save anytime.', 'sage');
  };

  const hasWorkoutFilters =
    workoutQuery.trim().length > 0 || folderFilter !== 'all' || workoutHub !== 'all';
  const hasHistoryFilters =
    historyQuery.trim().length > 0 || historyHub !== 'all' || historyFeel !== 'all' || historyPinnedOnly;

  const scanTrend = useMemo(() => {
    if (user.scanHistory.length < 2) return null;
    const latest = user.scanHistory[0];
    const earliest = user.scanHistory[user.scanHistory.length - 1];
    return {
      symDelta: Math.round(latest.symmetryScore - earliest.symmetryScore),
      browDelta: Math.round(latest.browTensionScore - earliest.browTensionScore),
      earliestDate: formatShortDate(earliest.createdAt),
    };
  }, [user.scanHistory]);

  const tabs: { id: ArchiveSection; label: string; count: number }[] = [
    { id: 'workouts', label: 'Saved Workouts', count: activeWorkouts.length },
    { id: 'history', label: 'Session History', count: user.sessionHistory.length },
    { id: 'offline', label: 'Offline Vault', count: offlinePacks.length },
    { id: 'saved', label: 'Saved Moves & Scans', count: favoriteExercises.length + user.scanHistory.length },
  ];

  return (
    <div className="archive-page animate-in">
      {/* Editorial Intro Banner */}
      <section className="archive-hero" aria-labelledby="archive-heading">
        <div className="archive-hero-copy">
          <p className="eyebrow">Personal library &amp; offline vault</p>
          <h1 id="archive-heading">Your Practice Archive</h1>
          <p className="archive-hero-lead">
            Organize custom routines, revisit session reflections, compare local diagnostic snapshots, and pack full programs for airplane mode — stored strictly on this device.
          </p>
          <div className="archive-hero-actions">
            <button
              id="archive-new-btn"
              type="button"
              className="btn btn-primary"
              onClick={() => openMakerNew(folderFilter !== 'all' ? folderFilter : undefined)}
            >
              <Plus size={17} aria-hidden="true" />
              New workout
            </button>
            <button
              id="archive-import-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setImportInput('');
                setImportError('');
                setImportOpen(true);
              }}
            >
              <Upload size={16} aria-hidden="true" />
              Import share link / JSON
            </button>
          </div>
        </div>
        <div className="archive-hero-media">
          <img
            src={MEDIA.makerStudio}
            alt="Sunlit minimal wellness studio shelf with natural stone and linen tones"
          />
        </div>
      </section>

      {/* Quiet 4-Cell Stat Strip */}
      <div className="stat-strip archive-stat-strip" aria-label="Archive summary">
        <div className="stat-cell">
          <div className="stat-value tabular">{activeWorkouts.length}</div>
          <div className="stat-label">Saved custom workouts</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value tabular">{user.totalSessions}</div>
          <div className="stat-label">Completed sessions</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value tabular">{user.totalMinutes}</div>
          <div className="stat-label">Lifetime minutes</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value tabular">{offlinePacks.length}</div>
          <div className="stat-label">Offline packs saved</div>
        </div>
      </div>

      {/* 4-Tab Segmented Control */}
      <div className="archive-tabs-wrap">
        <div className="segmented archive-tabs" role="tablist" aria-label="Archive sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              id={`archive-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={archiveSection === tab.id}
              aria-controls={`archive-panel-${tab.id}`}
              className="segmented-btn archive-tab-btn"
              onClick={() => setArchiveSection(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="archive-tab-count tabular">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* === TAB 1: SAVED WORKOUTS === */}
      {archiveSection === 'workouts' && (
        <section
          id="archive-panel-workouts"
          role="tabpanel"
          aria-labelledby="archive-tab-workouts"
          className="stack-md"
        >
          <div className="archive-toolbar surface surface-pad">
            <div className="archive-toolbar-row">
              <div className="search-wrap archive-search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  id="archive-search"
                  type="search"
                  className="input"
                  placeholder="Search title, folder, tag, or exercise…"
                  aria-label="Search saved workouts"
                  value={workoutQuery}
                  onChange={(e) => setWorkoutQuery(e.target.value)}
                />
              </div>

              <select
                className="select archive-select"
                aria-label="Filter saved workouts by hub"
                value={workoutHub}
                onChange={(e) => setWorkoutHub(e.target.value as 'all' | CategoryHub)}
              >
                <option value="all">All hubs</option>
                {HUB_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {HUB_META[h].shortTitle}
                  </option>
                ))}
              </select>

              <select
                className="select archive-select"
                aria-label="Sort saved workouts"
                value={workoutSort}
                onChange={(e) => setWorkoutSort(e.target.value as WorkoutSort)}
              >
                <option value="pinned_recent">Pinned &amp; recent</option>
                <option value="most_played">Most played</option>
                <option value="shortest">Shortest first</option>
                <option value="longest">Longest first</option>
                <option value="az">A–Z</option>
              </select>

              <button
                type="button"
                className="chip archive-archived-toggle"
                aria-pressed={showArchived}
                onClick={() => setShowArchived((v) => !v)}
              >
                <Archive size={15} aria-hidden="true" />
                {`Show archived (${archivedWorkouts.length})`}
              </button>
            </div>

            <div className="chip-row archive-folder-row" role="group" aria-label="Filter by folder">
              <button
                type="button"
                className="chip"
                aria-pressed={folderFilter === 'all'}
                onClick={() => setFolderFilter('all')}
              >
                All
              </button>
              {allFolders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  className="chip"
                  aria-pressed={folderFilter === folder}
                  onClick={() => setFolderFilter(folder)}
                >
                  {folder}
                </button>
              ))}

              {addingFolder ? (
                <form className="archive-folder-form" onSubmit={handleCreateFolder}>
                  <input
                    type="text"
                    className="input archive-folder-input"
                    placeholder="Folder name…"
                    aria-label="New folder name"
                    maxLength={40}
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!newFolderName.trim()}>
                    Add
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Cancel new folder"
                    onClick={() => {
                      setAddingFolder(false);
                      setNewFolderName('');
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="chip archive-chip-dashed"
                  onClick={() => setAddingFolder(true)}
                >
                  <FolderPlus size={15} aria-hidden="true" />
                  New folder
                </button>
              )}
            </div>
          </div>

          {filteredWorkouts.length === 0 ? (
            <div className="surface surface-pad archive-empty">
              <h3>
                {showArchived
                  ? archivedWorkouts.length === 0
                    ? 'No archived workouts'
                    : 'No archived workouts match those filters'
                  : hasWorkoutFilters
                    ? 'No workouts match those filters'
                    : 'Your workout archive is empty'}
              </h3>
              <p>
                {showArchived
                  ? archivedWorkouts.length === 0
                    ? 'Workouts you archive are tucked away here so you can restore or delete them anytime.'
                    : 'Try clearing your search, folder, or hub filter.'
                  : hasWorkoutFilters
                    ? 'Adjust your search query, folder chip, or hub selection to see your saved routines.'
                    : 'Craft a custom facial, bed, chair, or restorative routine in the Workout Maker, or import a shared link.'}
              </p>
              <div className="row archive-empty-actions">
                {hasWorkoutFilters && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setWorkoutQuery('');
                      setFolderFilter('all');
                      setWorkoutHub('all');
                    }}
                  >
                    Clear filters
                  </button>
                )}
                {showArchived ? (
                  <button type="button" className="btn btn-primary" onClick={() => setShowArchived(false)}>
                    Back to active workouts
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => openMakerNew()}>
                    <Plus size={16} aria-hidden="true" />
                    Create a workout
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid-2 archive-workout-grid">
              {filteredWorkouts.map((w) => {
                const analysis = analysisById[w.id] ?? analyzeCustomWorkout(w.blocks, user.contraindications);
                const coverSrc = MEDIA[w.coverKey as keyof typeof MEDIA] ?? MEDIA.makerStudio;
                const isOffline = offlineCustomIds.has(w.id);
                const displayTags = w.tags.filter(
                  (t) => !(w.isStarterTemplate && t.toLowerCase() === 'starter template'),
                );
                const playLabel = `${w.playCount} ${w.playCount === 1 ? 'play' : 'plays'}`;
                const moveLabel = `${analysis.exerciseCount} ${analysis.exerciseCount === 1 ? 'move' : 'moves'}`;

                return (
                  <article key={w.id} className={`surface archive-workout-card ${w.archived ? 'is-archived' : ''}`}>
                    <div className="archive-card-media">
                      <img src={coverSrc} alt={`${w.title} cover`} loading="lazy" />
                      {!w.archived && (
                        <button
                          type="button"
                          className={`icon-btn archive-pin-btn ${w.pinned ? 'is-pinned' : ''}`}
                          aria-pressed={w.pinned}
                          aria-label={w.pinned ? `Unpin ${w.title}` : `Pin ${w.title}`}
                          title={w.pinned ? 'Pinned' : 'Pin to top'}
                          onClick={() => togglePinCustomWorkout(w.id)}
                        >
                          <Star size={17} fill={w.pinned ? 'currentColor' : 'none'} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="archive-card-body">
                      {(w.isStarterTemplate || isOffline || analysis.blockedCount > 0 || w.archived) && (
                        <div className="row archive-card-badges">
                          {w.isStarterTemplate && <span className="tag">Starter template</span>}
                          {isOffline && (
                            <span className="tag tag-sage">
                              <Check size={13} aria-hidden="true" />
                              Offline
                            </span>
                          )}
                          {analysis.blockedCount > 0 && (
                            <span className="tag tag-amber">
                              <ShieldAlert size={13} aria-hidden="true" />
                              {`Guarded (${analysis.blockedCount})`}
                            </span>
                          )}
                          {w.archived && <span className="tag">Archived</span>}
                        </div>
                      )}

                      <div className="meta-line archive-card-meta tabular">
                        <span className="archive-meta-item">
                          <Folder size={13} aria-hidden="true" />
                          {w.folder}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{HUB_META[w.hub].shortTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatClock(analysis.totalSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{`${analysis.uniqueMuscleCount}/${TOTAL_FACIAL_MUSCLE_COUNT} muscles`}</span>
                      </div>

                      <h3 className="archive-card-title">{w.title}</h3>

                      {w.description && <p className="archive-card-desc">{w.description}</p>}

                      <div className="meta-line archive-card-stats tabular">
                        <span>{moveLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{playLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{w.lastPlayedAt ? `Last played ${formatShortDate(w.lastPlayedAt)}` : 'Not played yet'}</span>
                      </div>

                      {displayTags.length > 0 && (
                        <div className="row archive-card-tags">
                          {displayTags.slice(0, 5).map((tag) => (
                            <span key={tag} className="tag">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="archive-card-foot">
                        {w.archived ? (
                          <div className="row archive-card-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => restoreCustomWorkout(w.id)}
                            >
                              <RotateCcw size={15} aria-hidden="true" />
                              Restore
                            </button>
                            {confirmDeleteId === w.id ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-danger-soft btn-sm"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    deleteCustomWorkoutPermanent(w.id);
                                  }}
                                >
                                  Confirm delete
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-danger-soft btn-sm"
                                onClick={() => setConfirmDeleteId(w.id)}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                                Delete permanently
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="row archive-card-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handlePlayWorkout(w, false)}
                              >
                                <Play size={15} aria-hidden="true" />
                                Play
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handlePlayWorkout(w, true)}
                              >
                                <EyeOff size={15} aria-hidden="true" />
                                Eyes-free
                              </button>
                              <button
                                type="button"
                                className="btn btn-soft btn-sm"
                                onClick={() => openMakerEdit(w.id)}
                              >
                                <Pencil size={15} aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                className={`btn btn-sm ${isOffline ? 'btn-sage' : 'btn-secondary'}`}
                                title={isOffline ? 'Refresh saved offline copy' : 'Save workout for offline playback'}
                                onClick={() => handleSaveWorkoutOffline(w)}
                              >
                                {isOffline ? <Check size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
                                {isOffline ? 'Saved offline' : 'Save offline'}
                              </button>
                            </div>

                            <div className="archive-card-secondary">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => duplicateCustomWorkout(w.id)}
                              >
                                <Copy size={14} aria-hidden="true" />
                                Duplicate
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => openShareModal(w)}
                              >
                                <Share2 size={14} aria-hidden="true" />
                                Share link
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => handleExportWorkoutJson(w)}
                              >
                                <FileDown size={14} aria-hidden="true" />
                                Export JSON
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => archiveCustomWorkout(w.id)}
                              >
                                <Archive size={14} aria-hidden="true" />
                                Archive
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* === TAB 2: SESSION HISTORY === */}
      {archiveSection === 'history' && (
        <section
          id="archive-panel-history"
          role="tabpanel"
          aria-labelledby="archive-tab-history"
          className="stack-md"
        >
          {/* Top Analytics Row */}
          <div className="archive-analytics-grid">
            <div className="surface surface-pad">
              <WeeklyMinutesChart wellnessLogs={user.wellnessLogs} />
            </div>
            <div className="surface surface-pad">
              <ModalitySplitBar history={user.sessionHistory} />
            </div>
            <div className="surface surface-pad archive-ring-card">
              <p className="eyebrow">Lifetime coverage</p>
              <MuscleCoverageRing
                coveredCount={lifetimeMuscleStats.count}
                total={TOTAL_FACIAL_MUSCLE_COUNT}
                size={112}
                label="of 57 muscles"
              />
              <p className="archive-ring-note">
                {lifetimeMuscleStats.groups > 0
                  ? `${lifetimeMuscleStats.groups} unique muscle groups reached across your history.`
                  : 'Complete facial routines to track lifetime 57-muscle coverage.'}
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="archive-toolbar surface surface-pad">
            <div className="archive-toolbar-row">
              <div className="search-wrap archive-search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  className="input"
                  placeholder="Search sessions or reflection notes…"
                  aria-label="Search session history"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                />
              </div>

              <select
                className="select archive-select"
                aria-label="Filter session history by hub"
                value={historyHub}
                onChange={(e) => setHistoryHub(e.target.value as 'all' | CategoryHub)}
              >
                <option value="all">All hubs</option>
                {HUB_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {HUB_META[h].shortTitle}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={filteredHistory.length === 0}
                onClick={handleExportCsv}
              >
                <FileDown size={15} aria-hidden="true" />
                Export CSV
              </button>
            </div>

            <div className="chip-row" role="group" aria-label="Filter by how session felt">
              {(
                [
                  ['all', 'All'],
                  ['lighter', 'Lighter'],
                  ['balanced', 'Balanced'],
                  ['tired', 'Tired'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="chip"
                  aria-pressed={historyFeel === id}
                  onClick={() => setHistoryFeel(id)}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                className="chip selected-sage"
                aria-pressed={historyPinnedOnly}
                onClick={() => setHistoryPinnedOnly((v) => !v)}
              >
                <Star size={14} fill={historyPinnedOnly ? 'currentColor' : 'none'} aria-hidden="true" />
                Pinned only
              </button>
            </div>
          </div>

          {/* Hairline Timeline */}
          {filteredHistory.length === 0 ? (
            <div className="surface surface-pad archive-empty">
              <h3>{user.sessionHistory.length === 0 ? 'No completed sessions yet' : 'No sessions match those filters'}</h3>
              <p>
                {user.sessionHistory.length === 0
                  ? 'Every finished flow is logged privately here with duration, feel check-in, and room for your own reflection note.'
                  : 'Try clearing a feel chip, hub filter, or search term.'}
              </p>
              <div className="row archive-empty-actions">
                {hasHistoryFilters ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setHistoryQuery('');
                      setHistoryHub('all');
                      setHistoryFeel('all');
                      setHistoryPinnedOnly(false);
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => setArchiveSection('workouts')}>
                    Browse saved workouts
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="surface archive-timeline" role="list" aria-label="Completed session timeline">
              {filteredHistory.map((item) => {
                const hub = resolveSessionHub(item);
                const feelMeta = item.feel ? FEEL_LABELS[item.feel] : null;
                const isEditing = editingNoteId === item.id;
                const moveCount = item.exerciseIds.length;

                return (
                  <article key={item.id} className="archive-history-row" role="listitem">
                    <div className="archive-history-main">
                      <div className="meta-line tabular">
                        <span className="archive-history-date">{formatShortDate(item.completedAt)}</span>
                        <span className="tag">{HUB_META[hub].shortTitle}</span>
                        <span>{formatClock(item.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{`${moveCount} ${moveCount === 1 ? 'move' : 'moves'}`}</span>
                        {feelMeta && (
                          <span className={`tag ${feelMeta.tagClass}`}>{feelMeta.label}</span>
                        )}
                        {typeof item.romDegrees === 'number' && (
                          <span className="tag">{`ROM ${item.romDegrees}°`}</span>
                        )}
                        {typeof item.programDay === 'number' && (
                          <span className="tag">{`Day ${item.programDay}`}</span>
                        )}
                      </div>

                      <h3 className="archive-history-title">{item.title}</h3>

                      {isEditing ? (
                        <form className="archive-note-form" onSubmit={(e) => handleSaveNote(e, item.id)}>
                          <input
                            type="text"
                            className="input archive-note-input"
                            placeholder="How did your face, jaw, posture, or energy feel?"
                            aria-label={`Reflection note for ${item.title}`}
                            maxLength={280}
                            autoFocus
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                          />
                          <button type="submit" className="btn btn-primary btn-sm">
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setEditingNoteId(null);
                              setNoteDraft('');
                            }}
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="archive-note-display">
                          {item.note && <p className="archive-history-note">{item.note}</p>}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm archive-note-btn"
                            onClick={() => {
                              setEditingNoteId(item.id);
                              setNoteDraft(item.note ?? '');
                            }}
                          >
                            <MessageSquare size={14} aria-hidden="true" />
                            {item.note ? 'Edit note' : 'Add note'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="archive-history-actions">
                      <button
                        type="button"
                        className={`icon-btn archive-history-pin ${item.pinned ? 'is-pinned' : ''}`}
                        aria-pressed={Boolean(item.pinned)}
                        aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                        onClick={() => updateSessionReflection(item.id, { pinned: !item.pinned })}
                      >
                        <Star size={17} fill={item.pinned ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleRepeatSession(item)}
                      >
                        <Play size={15} aria-hidden="true" />
                        Repeat
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleSaveSessionToArchive(item)}
                      >
                        <BookmarkPlus size={15} aria-hidden="true" />
                        Save to Archive
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${item.title} from session history`}
                        onClick={() => deleteSessionHistory(item.id)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* === TAB 3: OFFLINE VAULT === */}
      {archiveSection === 'offline' && (
        <section
          id="archive-panel-offline"
          role="tabpanel"
          aria-labelledby="archive-tab-offline"
          className="stack-lg"
        >
          <OfflinePanel />

          {/* Bulk Bootcamp Offline Downloader */}
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">Multi-week programs</p>
                <h2 className="archive-section-title">Bulk Bootcamp Offline Downloader</h2>
                <p className="archive-section-sub">
                  Download every day of a progressive track into local IndexedDB using your active safety profile.
                </p>
              </div>
              <span className="tag tabular">{`${PROGRAM_TRACKS.length} tracks`}</span>
            </div>

            <div className="archive-bootcamp-list">
              {PROGRAM_TRACKS.map((prog) => {
                const cachedCount = Math.min(prog.durationDays, cachedDaysByProgram.get(prog.id)?.size ?? 0);
                const pct = Math.round((cachedCount / prog.durationDays) * 100);
                const allCached = cachedCount >= prog.durationDays;

                return (
                  <div key={prog.id} className="archive-bootcamp-row">
                    <div className="archive-bootcamp-info">
                      <img src={prog.image} alt="" className="archive-bootcamp-thumb" loading="lazy" />
                      <div className="archive-bootcamp-text">
                        <div className="row">
                          <strong className="archive-bootcamp-title">{prog.title}</strong>
                          <span className="tag">{HUB_META[prog.hub].shortTitle}</span>
                        </div>
                        <div className="meta-line tabular">
                          <span>{prog.minutesPerDay}</span>
                          <span aria-hidden="true">·</span>
                          <span>{`${cachedCount} / ${prog.durationDays} days offline`}</span>
                        </div>
                        <div className="progress-track archive-bootcamp-bar">
                          <div className="progress-fill sage" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="archive-bootcamp-action">
                      {allCached && (
                        <span className="tag tag-sage">
                          <Check size={13} aria-hidden="true" />
                          Ready
                        </span>
                      )}
                      <button
                        type="button"
                        className={`btn btn-sm ${allCached ? 'btn-soft' : 'btn-secondary'}`}
                        disabled={Boolean(offlineProgress?.active)}
                        onClick={() => void downloadBootcampOffline(prog.id)}
                      >
                        <Download size={15} aria-hidden="true" />
                        {allCached ? `Refresh ${prog.durationDays} days` : `Download all ${prog.durationDays} days`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Downloaded Packs List */}
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">Stored in IndexedDB</p>
                <h2 className="archive-section-title">Downloaded Packs</h2>
              </div>
              <span className="tag tabular">
                {`${offlinePacks.length} ${offlinePacks.length === 1 ? 'pack' : 'packs'} · ~${totalPackKb} KB`}
              </span>
            </div>

            <div className="chip-row" role="group" aria-label="Filter downloaded packs by source">
              {(
                [
                  ['all', 'All'],
                  ['custom', 'Custom'],
                  ['bootcamp', 'Bootcamps'],
                  ['daily_builder', 'Daily & Builder'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="chip"
                  aria-pressed={packSourceFilter === id}
                  onClick={() => setPackSourceFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredPacks.length === 0 ? (
              <div className="surface-recessed archive-empty-inline">
                <p>
                  {offlinePacks.length === 0
                    ? 'No routine packs downloaded yet. Save any custom workout or download a full bootcamp above.'
                    : 'No downloaded packs in this category yet.'}
                </p>
              </div>
            ) : (
              <div className="archive-pack-list">
                {filteredPacks.map((pack) => {
                  const sourceLabel = pack.source ? PACK_SOURCE_LABELS[pack.source] : 'Daily';
                  return (
                    <div key={pack.routineId} className="archive-pack-row">
                      <div className="archive-pack-info">
                        <div className="row">
                          <strong className="archive-pack-title">{pack.title}</strong>
                          <span className="tag">{sourceLabel}</span>
                        </div>
                        <div className="meta-line tabular">
                          <span>{`${pack.totalMinutes} min`}</span>
                          <span aria-hidden="true">·</span>
                          <span>{`${pack.stepCount} ${pack.stepCount === 1 ? 'step' : 'steps'}`}</span>
                          <span aria-hidden="true">·</span>
                          <span>{`${pack.approxKb} KB`}</span>
                          <span aria-hidden="true">·</span>
                          <span>{`Saved ${formatShortDate(pack.savedAt)}`}</span>
                        </div>
                      </div>
                      <div className="archive-pack-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void handlePlayOfflinePack(pack)}
                        >
                          <Play size={15} aria-hidden="true" />
                          Play offline
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-label={`Remove offline pack ${pack.title}`}
                          onClick={() => void removeOfflinePack(pack.routineId)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* === TAB 4: SAVED MOVES & SCANS === */}
      {archiveSection === 'saved' && (
        <section
          id="archive-panel-saved"
          role="tabpanel"
          aria-labelledby="archive-tab-saved"
          className="grid-2 archive-saved-grid"
        >
          {/* Favorited Exercises */}
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">Bookmarked movements</p>
                <h2 className="archive-section-title">Favorited Exercises</h2>
              </div>
              <span className="tag tabular">
                <Heart size={13} aria-hidden="true" />
                {favoriteExercises.length}
              </span>
            </div>

            <button
              type="button"
              className="btn btn-primary archive-fav-cta"
              disabled={favoriteExercises.length === 0}
              onClick={handleCreateFromFavorites}
            >
              <Sparkles size={16} aria-hidden="true" />
              Create workout from favorites
            </button>

            {favoriteExercises.length === 0 ? (
              <div className="surface-recessed archive-empty-inline stack-sm">
                <p>No favorited exercises yet. Tap the heart on any move in the Practice library to keep it close.</p>
                <div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setPracticeSection('library');
                      setActiveTab('practice');
                    }}
                  >
                    Open exercise library
                  </button>
                </div>
              </div>
            ) : (
              <div className="archive-fav-list">
                {favoriteExercises.map((ex) => (
                  <div key={ex.id} className="archive-fav-row">
                    <div className="archive-fav-info">
                      <strong className="archive-fav-title">{ex.title}</strong>
                      <div className="meta-line tabular">
                        <span>{MODALITY_LABELS[ex.modality]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{HUB_META[ex.hub].shortTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{`${ex.durationSec}s${ex.sideMode === 'bilateral' ? ' / side' : ''}`}</span>
                      </div>
                    </div>
                    <div className="archive-fav-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setInspectedExercise(ex)}
                      >
                        <Eye size={15} aria-hidden="true" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Remove ${ex.title} from favorites`}
                        onClick={() => toggleFavorite(ex.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Archived Diagnostic Scans */}
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">On-device symmetry ledger</p>
                <h2 className="archive-section-title">Archived Diagnostic Scans</h2>
              </div>
              <span className="tag tabular">
                <ScanFace size={13} aria-hidden="true" />
                {user.scanHistory.length}
              </span>
            </div>

            {scanTrend && (
              <div className="callout sage">
                <ScanFace size={17} aria-hidden="true" />
                <div className="tabular">
                  <strong>{`Since ${scanTrend.earliestDate}: `}</strong>
                  {`Symmetry ${scanTrend.symDelta >= 0 ? `+${scanTrend.symDelta}` : scanTrend.symDelta}% · Brow tension ${
                    scanTrend.browDelta === 0
                      ? 'steady'
                      : scanTrend.browDelta < 0
                        ? `${Math.abs(scanTrend.browDelta)} pts calmer`
                        : `+${scanTrend.browDelta} pts`
                  }`}
                </div>
              </div>
            )}

            {user.scanHistory.length === 0 ? (
              <div className="surface-recessed archive-empty-inline stack-sm">
                <p>
                  No diagnostic scans saved yet. Run a private snapshot in Mirror AI to compare symmetry, brow tension, and head tilt over time.
                </p>
                <div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setActiveTab('mirror')}
                  >
                    Open Mirror AI
                  </button>
                </div>
              </div>
            ) : (
              <div className="archive-scan-list">
                {user.scanHistory.map((scan) => {
                  const srcMeta = SCAN_SOURCE_META[scan.source];
                  return (
                    <article key={scan.id} className="archive-scan-card surface-recessed">
                      <div className="row-between">
                        <span className="archive-scan-date tabular">{formatShortDate(scan.createdAt)}</span>
                        <span className={`tag ${srcMeta.tagClass}`}>{srcMeta.label}</span>
                      </div>

                      <div className="archive-scan-metrics tabular">
                        <div className="archive-scan-metric">
                          <span className="archive-scan-metric-val">{`${Math.round(scan.symmetryScore)}%`}</span>
                          <span className="archive-scan-metric-label">Symmetry</span>
                        </div>
                        <div className="archive-scan-metric">
                          <span className="archive-scan-metric-val">{`${Math.round(scan.browTensionScore)}/100`}</span>
                          <span className="archive-scan-metric-label">Brow tension</span>
                        </div>
                        <div className="archive-scan-metric">
                          <span className="archive-scan-metric-val">{`${Number(scan.headTiltDeg).toFixed(1)}°`}</span>
                          <span className="archive-scan-metric-label">Head tilt</span>
                        </div>
                      </div>

                      {scan.focusZones.length > 0 && (
                        <div className="row archive-scan-zones">
                          {scan.focusZones.map((zone) => (
                            <span key={zone} className="tag">
                              {FACIAL_ZONE_LABELS[zone] ?? zone.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="archive-scan-summary">{scan.summary}</p>
                      {scan.realisticNote && <p className="archive-scan-note">{scan.realisticNote}</p>}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* === IMPORT WORKOUT MODAL === */}
      {importOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-workout-title"
          onClick={() => setImportOpen(false)}
        >
          <div className="modal-panel archive-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Local import</p>
                <h2 id="import-workout-title" className="archive-modal-title">Import shared workout</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close import modal"
                onClick={() => setImportOpen(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="stack-md">
              <p className="archive-modal-lead">
                Paste a Stillform share URL (<code>#workout=…</code>), a bare share code, or raw exported JSON — or select a <code>.json</code> file from your device.
              </p>

              <div className="field">
                <label htmlFor="archive-import-textarea">Share link, code, or JSON</label>
                <textarea
                  id="archive-import-textarea"
                  className="textarea archive-import-textarea"
                  rows={5}
                  placeholder="https://…/#workout=eyJ2Ijox… or { &quot;title&quot;: &quot;Morning Flow&quot;, … }"
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    if (importError) setImportError('');
                  }}
                />
              </div>

              <div className="row">
                <label className="btn btn-secondary btn-sm archive-file-label">
                  <Upload size={15} aria-hidden="true" />
                  Upload .json file
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={handleImportFile}
                  />
                </label>
              </div>

              {importError && (
                <div className="callout amber" role="alert">
                  <ShieldAlert size={17} aria-hidden="true" />
                  <span>{importError}</span>
                </div>
              )}

              <hr className="divider" />

              <div className="archive-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!importInput.trim()}
                  onClick={() => handleImportSubmit(true)}
                >
                  <Pencil size={15} aria-hidden="true" />
                  Import &amp; open in Maker
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!importInput.trim()}
                  onClick={() => handleImportSubmit(false)}
                >
                  <Download size={15} aria-hidden="true" />
                  Import to Archive
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === SHARE LINK MODAL === */}
      {shareWorkout && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-workout-title"
          onClick={() => setShareWorkout(null)}
        >
          <div className="modal-panel archive-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Direct URL encoding</p>
                <h2 id="share-workout-title" className="archive-modal-title">{shareWorkout.title}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close share modal"
                onClick={() => setShareWorkout(null)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="stack-md">
              <div className="field">
                <label htmlFor="archive-share-url">Copyable share link</label>
                <textarea
                  id="archive-share-url"
                  className="textarea archive-share-textarea"
                  rows={3}
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>

              <div className="callout sage">
                <Lock size={17} aria-hidden="true" />
                <span>
                  The entire workout — exercises, timings, rests, and block notes — is encoded directly inside this URL with zero server or cloud storage.
                </span>
              </div>

              <div className="archive-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleExportWorkoutJson(shareWorkout)}
                >
                  <FileDown size={15} aria-hidden="true" />
                  Export JSON
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleCopyShareUrl()}>
                  {shareCopied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {shareCopied ? 'Link copied' : 'Copy link'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === EXERCISE DETAIL MODAL === */}
      {inspectedExercise && (
        <ExerciseDetailModal exercise={inspectedExercise} onClose={() => setInspectedExercise(null)} />
      )}
    </div>
  );
}

export default ArchivePage;
