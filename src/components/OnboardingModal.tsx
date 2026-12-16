import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { CONTRAINDICATION_RULES, FOCUS_GOAL_OPTIONS } from '../data/contraindications';
import { useApp } from '../state/AppContext';
import type { ContraindicationId } from '../types/domain';

export function OnboardingModal() {
  const { user, completeOnboarding } = useApp();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [focusGoals, setFocusGoals] = useState<string[]>(user.focusGoals);
  const [contras, setContras] = useState<ContraindicationId[]>(user.contraindications);
  const [dailyGoalMin, setDailyGoalMin] = useState<number>(user.dailyGoalMin);
  const [eyesFreeDefault, setEyesFreeDefault] = useState<boolean>(user.accessibility.eyesFreeDefault);
  const [largeText, setLargeText] = useState<boolean>(user.accessibility.textScale !== 'standard');

  const toggleFocus = (id: string) => {
    setFocusGoals((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleContra = (id: ContraindicationId) => {
    setContras((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const finish = () => {
    completeOnboarding({
      focusGoals,
      contraindications: contras,
      dailyGoalMin,
      eyesFreeDefault,
      largeText,
      skipped: false,
    });
  };

  const skip = () => {
    completeOnboarding({
      focusGoals: user.focusGoals,
      contraindications: contras,
      dailyGoalMin: 10,
      eyesFreeDefault: false,
      largeText: false,
      skipped: true,
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="modal-panel modal-sticky" style={{ maxWidth: 740 }}>
        <div className="modal-sticky-head">
          <div className="modal-head" style={{ marginBottom: 14 }}>
          <div>
            <p className="eyebrow">Step {step + 1} of 3 · No account or card required</p>
            <h2 id="onboarding-title" style={{ marginTop: 6 }}>
              {step === 0 && 'Welcome to Stillform. What brings you here?'}
              {step === 1 && 'Any injuries or sensitivities to protect?'}
              {step === 2 && 'Set your calm daily rhythm.'}
            </h2>
          </div>
          <button
            id="onboarding-skip-btn"
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={skip}
          >
            Skip &amp; explore free
          </button>
        </div>

        <div className="progress-track" aria-hidden="true">
          <div className="progress-fill" style={{ width: `${((step + 1) / 3) * 100}%` }} />
        </div>
        </div>

        <div className="modal-sticky-body">
        {step === 0 && (
          <div className="stack-md">
            <p>
              Pick as many areas as you like. Everything stays stored locally on your device, and all facial tracking
              runs 100% on-device with zero cloud video uploads.
            </p>
            <div className="grid-2" style={{ gap: 10 }}>
              {FOCUS_GOAL_OPTIONS.map((opt) => {
                const selected = focusGoals.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    id={`focus-${opt.id}`}
                    type="button"
                    className="select-tile"
                    aria-pressed={selected}
                    onClick={() => toggleFocus(opt.id)}
                  >
                    <div className="row-between" style={{ width: '100%' }}>
                      <strong style={{ fontSize: '0.94rem' }}>{opt.label}</strong>
                      {selected && <Check size={16} aria-hidden="true" />}
                    </div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{opt.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="stack-md">
            <div className="callout sage">
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>Automated contraindication guardrails:</strong> Any flagged condition automatically blocks and
                substitutes unsafe movements (like head-lifting bed crunches for neck pain or heavy jaw presses for
                TMJ). You can change these anytime in Settings.
              </div>
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              {CONTRAINDICATION_RULES.map((rule) => {
                const selected = contras.includes(rule.id);
                return (
                  <button
                    key={rule.id}
                    id={`contra-${rule.id}`}
                    type="button"
                    className="select-tile sage-tile"
                    aria-pressed={selected}
                    onClick={() => toggleContra(rule.id)}
                  >
                    <div className="row-between" style={{ width: '100%' }}>
                      <strong style={{ fontSize: '0.9rem' }}>{rule.label}</strong>
                      {selected && <Check size={16} aria-hidden="true" />}
                    </div>
                    <span style={{ fontSize: '0.79rem', color: 'var(--ink-muted)' }}>
                      Substitutes: {rule.exampleBlocked}
                    </span>
                  </button>
                );
              })}
            </div>
            {contras.length === 0 && (
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                None selected — you can still swap any single exercise with one tap mid-workout.
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="stack-lg">
            <div className="field">
              <span className="field-label">Preferred daily session length</span>
              <div className="chip-row" style={{ marginTop: 4 }}>
                {[5, 8, 10, 15, 20, 30].map((m) => (
                  <button
                    key={m}
                    id={`goal-min-${m}`}
                    type="button"
                    className="chip"
                    aria-pressed={dailyGoalMin === m}
                    onClick={() => setDailyGoalMin(m)}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="switch-row">
                <div>
                  <strong>Prefer Eyes-Free audio coaching</strong>
                  <span>Opens sessions in a dim, voice-guided mode with stereo left/right cues for bed workouts.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={eyesFreeDefault}
                  aria-label="Prefer Eyes-Free audio coaching"
                  className="switch"
                  onClick={() => setEyesFreeDefault((v) => !v)}
                />
              </div>
              <div className="switch-row">
                <div>
                  <strong>Larger text &amp; generous tap targets</strong>
                  <span>Increases type readability and widens buttons to 52px for effortless comfort.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={largeText}
                  aria-label="Larger text and generous tap targets"
                  className="switch"
                  onClick={() => setLargeText((v) => !v)}
                />
              </div>
            </div>

            <div className="callout">
              <div>
                <strong>Science-grounded expectations:</strong> Facial exercises, lymphatic massage, and posture work
                can ease tension, temporarily reduce puffiness, and support subtle muscle tone with steady weeks of
                practice. They do not replace medical care, reshape adult jawbone, or spot-reduce body fat.
              </div>
            </div>
          </div>
        )}

        </div>

        <div className="modal-sticky-foot row-between">
          {step > 0 ? (
            <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => (s - 1) as 0 | 1)}>
              <ArrowLeft size={16} aria-hidden="true" />
              Back
            </button>
          ) : (
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>Free forever core routines included</span>
          )}

          {step < 2 ? (
            <button
              id="onboarding-next-btn"
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((s) => (s + 1) as 1 | 2)}
            >
              Continue
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <button id="onboarding-finish-btn" type="button" className="btn btn-primary" onClick={finish}>
              Build my daily flow
              <Check size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
