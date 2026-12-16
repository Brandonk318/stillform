import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { type CSSProperties, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../services/audioEngine';
import { formatClock } from '../services/format';
import { AppContext } from '../state/useApp';

type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

type PhaseSegment = {
  phase: BreathPhase;
  label: string;
  cue: string;
  seconds: number;
};

type BreathPreset = {
  id: string;
  label: string;
  cadence: string;
  note: string;
  phases: PhaseSegment[];
  cycleSec: number;
};

const TARGET_SEC = 60;

const PRESETS: BreathPreset[] = [
  {
    id: 'calm_nasal',
    label: '4–6 Calm Nasal',
    cadence: '4s in · 6s out',
    note: 'Longer exhale gently softens jaw tension and slows heart rate.',
    phases: [
      { phase: 'inhale', label: 'Inhale', cue: 'Breathe in softly through your nose', seconds: 4 },
      { phase: 'exhale', label: 'Exhale', cue: 'Let the breath lengthen and shoulders drop', seconds: 6 },
    ],
    cycleSec: 10,
  },
  {
    id: 'box',
    label: '4–4–4–4 Box',
    cadence: '4s in · 4s hold · 4s out · 4s rest',
    note: 'Even four-part cadence for grounded, unhurried desk focus.',
    phases: [
      { phase: 'inhale', label: 'Inhale', cue: 'Draw air smoothly into lower ribs', seconds: 4 },
      { phase: 'hold', label: 'Hold', cue: 'Rest gently with an unclenched jaw', seconds: 4 },
      { phase: 'exhale', label: 'Exhale', cue: 'Release steadily without forcing', seconds: 4 },
      { phase: 'rest', label: 'Rest', cue: 'Pause softly before the next breath', seconds: 4 },
    ],
    cycleSec: 16,
  },
  {
    id: 'bedtime',
    label: '4–2–7 Bedtime',
    cadence: '4s in · 2s hold · 7s out',
    note: 'Quiet extended exhale designed to settle the body for sleep.',
    phases: [
      { phase: 'inhale', label: 'Inhale', cue: 'Quiet, effortless nasal inhale', seconds: 4 },
      { phase: 'hold', label: 'Hold', cue: 'Soften eyelids and tongue', seconds: 2 },
      { phase: 'exhale', label: 'Exhale', cue: 'Slow, feather-light exhale out', seconds: 7 },
    ],
    cycleSec: 13,
  },
  {
    id: 'physio_sigh',
    label: 'Physiological Sigh',
    cadence: '4s in · 1s hold · 6s out · 1s rest',
    note: 'Full double-style inhale and extended sigh to release stress fast.',
    phases: [
      { phase: 'inhale', label: 'Inhale', cue: 'Inhale steadily, then a tiny top-up sip', seconds: 4 },
      { phase: 'hold', label: 'Hold', cue: 'Brief, buoyant pause at the top', seconds: 1 },
      { phase: 'exhale', label: 'Exhale', cue: 'Long, relaxed sighing exhale', seconds: 6 },
      { phase: 'rest', label: 'Rest', cue: 'Settle comfortably before repeating', seconds: 1 },
    ],
    cycleSec: 12,
  },
];

function resolvePhase(preset: BreathPreset, elapsedSec: number) {
  const offset = elapsedSec % preset.cycleSec;
  let cursor = 0;
  for (let i = 0; i < preset.phases.length; i += 1) {
    const seg = preset.phases[i];
    if (offset < cursor + seg.seconds) {
      return {
        index: i,
        segment: seg,
        remaining: seg.seconds - (offset - cursor),
      };
    }
    cursor += seg.seconds;
  }
  const first = preset.phases[0];
  return { index: 0, segment: first, remaining: first.seconds };
}

function playPhaseChime(phase: BreathPhase) {
  if (phase === 'inhale') {
    audioEngine.playSpatialChime('left', 'start');
  } else if (phase === 'exhale') {
    audioEngine.playSpatialChime('right', 'rest');
  } else {
    audioEngine.playSpatialChime('center', 'rest');
  }
}

export function BreathingPacer() {
  const appCtx = useContext(AppContext);
  const [presetId, setPresetId] = useState<string>(PRESETS[0].id);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [chimesOn, setChimesOn] = useState(false);

  const elapsedRef = useRef(0);
  const chimesRef = useRef(false);
  const lastChimeKeyRef = useRef<string | null>(null);

  const preset = useMemo(
    () => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0],
    [presetId],
  );

  const finished = !running && elapsedSec >= TARGET_SEC;
  const isIdle = !running && elapsedSec === 0;
  const remainingTotal = Math.max(0, TARGET_SEC - elapsedSec);
  const cycles = Math.floor(elapsedSec / preset.cycleSec);
  const phaseInfo = resolvePhase(preset, finished ? 0 : elapsedSec);

  const phaseKey = running ? `${preset.id}:${cycles}:${phaseInfo.index}` : '';
  const activePhase = phaseInfo.segment.phase;

  // Tick once per second while active; completes cleanly at 60 seconds
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      elapsedRef.current += 1;
      const next = elapsedRef.current;
      setElapsedSec(next);
      if (next >= TARGET_SEC) {
        setRunning(false);
        if (chimesRef.current) {
          audioEngine.playSpatialChime('center', 'complete');
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  // Emit optional quiet stereo chime once at each phase boundary while running
  useEffect(() => {
    if (!phaseKey) return;
    if (lastChimeKeyRef.current === phaseKey) return;
    lastChimeKeyRef.current = phaseKey;
    if (chimesRef.current) {
      playPhaseChime(activePhase);
    }
  }, [phaseKey, activePhase]);

  const handleSelectPreset = (nextId: string) => {
    if (nextId === presetId) return;
    setPresetId(nextId);
    setRunning(false);
    elapsedRef.current = 0;
    lastChimeKeyRef.current = null;
    setElapsedSec(0);
  };

  const handleStartOrPause = () => {
    if (running) {
      setRunning(false);
      return;
    }
    if (elapsedRef.current >= TARGET_SEC) {
      elapsedRef.current = 0;
      lastChimeKeyRef.current = null;
      setElapsedSec(0);
    }
    if (elapsedRef.current === 0 && chimesRef.current) {
      const startKey = `${preset.id}:0:0`;
      lastChimeKeyRef.current = startKey;
      playPhaseChime(preset.phases[0].phase);
    }
    setRunning(true);
  };

  const handleReset = () => {
    setRunning(false);
    elapsedRef.current = 0;
    lastChimeKeyRef.current = null;
    setElapsedSec(0);
  };

  const handleToggleChimes = () => {
    const next = !chimesOn;
    setChimesOn(next);
    chimesRef.current = next;
    if (next) {
      if (appCtx && !appCtx.user.audio.spatialChimes) {
        appCtx.updateAudio({ spatialChimes: true });
        audioEngine.setPrefs({ ...appCtx.user.audio, spatialChimes: true }, false);
      }
      audioEngine.playSpatialChime('center', 'rest');
    }
  };

  const ringPhaseClass = running ? activePhase : finished ? 'complete' : 'idle';
  const sessionRatio = Math.max(0, Math.min(1, elapsedSec / TARGET_SEC));
  const arcR = 76;
  const arcC = 2 * Math.PI * arcR;
  const phaseWord = finished ? 'Complete' : isIdle ? 'Ready' : phaseInfo.segment.label;
  const digitText = finished ? '0' : isIdle ? `${preset.phases[0].seconds}` : `${phaseInfo.remaining}`;
  const helperCue = finished
    ? 'One quiet minute complete. Notice how your jaw and shoulders rest.'
    : isIdle
      ? preset.note
      : phaseInfo.segment.cue;
  const startLabel = running ? 'Pause' : elapsedSec > 0 && !finished ? 'Resume breath' : 'Start 1-min breath';

  return (
    <div className="pacer-card" role="region" aria-label="Interactive breathing pacer">
      <div className="pacer-ring-wrap">
        <svg className="pacer-progress-svg" viewBox="0 0 172 172" aria-hidden="true">
          <circle cx="86" cy="86" r={arcR} fill="none" stroke="var(--line)" strokeWidth="2" />
          <circle
            cx="86"
            cy="86"
            r={arcR}
            fill="none"
            stroke={activePhase === 'inhale' && running ? 'var(--accent)' : 'var(--sage)'}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeDasharray={arcC}
            strokeDashoffset={arcC * (1 - sessionRatio)}
            className="pacer-progress-arc"
          />
          <circle
            cx="86"
            cy="86"
            r="64"
            fill="none"
            stroke="var(--line)"
            strokeWidth="1"
            strokeDasharray="2 5"
            opacity="0.7"
          />
        </svg>
        <div
          className={`pacer-ring ${ringPhaseClass}`}
          style={{ '--phase-dur': `${phaseInfo.segment.seconds}s` } as CSSProperties}
          aria-hidden="true"
        >
          <span className="pacer-ring-inner" />
        </div>
        <div className="pacer-readout" aria-live="polite" aria-atomic="true">
          <span className="pacer-phase-word">{phaseWord}</span>
          <span className="pacer-digit tabular">{digitText}</span>
        </div>
      </div>

      <div className="pacer-content stack-md">
        <div className="stack-sm">
          <div className="row-between">
            <span className="eyebrow">{preset.cadence}</span>
            <span className="pacer-stats tabular">
              {`${cycles} ${cycles === 1 ? 'cycle' : 'cycles'} · ${formatClock(remainingTotal)}`}
            </span>
          </div>
          <h3 className="pacer-title">{preset.label}</h3>
          <p className="pacer-note">{helperCue}</p>
        </div>

        <div className="chip-row" role="group" aria-label="Breathing cadence presets">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip pacer-preset-chip"
              title={item.cadence}
              aria-pressed={item.id === preset.id}
              onClick={() => handleSelectPreset(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="pacer-actions row">
          <button
            id="pacer-start-btn"
            type="button"
            className={`btn btn-sm ${running ? 'btn-dark' : 'btn-primary'}`}
            onClick={handleStartOrPause}
          >
            {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            {startLabel}
          </button>
          <button
            id="pacer-reset-btn"
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={isIdle}
            onClick={handleReset}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset
          </button>
          <button
            id="pacer-chime-btn"
            type="button"
            className={`btn btn-sm ${chimesOn ? 'btn-sage' : 'btn-ghost'}`}
            aria-pressed={chimesOn}
            onClick={handleToggleChimes}
          >
            {chimesOn ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
            {chimesOn ? 'Stereo chimes on' : 'Stereo chimes'}
          </button>
        </div>
      </div>
    </div>
  );
}
