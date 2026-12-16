import {
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Check,
  Download,
  EyeOff,
  Heart,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { GuideModal } from '../components/GuideModal';
import {
  ALL_EXERCISES,
  BODY_EXERCISES,
  BOOST_OPTIONS,
  DURATION_OPTIONS,
  FACIAL_EXERCISES,
  HUB_META,
  LEVEL_OPTIONS,
  MODALITY_LABELS,
  REST_OPTIONS,
  ROUTINE_STYLE_OPTIONS,
} from '../data/exercises';
import { GUIDE_ARTICLES } from '../data/guides';
import { MEDIA } from '../data/media';
import { MICRO_ROUTINES, PROGRAM_TRACKS } from '../data/programs';
import { checkExerciseSafety } from '../engine/safety';
import {
  buildMicroRoutine,
  buildProgramDayRoutine,
  countUniqueConfigurations,
  generateSequence,
} from '../engine/sequenceEngine';
import { useApp } from '../state/useApp';
import type {
  BoostId,
  CategoryHub,
  Exercise,
  FitnessLevel,
  GuideArticle,
  Modality,
  ProgramTrack,
  RoutineStyle,
} from '../types/domain';

function resolveMediaCover(key: string): string {
  return key in MEDIA ? MEDIA[key as keyof typeof MEDIA] : MEDIA.makerStudio;
}

export function PracticePage() {
  const {
    user,
    practiceSection,
    setPracticeSection,
    libraryHubFilter,
    setLibraryHubFilter,
    offlinePacks,
    offlineProgress,
    startRoutine,
    downloadRoutineOffline,
    downloadBootcampOffline,
    openMakerNew,
    openMakerFromRoutine,
    saveRoutineAsCustomWorkout,
    toggleFavorite,
    notify,
  } = useApp();

  const [selectedGuide, setSelectedGuide] = useState<GuideArticle | null>(null);

  // Sequence builder state
  const [style, setStyle] = useState<RoutineStyle>(
    user.contraindications.includes('wheelchair') ? 'wheelchair_flow' : 'head_to_toe',
  );
  const [durationMin, setDurationMin] = useState<number>(12);
  const [level, setLevel] = useState<FitnessLevel>('beginner');
  const [primaryBoost, setPrimaryBoost] = useState<BoostId>('jawline');
  const [secondaryBoost, setSecondaryBoost] = useState<BoostId>('posture');
  const [pace, setPace] = useState<'slow' | 'steady' | 'flowing'>('steady');
  const [restSec, setRestSec] = useState<number>(user.defaultRestSec);
  const [seed, setSeed] = useState<number>(4201);

  const generatedRoutine = useMemo(
    () =>
      generateSequence(
        { style, durationMin, level, primaryBoost, secondaryBoost, pace, restSec, seed },
        {
          contraindications: user.contraindications,
          hiddenIds: user.hiddenExerciseIds,
          recentIds: user.recentExerciseIds,
          defaultDifficulty: user.defaultDifficulty,
        },
      ),
    [style, durationMin, level, primaryBoost, secondaryBoost, pace, restSec, seed, user],
  );

  const uniqueConfigs = useMemo(() => countUniqueConfigurations(user.contraindications), [user.contraindications]);

  // Program state
  const [programFilter, setProgramFilter] = useState<'all' | 'facial' | 'bed' | 'chair' | 'adaptive'>('all');
  const [expandedProg, setExpandedProg] = useState<ProgramTrack | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(1);

  // Library state
  const [query, setQuery] = useState('');
  const [modalityFilter, setModalityFilter] = useState<Modality | 'all'>('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [showFilteredOut, setShowFilteredOut] = useState(false);
  const [visibleCount, setVisibleCount] = useState(36);
  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);

  const filteredExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_EXERCISES.filter((ex) => {
      if (libraryHubFilter !== 'all' && ex.hub !== libraryHubFilter) return false;
      if (modalityFilter !== 'all' && ex.modality !== modalityFilter) return false;
      if (savedOnly && !user.favoriteExerciseIds.includes(ex.id)) return false;
      const safety = checkExerciseSafety(ex, user.contraindications);
      if (!showFilteredOut && !safety.safe) return false;
      if (q) {
        const hay = `${ex.title} ${ex.summary} ${MODALITY_LABELS[ex.modality]} ${ex.muscleLabels.join(' ')} ${ex.zone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [query, libraryHubFilter, modalityFilter, savedOnly, showFilteredOut, user.favoriteExerciseIds, user.contraindications]);

  const hiddenBySafetyCount = useMemo(
    () => ALL_EXERCISES.filter((ex) => !checkExerciseSafety(ex, user.contraindications).safe).length,
    [user.contraindications],
  );

  const visiblePrograms = useMemo(
    () =>
      PROGRAM_TRACKS.filter((p) => {
        if (programFilter === 'all') return true;
        if (programFilter === 'adaptive') return Boolean(p.isAdaptive || p.id === 'prog_senior_30');
        if (programFilter === 'bed') return p.hub === 'bed' || p.hub === 'yoga';
        return p.hub === programFilter;
      }),
    [programFilter],
  );

  const launchStyleQuick = (s: RoutineStyle, dur = 10, eyesFree?: boolean) => {
    const rt = generateSequence(
      { style: s, durationMin: dur, level: 'beginner', primaryBoost: 'none', secondaryBoost: 'none', pace: 'steady', restSec: user.defaultRestSec, seed: Date.now() },
      { contraindications: user.contraindications, hiddenIds: user.hiddenExerciseIds, recentIds: user.recentExerciseIds, defaultDifficulty: user.defaultDifficulty },
    );
    startRoutine(rt, eyesFree);
  };

  return (
    <div className="animate-in">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Practice studio</p>
          <h1>Every movement, tailored &amp; safe</h1>
          <p>
            {`${FACIAL_EXERCISES.length} facial & neck exercises paired with ${BODY_EXERCISES.length} bed, chair, Wall Pilates, Tai Chi, and restorative movements — ${ALL_EXERCISES.length} unique entries in total.`}
          </p>
          <div className="row" style={{ marginTop: 14 }}>
            <button
              id="practice-open-maker-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openMakerNew()}
            >
              <Plus size={15} aria-hidden="true" />
              Build custom workout
            </button>
          </div>
        </div>

        <div className="segmented" role="tablist" aria-label="Practice studio sections">
          {([
            ['hubs', 'Hubs'],
            ['builder', 'Sequence Builder'],
            ['programs', 'Bootcamps'],
            ['library', `Library (${ALL_EXERCISES.length})`],
            ['guides', `Guides (${GUIDE_ARTICLES.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`practice-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={practiceSection === id}
              className="segmented-btn"
              onClick={() => setPracticeSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* === HUBS === */}
      {practiceSection === 'hubs' && (
        <div className="stack-lg">
          <div className="grid-2">
            {(['facial', 'bed', 'chair', 'yoga'] as CategoryHub[]).map((hubId) => {
              const hub = HUB_META[hubId];
              const count = ALL_EXERCISES.filter((e) => e.hub === hubId).length;
              return (
                <article key={hub.id} className="media-card">
                  <div className="media-card-img" style={{ aspectRatio: '16 / 10' }}>
                    <img src={hub.image} alt={hub.title} />
                  </div>
                  <div className="media-card-body">
                    <span className="tag tabular" style={{ alignSelf: 'flex-start' }}>{count} movements</span>
                    <h2>{hub.title}</h2>
                    <p style={{ fontSize: '0.92rem' }}>{hub.description}</p>
                    <div className="media-card-foot">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => launchStyleQuick(hub.defaultStyle, 10)}
                      >
                        <Play size={14} /> Quick 10-min flow
                      </button>
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => {
                          setLibraryHubFilter(hub.id);
                          setPracticeSection('library');
                        }}
                      >
                        Explore moves
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <section>
            <div className="section-head">
              <div>
                <p className="eyebrow">Specialty modules</p>
                <h2>Wall Pilates, Tai Chi Walking &amp; Adaptive Care</h2>
              </div>
            </div>
            <div className="grid-3">
              <article className="media-card">
                <div className="media-card-img">
                  <img src={MEDIA.hubWall} alt="Wall Pilates posture alignment" />
                </div>
                <div className="media-card-body">
                  <h3>Wall Pilates</h3>
                  <p style={{ fontSize: '0.86rem' }}>Plumb-line posture, angel slides, wrist-safe forearm presses &amp; gentle glides.</p>
                  <div className="media-card-foot">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => launchStyleQuick('wall_pilates', 12)}>
                      Start 12 min
                    </button>
                  </div>
                </div>
              </article>

              <article className="media-card">
                <div className="media-card-img">
                  <img src={MEDIA.hubAdaptive} alt="Wheelchair inclusive seated stretch" />
                </div>
                <div className="media-card-body">
                  <h3>Wheelchair Adaptive</h3>
                  <p style={{ fontSize: '0.86rem' }}>100% seated flows with rotator-cuff care, reverse flies &amp; seated Cloud Hands.</p>
                  <div className="media-card-foot">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => launchStyleQuick('wheelchair_flow', 10)}>
                      Start 10 min
                    </button>
                  </div>
                </div>
              </article>

              <article className="media-card">
                <div className="media-card-img">
                  <img src={MEDIA.taichiFlow} alt="Tai Chi walking balance and mindful breath flow" />
                </div>
                <div className="media-card-body">
                  <h3>Tai Chi Walking</h3>
                  <p style={{ fontSize: '0.86rem' }}>Slow-motion cat-step heel walks, weight shifts, and Cloud Hands for balance.</p>
                  <div className="media-card-foot">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => launchStyleQuick('tai_chi', 10)}>
                      Start 10 min
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <section>
            <div className="section-head">
              <div>
                <p className="eyebrow">Targeted micro-routines · Free</p>
                <h2>All 8 quick resets (3–5 min)</h2>
              </div>
            </div>
            <div className="grid-4">
              {MICRO_ROUTINES.map((m) => (
                <div key={m.id} className="micro-card">
                  <div className="row-between">
                    <span className="tag tabular">{`${m.minutes} min`}</span>
                    {m.eyesFreeRecommended && <span className="tag tag-sage">Eyes-free</span>}
                  </div>
                  <h3>{m.title}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{m.subtitle}</p>
                  <div className="row" style={{ marginTop: 'auto', paddingTop: 8, gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        const rt = buildMicroRoutine(m.id, user.contraindications, user.defaultRestSec, user.defaultDifficulty);
                        if (rt) startRoutine(rt);
                      }}
                    >
                      <Play size={13} aria-hidden="true" /> Start
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Edit ${m.title} in Workout Maker`}
                      title="Edit in Workout Maker"
                      onClick={() => {
                        const rt = buildMicroRoutine(m.id, user.contraindications, user.defaultRestSec, user.defaultDifficulty);
                        if (rt) openMakerFromRoutine(rt);
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Save ${m.title} offline`}
                      title="Save offline"
                      onClick={() => {
                        const rt = buildMicroRoutine(m.id, user.contraindications, user.defaultRestSec, user.defaultDifficulty);
                        if (rt) downloadRoutineOffline(rt, 'micro');
                      }}
                    >
                      <Download size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* === ALGORITHMIC SEQUENCE BUILDER === */}
      {practiceSection === 'builder' && (
        <div className="split-asymmetric">
          <div className="surface surface-pad stack-md">
            <div>
              <p className="eyebrow">Algorithmic sequence generator</p>
              <h2 style={{ marginTop: 4 }}>Build a fresh, non-repetitive routine</h2>
              <p style={{ marginTop: 4, fontSize: '0.9rem' }}>
                <strong className="tabular">{uniqueConfigs.toLocaleString()}</strong> unique parameter configurations
                currently available for your safety profile — automatically avoiding recently completed moves.
              </p>
            </div>

            <div className="field">
              <label htmlFor="seq-style">Routine style</label>
              <select
                id="seq-style"
                className="select"
                value={style}
                onChange={(e) => setStyle(e.target.value as RoutineStyle)}
              >
                {ROUTINE_STYLE_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    disabled={user.contraindications.includes('wheelchair') && opt.id === 'wall_pilates'}
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                {ROUTINE_STYLE_OPTIONS.find((o) => o.id === style)?.summary}
              </span>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="seq-duration">Duration</label>
                <select
                  id="seq-duration"
                  className="select"
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                >
                  {DURATION_OPTIONS.map((d) => (
                    <option key={d} value={d}>{d} minutes</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="seq-level">Level</label>
                <select
                  id="seq-level"
                  className="select"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as FitnessLevel)}
                >
                  {LEVEL_OPTIONS.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="seq-boost-1">Primary Boost area</label>
                <select
                  id="seq-boost-1"
                  className="select"
                  value={primaryBoost}
                  onChange={(e) => setPrimaryBoost(e.target.value as BoostId)}
                >
                  {BOOST_OPTIONS.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="seq-boost-2">Secondary Boost (optional)</label>
                <select
                  id="seq-boost-2"
                  className="select"
                  value={secondaryBoost}
                  onChange={(e) => setSecondaryBoost(e.target.value as BoostId)}
                >
                  {BOOST_OPTIONS.slice(0, 12).map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <span className="field-label">Pace</span>
                <div className="chip-row">
                  {(['slow', 'steady', 'flowing'] as const).map((p) => (
                    <button key={p} type="button" className="chip" aria-pressed={pace === p} onClick={() => setPace(p)}>
                      {`${p[0].toUpperCase()}${p.slice(1)}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="field-label">Rest interval</span>
                <div className="chip-row">
                  {REST_OPTIONS.map((r) => (
                    <button key={r} type="button" className="chip tabular" aria-pressed={restSec === r} onClick={() => setRestSec(r)}>
                      {r}s
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="row" style={{ marginTop: 6 }}>
              <button
                id="seq-shuffle-btn"
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSeed((s) => s + 137);
                  notify('Generated a fresh non-repetitive sequence.');
                }}
              >
                <RefreshCw size={15} /> Shuffle fresh sequence
              </button>
            </div>
          </div>

          {/* Live generated preview */}
          <aside className="surface surface-pad stack-md" aria-label="Generated routine preview">
            <div className="row-between">
              <span className="tag tag-sage">
                <ShieldCheck size={13} />
                {user.contraindications.length === 0 ? 'Safe pool ready' : `${user.contraindications.length} filter(s) enforced`}
              </span>
              <span className="meta-line tabular">~{generatedRoutine.totalMinutes} min · {generatedRoutine.steps.length} steps</span>
            </div>

            <div>
              <h2>{generatedRoutine.title}</h2>
              <p style={{ fontSize: '0.88rem', marginTop: 4 }}>{generatedRoutine.subtitle}</p>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <button id="seq-start-btn" type="button" className="btn btn-primary" onClick={() => startRoutine(generatedRoutine)}>
                <Play size={16} aria-hidden="true" /> Start flow
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => startRoutine(generatedRoutine, true)}>
                <EyeOff size={15} aria-hidden="true" /> Eyes-free
              </button>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => downloadRoutineOffline(generatedRoutine, 'builder')}
              >
                {offlinePacks.some((p) => p.routineId === generatedRoutine.id) ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Download size={14} aria-hidden="true" />
                )}
                Save offline
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => saveRoutineAsCustomWorkout(generatedRoutine)}
              >
                <BookmarkPlus size={14} aria-hidden="true" />
                Save to Archive
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openMakerFromRoutine(generatedRoutine)}
              >
                <Pencil size={13} aria-hidden="true" />
                Customize in Maker
              </button>
            </div>

            <div style={{ maxHeight: 400, overflowY: 'auto', paddingRight: 4 }}>
              {generatedRoutine.steps.map((s, idx) => (
                <div key={s.instanceId} className="step-row">
                  <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                    <span className="step-index">{idx + 1}</span>
                    <button
                      type="button"
                      style={{ textAlign: 'left', minWidth: 0 }}
                      onClick={() => setInspectedExercise(s.exercise)}
                    >
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>
                        {s.exercise.title}{s.side !== 'center' ? ` (${s.side})` : ''}
                      </strong>
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {s.exercise.phase} · {MODALITY_LABELS[s.exercise.modality]}
                      </span>
                    </button>
                  </div>
                  <span className="meta-line tabular">{s.durationSec}s</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* === BOOTCAMPS & ADAPTIVE TRACKS === */}
      {practiceSection === 'programs' && (
        <div className="stack-md">
          <div className="chip-row">
            {([
              ['all', 'All tracks (10)'],
              ['facial', 'Facial bootcamps'],
              ['bed', 'Bed & restorative'],
              ['chair', 'Chair, Wall & Tai Chi'],
              ['adaptive', 'Senior, Wheelchair & Recovery'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className="chip" aria-pressed={programFilter === id} onClick={() => setProgramFilter(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="grid-2">
            {visiblePrograms.map((prog) => {
              const done = user.programProgress[prog.id] ?? [];
              const nextDay = Math.min(prog.durationDays, done.length + 1);
              const cachedDays = offlinePacks.filter((p) => p.programId === prog.id).length;
              const allDaysCached = cachedDays >= prog.durationDays;
              return (
                <article key={prog.id} className="media-card">
                  <div className="media-card-img" style={{ aspectRatio: '16 / 9' }}>
                    <img src={prog.image} alt={prog.title} />
                  </div>
                  <div className="media-card-body">
                    <div className="row">
                      <span className="tag tabular">{`${prog.durationDays} days`}</span>
                      <span className="tag">{prog.minutesPerDay}</span>
                      {prog.isAdaptive && <span className="tag tag-sage">Inclusive adaptive</span>}
                      {cachedDays > 0 && (
                        <span className="tag tag-sage tabular">
                          <Check size={12} aria-hidden="true" />
                          {`${cachedDays} / ${prog.durationDays} offline`}
                        </span>
                      )}
                      <span className={prog.isFreePreview ? 'tag tag-sage' : 'tag'}>
                        {prog.isFreePreview ? 'Free' : 'Full Studio (local preview unlocked)'}
                      </span>
                    </div>
                    <h2>{prog.title}</h2>
                    <p style={{ fontSize: '0.9rem' }}>{prog.description}</p>
                    <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      <strong>Realistic expectation:</strong>{' '}{prog.scienceExpectation}
                    </p>
                    <div className="progress-track" style={{ marginTop: 4 }}>
                      <div className="progress-fill sage" style={{ width: `${(done.length / prog.durationDays) * 100}%` }} />
                    </div>
                    <div className="media-card-foot" style={{ flexWrap: 'wrap', gap: 10 }}>
                      <span className="meta-line tabular">{`${done.length} / ${prog.durationDays} days done`}</span>
                      <div className="row" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          disabled={Boolean(offlineProgress?.active)}
                          onClick={() => downloadBootcampOffline(prog.id)}
                        >
                          {allDaysCached ? <Check size={13} aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                          {allDaysCached ? 'All days offline' : 'Save all days offline'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setExpandedProg(prog);
                            setSelectedDay(nextDay);
                          }}
                        >
                          Pick day
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            const rt = buildProgramDayRoutine(prog.id, nextDay, user);
                            if (rt) startRoutine(rt);
                          }}
                        >
                          <Play size={14} aria-hidden="true" />{` Start Day ${nextDay}`}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* === FULL 700+ EXERCISE LIBRARY === */}
      {practiceSection === 'library' && (
        <div className="stack-md">
          <div className="surface surface-pad stack-md">
            <div className="grid-3" style={{ gap: 12 }}>
              <div className="search-wrap" style={{ gridColumn: 'span 2' }}>
                <Search size={17} aria-hidden="true" />
                <input
                  id="library-search"
                  type="search"
                  className="input"
                  placeholder="Search 913 exercises (e.g. cheek squat, masseter, tongue, bed crunch, wall angel)…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(36);
                  }}
                />
              </div>
              <select
                id="library-modality"
                className="select"
                aria-label="Filter by modality"
                value={modalityFilter}
                onChange={(e) => {
                  setModalityFilter(e.target.value as Modality | 'all');
                  setVisibleCount(36);
                }}
              >
                <option value="all">All modalities</option>
                {(Object.keys(MODALITY_LABELS) as Modality[]).map((m) => (
                  <option key={m} value={m}>{MODALITY_LABELS[m]}</option>
                ))}
              </select>
            </div>

            <div className="row-between">
              <div className="chip-row">
                {(['all', 'facial', 'bed', 'chair', 'yoga'] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="chip"
                    aria-pressed={libraryHubFilter === h}
                    onClick={() => {
                      setLibraryHubFilter(h);
                      setVisibleCount(36);
                    }}
                  >
                    {h === 'all' ? 'All hubs' : HUB_META[h].shortTitle}
                  </button>
                ))}
                <button
                  type="button"
                  className="chip"
                  aria-pressed={savedOnly}
                  onClick={() => setSavedOnly((v) => !v)}
                >
                  <Heart size={14} /> Saved ({user.favoriteExerciseIds.length})
                </button>
              </div>

              {hiddenBySafetyCount > 0 && (
                <label className="row" style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                  <input
                    id="toggle-show-filtered"
                    type="checkbox"
                    checked={showFilteredOut}
                    onChange={(e) => setShowFilteredOut(e.target.checked)}
                  />
                  Show {hiddenBySafetyCount} safety-filtered moves
                </label>
              )}
            </div>
          </div>

          <div className="row-between">
            <span className="meta-line tabular">
              Showing {Math.min(visibleCount, filteredExercises.length)} of {filteredExercises.length} movements
            </span>
          </div>

          <div className="surface" style={{ overflow: 'hidden' }}>
            {filteredExercises.slice(0, visibleCount).map((ex) => {
              const safety = checkExerciseSafety(ex, user.contraindications);
              const isFav = user.favoriteExerciseIds.includes(ex.id);
              return (
                <div key={ex.id} className={`library-row ${safety.safe ? '' : 'filtered-out'}`}>
                  <div style={{ minWidth: 220, flex: 1 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <strong style={{ fontSize: '0.96rem' }}>{ex.title}</strong>
                      <span className="tag">{MODALITY_LABELS[ex.modality]}</span>
                      <span className="tag tabular">{ex.durationSec}s{ex.sideMode === 'bilateral' ? '/side' : ''}</span>
                      {!safety.safe && (
                        <span className="tag tag-amber">
                          <ShieldAlert size={12} /> Guarded
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: 3 }}>
                      {safety.safe ? ex.summary : safety.reason}
                    </p>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={isFav ? `Remove ${ex.title} from saved` : `Save ${ex.title}`}
                      onClick={() => toggleFavorite(ex.id)}
                    >
                      <Heart size={16} fill={isFav ? 'currentColor' : 'none'} color={isFav ? 'var(--accent)' : undefined} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setInspectedExercise(ex)}
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredExercises.length === 0 && (
              <div style={{ padding: 32, textAlign: 'center' }}>
                <p>No exercises match those filters. Try clearing your search or toggling “Show safety-filtered moves”.</p>
              </div>
            )}
          </div>

          {visibleCount < filteredExercises.length && (
            <div style={{ textAlign: 'center' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setVisibleCount((c) => c + 48)}>
                {`Load 48 more movements (${filteredExercises.length - visibleCount} remaining)`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* === TECHNIQUE & SCIENCE GUIDES === */}
      {practiceSection === 'guides' && (
        <div className="stack-md">
          <div className="surface-recessed row-between" style={{ padding: '16px 20px' }}>
            <div className="row" style={{ gap: 10 }}>
              <BookOpen size={18} color="var(--sage)" aria-hidden="true" />
              <div>
                <strong style={{ fontSize: '0.96rem', display: 'block' }}>Evidence-grounded studio notes</strong>
                <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  Short 2–3 minute reads on lymphatic pressure, balancing all 57 facial muscles, safe tongue posture, and adaptive care — stored offline.
                </span>
              </div>
            </div>
            <span className="tag tag-sage tabular">{`${GUIDE_ARTICLES.length} guides`}</span>
          </div>

          <div className="grid-2">
            {GUIDE_ARTICLES.map((article) => (
              <button
                key={article.id}
                type="button"
                className="media-card"
                onClick={() => setSelectedGuide(article)}
              >
                <div className="media-card-img" style={{ aspectRatio: '16 / 9' }}>
                  <img src={resolveMediaCover(article.coverKey)} alt={article.title} />
                </div>
                <div className="media-card-body">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="tag">{article.eyebrow}</span>
                    <span className="tag tag-sage tabular">{`${article.sections.length} sections`}</span>
                  </div>
                  <h2>{article.title}</h2>
                  <p style={{ fontSize: '0.9rem' }}>{article.summary}</p>
                  <div className="surface-recessed" style={{ padding: '10px 12px', marginTop: 4, fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                    <strong>Key takeaway:</strong>{' '}{article.keyTakeaway}
                  </div>
                  <div className="media-card-foot" style={{ width: '100%' }}>
                    <span className="meta-line tabular">{`${article.readMinutes} min read`}</span>
                    <span className="btn-link" style={{ minHeight: 26, fontSize: '0.86rem' }}>
                      Read full guide <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Program Day Picker Modal */}
      {expandedProg && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="prog-modal-title" onClick={() => setExpandedProg(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">{expandedProg.durationDays}-day guided track · {expandedProg.minutesPerDay}</p>
                <h2 id="prog-modal-title" style={{ marginTop: 4 }}>{expandedProg.title}</h2>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExpandedProg(null)}>Close</button>
            </div>
            <div className="stack-md">
              <p>{expandedProg.description}</p>
              <ul className="player-steps-list">
                {expandedProg.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
              <div>
                <span className="field-label">Select a day to begin</span>
                <div className="chip-row" style={{ marginTop: 8, maxHeight: 190, overflowY: 'auto' }}>
                  {Array.from({ length: expandedProg.durationDays }, (_, i) => i + 1).map((d) => {
                    const isDone = (user.programProgress[expandedProg.id] ?? []).includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        className={`chip tabular ${isDone ? 'selected-sage' : ''}`}
                        aria-pressed={selectedDay === d}
                        onClick={() => setSelectedDay(d)}
                      >
                        {isDone && <Check size={12} />} Day {d}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="row-between">
                <span className="meta-line">Adapted to your safety filters automatically</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const rt = buildProgramDayRoutine(expandedProg.id, selectedDay, user);
                    setExpandedProg(null);
                    if (rt) startRoutine(rt);
                  }}
                >
                  <Play size={15} /> Launch Day {selectedDay}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {inspectedExercise && (
        <ExerciseDetailModal exercise={inspectedExercise} onClose={() => setInspectedExercise(null)} />
      )}

      {selectedGuide && (
        <GuideModal article={selectedGuide} onClose={() => setSelectedGuide(null)} />
      )}
    </div>
  );
}
