import {
  Camera,
  Check,
  Droplets,
  Eye,
  EyeOff,
  Headphones,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_EXERCISES, MODALITY_LABELS } from '../data/exercises';
import { findBestSubstitutes } from '../engine/safety';
import { swapStepInRoutine } from '../engine/sequenceEngine';
import { audioEngine, SOUNDSCAPE_OPTIONS } from '../services/audioEngine';
import { formatClock } from '../services/format';
import { useApp } from '../state/AppContext';
import type { DifficultyLevel, Exercise, Routine, RoutineStep } from '../types/domain';
import { MovementGuideSvg } from './MovementGuideSvg';

type Props = {
  routine: Routine;
  initialEyesFree?: boolean;
  onClose: () => void;
};

function computeBreathPhase(elapsed: number, breath: { inhale: number; hold: number; exhale: number; rest: number }): string {
  const total = Math.max(1, breath.inhale + breath.hold + breath.exhale + breath.rest);
  const pos = elapsed % total;
  if (pos < breath.inhale) return `Inhale gently (${breath.inhale - Math.floor(pos)})`;
  if (pos < breath.inhale + breath.hold) return `Soft hold (${breath.inhale + breath.hold - Math.floor(pos)})`;
  if (pos < breath.inhale + breath.hold + breath.exhale) {
    return `Exhale slowly (${breath.inhale + breath.hold + breath.exhale - Math.floor(pos)})`;
  }
  return 'Quiet pause';
}

export function SessionPlayer({ routine, initialEyesFree = false, onClose }: Props) {
  const { user, updateAudio, hideExercise, recordSessionComplete, adjustWater, notify } = useApp();
  const [steps, setSteps] = useState<RoutineStep[]>(routine.steps);
  const [stepIdx, setStepIdx] = useState(0);
  const [inRest, setInRest] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(routine.steps[0]?.durationSec ?? 45);
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedTotal, setElapsedTotal] = useState(0);
  const [eyesFree, setEyesFree] = useState(initialEyesFree);
  const [showMixer, setShowMixer] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [feel, setFeel] = useState<'lighter' | 'balanced' | 'tired' | undefined>(undefined);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedRef = useRef(false);

  const currentStep = steps[stepIdx];
  const nextStep = steps[stepIdx + 1];

  // Load browser speech synthesis voices
  useEffect(() => {
    const load = () => setVoices(audioEngine.listVoices().slice(0, 20));
    load();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = load;
    }
    return () => {
      audioEngine.stopAll();
    };
  }, []);

  // Keep ambient audio synced with play state & mixer preferences
  useEffect(() => {
    audioEngine.setPrefs(user.audio, isPlaying && !completed);
  }, [user.audio, isPlaying, completed]);

  // Announce active exercise or rest interval via eyes-free voice & spatial chime
  useEffect(() => {
    if (completed || !currentStep || !isPlaying) return;
    if (inRest) {
      audioEngine.playSpatialChime('center', 'rest');
      if (nextStep) {
        audioEngine.speak(`Rest gently for ${currentStep.restSec} seconds. Coming up next: ${nextStep.exercise.title}.`);
      }
      return;
    }

    audioEngine.playSpatialChime(currentStep.side, 'start');
    const ex = currentStep.exercise;
    const sideText =
      currentStep.side === 'left'
        ? ex.leftCue ?? 'Left side.'
        : currentStep.side === 'right'
          ? ex.rightCue ?? 'Right side.'
          : '';
    const cue = currentStep.difficulty === 'standard' ? ex.eyesFreeCue : ex.variants[currentStep.difficulty].cue;
    const spoken = `${ex.title}. ${currentStep.side !== 'center' ? `${currentStep.side} side. ` : ''}${sideText} ${cue}`;
    audioEngine.speak(spoken);
  }, [stepIdx, inRest, currentStep?.exercise.id, currentStep?.side, completed]);

  // Optional local-only mini mirror camera
  useEffect(() => {
    if (!showCamera || eyesFree || completed) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      Promise.resolve().then(() => {
        if (!cancelled) setCameraError('Camera unavailable in this browser.');
      });
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) setCameraError('Camera permission declined or no webcam found.');
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [showCamera, eyesFree, completed]);

  const finishSession = useCallback(
    (selectedFeel?: 'lighter' | 'balanced' | 'tired') => {
      if (!recordedRef.current) {
        recordedRef.current = true;
        recordSessionComplete(
          { ...routine, steps },
          Math.max(30, elapsedTotal),
          selectedFeel,
        );
      }
    },
    [elapsedTotal, recordSessionComplete, routine, steps],
  );

  const advanceStep = useCallback(() => {
    if (!currentStep) return;
    if (!inRest && currentStep.restSec > 0 && stepIdx < steps.length - 1) {
      setInRest(true);
      setSecondsLeft(currentStep.restSec);
      return;
    }
    if (stepIdx < steps.length - 1) {
      const next = steps[stepIdx + 1];
      setStepIdx((i) => i + 1);
      setInRest(false);
      setSecondsLeft(next.durationSec);
    } else {
      setIsPlaying(false);
      setCompleted(true);
      audioEngine.stopAmbient();
      audioEngine.playSpatialChime('center', 'complete');
      audioEngine.speak('Beautiful work. Your session is complete. Take one slow, grateful exhale.');
      finishSession();
    }
  }, [currentStep, inRest, stepIdx, steps, finishSession]);

  const goPrev = useCallback(() => {
    if (inRest) {
      setInRest(false);
      setSecondsLeft(currentStep.durationSec);
      return;
    }
    if (stepIdx > 0) {
      const prev = steps[stepIdx - 1];
      setStepIdx((i) => i - 1);
      setInRest(false);
      setSecondsLeft(prev.durationSec);
    } else if (currentStep) {
      setSecondsLeft(currentStep.durationSec);
    }
  }, [inRest, stepIdx, steps, currentStep]);

  // Countdown tick
  useEffect(() => {
    if (!isPlaying || completed || showSwap) return;
    const timer = window.setInterval(() => {
      setElapsedTotal((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.setTimeout(advanceStep, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, completed, showSwap, advanceStep]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        advanceStep();
      } else if (e.code === 'ArrowLeft') {
        goPrev();
      } else if (e.key.toLowerCase() === 'e') {
        setEyesFree((v) => !v);
      } else if (e.key.toLowerCase() === 's' && !completed) {
        setShowSwap((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advanceStep, goPrev, completed]);

  const setDifficultyTier = (tier: DifficultyLevel) => {
    if (!currentStep) return;
    setSteps((prev) =>
      prev.map((s, idx) => {
        if (idx !== stepIdx && !(currentStep.side === 'left' && idx === stepIdx + 1 && s.exercise.id === currentStep.exercise.id)) {
          return s;
        }
        const nextDur = Math.max(15, Math.round((s.exercise.durationSec * s.exercise.variants[tier].durationMultiplier) / 5) * 5);
        return { ...s, difficulty: tier, durationSec: nextDur };
      }),
    );
    const updatedDur = Math.max(
      15,
      Math.round((currentStep.exercise.durationSec * currentStep.exercise.variants[tier].durationMultiplier) / 5) * 5,
    );
    if (!inRest) setSecondsLeft(updatedDur);
    notify(`Switched to ${tier} variation.`);
  };

  const swapOptions = useMemo(() => {
    if (!currentStep) return [];
    const inUse = steps.map((s) => s.exercise.id);
    return findBestSubstitutes(currentStep.exercise, ALL_EXERCISES, user.contraindications, [...inUse, ...user.hiddenExerciseIds], 6);
  }, [currentStep, steps, user.contraindications, user.hiddenExerciseIds]);

  const performSwap = (replacement: Exercise, hideOld = false) => {
    if (!currentStep) return;
    const oldId = currentStep.exercise.id;
    const nextSteps = swapStepInRoutine(steps, stepIdx, replacement);
    setSteps(nextSteps);
    setInRest(false);
    setSecondsLeft(nextSteps[stepIdx]?.durationSec ?? replacement.durationSec);
    setShowSwap(false);
    if (hideOld) hideExercise(oldId);
    notify(`Swapped to "${replacement.title}" — progress & streak preserved.`, 'sage');
  };

  const quickSwapFirst = () => {
    if (swapOptions[0]) performSwap(swapOptions[0], false);
  };

  const activeDuration = inRest ? Math.max(1, currentStep?.restSec ?? 1) : Math.max(1, currentStep?.durationSec ?? 1);
  const progressRatio = Math.max(0, Math.min(1, (activeDuration - secondsLeft) / activeDuration));
  const ringR = eyesFree ? 116 : 92;
  const ringC = 2 * Math.PI * ringR;

  if (completed) {
    const mins = Math.max(1, Math.round(elapsedTotal / 60));
    const uniqueMuscles = Array.from(new Set(steps.flatMap((s) => s.exercise.muscleLabels))).slice(0, 8);
    return (
      <div className="player-shell" role="dialog" aria-modal="true" aria-label="Session complete">
        <div className="player-topbar">
          <span className="eyebrow">Session complete</span>
          <button type="button" className="icon-btn" aria-label="Close session summary" onClick={onClose}>
            <X size={22} />
          </button>
        </div>
        <div style={{ maxWidth: 580, margin: 'auto', padding: '28px 20px', textAlign: 'center' }} className="stack-lg animate-in">
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--sage-soft)', color: 'var(--sage-ink)', display: 'grid', placeItems: 'center', margin: '0 auto' }}>
            <Check size={30} />
          </div>
          <div className="stack-sm">
            <h1>Well done.</h1>
            <p>{routine.title} · {mins} min · Streak preserved at <strong>{user.streakDays} day{user.streakDays === 1 ? '' : 's'}</strong>.</p>
          </div>

          <div className="surface surface-pad stack-md">
            <span className="field-label">How do your face and body feel?</span>
            <div className="chip-row" style={{ justifyContent: 'center' }}>
              {(['lighter', 'balanced', 'tired'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className="chip"
                  aria-pressed={feel === f}
                  onClick={() => {
                    setFeel(f);
                    notify('Reflection noted.', 'sage');
                  }}
                >
                  {f === 'lighter' ? 'Lighter & softer' : f === 'balanced' ? 'Calm & balanced' : 'Gentle / tired'}
                </button>
              ))}
            </div>
            {uniqueMuscles.length > 0 && (
              <div className="stack-sm" style={{ marginTop: 8 }}>
                <span className="eyebrow">Areas cared for</span>
                <div className="chip-row" style={{ justifyContent: 'center' }}>
                  {uniqueMuscles.map((m) => (
                    <span key={m} className="tag">{m}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="row" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-sage"
              onClick={() => {
                adjustWater(1);
                notify('+1 glass of water logged.', 'sage');
              }}
            >
              <Droplets size={16} aria-hidden="true" />
              Log a glass of water
            </button>
            <button id="player-done-btn" type="button" className="btn btn-primary" onClick={onClose}>
              Return to studio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStep) return null;
  const ex = currentStep.exercise;
  const breathText = computeBreathPhase(activeDuration - secondsLeft, ex.breath);

  return (
    <div
      className={`player-shell ${eyesFree ? 'eyes-free' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Guided session: ${routine.title}`}
    >
      {/* Top bar */}
      <div className="player-topbar">
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {routine.title} · Step {stepIdx + 1} of {steps.length}
          </div>
        </div>
        <div className="row">
          <button
            id="player-eyesfree-btn"
            type="button"
            className={`btn btn-sm ${eyesFree ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setEyesFree((v) => !v)}
            aria-pressed={eyesFree}
          >
            {eyesFree ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
            {eyesFree ? 'Visual mode' : 'Eyes-free bed mode'}
          </button>
          <button
            id="player-close-btn"
            type="button"
            className="icon-btn"
            style={eyesFree ? { color: '#F4EFE8' } : undefined}
            aria-label="Exit workout player"
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </div>
      </div>

      {/* Step progress segments */}
      <div className="player-timeline" aria-hidden="true">
        {steps.map((s, idx) => (
          <div
            key={s.instanceId}
            className={`timeline-seg ${idx < stepIdx ? 'done' : idx === stepIdx ? 'active' : ''}`}
          />
        ))}
      </div>

      {/* Main body */}
      <div className="player-body">
        {!eyesFree && (
          <div className="player-stage">
            <div className="stage-top-tags">
              <span className="stage-pill">
                {inRest
                  ? 'Rest & breathe'
                  : currentStep.side === 'left'
                    ? 'Left side · spatial cue'
                    : currentStep.side === 'right'
                      ? 'Right side · spatial cue'
                      : MODALITY_LABELS[ex.modality]}
              </span>
              {ex.hub === 'facial' && !inRest && (
                <button
                  type="button"
                  className="stage-pill"
                  onClick={() => {
                    setCameraError(null);
                    setShowCamera((v) => !v);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <Camera size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                  {showCamera ? 'Show vector guide' : 'Mirror (on-device)'}
                </button>
              )}
            </div>

            {showCamera && ex.hub === 'facial' && !inRest ? (
              cameraError ? (
                <div style={{ textAlign: 'center', padding: 24 }}>
                  <p style={{ color: '#F4EFE8' }}>{cameraError}</p>
                  <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }} onClick={() => setShowCamera(false)}>
                    Back to SVG guide
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ width: '100%', height: 320, objectFit: 'cover', borderRadius: 16, transform: 'scaleX(-1)' }}
                />
              )
            ) : (
              <MovementGuideSvg guide={inRest ? 'face_breath' : ex.visualGuide} side={currentStep.side} label={ex.title} />
            )}

            <div className="breath-pill" aria-live="off">
              {inRest ? 'Soften jaw & drop shoulders' : breathText}
            </div>
          </div>
        )}

        {/* Timer & Guidance column */}
        <div className="stack-md">
          {eyesFree && (
            <div className="row" style={{ justifyContent: 'center' }}>
              <span className="stage-pill">
                <Headphones size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                Eyes-free spatial audio · {currentStep.side === 'center' ? 'Centered' : `${currentStep.side} ear cue`}
              </span>
            </div>
          )}

          <div className="timer-ring-wrap">
            <svg viewBox={`0 0 ${(ringR + 12) * 2} ${(ringR + 12) * 2}`} aria-hidden="true">
              <circle
                cx={ringR + 12}
                cy={ringR + 12}
                r={ringR}
                fill="none"
                stroke={eyesFree ? 'rgba(244,239,232,0.14)' : 'var(--line)'}
                strokeWidth="7"
              />
              <circle
                cx={ringR + 12}
                cy={ringR + 12}
                r={ringR}
                fill="none"
                stroke={inRest ? (eyesFree ? '#8DB096' : 'var(--sage)') : (eyesFree ? '#D78B73' : 'var(--accent)')}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - progressRatio)}
                style={{ transition: 'stroke-dashoffset 0.9s linear' }}
              />
            </svg>
            <div className="timer-readout" aria-live="polite" aria-atomic="true">
              <span className="timer-digits">{formatClock(secondsLeft)}</span>
              <span className="eyebrow">{inRest ? 'Rest' : isPlaying ? 'Remaining' : 'Paused'}</span>
            </div>
          </div>

          <div className="stack-sm">
            {currentStep.substitutedFromTitle && !inRest && (
              <span className="tag tag-sage" style={{ alignSelf: eyesFree ? 'center' : 'flex-start' }}>
                <ShieldCheck size={13} aria-hidden="true" />
                Auto-adapted from {currentStep.substitutedFromTitle}
              </span>
            )}
            <h2 style={{ fontSize: eyesFree ? '2rem' : '1.75rem' }}>
              {inRest ? `Next: ${nextStep?.exercise.title ?? 'Finish'}` : ex.title}
              {!inRest && currentStep.side !== 'center' ? ` (${currentStep.side})` : ''}
            </h2>
            <p style={{ fontSize: eyesFree ? '1.08rem' : '0.96rem' }}>
              {inRest
                ? 'Rest your hands lightly, breathe slowly through your nose, and transition at your own pace.'
                : currentStep.difficulty === 'standard'
                  ? ex.eyesFreeCue
                  : ex.variants[currentStep.difficulty].cue}
            </p>
          </div>

          {!inRest && !eyesFree && (
            <>
              <div className="row-between">
                <div className="segmented" role="tablist" aria-label="Instant move difficulty">
                  {(['easier', 'standard', 'harder'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      id={`player-tier-${lvl}`}
                      type="button"
                      role="tab"
                      aria-selected={currentStep.difficulty === lvl}
                      className="segmented-btn"
                      onClick={() => setDifficultyTier(lvl)}
                    >
                      {`${lvl[0].toUpperCase()}${lvl.slice(1)}`}
                    </button>
                  ))}
                </div>
                <button
                  id="player-swap-btn"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowSwap(true)}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Swap move
                </button>
              </div>

              <div className="meta-line">
                {ex.slipRecommended && <span className="tag tag-accent"><Droplets size={12} /> Oil / cream slip</span>}
                <span>{ex.equipment}</span>
                {nextStep && <span>· Up next: <strong>{nextStep.exercise.title}</strong></span>}
              </div>

              <div className="callout" style={{ fontSize: '0.84rem' }}>
                <div><strong>Science note:</strong> {ex.scienceNote}</div>
              </div>
            </>
          )}

          {eyesFree && !inRest && (
            <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-lg"
                style={{ background: '#2C2622', color: '#F4EFE8', border: '1px solid rgba(244,239,232,0.18)' }}
                onClick={() => audioEngine.speak(ex.eyesFreeCue)}
              >
                <Volume2 size={18} /> Repeat cue
              </button>
              <button
                id="player-swap-btn"
                type="button"
                className="btn btn-lg"
                style={{ background: '#2C2622', color: '#F4EFE8', border: '1px solid rgba(244,239,232,0.18)' }}
                onClick={() => setShowSwap(true)}
              >
                <RefreshCw size={18} /> Swap move
              </button>
              <button
                id="player-quick-swap-btn"
                type="button"
                className="btn btn-lg"
                style={{ background: '#2C2622', color: '#F4EFE8', border: '1px solid rgba(244,239,232,0.18)' }}
                onClick={quickSwapFirst}
              >
                Quick swap
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom controls & independent audio mixer */}
      <div className="player-controls-bar">
        {showMixer && (
          <div className="mixer-popover" aria-label="Independent voice and music controls">
            <div className="field">
              <div className="row-between">
                <label htmlFor="mix-voice">Voice coach ({Math.round(user.audio.voiceVolume * 100)}%)</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={eyesFree ? { color: '#F4EFE8' } : undefined}
                  onClick={() => updateAudio({ voiceEnabled: !user.audio.voiceEnabled })}
                >
                  {user.audio.voiceEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                id="mix-voice"
                type="range"
                min={0}
                max={1}
                step={0.05}
                className="range"
                value={user.audio.voiceVolume}
                onChange={(e) => updateAudio({ voiceVolume: Number(e.target.value), voiceEnabled: Number(e.target.value) > 0 })}
              />
              <label htmlFor="mix-rate" style={{ marginTop: 6 }}>Pace ({user.audio.voiceRate.toFixed(2)}×)</label>
              <input
                id="mix-rate"
                type="range"
                min={0.75}
                max={1.2}
                step={0.05}
                className="range"
                value={user.audio.voiceRate}
                onChange={(e) => updateAudio({ voiceRate: Number(e.target.value) })}
              />
            </div>

            <div className="field">
              <div className="row-between">
                <label htmlFor="mix-music">Ambient music ({Math.round(user.audio.musicVolume * 100)}%)</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={eyesFree ? { color: '#F4EFE8' } : undefined}
                  onClick={() => updateAudio({ musicEnabled: !user.audio.musicEnabled })}
                >
                  {user.audio.musicEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                id="mix-music"
                type="range"
                min={0}
                max={1}
                step={0.05}
                className="range"
                value={user.audio.musicVolume}
                onChange={(e) => updateAudio({ musicVolume: Number(e.target.value), musicEnabled: Number(e.target.value) > 0 })}
              />
              <label htmlFor="mix-scape" style={{ marginTop: 6 }}>Soundscape (offline synth)</label>
              <select
                id="mix-scape"
                className="select"
                style={{ minHeight: 36, padding: '6px 10px', color: 'var(--ink-primary)' }}
                value={user.audio.soundscape}
                onChange={(e) => updateAudio({ soundscape: e.target.value as typeof user.audio.soundscape })}
              >
                {SOUNDSCAPE_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="mix-voice-select">System voice</label>
              <select
                id="mix-voice-select"
                className="select"
                style={{ minHeight: 36, padding: '6px 10px', color: 'var(--ink-primary)' }}
                value={user.audio.voiceName}
                onChange={(e) => updateAudio({ voiceName: e.target.value })}
              >
                <option value="">Auto (calm English default)</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
                ))}
              </select>
              <div className="row-between" style={{ marginTop: 10 }}>
                <span style={{ fontSize: '0.84rem' }}>Stereo L/R chimes</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={user.audio.spatialChimes}
                  aria-label="Stereo left right chimes"
                  className="switch"
                  onClick={() => updateAudio({ spatialChimes: !user.audio.spatialChimes })}
                />
              </div>
            </div>
          </div>
        )}

        <div className="player-controls-inner">
          <div className="row">
            <button
              id="player-mixer-btn"
              type="button"
              className={`btn btn-sm ${showMixer ? 'btn-primary' : 'btn-soft'}`}
              onClick={() => setShowMixer((v) => !v)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Audio mixer
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => setSecondsLeft((s) => s + 15)}
            >
              <Plus size={14} aria-hidden="true" />
              15s
            </button>
          </div>

          <div className="transport-group">
            <button
              type="button"
              className="icon-btn"
              style={eyesFree ? { color: '#F4EFE8' } : undefined}
              aria-label="Previous exercise"
              onClick={goPrev}
            >
              <SkipBack size={22} />
            </button>
            <button
              id="player-play-btn"
              type="button"
              className="play-fab"
              aria-label={isPlaying ? 'Pause timer' : 'Resume timer'}
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? <Pause size={26} /> : <Play size={26} style={{ marginLeft: 3 }} />}
            </button>
            <button
              id="player-next-btn"
              type="button"
              className="icon-btn"
              style={eyesFree ? { color: '#F4EFE8' } : undefined}
              aria-label={inRest ? 'Skip rest' : 'Next exercise'}
              onClick={advanceStep}
            >
              <SkipForward size={22} />
            </button>
          </div>

          <div className="row">
            {inRest ? (
              <button type="button" className="btn btn-sm btn-sage" onClick={advanceStep}>
                Skip rest
              </button>
            ) : (
              <span className="meta-line tabular">Elapsed {formatClock(elapsedTotal)}</span>
            )}
          </div>
        </div>
      </div>

      {/* One-Tap Mid-Workout Pose Swap Modal */}
      {showSwap && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="swap-title" onClick={() => setShowSwap(false)}>
          <div className="modal-panel" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Streak &amp; progress preserved</p>
                <h2 id="swap-title" style={{ marginTop: 4 }}>Swap "{ex.title}"</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close swap picker" onClick={() => setShowSwap(false)}>
                <X size={20} />
              </button>
            </div>
            <p style={{ marginBottom: 14 }}>
              Choose a safe, contraindication-filtered alternative for the same region. Your completed steps stay untouched.
            </p>
            <div className="stack-sm">
              {swapOptions.map((opt) => (
                <div key={opt.id} className="swap-option">
                  <div>
                    <strong style={{ fontSize: '0.94rem', display: 'block' }}>{opt.title}</strong>
                    <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      {opt.durationSec}s{opt.sideMode === 'bilateral' ? '/side' : ''} · {opt.summary}
                    </span>
                  </div>
                  <div className="row" style={{ flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => performSwap(opt, false)}
                    >
                      Swap
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Swap now and hide previous move from future routines"
                      onClick={() => performSwap(opt, true)}
                    >
                      Swap &amp; hide
                    </button>
                  </div>
                </div>
              ))}
              {swapOptions.length === 0 && (
                <p>No additional unused substitutes found for this filter set — you can skip directly to the next move.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
