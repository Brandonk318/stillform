import {
  BookmarkCheck,
  BookmarkPlus,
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
import { useApp } from '../state/useApp';
import type { DifficultyLevel, Exercise, Routine, RoutineStep } from '../types/domain';
import { MovementGuideSvg } from './MovementGuideSvg';

type Props = {
  routine: Routine;
  initialEyesFree?: boolean;
  onClose: () => void;
};

function stepDisplayTitle(step: RoutineStep): string {
  return step.isCustomRest ? step.restLabel || step.exercise.title : step.exercise.title;
}

function buildSpokenCue(step: RoutineStep, upcoming?: RoutineStep): string {
  if (step.isCustomRest) {
    const label = stepDisplayTitle(step);
    const noteText = step.customNote?.trim()
      ? ` ${step.customNote.trim()}`
      : ' Breathe slowly through your nose and take an unhurried pause.';
    const nextText = upcoming ? ` Coming up next: ${stepDisplayTitle(upcoming)}.` : '';
    return `${label}.${noteText}${nextText}`;
  }
  const ex = step.exercise;
  const sideText =
    step.side === 'left'
      ? ex.leftCue ?? 'Left side.'
      : step.side === 'right'
        ? ex.rightCue ?? 'Right side.'
        : '';
  const cue = step.difficulty === 'standard' ? ex.eyesFreeCue : ex.variants[step.difficulty].cue;
  const noteText = step.customNote?.trim() ? ` Your note: ${step.customNote.trim()}` : '';
  const sidePrefix = step.side !== 'center' ? `${step.side} side. ` : '';
  const sideCue = sideText ? `${sideText} ` : '';
  return `${ex.title}. ${sidePrefix}${sideCue}${cue}${noteText}`;
}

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
  const {
    user,
    updateAudio,
    hideExercise,
    recordSessionComplete,
    updateSessionReflection,
    saveRoutineAsCustomWorkout,
    adjustWater,
    notify,
  } = useApp();
  const [steps, setSteps] = useState<RoutineStep[]>(routine.steps);
  const [stepIdx, setStepIdx] = useState(0);
  const [inRest, setInRest] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(routine.steps[0]?.durationSec ?? 45);
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedTotal, setElapsedTotal] = useState(0);
  const [eyesFree, setEyesFree] = useState(initialEyesFree);
  const [showMixer, setShowMixer] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [feel, setFeel] = useState<'lighter' | 'balanced' | 'tired' | undefined>(undefined);
  const [reflectionNote, setReflectionNote] = useState('');
  const [savedToArchive, setSavedToArchive] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedRef = useRef(false);
  const completedSessionIdRef = useRef<string | null>(null);
  const stepsRef = useRef<RoutineStep[]>(steps);
  const isPlayingRef = useRef(isPlaying);
  const secondsLeftRef = useRef(routine.steps[0]?.durationSec ?? 45);
  const lastAnnouncedKeyRef = useRef<string | null>(null);

  const setTimerSeconds = useCallback((next: number) => {
    secondsLeftRef.current = next;
    setSecondsLeft(next);
  }, []);

  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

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
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
      audioEngine.stopAll();
    };
  }, []);

  // Keep ambient audio synced with play state & mixer preferences
  useEffect(() => {
    audioEngine.setPrefs(user.audio, isPlaying && !completed);
  }, [user.audio, isPlaying, completed]);

  const currentInstanceId = currentStep?.instanceId ?? '';
  const currentExerciseId = currentStep?.exercise.id ?? '';
  const currentSide = currentStep?.side ?? 'center';
  const currentIsCustomRest = Boolean(currentStep?.isCustomRest);
  const announceKey =
    completed || !currentInstanceId
      ? ''
      : `${stepIdx}:${currentInstanceId}:${currentExerciseId}:${currentSide}:${inRest ? 'rest' : currentIsCustomRest ? 'crest' : 'work'}`;

  // Announce once per step, side, custom transition, or rest change (not on ticks or pause toggles)
  useEffect(() => {
    if (!announceKey || !isPlayingRef.current) return;
    if (lastAnnouncedKeyRef.current === announceKey) return;
    const step = stepsRef.current[stepIdx];
    if (!step) return;
    const upcoming = stepsRef.current[stepIdx + 1];
    lastAnnouncedKeyRef.current = announceKey;

    if (inRest) {
      audioEngine.playSpatialChime('center', 'rest');
      if (upcoming) {
        audioEngine.speak(`Rest gently for ${step.restSec} seconds. Coming up next: ${stepDisplayTitle(upcoming)}.`);
      }
      return;
    }

    if (step.isCustomRest) {
      audioEngine.playSpatialChime('center', 'rest');
      audioEngine.speak(buildSpokenCue(step, upcoming));
      return;
    }

    audioEngine.playSpatialChime(step.side, 'start');
    audioEngine.speak(buildSpokenCue(step, upcoming));
  }, [announceKey, stepIdx, inRest]);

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
        completedSessionIdRef.current = recordSessionComplete(
          { ...routine, steps },
          Math.max(30, elapsedTotal),
          selectedFeel,
        );
      }
      return completedSessionIdRef.current;
    },
    [elapsedTotal, recordSessionComplete, routine, steps],
  );

  const completeSessionNow = useCallback(() => {
    setIsPlaying(false);
    setConfirmExit(false);
    setShowSwap(false);
    setCompleted(true);
    audioEngine.stopAmbient();
    audioEngine.playSpatialChime('center', 'complete');
    audioEngine.speak('Beautiful work. Your session is complete. Take one slow, grateful exhale.');
    finishSession();
  }, [finishSession]);

  const advanceStep = useCallback(() => {
    if (!currentStep) return;
    if (!inRest && currentStep.restSec > 0 && stepIdx < steps.length - 1) {
      setInRest(true);
      setTimerSeconds(currentStep.restSec);
      return;
    }
    if (stepIdx < steps.length - 1) {
      const next = steps[stepIdx + 1];
      setStepIdx((i) => i + 1);
      setInRest(false);
      setTimerSeconds(next.durationSec);
    } else {
      completeSessionNow();
    }
  }, [currentStep, inRest, stepIdx, steps, setTimerSeconds, completeSessionNow]);

  const goPrev = useCallback(() => {
    if (inRest && currentStep) {
      setInRest(false);
      setTimerSeconds(currentStep.durationSec);
      return;
    }
    if (stepIdx > 0) {
      const prev = steps[stepIdx - 1];
      setStepIdx((i) => i - 1);
      setInRest(false);
      setTimerSeconds(prev.durationSec);
    } else if (currentStep) {
      setTimerSeconds(currentStep.durationSec);
    }
  }, [inRest, stepIdx, steps, currentStep, setTimerSeconds]);

  const jumpToStep = useCallback(
    (idx: number) => {
      const target = steps[idx];
      if (!target) return;
      lastAnnouncedKeyRef.current = null;
      setStepIdx(idx);
      setInRest(false);
      setShowSwap(false);
      setConfirmExit(false);
      setTimerSeconds(target.durationSec);
    },
    [steps, setTimerSeconds],
  );

  // Countdown tick (StrictMode-safe ref tracking avoids double-advance)
  useEffect(() => {
    if (!isPlaying || completed || showSwap || confirmExit) return;
    const timer = window.setInterval(() => {
      setElapsedTotal((e) => e + 1);
      if (secondsLeftRef.current <= 1) {
        secondsLeftRef.current = 0;
        setSecondsLeft(0);
        advanceStep();
      } else {
        secondsLeftRef.current -= 1;
        setSecondsLeft(secondsLeftRef.current);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, completed, showSwap, confirmExit, advanceStep]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape') {
        if (showSwap) setShowSwap(false);
        else if (confirmExit) setConfirmExit(false);
      } else if (e.code === 'Space' && !completed) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight' && !completed) {
        advanceStep();
      } else if (e.code === 'ArrowLeft' && !completed) {
        goPrev();
      } else if (e.key.toLowerCase() === 'e' && !completed) {
        setEyesFree((v) => !v);
      } else if (e.key.toLowerCase() === 's' && !completed && !inRest && !currentIsCustomRest) {
        setShowSwap((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advanceStep, goPrev, completed, inRest, currentIsCustomRest, showSwap, confirmExit]);

  const setDifficultyTier = (tier: DifficultyLevel) => {
    if (!currentStep || currentStep.isCustomRest) return;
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
    if (!inRest) setTimerSeconds(updatedDur);
    notify(`Switched to ${tier} variation.`);
  };

  const swapOptions = useMemo(() => {
    if (!currentStep || currentStep.isCustomRest) return [];
    const inUse = steps.map((s) => s.exercise.id);
    return findBestSubstitutes(currentStep.exercise, ALL_EXERCISES, user.contraindications, [...inUse, ...user.hiddenExerciseIds], 6);
  }, [currentStep, steps, user.contraindications, user.hiddenExerciseIds]);

  const performSwap = (replacement: Exercise, hideOld = false) => {
    if (!currentStep || currentStep.isCustomRest) return;
    const oldId = currentStep.exercise.id;
    const nextSteps = swapStepInRoutine(steps, stepIdx, replacement);
    lastAnnouncedKeyRef.current = null;
    setSteps(nextSteps);
    setInRest(false);
    setTimerSeconds(nextSteps[stepIdx]?.durationSec ?? replacement.durationSec);
    setShowSwap(false);
    if (hideOld) hideExercise(oldId);
    notify(`Swapped to "${replacement.title}" — progress & streak preserved.`, 'sage');
  };

  const quickSwapFirst = () => {
    if (swapOptions[0]) performSwap(swapOptions[0], false);
  };

  const handleCloseRequest = () => {
    if (!isPlaying || elapsedTotal < 15 || confirmExit) {
      onClose();
      return;
    }
    setConfirmExit(true);
  };

  const handleSelectFeel = (nextFeel: 'lighter' | 'balanced' | 'tired') => {
    setFeel(nextFeel);
    const sid = completedSessionIdRef.current;
    if (sid) {
      updateSessionReflection(sid, {
        feel: nextFeel,
        note: reflectionNote.trim() || undefined,
      });
    }
    notify('Reflection saved to Archive.', 'sage');
  };

  const handleReflectionChange = (nextNote: string) => {
    setReflectionNote(nextNote);
    const sid = completedSessionIdRef.current;
    if (sid) {
      updateSessionReflection(sid, {
        feel,
        note: nextNote.trim() || undefined,
      });
    }
  };

  const handleSaveToArchive = () => {
    if (savedToArchive) return;
    saveRoutineAsCustomWorkout({ ...routine, steps });
    setSavedToArchive(true);
  };

  const activeDuration = inRest ? Math.max(1, currentStep?.restSec ?? 1) : Math.max(1, currentStep?.durationSec ?? 1);
  const progressRatio = Math.max(0, Math.min(1, (activeDuration - secondsLeft) / activeDuration));
  const ringR = eyesFree ? 116 : 92;
  const ringC = 2 * Math.PI * ringR;

  if (completed) {
    const mins = Math.max(1, Math.round(elapsedTotal / 60));
    const uniqueMuscles = Array.from(
      new Set(steps.filter((s) => !s.isCustomRest).flatMap((s) => s.exercise.muscleLabels)),
    ).slice(0, 8);
    const streakLabel = `${user.streakDays} ${user.streakDays === 1 ? 'day' : 'days'}`;
    const hasReflection = Boolean(feel || reflectionNote.trim());
    return (
      <div className="player-shell" role="dialog" aria-modal="true" aria-label="Session complete">
        <div className="player-topbar">
          <span className="eyebrow">Session complete</span>
          <button type="button" className="icon-btn" aria-label="Close session summary" onClick={onClose}>
            <X size={22} />
          </button>
        </div>
        <div className="player-complete-body">
          <div className="player-complete-inner stack-lg animate-in">
            <div className="player-complete-badge" aria-hidden="true">
              <Check size={30} />
            </div>
            <div className="stack-sm">
              <h1>Well done.</h1>
              <p>
                {`${routine.title} · ${mins} min · Streak preserved at `}
                <strong>{streakLabel}</strong>
                {'.'}
              </p>
            </div>

            <div className="surface surface-pad stack-md">
              <div className="stack-sm">
                <span className="field-label">How do your face and body feel?</span>
                <div className="chip-row" style={{ justifyContent: 'center' }}>
                  {(['lighter', 'balanced', 'tired'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className="chip"
                      aria-pressed={feel === f}
                      onClick={() => handleSelectFeel(f)}
                    >
                      {f === 'lighter' ? 'Lighter & softer' : f === 'balanced' ? 'Calm & balanced' : 'Gentle / tired'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field player-reflection-field">
                <div className="row-between">
                  <label htmlFor="player-reflection-note">Post-session reflection note</label>
                  {hasReflection && <span className="eyebrow player-saved-hint">Saved to Archive</span>}
                </div>
                <input
                  id="player-reflection-note"
                  type="text"
                  className="input"
                  maxLength={240}
                  placeholder="Optional note — e.g., jaw felt softer, shoulders relaxed…"
                  value={reflectionNote}
                  onChange={(e) => handleReflectionChange(e.target.value)}
                />
              </div>

              {uniqueMuscles.length > 0 && (
                <div className="stack-sm" style={{ marginTop: 4 }}>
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
              {!routine.customWorkoutId && (
                <button
                  id="player-save-archive-btn"
                  type="button"
                  className="btn btn-secondary"
                  disabled={savedToArchive}
                  onClick={handleSaveToArchive}
                >
                  {savedToArchive ? <BookmarkCheck size={16} aria-hidden="true" /> : <BookmarkPlus size={16} aria-hidden="true" />}
                  {savedToArchive ? 'Saved to Archive' : 'Save to Archive'}
                </button>
              )}
              <button id="player-done-btn" type="button" className="btn btn-primary" onClick={onClose}>
                Return to studio
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStep) return null;
  const ex = currentStep.exercise;
  const isCustomRest = Boolean(currentStep.isCustomRest) && !inRest;
  const isRestLike = inRest || isCustomRest;
  const breathText = computeBreathPhase(activeDuration - secondsLeft, ex.breath);
  const customNoteText = currentStep.customNote?.trim() ?? '';
  const stepTitle = stepDisplayTitle(currentStep);
  const stageBadge = inRest
    ? 'Rest & breathe'
    : isCustomRest
      ? 'Custom transition'
      : currentStep.side === 'left'
        ? 'Left side · spatial cue'
        : currentStep.side === 'right'
          ? 'Right side · spatial cue'
          : MODALITY_LABELS[ex.modality];
  const headlineText = inRest
    ? `Next: ${nextStep ? stepDisplayTitle(nextStep) : 'Finish'}`
    : isCustomRest
      ? stepTitle
      : `${ex.title}${currentStep.side !== 'center' ? ` (${currentStep.side})` : ''}`;
  const cueText = inRest
    ? 'Rest your hands lightly, breathe slowly through your nose, and transition at your own pace.'
    : isCustomRest
      ? 'Take an unhurried pause, soften your jaw and shoulders, and transition comfortably at your own pace.'
      : currentStep.difficulty === 'standard'
        ? ex.eyesFreeCue
        : ex.variants[currentStep.difficulty].cue;
  const timerStateLabel = inRest
    ? 'Rest'
    : isCustomRest
      ? isPlaying
        ? 'Transition'
        : 'Paused'
      : isPlaying
        ? 'Remaining'
        : 'Paused';
  const topbarLabel = `${routine.title} · Step ${stepIdx + 1} of ${steps.length}`;
  const eyesFreeBadge = `Eyes-free spatial audio · ${currentStep.side === 'center' ? 'Centered' : `${currentStep.side} ear cue`}`;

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
            {topbarLabel}
          </div>
        </div>
        <div className="row" style={{ flexShrink: 0 }}>
          {confirmExit ? (
            <div className="exit-confirm-inline row" role="alert">
              <span className="exit-confirm-text">Exit without saving?</span>
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => setConfirmExit(false)}
              >
                Keep going
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger-soft"
                onClick={onClose}
              >
                Exit
              </button>
            </div>
          ) : (
            <>
              {elapsedTotal >= 30 && (
                <button
                  id="player-finish-early-btn"
                  type="button"
                  className="btn btn-sm btn-sage"
                  onClick={completeSessionNow}
                >
                  <Check size={14} aria-hidden="true" />
                  Finish early &amp; log
                </button>
              )}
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
            </>
          )}
          <button
            id="player-close-btn"
            type="button"
            className="icon-btn"
            style={eyesFree ? { color: '#F4EFE8' } : undefined}
            aria-label={confirmExit ? 'Confirm exit workout player' : 'Exit workout player'}
            onClick={handleCloseRequest}
          >
            <X size={22} />
          </button>
        </div>
      </div>

      {/* Clickable step progress timeline */}
      <nav className="player-timeline" aria-label="Jump to session step">
        {steps.map((s, idx) => {
          const label = stepDisplayTitle(s);
          const segClasses = [
            'timeline-seg',
            idx < stepIdx ? 'done' : idx === stepIdx ? 'active' : '',
            s.isCustomRest ? 'is-rest' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={s.instanceId}
              type="button"
              className={segClasses}
              aria-label={`Jump to step ${idx + 1}: ${label}`}
              aria-current={idx === stepIdx ? 'step' : undefined}
              title={`Step ${idx + 1}: ${label}`}
              onClick={() => jumpToStep(idx)}
            />
          );
        })}
      </nav>

      {/* Main body */}
      <div className="player-body">
        {!eyesFree && (
          <div className={`player-stage ${isRestLike ? 'is-rest' : ''}`}>
            <div className="stage-top-tags">
              <span className="stage-pill">{stageBadge}</span>
              {ex.hub === 'facial' && !isRestLike && (
                <button
                  type="button"
                  className="stage-pill"
                  onClick={() => {
                    setCameraError(null);
                    setShowCamera((v) => !v);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <Camera size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
                  {showCamera ? 'Show vector guide' : 'Mirror (on-device)'}
                </button>
              )}
            </div>

            {showCamera && ex.hub === 'facial' && !isRestLike ? (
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
              <MovementGuideSvg
                guide={isRestLike ? 'face_breath' : ex.visualGuide}
                side={isRestLike ? 'center' : currentStep.side}
                label={stepTitle}
              />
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
                <Headphones size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
                {eyesFreeBadge}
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
                stroke={isRestLike ? (eyesFree ? '#8DB096' : 'var(--sage)') : (eyesFree ? '#D78B73' : 'var(--accent)')}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - progressRatio)}
                style={{ transition: 'stroke-dashoffset 0.9s linear' }}
              />
            </svg>
            <div className="timer-readout" aria-live="polite" aria-atomic="true">
              <span className="timer-digits">{formatClock(secondsLeft)}</span>
              <span className="eyebrow">{timerStateLabel}</span>
            </div>
          </div>

          <div className="stack-sm">
            {isCustomRest && (
              <span className="tag tag-sage" style={{ alignSelf: eyesFree ? 'center' : 'flex-start' }}>
                Custom transition
              </span>
            )}
            {currentStep.substitutedFromTitle && !isRestLike && (
              <span className="tag tag-sage" style={{ alignSelf: eyesFree ? 'center' : 'flex-start' }}>
                <ShieldCheck size={13} aria-hidden="true" />
                {`Auto-adapted from ${currentStep.substitutedFromTitle}`}
              </span>
            )}
            <h2 style={{ fontSize: eyesFree ? '2rem' : '1.75rem' }}>{headlineText}</h2>
            <p style={{ fontSize: eyesFree ? '1.08rem' : '0.96rem' }}>{cueText}</p>
            {customNoteText && !inRest && (
              <div className={`custom-note-callout ${isCustomRest ? 'sage' : ''}`}>
                <strong>Your note: </strong>
                <span>{customNoteText}</span>
              </div>
            )}
          </div>

          {!inRest && !isCustomRest && !eyesFree && (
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
                {ex.slipRecommended && (
                  <span className="tag tag-accent">
                    <Droplets size={12} aria-hidden="true" />
                    Oil / cream slip
                  </span>
                )}
                <span>{ex.equipment}</span>
                {nextStep && (
                  <span>
                    {'· Up next: '}
                    <strong>{stepDisplayTitle(nextStep)}</strong>
                  </span>
                )}
              </div>

              <div className="callout" style={{ fontSize: '0.84rem' }}>
                <div>
                  <strong>Science note: </strong>
                  <span>{ex.scienceNote}</span>
                </div>
              </div>
            </>
          )}

          {isCustomRest && !eyesFree && nextStep && (
            <div className="meta-line">
              <span>
                {'Up next: '}
                <strong>{stepDisplayTitle(nextStep)}</strong>
              </span>
            </div>
          )}

          {eyesFree && !inRest && (
            <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-lg player-eyesfree-action"
                onClick={() => audioEngine.speak(buildSpokenCue(currentStep, nextStep))}
              >
                <Volume2 size={18} aria-hidden="true" />
                Repeat cue
              </button>
              {!isCustomRest && (
                <>
                  <button
                    id="player-swap-btn"
                    type="button"
                    className="btn btn-lg player-eyesfree-action"
                    onClick={() => setShowSwap(true)}
                  >
                    <RefreshCw size={18} aria-hidden="true" />
                    Swap move
                  </button>
                  <button
                    id="player-quick-swap-btn"
                    type="button"
                    className="btn btn-lg player-eyesfree-action"
                    onClick={quickSwapFirst}
                  >
                    Quick swap
                  </button>
                </>
              )}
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
              onClick={() => setTimerSeconds(secondsLeftRef.current + 15)}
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
              onClick={() => {
                setConfirmExit(false);
                setIsPlaying((p) => !p);
              }}
            >
              {isPlaying ? <Pause size={26} /> : <Play size={26} style={{ marginLeft: 3 }} />}
            </button>
            <button
              id="player-next-btn"
              type="button"
              className="icon-btn"
              style={eyesFree ? { color: '#F4EFE8' } : undefined}
              aria-label={inRest ? 'Skip rest' : isCustomRest ? 'Skip transition' : 'Next exercise'}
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
            ) : isCustomRest ? (
              <button type="button" className="btn btn-sm btn-sage" onClick={advanceStep}>
                Skip transition
              </button>
            ) : (
              <span className="meta-line tabular">{`Elapsed ${formatClock(elapsedTotal)}`}</span>
            )}
          </div>
        </div>
      </div>

      {/* One-Tap Mid-Workout Pose Swap Modal */}
      {showSwap && !isCustomRest && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="swap-title" onClick={() => setShowSwap(false)}>
          <div className="modal-panel" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Streak &amp; progress preserved</p>
                <h2 id="swap-title" style={{ marginTop: 4 }}>{`Swap "${ex.title}"`}</h2>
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
                      {`${opt.durationSec}s${opt.sideMode === 'bilateral' ? '/side' : ''} · ${opt.summary}`}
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
