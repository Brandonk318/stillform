import {
  Archive,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  EyeOff,
  Lightbulb,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BreathingPacer } from '../components/BreathingPacer';
import { GuideModal } from '../components/GuideModal';
import { HUB_META } from '../data/exercises';
import { DAILY_INSIGHTS, GUIDE_ARTICLES } from '../data/guides';
import { MEDIA } from '../data/media';
import { MICRO_ROUTINES, PROGRAM_TRACKS } from '../data/programs';
import { buildAdaptiveDailyRoutine, buildMicroRoutine, buildProgramDayRoutine } from '../engine/sequenceEngine';
import { formatGreeting, todayIsoDate } from '../services/format';
import { analyzeCustomWorkout, buildRoutineFromCustomWorkout } from '../services/workoutCodec';
import { useApp } from '../state/useApp';
import type { CategoryHub, EnergyLevel, GuideArticle, MoodLevel } from '../types/domain';

function resolveMediaCover(key: string): string {
  return key in MEDIA ? MEDIA[key as keyof typeof MEDIA] : MEDIA.makerStudio;
}

function getDailyInsightBaseIndex(isoDate: string): number {
  let hash = 0;
  for (let i = 0; i < isoDate.length; i++) {
    hash = (hash * 31 + isoDate.charCodeAt(i)) % 997;
  }
  return hash % DAILY_INSIGHTS.length;
}

export function TodayPage() {
  const {
    user,
    todayLog,
    offlinePacks,
    startRoutine,
    saveCheckIn,
    downloadRoutineOffline,
    openMakerNew,
    openMakerEdit,
    openMakerFromRoutine,
    saveRoutineAsCustomWorkout,
    setActiveTab,
    setPracticeSection,
    setArchiveSection,
    setLibraryHubFilter,
  } = useApp();

  const [showSteps, setShowSteps] = useState(false);
  const [energy, setEnergy] = useState<EnergyLevel>(user.todayCheckIn?.energy ?? 'steady');
  const [mood, setMood] = useState<MoodLevel>(user.todayCheckIn?.mood ?? 'calm');
  const [mins, setMins] = useState<number>(user.todayCheckIn?.timeAvailableMin ?? user.dailyGoalMin);
  const [insightOffset, setInsightOffset] = useState(0);
  const [selectedGuide, setSelectedGuide] = useState<GuideArticle | null>(null);

  const todayKey = todayIsoDate();
  const activeInsightIndex = (getDailyInsightBaseIndex(todayKey) + insightOffset) % DAILY_INSIGHTS.length;
  const activeInsight = DAILY_INSIGHTS[activeInsightIndex];

  const dailyRoutine = useMemo(
    () => buildAdaptiveDailyRoutine(user, user.todayCheckIn),
    [user],
  );

  const pinnedWorkouts = useMemo(
    () =>
      user.customWorkouts
        .filter((w) => w.pinned && !w.archived)
        .slice(0, 3)
        .map((workout) => ({
          workout,
          analysis: analyzeCustomWorkout(workout.blocks, user.contraindications),
        })),
    [user.customWorkouts, user.contraindications],
  );

  const isDailySavedOffline = offlinePacks.some((p) => p.routineId === dailyRoutine.id);

  const heroImage =
    dailyRoutine.style === 'bed_winddown'
      ? MEDIA.eveningBed
      : dailyRoutine.style === 'bed_morning'
        ? MEDIA.hubBed
        : user.contraindications.includes('wheelchair')
          ? MEDIA.hubAdaptive
          : MEDIA.heroSculpt;

  const heroAlt =
    dailyRoutine.style === 'bed_winddown'
      ? 'Warm evening bedside Pilates and gentle facial wind-down in soft lamplight'
      : dailyRoutine.style === 'bed_morning'
        ? 'Gentle morning bed Pilates and lymphatic refresh in soft daylight'
        : user.contraindications.includes('wheelchair')
          ? 'Inclusive seated adaptive stretching and facial sculpting in sunlit room'
          : 'Calm morning guided facial sculpting and gentle wellness routine in soft daylight';

  const applyCheckIn = (nextE: EnergyLevel, nextM: MoodLevel, nextMin: number) => {
    setEnergy(nextE);
    setMood(nextM);
    setMins(nextMin);
    saveCheckIn({ date: todayIsoDate(), energy: nextE, mood: nextM, timeAvailableMin: nextMin });
  };

  const openHub = (hub: CategoryHub) => {
    setLibraryHubFilter(hub);
    setPracticeSection('library');
    setActiveTab('practice');
  };

  // Pick active started bootcamp or 3 balanced highlights
  const featuredPrograms = useMemo(() => {
    const started = PROGRAM_TRACKS.filter((p) => (user.programProgress[p.id]?.length ?? 0) > 0);
    if (started.length >= 3) return started.slice(0, 3);
    const defaults = user.contraindications.includes('wheelchair')
      ? ['prog_wheelchair_28', 'prog_jaw_neck_21', 'prog_eye_lift_15']
      : user.latestScan?.recommendedProgramId
        ? [user.latestScan.recommendedProgramId, 'prog_bed_28', 'prog_full_face_42']
        : ['prog_jaw_neck_21', 'prog_bed_28', 'prog_senior_30'];
    const merged = [...started];
    for (const id of defaults) {
      const found = PROGRAM_TRACKS.find((p) => p.id === id);
      if (found && !merged.some((x) => x.id === found.id)) merged.push(found);
    }
    return merged.slice(0, 3);
  }, [user.programProgress, user.contraindications, user.latestScan]);

  return (
    <div className="animate-in">
      {/* Editorial Hero */}
      <section className="hero-editorial" aria-labelledby="today-hero-heading">
        <div className="hero-copy">
          <div className="meta-line">
            <span>{formatGreeting()}{user.account.signedIn ? `, ${user.account.displayName}` : ''}</span>
            <span>·</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Lock size={13} aria-hidden="true" /> 100% local &amp; private
            </span>
          </div>

          <h1 id="today-hero-heading">{dailyRoutine.title}</h1>
          <p className="hero-lead">{dailyRoutine.subtitle}</p>

          <div className="row">
            <span className="tag tabular">{dailyRoutine.totalMinutes} min</span>
            <span className="tag tabular">{dailyRoutine.steps.length} guided steps</span>
            {dailyRoutine.eyesFreeRecommended && <span className="tag tag-sage">Eyes-free ready</span>}
            {user.contraindications.length > 0 && (
              <span className="tag tag-sage">
                <ShieldCheck size={13} aria-hidden="true" />
                {user.contraindications.length} safety guardrail{user.contraindications.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          <div className="hero-actions" style={{ marginTop: 4 }}>
            <button
              id="today-start-btn"
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 48, padding: '0 22px' }}
              onClick={() => startRoutine(dailyRoutine)}
            >
              <Play size={17} aria-hidden="true" />
              Start today’s flow
            </button>
            <button
              id="today-eyesfree-btn"
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 48, padding: '0 18px' }}
              onClick={() => startRoutine(dailyRoutine, true)}
            >
              <EyeOff size={16} aria-hidden="true" />
              Eyes-free
            </button>
            <button
              type="button"
              className="btn btn-soft"
              style={{ minHeight: 48, padding: '0 16px' }}
              aria-label="Save today's routine offline"
              onClick={() => downloadRoutineOffline(dailyRoutine, 'daily')}
            >
              {isDailySavedOffline ? <Check size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
              {isDailySavedOffline ? 'Saved offline' : 'Offline'}
            </button>
          </div>

          <div>
            <button
              type="button"
              className="btn-link"
              aria-expanded={showSteps}
              onClick={() => setShowSteps((v) => !v)}
            >
              {showSteps ? 'Hide sequence preview' : 'Preview movements in this flow'}
              {showSteps ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>

        <div className="hero-media">
          <img
            src={heroImage}
            alt={heroAlt}
          />
          <div className="hero-media-caption">
            <span>Free forever core · Zero cloud video upload</span>
            <button
              type="button"
              style={{ color: '#F4EFE8', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}
              onClick={() => {
                setPracticeSection('builder');
                setActiveTab('practice');
              }}
            >
              Customize
            </button>
          </div>
        </div>
      </section>

      {/* Expandable routine preview */}
      {showSteps && (
        <section className="surface surface-pad animate-in" style={{ marginTop: 16 }} aria-label="Today's sequence preview">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div>
              <h3>What’s inside today’s flow</h3>
              <span className="meta-line" style={{ marginTop: 2 }}>
                Tap any move mid-session to swap or switch Easier / Harder
              </span>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openMakerFromRoutine(dailyRoutine)}
              >
                <Pencil size={14} aria-hidden="true" />
                Edit in Workout Maker
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => saveRoutineAsCustomWorkout(dailyRoutine)}
              >
                <BookmarkPlus size={14} aria-hidden="true" />
                Save to Archive
              </button>
            </div>
          </div>
          {dailyRoutine.steps.map((s, idx) => (
            <div key={s.instanceId} className="step-row">
              <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                <span className="step-index">{idx + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: '0.93rem', display: 'block' }}>
                    {s.exercise.title}{s.side !== 'center' ? ` (${s.side})` : ''}
                  </strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{s.exercise.summary}</span>
                </div>
              </div>
              <span className="meta-line tabular" style={{ flexShrink: 0 }}>{s.durationSec}s</span>
            </div>
          ))}
        </section>
      )}

      {/* Quiet editorial metric strip */}
      <section className="stat-strip" aria-label="Daily overview">
        <div className="stat-cell">
          <div className="stat-value">{user.streakDays} {user.streakDays === 1 ? 'day' : 'days'}</div>
          <div className="stat-label">Current streak (best {user.longestStreak})</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value">{todayLog.minutesPracticed} / {user.dailyGoalMin} min</div>
          <div className="stat-label">Today’s practice ({user.totalMinutes} total)</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value">{todayLog.waterGlasses} / {todayLog.waterGoal}</div>
          <div className="stat-label">Glasses of water logged</div>
        </div>
        <div className="stat-cell">
          <div className="stat-value">{user.contraindications.length === 0 ? 'All clear' : `${user.contraindications.length} active`}</div>
          <div className="stat-label">
            <button type="button" className="btn-link" style={{ minHeight: 20, fontSize: '0.8rem' }} onClick={() => setActiveTab('settings')}>
              Safety guardrails
            </button>
          </div>
        </div>
      </section>

      {/* Adaptive Check-In */}
      <section className="section-block" aria-labelledby="checkin-heading">
        <div className="checkin-bar">
          <div>
            <p className="eyebrow">Adaptive daily plan</p>
            <h2 id="checkin-heading" style={{ fontSize: '1.35rem', marginTop: 3 }}>How are you arriving today?</h2>
          </div>

          <div className="row" style={{ gap: 16 }}>
            <div className="stack-sm">
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-muted)' }}>Energy</span>
              <div className="chip-row">
                {([
                  ['low', 'Low'],
                  ['steady', 'Steady'],
                  ['energized', 'Energized'],
                ] as [EnergyLevel, string][]).map(([val, lbl]) => (
                  <button
                    key={val}
                    id={`checkin-energy-${val}`}
                    type="button"
                    className="chip"
                    aria-pressed={energy === val}
                    onClick={() => applyCheckIn(val, mood, mins)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-sm">
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-muted)' }}>Mood</span>
              <div className="chip-row">
                {([
                  ['tense', 'Tense'],
                  ['calm', 'Calm'],
                  ['tired', 'Tired'],
                  ['bright', 'Bright'],
                ] as [MoodLevel, string][]).map(([val, lbl]) => (
                  <button
                    key={val}
                    id={`checkin-mood-${val}`}
                    type="button"
                    className="chip"
                    aria-pressed={mood === val}
                    onClick={() => applyCheckIn(energy, val, mins)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-sm">
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-muted)' }}>Time</span>
              <div className="chip-row">
                {[5, 10, 15, 20].map((m) => (
                  <button
                    key={m}
                    id={`checkin-min-${m}`}
                    type="button"
                    className="chip tabular"
                    aria-pressed={mins === m}
                    onClick={() => applyCheckIn(energy, mood, m)}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Science Insight */}
      <section style={{ marginTop: 18 }} aria-label="Daily science insight">
        <div
          className="surface surface-pad row-between"
          style={{
            borderLeft: '3px solid var(--sage)',
            alignItems: 'flex-start',
            gap: 16,
            paddingBlock: 18,
          }}
        >
          <div className="stack-sm" style={{ flex: '1 1 320px', maxWidth: '72ch' }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="tag tag-sage">
                <Lightbulb size={13} aria-hidden="true" />
                {`Daily science insight · ${activeInsight.tag}`}
              </span>
              <span className="meta-line tabular" style={{ fontSize: '0.78rem' }}>
                {`${activeInsightIndex + 1} / ${DAILY_INSIGHTS.length}`}
              </span>
            </div>
            <h3 style={{ fontSize: '1.12rem', lineHeight: 1.28 }}>{activeInsight.title}</h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>{activeInsight.body}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ flexShrink: 0, alignSelf: 'center' }}
            onClick={() => setInsightOffset((offset) => (offset + 1) % DAILY_INSIGHTS.length)}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Next note
          </button>
        </div>
      </section>

      {/* Your Pinned Custom Routines */}
      <section className="section-block" aria-labelledby="pinned-workouts-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Custom Workout Maker &amp; Archive</p>
            <h2 id="pinned-workouts-heading" style={{ marginTop: 4 }}>Your pinned custom routines</h2>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn-link"
              onClick={() => {
                setArchiveSection('workouts');
                setActiveTab('archive');
              }}
            >
              <Archive size={15} aria-hidden="true" />
              Open Archive
            </button>
            <button
              id="today-create-workout-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openMakerNew()}
            >
              <Plus size={14} aria-hidden="true" />
              Create your own
            </button>
          </div>
        </div>

        {pinnedWorkouts.length === 0 ? (
          <div className="surface-recessed row-between" style={{ padding: '20px 22px' }}>
            <div className="stack-sm" style={{ gap: 4 }}>
              <strong style={{ fontSize: '0.96rem' }}>No pinned routines yet</strong>
              <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                Pin your favorite custom flows in Archive for one-tap access, or craft a new sequence from 913 movements.
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openMakerNew()}>
              <Plus size={14} aria-hidden="true" />
              Create your own
            </button>
          </div>
        ) : (
          <div className="grid-3">
            {pinnedWorkouts.map(({ workout, analysis }) => (
              <article key={workout.id} className="media-card">
                <div className="media-card-img" style={{ aspectRatio: '16 / 9' }}>
                  <img src={resolveMediaCover(workout.coverKey)} alt={workout.title} />
                </div>
                <div className="media-card-body">
                  <div className="row" style={{ gap: 6 }}>
                    <span className="tag tabular">
                      {`${analysis.totalMinutes} min · ${analysis.exerciseCount} ${analysis.exerciseCount === 1 ? 'move' : 'moves'}`}
                    </span>
                    {workout.eyesFreeRecommended && <span className="tag tag-sage">Eyes-free</span>}
                    {workout.isStarterTemplate && <span className="tag">Template</span>}
                    {analysis.blockedCount > 0 && (
                      <span className="tag tag-amber">
                        {`${analysis.blockedCount} auto-adapted`}
                      </span>
                    )}
                  </div>
                  <h3>{workout.title}</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                    {workout.description || `Saved in ${workout.folder}`}
                  </p>
                  <div className="media-card-foot">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        const rt = buildRoutineFromCustomWorkout(workout, user.contraindications, { adaptUnsafe: true });
                        startRoutine(rt);
                      }}
                    >
                      <Play size={14} aria-hidden="true" />
                      Play
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openMakerEdit(workout.id)}
                    >
                      <Pencil size={13} aria-hidden="true" />
                      Edit
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {pinnedWorkouts.length < 3 && (
              <button
                type="button"
                className="surface surface-interactive"
                style={{
                  border: '1.5px dashed var(--line-strong)',
                  background: 'transparent',
                  boxShadow: 'none',
                  padding: 24,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  gap: 10,
                  minHeight: 220,
                }}
                onClick={() => openMakerNew()}
              >
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: 'var(--bg-recessed)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <Plus size={20} aria-hidden="true" />
                </span>
                <strong style={{ fontSize: '0.98rem', color: 'var(--ink-primary)' }}>+ Create your own</strong>
                <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', maxWidth: '26ch' }}>
                  Mix facial sculpting, bed Pilates, and custom rest pauses — saved offline or shared by link.
                </span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Quick Targeted Micro-Routines */}
      <section className="section-block" aria-labelledby="micro-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">3 to 5 minutes · Always free</p>
            <h2 id="micro-heading" style={{ marginTop: 4 }}>Quick targeted micro-routines</h2>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setPracticeSection('hubs');
              setActiveTab('practice');
            }}
          >
            All 8 micro-routines <ArrowRight size={15} />
          </button>
        </div>

        <div className="grid-4">
          {MICRO_ROUTINES.slice(0, 4).map((m) => (
            <button
              key={m.id}
              id={`micro-${m.id}`}
              type="button"
              className="micro-card"
              onClick={() => {
                const rt = buildMicroRoutine(m.id, user.contraindications, user.defaultRestSec, user.defaultDifficulty);
                if (rt) startRoutine(rt);
              }}
            >
              <div className="row-between" style={{ width: '100%' }}>
                <span className="tag tabular">{m.minutes} min</span>
                {m.eyesFreeRecommended && <EyeOff size={15} color="var(--ink-muted)" aria-label="Eyes-free friendly" />}
              </div>
              <h3 style={{ marginTop: 4 }}>{m.title}</h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{m.subtitle}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Interactive Breathing Pacer */}
      <section className="section-block" aria-labelledby="breathing-pacer-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Nervous system reset</p>
            <h2 id="breathing-pacer-heading" style={{ marginTop: 4 }}>Pause for one quiet minute</h2>
            <p>Unclench your jaw, drop your shoulders, and follow a calm, audio-optional breath cadence.</p>
          </div>
        </div>
        <BreathingPacer />
      </section>

      {/* Four Category Hubs */}
      <section className="section-block" aria-labelledby="hubs-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Standalone studios</p>
            <h2 id="hubs-heading" style={{ marginTop: 4 }}>Move from face to floor — or stay in bed</h2>
            <p>913 unique, safety-filtered movements across four unified categories.</p>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setPracticeSection('builder');
              setActiveTab('practice');
            }}
          >
            <Sparkles size={15} /> Open sequence builder
          </button>
        </div>

        <div className="grid-4">
          {(['facial', 'bed', 'chair', 'yoga'] as CategoryHub[]).map((hubId) => {
            const hub = HUB_META[hubId];
            return (
              <button
                key={hub.id}
                id={`hub-card-${hub.id}`}
                type="button"
                className="media-card"
                onClick={() => openHub(hub.id)}
              >
                <div className="media-card-img">
                  <img src={hub.image} alt={hub.title} />
                </div>
                <div className="media-card-body">
                  <h3>{hub.shortTitle}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{hub.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Multi-Week Bootcamps & Adaptive Tracks */}
      <section className="section-block" aria-labelledby="tracks-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Guided multi-week tracks</p>
            <h2 id="tracks-heading" style={{ marginTop: 4 }}>Steady progress, realistic timelines</h2>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setPracticeSection('programs');
              setActiveTab('practice');
            }}
          >
            Browse all 10 tracks <ArrowRight size={15} />
          </button>
        </div>

        <div className="grid-3">
          {featuredPrograms.map((prog) => {
            const done = user.programProgress[prog.id]?.length ?? 0;
            const nextDay = Math.min(prog.durationDays, done + 1);
            return (
              <article key={prog.id} className="media-card">
                <div className="media-card-img">
                  <img src={prog.image} alt={prog.title} />
                </div>
                <div className="media-card-body">
                  <div className="row">
                    <span className="tag tabular">{prog.durationDays} days · {prog.minutesPerDay}</span>
                    {prog.isAdaptive && <span className="tag tag-sage">Adaptive</span>}
                    {prog.isFreePreview && <span className="tag">Free</span>}
                  </div>
                  <h3>{prog.title}</h3>
                  <p style={{ fontSize: '0.86rem' }}>{prog.subtitle}</p>
                  {done > 0 && (
                    <div className="stack-sm" style={{ marginTop: 4 }}>
                      <div className="row-between" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        <span>Progress</span>
                        <span className="tabular">{done} / {prog.durationDays} days</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill sage" style={{ width: `${(done / prog.durationDays) * 100}%` }} />
                      </div>
                    </div>
                  )}
                  <div className="media-card-foot">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        const rt = buildProgramDayRoutine(prog.id, nextDay, user);
                        if (rt) startRoutine(rt);
                      }}
                    >
                      <Play size={14} aria-hidden="true" />
                      {done > 0 ? `Start Day ${nextDay}` : 'Start Day 1'}
                    </button>
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => {
                        setPracticeSection('programs');
                        setActiveTab('practice');
                      }}
                    >
                      Details
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Curated Technique & Science Guides */}
      <section className="section-block" aria-labelledby="guides-preview-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Evidence-grounded reading</p>
            <h2 id="guides-preview-heading" style={{ marginTop: 4 }}>Technique &amp; science guides</h2>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setPracticeSection('guides');
              setActiveTab('practice');
            }}
          >
            {`Read all ${GUIDE_ARTICLES.length} guides`} <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="grid-3">
          {GUIDE_ARTICLES.slice(0, 3).map((article) => (
            <button
              key={article.id}
              type="button"
              className="media-card"
              onClick={() => setSelectedGuide(article)}
            >
              <div className="media-card-img" style={{ aspectRatio: '16 / 10' }}>
                <img src={resolveMediaCover(article.coverKey)} alt={article.title} />
              </div>
              <div className="media-card-body">
                <div className="row" style={{ gap: 6 }}>
                  <span className="tag tabular">{`${article.readMinutes} min read`}</span>
                </div>
                <h3>{article.title}</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>{article.summary}</p>
                <div className="media-card-foot" style={{ width: '100%' }}>
                  <span className="btn-link" style={{ minHeight: 24, fontSize: '0.84rem' }}>
                    Read guide <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Balanced 2-column studio feature pair */}
      <section className="section-block" aria-label="Featured studio tools">
        <div className="grid-2">
          <article className="media-card">
            <div className="media-card-img" style={{ aspectRatio: '2 / 1' }}>
              <img
                src={MEDIA.mirrorDemo}
                alt="On-device Mirror AI alignment overlay and 57-muscle face map preview"
                style={{ objectPosition: 'center 24%' }}
              />
            </div>
            <div className="media-card-body" style={{ padding: '20px 22px 22px' }}>
              <p className="eyebrow">On-device computer vision</p>
              <h2 style={{ fontSize: '1.45rem' }}>Mirror AI Studio</h2>
              <p style={{ fontSize: '0.92rem' }}>
                Check symmetry, catch unintended brow furrowing, and explore the 57-muscle face map strictly in your
                browser with zero video uploaded—plus an honest preview mode without a camera.
              </p>
              <div className="media-card-foot">
                <button type="button" className="btn btn-dark" onClick={() => setActiveTab('mirror')}>
                  Open Mirror AI <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>

          <article className="media-card">
            <div className="media-card-img" style={{ aspectRatio: '2 / 1' }}>
              <img
                src={MEDIA.makerStudio}
                alt="Sunlit wellness studio table for crafting custom Stillform routines"
                style={{ objectPosition: 'center 30%' }}
              />
            </div>
            <div className="media-card-body" style={{ padding: '20px 22px 22px' }}>
              <p className="eyebrow">Personal routine designer</p>
              <h2 style={{ fontSize: '1.45rem' }}>Custom Workout Maker</h2>
              <p style={{ fontSize: '0.92rem' }}>
                Chain any of 913 facial and body movements, insert mindful rest pauses, track live 57-muscle coverage,
                auto-fix safety conflicts, and share routines via compact offline links.
              </p>
              <div className="media-card-foot">
                <button type="button" className="btn btn-primary" onClick={() => openMakerNew()}>
                  Open Workout Maker <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

      {selectedGuide && (
        <GuideModal article={selectedGuide} onClose={() => setSelectedGuide(null)} />
      )}
    </div>
  );
}
