import {
  Accessibility,
  ArrowRight,
  Bell,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  PauseCircle,
  Play,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { OfflinePanel } from '../components/OfflinePanel';
import { CONTRAINDICATION_RULES } from '../data/contraindications';
import { ALL_EXERCISES } from '../data/exercises';
import { checkExerciseSafety } from '../engine/safety';
import { BILLING_CONFIG, BILLING_PLANS } from '../services/adapters';
import { formatShortDate } from '../services/format';
import { estimateStorageUsageKb, getOfflineRoutine } from '../services/storage';
import { useApp } from '../state/useApp';
import type { ContraindicationId } from '../types/domain';

export function SettingsPage() {
  const {
    user,
    photos,
    offlinePacks,
    setActiveTab,
    setArchiveSection,
    toggleContraindication,
    updateAccessibility,
    updateDefaults,
    toggleReminder,
    unhideAllExercises,
    removeOfflinePack,
    startRoutine,
    changePlan,
    pausePlan,
    resumePlan,
    cancelPlan,
    signInLocal,
    signOutLocal,
    importBackupJson,
    wipePhotosOnly,
    wipeAllLocalData,
    reopenOnboarding,
    notify,
  } = useApp();

  const [section, setSection] = useState<'safety' | 'access' | 'offline' | 'account'>('safety');
  const [storageInfo, setStorageInfo] = useState<{ usedKb: number; quotaMb: number | null }>({ usedKb: 0, quotaMb: null });
  const [nameInput, setNameInput] = useState(user.account.displayName === 'Guest' ? '' : user.account.displayName);
  const [emailInput, setEmailInput] = useState(user.account.email);
  const [pauseMonths, setPauseMonths] = useState<1 | 2 | 3>(1);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    estimateStorageUsageKb().then(setStorageInfo).catch(() => undefined);
  }, [offlinePacks.length, photos.length]);

  const blockedCount = useMemo(
    () => ALL_EXERCISES.filter((ex) => !checkExerciseSafety(ex, user.contraindications).safe).length,
    [user.contraindications],
  );

  const countForRule = (id: ContraindicationId) =>
    ALL_EXERCISES.filter((ex) => !checkExerciseSafety(ex, [id]).safe).length;

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(user, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stillform-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Portable JSON backup downloaded (photos stay in IndexedDB).', 'sage');
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') importBackupJson(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const requestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      notify('Browser notifications are unavailable here; reminders remain shown in-app.');
      return;
    }
    const perm = await Notification.requestPermission();
    notify(perm === 'granted' ? 'Browser reminder notifications enabled.' : 'Notifications not granted; reminders stay saved quietly.');
  };

  const currentPlan = BILLING_PLANS.find((p) => p.id === user.billing.planId) ?? BILLING_PLANS[0];

  return (
    <div className="animate-in">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Safety, comfort &amp; transparency</p>
          <h1>Settings, guardrails &amp; account</h1>
          <p>
            Control your injury filters, high-contrast accessibility, offline routine packs, local privacy ledger, and
            one-click pause/cancel billing.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Settings sections">
          {([
            ['safety', `Safety (${user.contraindications.length})`],
            ['access', 'Accessibility'],
            ['offline', `Offline (${offlinePacks.length})`],
            ['account', 'Account & Billing'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`settings-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={section === id}
              className="segmented-btn"
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* === SAFETY & CONTRAINDICATIONS === */}
      {section === 'safety' && (
        <div className="surface surface-pad stack-md">
          <div className="row-between">
            <div>
              <h2>Automated contraindication guardrails</h2>
              <p style={{ fontSize: '0.9rem', marginTop: 4 }}>
                {user.contraindications.length === 0
                  ? 'No filters active. Toggle any condition below to automatically block and substitute unsafe movements.'
                  : `${user.contraindications.length} active filter(s) — ${blockedCount} of ${ALL_EXERCISES.length} movements automatically hidden or substituted across every routine.`}
              </p>
            </div>
            <span className="tag tag-sage tabular">
              <ShieldCheck size={14} /> {ALL_EXERCISES.length - blockedCount} safe moves
            </span>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            {CONTRAINDICATION_RULES.map((rule) => {
              const active = user.contraindications.includes(rule.id);
              const ruleCount = countForRule(rule.id);
              return (
                <div key={rule.id} className="surface-recessed" style={{ padding: 16 }}>
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontSize: '0.96rem', display: 'block' }}>{rule.label}</strong>
                      <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', display: 'block', marginTop: 3 }}>
                        {rule.description}
                      </span>
                    </div>
                    <button
                      id={`safety-toggle-${rule.id}`}
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={rule.label}
                      className="switch"
                      onClick={() => toggleContraindication(rule.id)}
                    />
                  </div>
                  <div className="stack-sm" style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    <div><strong>Blocks ({ruleCount} moves):</strong> {rule.exampleBlocked}</div>
                    <div><strong>Substitutes:</strong> {rule.exampleSubstitute}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {user.hiddenExerciseIds.length > 0 && (
            <div className="row-between" style={{ marginTop: 8 }}>
              <span className="meta-line">{user.hiddenExerciseIds.length} individually hidden move(s) from mid-workout swaps</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={unhideAllExercises}>
                Restore hidden moves
              </button>
            </div>
          )}

          <div className="callout">
            <div>
              <strong>Medical disclaimer:</strong> Stillform provides general wellness and gentle mobility guidance. It
              is not medical advice or physical therapy—consult your clinician before starting new movement after
              surgery, stroke, or acute injury.
            </div>
          </div>
        </div>
      )}

      {/* === ACCESSIBILITY & REMINDERS === */}
      {section === 'access' && (
        <div className="grid-2">
          <section className="surface surface-pad stack-md">
            <div className="row">
              <Accessibility size={20} aria-hidden="true" />
              <h2>Visual &amp; motor accessibility</h2>
            </div>

            <div>
              <div className="switch-row">
                <div>
                  <strong>High-contrast mode (AAA)</strong>
                  <span>Sharpens foreground text, borders, and focus rings for low-vision clarity.</span>
                </div>
                <button
                  id="a11y-contrast-switch"
                  type="button"
                  role="switch"
                  aria-checked={user.accessibility.highContrast}
                  aria-label="High-contrast mode"
                  className="switch"
                  onClick={() => updateAccessibility({ highContrast: !user.accessibility.highContrast })}
                />
              </div>

              <div className="switch-row">
                <div>
                  <strong>Bedtime warm dim theme</strong>
                  <span>Low-glare warm espresso palette ideal for evening bed workouts.</span>
                </div>
                <button
                  id="a11y-dim-switch"
                  type="button"
                  role="switch"
                  aria-checked={user.accessibility.bedtimeDim}
                  aria-label="Bedtime warm dim theme"
                  className="switch"
                  onClick={() => updateAccessibility({ bedtimeDim: !user.accessibility.bedtimeDim })}
                />
              </div>

              <div className="switch-row">
                <div>
                  <strong>Large tap targets (52px minimum)</strong>
                  <span>Widens buttons, nav tabs, and controls for effortless tapping.</span>
                </div>
                <button
                  id="a11y-targets-switch"
                  type="button"
                  role="switch"
                  aria-checked={user.accessibility.largeTargets}
                  aria-label="Large tap targets"
                  className="switch"
                  onClick={() => updateAccessibility({ largeTargets: !user.accessibility.largeTargets })}
                />
              </div>

              <div className="switch-row">
                <div>
                  <strong>Reduced motion</strong>
                  <span>Pauses decorative SVG flow animations and transitions.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={user.accessibility.reducedMotion}
                  aria-label="Reduced motion"
                  className="switch"
                  onClick={() => updateAccessibility({ reducedMotion: !user.accessibility.reducedMotion })}
                />
              </div>

              <div className="switch-row">
                <div>
                  <strong>Open sessions in Eyes-Free mode by default</strong>
                  <span>Starts directly in dim audio-coached mode with stereo left/right cues.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={user.accessibility.eyesFreeDefault}
                  aria-label="Eyes-free mode by default"
                  className="switch"
                  onClick={() => updateAccessibility({ eyesFreeDefault: !user.accessibility.eyesFreeDefault })}
                />
              </div>
            </div>

            <div className="field">
              <span className="field-label">Text size</span>
              <div className="chip-row">
                {([
                  ['standard', 'Standard (16px)'],
                  ['large', 'Large (18px)'],
                  ['xlarge', 'Extra large (20px)'],
                ] as const).map(([val, lbl]) => (
                  <button
                    key={val}
                    id={`a11y-scale-${val}`}
                    type="button"
                    className="chip"
                    aria-pressed={user.accessibility.textScale === val}
                    onClick={() => updateAccessibility({ textScale: val })}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="def-tier">Default exercise tier</label>
                <select
                  id="def-tier"
                  className="select"
                  value={user.defaultDifficulty}
                  onChange={(e) => updateDefaults({ defaultDifficulty: e.target.value as typeof user.defaultDifficulty })}
                >
                  <option value="easier">Easier</option>
                  <option value="standard">Standard</option>
                  <option value="harder">Harder</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="def-rest">Default rest interval</label>
                <select
                  id="def-rest"
                  className="select"
                  value={user.defaultRestSec}
                  onChange={(e) => updateDefaults({ defaultRestSec: Number(e.target.value) })}
                >
                  {[0, 5, 8, 10, 15, 20].map((s) => (
                    <option key={s} value={s}>{s} seconds</option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="surface surface-pad stack-md">
            <div className="row-between">
              <div className="row">
                <Bell size={20} aria-hidden="true" />
                <h2>Gentle daily reminders</h2>
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={requestNotifications}>
                Enable browser alerts
              </button>
            </div>
            <p style={{ fontSize: '0.88rem' }}>
              Encouraging nudges — never guilt-tripping or streak-shaming messages.
            </p>
            <div>
              {user.reminders.map((r) => (
                <div key={r.id} className="switch-row">
                  <div style={{ flex: 1 }}>
                    <strong>{r.label}</strong>
                    <span>{r.message}</span>
                  </div>
                  <input
                    type="time"
                    className="input"
                    style={{ width: 'auto', minHeight: 36, padding: '4px 8px' }}
                    aria-label={`${r.label} time`}
                    value={r.time}
                    onChange={(e) => toggleReminder(r.id, e.target.value)}
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.enabled}
                    aria-label={`Toggle ${r.label}`}
                    className="switch"
                    onClick={() => toggleReminder(r.id)}
                  />
                </div>
              ))}
            </div>
            <hr className="divider" />
            <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={reopenOnboarding}>
              Re-open 3-step intake quiz
            </button>
          </section>
        </div>
      )}

      {/* === OFFLINE DOWNLOADS & PRIVACY LEDGER === */}
      {section === 'offline' && (
        <div className="stack-lg">
          <OfflinePanel />

          <div className="grid-2">
            <section className="surface surface-pad stack-md">
              <div className="row-between">
                <div className="row">
                  <Download size={20} aria-hidden="true" />
                  <h2>Saved offline routines</h2>
                </div>
                <span className="tag tabular">{`~${storageInfo.usedKb} KB used`}</span>
              </div>
              <p style={{ fontSize: '0.88rem' }}>
                Saved in local IndexedDB alongside our PWA Service Worker and 100% offline procedural audio engine —
                ready for flights or airplane-mode bedside sessions.
              </p>
              {offlinePacks.length === 0 ? (
                <div className="surface-recessed" style={{ padding: 20 }}>
                  <p style={{ fontSize: '0.88rem' }}>
                    No routines downloaded yet. Tap{' '}<strong>Offline</strong>{' '}on Today’s flow, any micro-routine, or inside
                    the Sequence Builder.
                  </p>
                </div>
              ) : (
                <div style={{ maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
                  {offlinePacks.map((pack) => (
                    <div key={pack.routineId} className="step-row">
                      <div>
                        <strong style={{ fontSize: '0.93rem', display: 'block' }}>{pack.title}</strong>
                        <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                          {`${pack.totalMinutes} min · ${pack.stepCount} steps · ${pack.approxKb} KB · Saved ${formatShortDate(pack.savedAt)}`}
                        </span>
                      </div>
                      <div className="row">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            const rt = await getOfflineRoutine(pack.routineId);
                            if (rt) startRoutine(rt);
                          }}
                        >
                          <Play size={13} aria-hidden="true" /> Play
                        </button>
                        <button type="button" className="icon-btn" aria-label={`Delete offline ${pack.title}`} onClick={() => removeOfflinePack(pack.routineId)}>
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setArchiveSection('offline');
                    setActiveTab('archive');
                  }}
                >
                  Open full Offline Vault <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </section>

            <section className="surface surface-pad stack-md">
              <div className="row">
                <Lock size={20} color="var(--sage)" aria-hidden="true" />
                <h2>Privacy ledger &amp; data control</h2>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular" style={{ color: 'var(--sage-ink)' }}>0 bytes</div>
                  <div className="stat-label">Camera video uploaded to cloud</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{photos.length}</div>
                  <div className="stat-label">Journal photos (IndexedDB only)</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.customWorkouts.length}</div>
                  <div className="stat-label">Custom workouts (local only)</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.scanHistory.length}</div>
                  <div className="stat-label">Archived scans (local only)</div>
                </div>
              </div>
              <p style={{ fontSize: '0.86rem' }}>
                All facial landmarks, photo journal entries, wellness logs, custom workouts, and injury settings live strictly inside this
                browser. Export a portable JSON backup anytime.
              </p>
              <div className="row">
                <button type="button" className="btn btn-secondary btn-sm" onClick={exportBackup}>
                  <Download size={14} aria-hidden="true" /> Export JSON backup
                </button>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} aria-hidden="true" /> Import JSON backup
                  <input type="file" accept="application/json,.json" className="sr-only" onChange={handleImport} />
                </label>
              </div>
              <hr className="divider" />
              <div className="row">
                <button type="button" className="btn btn-danger-soft btn-sm" onClick={wipePhotosOnly} disabled={photos.length === 0}>
                  <Trash2 size={14} aria-hidden="true" />{` Delete all local photos (${photos.length})`}
                </button>
                {confirmWipe ? (
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      id="confirm-wipe-btn"
                      type="button"
                      className="btn btn-danger-soft btn-sm"
                      onClick={() => {
                        setConfirmWipe(false);
                        wipeAllLocalData();
                      }}
                    >
                      Confirm wipe all data
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmWipe(false)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    id="wipe-all-btn"
                    type="button"
                    className="btn btn-danger-soft btn-sm"
                    onClick={() => setConfirmWipe(true)}
                  >
                    Wipe all local data
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* === PROFILE, DEVICE BACKUP & TRANSPARENT MEMBERSHIP === */}
      {section === 'account' && (
        <div className="stack-lg">
          <div className="grid-2">
            {/* Profile & Device Backup */}
            <section className="surface surface-pad stack-md">
              <div className="row-between">
                <div className="row">
                  <UserCheck size={20} aria-hidden="true" />
                  <h2>Profile &amp; device backup</h2>
                </div>
                <span className="tag tag-sage">Stored on this device</span>
              </div>

              {user.account.signedIn ? (
                <div className="stack-sm">
                  <p>
                    Signed in on this device as <strong>{user.account.displayName}</strong>
                    {user.account.email ? ` (${user.account.email})` : ''}.
                  </p>
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    Your profile, streaks, custom workouts, and journal entries stay privately in this browser. Export a
                    JSON backup anytime before switching devices.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={signOutLocal}>
                    Sign out
                  </button>
                </div>
              ) : (
                <form
                  className="stack-sm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    signInLocal(nameInput, emailInput);
                  }}
                >
                  <p style={{ fontSize: '0.88rem' }}>
                    Optional personal profile — no sign-in wall or account required. Add a name to personalize greetings
                    and saved community notes. Everything stays on this device.
                  </p>
                  <input type="text" className="input" placeholder="Your first name" value={nameInput} onChange={(e) => setNameInput(e.target.value)} />
                  <input type="email" className="input" placeholder="Email (optional, kept on this device)" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} />
                  <button type="submit" className="btn btn-dark btn-sm" style={{ alignSelf: 'flex-start' }}>
                    Save profile
                  </button>
                </form>
              )}

              <hr className="divider" style={{ margin: '6px 0' }} />
              <div className="stack-sm">
                <strong style={{ fontSize: '0.9rem' }}>Move your data to another device</strong>
                <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Export a portable JSON backup of your preferences, workouts, streaks, and journal logs, or restore a
                  previous backup file.
                </p>
                <div className="chip-row">
                  <button type="button" className="btn btn-soft btn-sm" onClick={exportBackup}>
                    <Download size={13} aria-hidden="true" /> Export backup
                  </button>
                  <label className="btn btn-soft btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} aria-hidden="true" /> Import backup
                    <input type="file" accept="application/json,.json" className="sr-only" onChange={handleImport} />
                  </label>
                </div>
              </div>
            </section>

            {/* Transparent One-Click Billing Controls */}
            <section className="surface surface-pad stack-md">
              <div className="row-between">
                <div className="row">
                  <CreditCard size={20} aria-hidden="true" />
                  <h2>Transparent membership</h2>
                </div>
                <span className={user.billing.status === 'active' ? 'tag tag-sage' : user.billing.status === 'paused' ? 'tag tag-amber' : 'tag'}>
                  {!BILLING_CONFIG.isStripeConfigured && user.billing.status === 'active'
                    ? 'Early access'
                    : `Status: ${user.billing.status}`}
                </span>
              </div>

              <div className="surface-recessed" style={{ padding: 16 }}>
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{currentPlan.name}</strong>
                    <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{currentPlan.priceLabel} · {currentPlan.cadence}</div>
                  </div>
                </div>
                {user.billing.renewalDate && user.billing.status === 'active' && (
                  <p style={{ fontSize: '0.82rem', marginTop: 8 }}>
                    {BILLING_CONFIG.isStripeConfigured
                      ? `Next renewal: ${user.billing.renewalDate}`
                      : `Early access active — no card on file and no automatic renewal.`}
                  </p>
                )}
                {user.billing.status === 'paused' && user.billing.pausedUntil && (
                  <p style={{ fontSize: '0.82rem', marginTop: 8 }}>Paused until {user.billing.pausedUntil}. Streak and saved data stay intact.</p>
                )}
                {user.billing.status === 'canceled' && (
                  <p style={{ fontSize: '0.82rem', marginTop: 8 }}>Canceled on {user.billing.canceledAt}. No further renewals will occur.</p>
                )}
              </div>

              {BILLING_CONFIG.isStripeConfigured ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Payments and receipts are processed securely by Stripe. Pause or cancel anytime with zero hidden steps.
                </p>
              ) : (
                <div className="callout sage" style={{ fontSize: '0.84rem' }}>
                  <ShieldCheck size={17} aria-hidden="true" />
                  <div>
                    <strong>Early access — no charge today:</strong> Online Stripe checkout is being connected soon. In
                    the meantime, all Full Studio tracks and features are open to explore with zero card required.
                  </div>
                </div>
              )}

              {BILLING_CONFIG.portalUrl && (
                <a
                  href={BILLING_CONFIG.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ alignSelf: 'flex-start' }}
                >
                  Manage billing in Stripe <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}

              {user.billing.status === 'active' && (
                <div className="row">
                  <select
                    aria-label="Pause duration"
                    className="select"
                    style={{ width: 'auto', minHeight: 38 }}
                    value={pauseMonths}
                    onChange={(e) => setPauseMonths(Number(e.target.value) as 1 | 2 | 3)}
                  >
                    <option value={1}>Pause 1 month</option>
                    <option value={2}>Pause 2 months</option>
                    <option value={3}>Pause 3 months</option>
                  </select>
                  <button id="billing-pause-btn" type="button" className="btn btn-secondary btn-sm" onClick={() => pausePlan(pauseMonths)}>
                    <PauseCircle size={15} /> Pause in 1 click
                  </button>
                  <button id="billing-cancel-btn" type="button" className="btn btn-danger-soft btn-sm" onClick={cancelPlan}>
                    <XCircle size={15} /> Cancel in 1 click
                  </button>
                </div>
              )}

              {(user.billing.status === 'paused' || user.billing.status === 'canceled') && (
                <button id="billing-resume-btn" type="button" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={resumePlan}>
                  Resume membership
                </button>
              )}

              {user.billing.receipts.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="receipt-table" aria-label="Membership history">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {user.billing.receipts.slice(0, 6).map((r) => (
                        <tr key={r.id}>
                          <td className="tabular">{r.date}</td>
                          <td>{r.description}</td>
                          <td className="tabular">${r.amountUsd.toFixed(2)}</td>
                          <td>{r.amountUsd === 0 && r.status === 'paid' ? 'Complimentary' : r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Plan comparison */}
          <div className="grid-3">
            {BILLING_PLANS.map((plan) => {
              const isCurrent = user.billing.planId === plan.id && user.billing.status !== 'canceled';
              const checkoutUrl =
                plan.id === 'studio_monthly'
                  ? BILLING_CONFIG.monthlyCheckoutUrl
                  : plan.id === 'studio_annual'
                    ? BILLING_CONFIG.annualCheckoutUrl
                    : '';
              const buttonLabel = isCurrent
                ? 'Active plan'
                : plan.id === 'free'
                  ? 'Switch to Free Forever'
                  : checkoutUrl
                    ? `Start ${plan.name}`
                    : 'Unlock early access ($0 today)';
              return (
                <article key={plan.id} className="surface surface-pad stack-md">
                  <div>
                    <div className="row-between">
                      <h3>{plan.name}</h3>
                      {isCurrent && <span className="tag tag-sage">Current</span>}
                    </div>
                    <div className="stat-value tabular" style={{ marginTop: 8 }}>{plan.priceLabel}</div>
                    <div className="stat-label">{plan.cadence}</div>
                  </div>
                  <p style={{ fontSize: '0.86rem' }}>{plan.summary}</p>
                  <ul className="player-steps-list" style={{ fontSize: '0.82rem' }}>
                    {plan.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                  {!isCurrent && checkoutUrl ? (
                    <a
                      id={`plan-select-${plan.id}`}
                      href={checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-primary"
                      style={{ marginTop: 'auto' }}
                    >
                      {buttonLabel} <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      id={`plan-select-${plan.id}`}
                      type="button"
                      className={`btn btn-sm ${isCurrent ? 'btn-soft' : 'btn-primary'}`}
                      style={{ marginTop: 'auto' }}
                      disabled={isCurrent}
                      onClick={() => changePlan(plan.id)}
                    >
                      {buttonLabel}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
