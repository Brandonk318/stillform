import { Check, Droplets, EyeOff, Heart, Play, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { MODALITY_LABELS } from '../data/exercises';
import { checkExerciseSafety } from '../engine/safety';
import { expandExerciseToSteps } from '../engine/sequenceEngine';
import { useApp } from '../state/AppContext';
import type { DifficultyLevel, Exercise, Routine } from '../types/domain';
import { MovementGuideSvg } from './MovementGuideSvg';

type Props = {
  exercise: Exercise;
  onClose: () => void;
};

export function ExerciseDetailModal({ exercise, onClose }: Props) {
  const { user, toggleFavorite, hideExercise, startRoutine } = useApp();
  const [tier, setTier] = useState<DifficultyLevel>(user.defaultDifficulty);
  const safety = checkExerciseSafety(exercise, user.contraindications);
  const isFav = user.favoriteExerciseIds.includes(exercise.id);

  const practiceSolo = () => {
    const steps = expandExerciseToSteps(exercise, 0, tier, 1, 'solo');
    const sec = steps.reduce((s, x) => s + x.durationSec, 0);
    const routine: Routine = {
      id: `solo_${exercise.id}`,
      title: exercise.title,
      subtitle: `${MODALITY_LABELS[exercise.modality]} · Single movement focus`,
      style: exercise.hub === 'facial' ? 'facial_sculpt' : exercise.hub === 'bed' ? 'bed_morning' : 'chair_desk',
      hub: exercise.hub,
      totalMinutes: Math.max(1, Math.ceil(sec / 60)),
      estimatedSec: sec,
      steps,
      eyesFreeRecommended: exercise.hub === 'bed',
      adaptedCount: 0,
      isFreePreview: true,
      createdAt: new Date().toISOString(),
    };
    onClose();
    startRoutine(routine);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ex-detail-title" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 700 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{MODALITY_LABELS[exercise.modality]} · {exercise.posture.replace('_', ' ')}</p>
            <h2 id="ex-detail-title" style={{ marginTop: 4 }}>{exercise.title}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close details" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="stack-md">
          <div className="player-stage" style={{ minHeight: 230, padding: 16 }}>
            <MovementGuideSvg guide={exercise.visualGuide} label={exercise.title} />
          </div>

          <div className="row">
            <span className="tag tabular">{exercise.durationSec}s{exercise.sideMode === 'bilateral' ? ' / side' : ''}</span>
            <span className="tag">{exercise.equipment}</span>
            <span className="tag">Breath: {exercise.breath.label}</span>
            {exercise.slipRecommended && (
              <span className="tag tag-accent"><Droplets size={13} aria-hidden="true" /> Oil / cream slip</span>
            )}
            {safety.safe ? (
              <span className="tag tag-sage"><ShieldCheck size={13} aria-hidden="true" /> Matches your safety profile</span>
            ) : (
              <span className="tag tag-amber"><ShieldAlert size={13} aria-hidden="true" /> Filtered for your safety</span>
            )}
          </div>

          {!safety.safe && (
            <div className="callout amber">
              <ShieldAlert size={18} aria-hidden="true" />
              <div>
                <strong>Hidden by your guardrails:</strong> {safety.reason}
              </div>
            </div>
          )}

          <p>{exercise.summary}</p>

          <div>
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h3>Modification tier</h3>
              <div className="segmented" role="tablist" aria-label="Modification difficulty">
                {(['easier', 'standard', 'harder'] as DifficultyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    role="tab"
                    aria-selected={tier === lvl}
                    className="segmented-btn"
                    onClick={() => setTier(lvl)}
                  >
                    {`${lvl[0].toUpperCase()}${lvl.slice(1)}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="callout">
              <div>
                <strong>{exercise.variants[tier].summary}:</strong> {exercise.variants[tier].cue}
              </div>
            </div>
          </div>

          <div>
            <h3 style={{ marginBottom: 8 }}>Step-by-step guidance</h3>
            <ol className="player-steps-list">
              {exercise.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>

          {exercise.muscleLabels.length > 0 && (
            <div className="row">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-muted)' }}>Focus areas:</span>
              {exercise.muscleLabels.map((m) => (
                <span key={m} className="tag">{m}</span>
              ))}
            </div>
          )}

          <div className="callout sage">
            <div>
              <strong>Why &amp; realistic expectation:</strong> {exercise.scienceNote}
            </div>
          </div>

          <hr className="divider" />

          <div className="row-between">
            <div className="row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleFavorite(exercise.id)}>
                <Heart size={15} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                {isFav ? 'Saved' : 'Save'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  hideExercise(exercise.id);
                  onClose();
                }}
              >
                <EyeOff size={15} aria-hidden="true" />
                Hide move
              </button>
            </div>
            <button type="button" className="btn btn-primary" onClick={practiceSolo}>
              {safety.safe ? <Play size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
              {safety.safe ? 'Practice this move' : 'Practice anyway (caution)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
