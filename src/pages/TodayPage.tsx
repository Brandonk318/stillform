import { MEDIA } from '../data/media';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  EyeOff,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { HUB_META } from '../data/exercises';
import { MICRO_ROUTINES, PROGRAM_TRACKS } from '../data/programs';
import { buildAdaptiveDailyRoutine, buildMicroRoutine, buildProgramDayRoutine } from '../engine/sequenceEngine';
import { formatGreeting, todayIsoDate } from '../services/format';
import { useApp } from '../state/AppContext';
import type { CategoryHub, EnergyLevel, MoodLevel } from '../types/domain';

export function TodayPage() {
  const {
    user,
    todayLog,
    offlinePacks,
    startRoutine,
    saveCheckIn,
    downloadRoutineOffline,
    setActiveTab,
    setPracticeSection,
    setLibraryHubFilter,
  } = useApp();

  const [showSteps, setShowSteps] = useState(false);
  const [energy, setEnergy] = useState<EnergyLevel>(user.todayCheckIn?.energy ?? 'steady');
  const [mood, setMood] = useState<MoodLevel>(user.todayCheckIn?.mood ?? 'calm');
  const [mins, setMins] = useState<number>(user.todayCheckIn?.timeAvailableMin ?? user.dailyGoalMin);

  const dailyRoutine = useMemo(
    () => buildAdaptiveDailyRoutine(user, user.todayCheckIn),
    [user],
  );

  const isDailySavedOffline = offlinePacks.some((p) => p.routineId === dailyRoutine.id);

  const heroImage = user.contraindications.includes('wheelchair')
    ? MEDIA.hubAdaptive
    : dailyRoutine.style === 'bed_morning' || dailyRoutine.style === 'bed_winddown'
      ? MEDIA.hubBed
      : MEDIA.heroSculpt;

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
              onClick={() => downloadRoutineOffline(dailyRoutine)}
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
            alt="Calm morning guided facial sculpting and gentle wellness routine in soft daylight"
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
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3>What’s inside today’s flow</h3>
            <span className="meta-line">Tap any move mid-session to swap or switch Easier / Harder</span>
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

      {/* On-Device Mirror AI quiet callout */}
      <section className="section-block">
        <div className="surface surface-pad row-between">
          <div className="stack-sm" style={{ maxWidth: '62ch' }}>
            <p className="eyebrow">On-device computer vision</p>
            <h2>Check symmetry &amp; catch unintended brow furrowing</h2>
            <p>
              Our Mirror AI studio and 57-muscle face map run strictly in your browser with zero video uploaded or
              stored in the cloud—plus an honest preview mode when no camera is attached.
            </p>
          </div>
          <button type="button" className="btn btn-dark" onClick={() => setActiveTab('mirror')}>
            Open Mirror AI <ArrowRight size={16} />
          </button>
        </div>
      </section>
    </div>
  );
}
