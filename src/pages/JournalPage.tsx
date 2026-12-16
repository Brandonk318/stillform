import {
  Activity,
  Camera,
  Check,
  Droplets,
  Lock,
  Minus,
  Moon,
  Plus,
  Trash2,
  Upload,
  Watch,
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { parseWearableJsonImport } from '../services/adapters';
import { formatShortDate } from '../services/format';
import { useApp } from '../state/AppContext';
import type { PhotoJournalEntry, WearableSource } from '../types/domain';

export function JournalPage() {
  const {
    user,
    todayLog,
    photos,
    adjustWater,
    updateSleep,
    addMeal,
    removeMeal,
    toggleSkincareStep,
    addSkincareStep,
    removeSkincareStep,
    addPhotoEntry,
    removePhotoEntry,
    connectWearablePreview,
    importWearableReading,
    disconnectWearable,
    setActiveTab,
    notify,
  } = useApp();

  const [subTab, setSubTab] = useState<'wellness' | 'skincare' | 'photos' | 'wearables'>('wellness');
  const [mealInput, setMealInput] = useState('');
  const [sleepHours, setSleepHours] = useState(todayLog.sleepHours);
  const [sleepQuality, setSleepQuality] = useState<1 | 2 | 3 | 4 | 5>(todayLog.sleepQuality);

  // Skincare add form
  const [skinPeriod, setSkinPeriod] = useState<'am' | 'pm'>('am');
  const [newSkinLabel, setNewSkinLabel] = useState('');
  const [newSkinSlip, setNewSkinSlip] = useState(false);

  // Photo journal upload & comparison
  const [uploadAngle, setUploadAngle] = useState<PhotoJournalEntry['angle']>('front');
  const [uploadNote, setUploadNote] = useState('');
  const [compareMode, setCompareMode] = useState<'slider' | 'side'>('slider');
  const [sliderPct, setSliderPct] = useState(50);
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  // Wearable
  const [selectedSource, setSelectedSource] = useState<WearableSource>(user.connectedWearable ?? 'apple_health');

  const beforePhoto = photos.find((p) => p.id === beforeId) ?? photos[photos.length - 1] ?? null;
  const afterPhoto = photos.find((p) => p.id === afterId) ?? photos[0] ?? null;

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await addPhotoEntry({
          angle: uploadAngle,
          dataUrl: reader.result,
          lightingScore: 80,
          headTiltDeg: 0,
          note: uploadNote.trim() || `Uploaded ${uploadAngle.replace('_', ' ')} check-in`,
        });
        setUploadNote('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleWearableFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const parsed = parseWearableJsonImport(reader.result, selectedSource);
        if (parsed) importWearableReading(parsed);
        else notify('Expected JSON like {"restingHrBpm": 60, "stepsToday": 5200, "sleepHours": 7.5}.', 'clay');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Last 28 days consistency heatmap
  const heatmapDays = useMemo(() => {
    const out: { date: string; mins: number; lvl: number }[] = [];
    const anchor = new Date(`${todayLog.date}T12:00:00`);
    for (let i = 27; i >= 0; i--) {
      const d = new Date(anchor);
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const mins = user.wellnessLogs[iso]?.minutesPracticed ?? 0;
      const lvl = mins >= 15 ? 3 : mins >= 6 ? 2 : mins > 0 ? 1 : 0;
      out.push({ date: iso, mins, lvl });
    }
    return out;
  }, [user.wellnessLogs, todayLog.date]);

  const amSteps = user.skincareSteps.filter((s) => s.period === 'am');
  const pmSteps = user.skincareSteps.filter((s) => s.period === 'pm');

  return (
    <div className="animate-in">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Progress &amp; holistic self-care</p>
          <h1>Your private wellness journal</h1>
          <p>
            Track hydration, sleep, nourishing meals, AM/PM skincare paired with facial massage slip, and standardized
            progress photos stored strictly on this device.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Journal sections">
          {([
            ['wellness', 'Daily Logs'],
            ['skincare', 'Skincare'],
            ['photos', `Photos (${photos.length})`],
            ['wearables', 'Wearables'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`journal-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              className="segmented-btn"
              onClick={() => setSubTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* === DAILY WELLNESS LOGS === */}
      {subTab === 'wellness' && (
        <div className="stack-lg">
          <div className="grid-2">
            {/* Hydration */}
            <section className="surface surface-pad stack-md" aria-labelledby="water-heading">
              <div className="row-between">
                <div>
                  <p className="eyebrow">Hydration</p>
                  <h2 id="water-heading" style={{ marginTop: 4 }}>Water intake</h2>
                </div>
                <Droplets size={22} color="var(--sage)" aria-hidden="true" />
              </div>
              <div className="row-between">
                <div className="stat-value tabular" style={{ fontSize: '2.4rem' }}>
                  {todayLog.waterGlasses} <span style={{ fontSize: '1rem', color: 'var(--ink-muted)' }}>/ {todayLog.waterGoal} glasses</span>
                </div>
                <div className="row">
                  <button
                    id="water-minus-btn"
                    type="button"
                    className="btn btn-secondary"
                    aria-label="Remove one glass of water"
                    onClick={() => adjustWater(-1)}
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    id="water-plus-btn"
                    type="button"
                    className="btn btn-primary"
                    aria-label="Add one glass of water"
                    onClick={() => adjustWater(1)}
                  >
                    <Plus size={16} /> Add glass
                  </button>
                </div>
              </div>
              <div className="progress-track">
                <div className="progress-fill sage" style={{ width: `${Math.min(100, (todayLog.waterGlasses / todayLog.waterGoal) * 100)}%` }} />
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                Steady hydration supports skin plumpness and comfortable lymphatic flow after morning routines.
              </p>
            </section>

            {/* Sleep */}
            <section className="surface surface-pad stack-md" aria-labelledby="sleep-heading">
              <div className="row-between">
                <div>
                  <p className="eyebrow">Recovery</p>
                  <h2 id="sleep-heading" style={{ marginTop: 4 }}>Last night’s sleep</h2>
                </div>
                <Moon size={22} color="var(--accent)" aria-hidden="true" />
              </div>
              <div className="field">
                <label htmlFor="sleep-range">Duration: <strong className="tabular">{sleepHours} hours</strong></label>
                <input
                  id="sleep-range"
                  type="range"
                  min={3}
                  max={12}
                  step={0.5}
                  className="range"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <span className="field-label">Rest quality</span>
                <div className="chip-row">
                  {([1, 2, 3, 4, 5] as const).map((q) => (
                    <button key={q} type="button" className="chip tabular" aria-pressed={sleepQuality === q} onClick={() => setSleepQuality(q)}>
                      {q}/5
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="btn btn-soft btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => updateSleep(sleepHours, sleepQuality)}>
                Save sleep log
              </button>
            </section>
          </div>

          <div className="grid-2">
            {/* Gentle Meal Log */}
            <section className="surface surface-pad stack-md" aria-labelledby="meals-heading">
              <div>
                <p className="eyebrow">Gentle nourishment · Non-restrictive</p>
                <h2 id="meals-heading" style={{ marginTop: 4 }}>Today’s meals &amp; notes</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                  No calorie shaming — simply note how meals affect your energy and morning puffiness.
                </p>
              </div>
              <form
                className="row"
                style={{ flexWrap: 'nowrap' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  addMeal(mealInput);
                  setMealInput('');
                }}
              >
                <input
                  id="meal-input"
                  type="text"
                  className="input"
                  placeholder="e.g. Oats with berries, green tea, salmon bowl…"
                  value={mealInput}
                  onChange={(e) => setMealInput(e.target.value)}
                />
                <button id="meal-add-btn" type="submit" className="btn btn-primary">Add</button>
              </form>
              <div>
                {todayLog.meals.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>No meals noted yet today.</p>
                ) : (
                  todayLog.meals.map((m) => (
                    <div key={m.id} className="step-row">
                      <div>
                        <strong style={{ fontSize: '0.9rem' }}>{m.description}</strong>
                        <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{m.time}</span>
                      </div>
                      <button type="button" className="icon-btn" aria-label={`Delete ${m.description}`} onClick={() => removeMeal(m.id)}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* 28-Day Consistency Heatmap & Recent Sessions */}
            <section className="surface surface-pad stack-md" aria-labelledby="consistency-heading">
              <div className="row-between">
                <div>
                  <p className="eyebrow">28-day rhythm</p>
                  <h2 id="consistency-heading" style={{ marginTop: 4 }}>Self-care consistency</h2>
                </div>
                <span className="tag tag-sage tabular">{user.streakDays}-day streak · {user.totalSessions} sessions</span>
              </div>
              <div className="heatmap-grid" role="img" aria-label="28 day practice consistency calendar">
                {heatmapDays.map((d) => (
                  <div
                    key={d.date}
                    className={`heat-cell ${d.lvl > 0 ? `lvl-${d.lvl}` : ''}`}
                    title={`${d.date}: ${d.mins} min`}
                  />
                ))}
              </div>
              <div className="meta-line" style={{ fontSize: '0.76rem' }}>
                <span>Less</span>
                <span className="heat-cell" style={{ width: 12, height: 12 }} />
                <span className="heat-cell lvl-1" style={{ width: 12, height: 12 }} />
                <span className="heat-cell lvl-2" style={{ width: 12, height: 12 }} />
                <span className="heat-cell lvl-3" style={{ width: 12, height: 12 }} />
                <span>15+ min</span>
              </div>
              <hr className="divider" style={{ margin: '4px 0' }} />
              <div style={{ maxHeight: 160, overflowY: 'auto' }}>
                {user.sessionHistory.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)' }}>Complete your first session to start your history.</p>
                ) : (
                  user.sessionHistory.slice(0, 6).map((s) => (
                    <div key={s.id} className="step-row">
                      <div>
                        <strong style={{ fontSize: '0.88rem', display: 'block' }}>{s.title}</strong>
                        <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{formatShortDate(s.completedAt)}</span>
                      </div>
                      <span className="meta-line tabular">{Math.max(1, Math.round(s.durationSec / 60))} min</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* === SKINCARE ROUTINE TRACKER === */}
      {subTab === 'skincare' && (
        <div className="stack-lg">
          <div className="callout sage">
            <Droplets size={18} aria-hidden="true" />
            <div>
              <strong>Massage pairing reminder:</strong> Steps marked{' '}<em>Slip ready</em>{' '}create the glide layer needed
              for lymphatic sweeps and jawline V-glides so fingers never tug dry skin. Daily SPF 30+ remains the most
              evidence-backed habit for long-term skin texture.
            </div>
          </div>

          <div className="grid-2">
            {([
              ['am', 'Morning ritual (AM)', amSteps],
              ['pm', 'Evening ritual (PM)', pmSteps],
            ] as const).map(([period, heading, list]) => {
              const doneCount = list.filter((s) => todayLog.skincareDoneIds.includes(s.id)).length;
              return (
                <section key={period} className="surface surface-pad stack-md">
                  <div className="row-between">
                    <h2>{heading}</h2>
                    <span className="tag tag-sage tabular">{doneCount} / {list.length}</span>
                  </div>
                  <div>
                    {list.map((step) => {
                      const done = todayLog.skincareDoneIds.includes(step.id);
                      return (
                        <div key={step.id} className="step-row">
                          <button
                            type="button"
                            className="row"
                            style={{ flex: 1, textAlign: 'left', flexWrap: 'nowrap', minWidth: 0 }}
                            aria-pressed={done}
                            onClick={() => toggleSkincareStep(step.id)}
                          >
                            <span
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 6,
                                border: done ? 'none' : '1.5px solid var(--line-strong)',
                                background: done ? 'var(--sage)' : 'transparent',
                                color: '#FFFFFF',
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {done && <Check size={14} />}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: '0.92rem', textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.65 : 1 }}>
                                {step.label}
                              </strong>
                              {step.note && <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{step.note}</span>}
                            </div>
                          </button>
                          <div className="row" style={{ flexShrink: 0 }}>
                            {step.massageSlip && <span className="tag tag-accent">Slip ready</span>}
                            <button type="button" className="icon-btn" aria-label={`Remove ${step.label}`} onClick={() => removeSkincareStep(step.id)}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <form
            className="surface surface-pad row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSkinLabel.trim()) return;
              addSkincareStep({ period: skinPeriod, label: newSkinLabel.trim(), massageSlip: newSkinSlip });
              setNewSkinLabel('');
              setNewSkinSlip(false);
            }}
          >
            <select className="select" style={{ width: 'auto' }} aria-label="Routine period" value={skinPeriod} onChange={(e) => setSkinPeriod(e.target.value as 'am' | 'pm')}>
              <option value="am">AM</option>
              <option value="pm">PM</option>
            </select>
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="Add custom skincare step (e.g. Squalane facial oil)…"
              value={newSkinLabel}
              onChange={(e) => setNewSkinLabel(e.target.value)}
            />
            <label className="row" style={{ fontSize: '0.84rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={newSkinSlip} onChange={(e) => setNewSkinSlip(e.target.checked)} />
              Slip ready
            </label>
            <button type="submit" className="btn btn-primary">Add step</button>
          </form>
        </div>
      )}

      {/* === STANDARDIZED PHOTO JOURNAL & OVERLAY COMPARISON === */}
      {subTab === 'photos' && (
        <div className="split-asymmetric">
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">Before / after comparison</p>
                <h2 style={{ marginTop: 4 }}>Objective overlay viewer</h2>
              </div>
              <div className="segmented">
                <button type="button" className="segmented-btn" aria-selected={compareMode === 'slider'} onClick={() => setCompareMode('slider')}>
                  Overlay slider
                </button>
                <button type="button" className="segmented-btn" aria-selected={compareMode === 'side'} onClick={() => setCompareMode('side')}>
                  Side by side
                </button>
              </div>
            </div>

            {photos.length >= 2 && beforePhoto && afterPhoto ? (
              <>
                {compareMode === 'slider' ? (
                  <div className="stack-sm">
                    <div className="compare-stage">
                      <img src={afterPhoto.dataUrl} alt={`After: ${afterPhoto.note}`} />
                      <img
                        src={beforePhoto.dataUrl}
                        alt={`Before: ${beforePhoto.note}`}
                        style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                      />
                      <div className="compare-divider" style={{ left: `${sliderPct}%` }} />
                      <span className="compare-label" style={{ left: 12 }}>Earlier · {formatShortDate(beforePhoto.createdAt)}</span>
                      <span className="compare-label" style={{ right: 12 }}>Later · {formatShortDate(afterPhoto.createdAt)}</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Compare before and after photo position"
                      min={0}
                      max={100}
                      className="range"
                      value={sliderPct}
                      onChange={(e) => setSliderPct(Number(e.target.value))}
                    />
                  </div>
                ) : (
                  <div className="grid-2" style={{ gap: 12 }}>
                    <div className="compare-stage">
                      <img src={beforePhoto.dataUrl} alt="Earlier check-in" />
                      <span className="compare-label" style={{ left: 10 }}>Earlier · {formatShortDate(beforePhoto.createdAt)}</span>
                    </div>
                    <div className="compare-stage">
                      <img src={afterPhoto.dataUrl} alt="Later check-in" />
                      <span className="compare-label" style={{ left: 10 }}>Later · {formatShortDate(afterPhoto.createdAt)}</span>
                    </div>
                  </div>
                )}

                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="cmp-before">Earlier photo</label>
                    <select id="cmp-before" className="select" value={beforePhoto.id} onChange={(e) => setBeforeId(e.target.value)}>
                      {photos.map((p) => (
                        <option key={p.id} value={p.id}>{formatShortDate(p.createdAt)} · {p.angle}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="cmp-after">Later photo</label>
                    <select id="cmp-after" className="select" value={afterPhoto.id} onChange={(e) => setAfterId(e.target.value)}>
                      {photos.map((p) => (
                        <option key={p.id} value={p.id}>{formatShortDate(p.createdAt)} · {p.angle}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            ) : (
              <div className="surface-recessed" style={{ padding: 28, textAlign: 'center' }}>
                <h3>Save 2+ photos to unlock comparison</h3>
                <p style={{ fontSize: '0.88rem', marginTop: 6 }}>
                  For honest, standardized tracking, capture in the same frontal window light with the Mirror AI oval
                  guide. Every photo stays strictly in your browser’s IndexedDB.
                </p>
                <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveTab('mirror')}>
                    <Camera size={15} /> Open Mirror AI capture
                  </button>
                </div>
              </div>
            )}
          </div>

          <aside className="surface surface-pad stack-md">
            <div className="row-between">
              <h3>Add local photo</h3>
              <span className="tag tag-sage"><Lock size={12} /> Local only</span>
            </div>

            <div className="field">
              <label htmlFor="photo-angle">Angle</label>
              <select id="photo-angle" className="select" value={uploadAngle} onChange={(e) => setUploadAngle(e.target.value as PhotoJournalEntry['angle'])}>
                <option value="front">Front neutral</option>
                <option value="left_profile">Left profile / jawline</option>
                <option value="right_profile">Right profile / jawline</option>
                <option value="posture">Seated / standing posture</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="photo-note">Optional note</label>
              <input id="photo-note" type="text" className="input" placeholder="e.g. Week 2, morning window light" value={uploadNote} onChange={(e) => setUploadNote(e.target.value)} />
            </div>
            <div className="row">
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Choose image file
                <input type="file" accept="image/*" className="sr-only" onChange={handlePhotoUpload} />
              </label>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setActiveTab('mirror')}>
                <Camera size={14} /> Guided capture
              </button>
            </div>

            <hr className="divider" style={{ margin: '4px 0' }} />

            <div className="photo-grid">
              {photos.map((p) => (
                <div key={p.id} className="photo-thumb">
                  <img src={p.dataUrl} alt={p.note} />
                  <button
                    type="button"
                    aria-label="Delete photo"
                    onClick={() => removePhotoEntry(p.id)}
                    style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: '50%', background: 'rgba(20,17,15,0.72)', color: '#fff', display: 'grid', placeItems: 'center' }}
                  >
                    <Trash2 size={13} />
                  </button>
                  <div className="photo-thumb-meta">
                    <div>{p.angle.replace('_', ' ')}</div>
                    <div>{formatShortDate(p.createdAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* === WEARABLE SYNC ADAPTER === */}
      {subTab === 'wearables' && (
        <div className="surface surface-pad stack-md">
          <div className="row-between">
            <div>
              <p className="eyebrow">Health &amp; activity bridge</p>
              <h2 style={{ marginTop: 4 }}>Wearable sync (Apple Health, Google Fit, Garmin)</h2>
            </div>
            <Watch size={22} color="var(--ink-muted)" aria-hidden="true" />
          </div>

          <div className="callout">
            <Activity size={18} aria-hidden="true" />
            <div>
              <strong>Browser integration boundary:</strong> Native Apple HealthKit and Google Fit / Health Connect APIs
              require an installed iOS/Android shell (e.g., Capacitor or React Native). In this local web build, you can
              import a real JSON health export file or test with a clearly labeled{' '}<em>simulated preview</em>{' '}reading.
            </div>
          </div>

          <div className="chip-row">
            {([
              ['apple_health', 'Apple Watch / HealthKit'],
              ['google_fit', 'Google Fit / Health Connect'],
              ['garmin', 'Garmin Connect'],
            ] as [WearableSource, string][]).map(([id, lbl]) => (
              <button key={id} type="button" className="chip" aria-pressed={selectedSource === id} onClick={() => setSelectedSource(id)}>
                {lbl}
              </button>
            ))}
          </div>

          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => connectWearablePreview(selectedSource)}>
              Sync sample preview
            </button>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Import JSON snapshot
              <input type="file" accept="application/json,.json" className="sr-only" onChange={handleWearableFile} />
            </label>
            {user.wearable && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={disconnectWearable}>
                Disconnect
              </button>
            )}
          </div>

          {user.wearable && (
            <div className="stack-sm" style={{ marginTop: 8 }}>
              <div className="row">
                <span className={user.wearable.isSimulated ? 'tag tag-amber' : 'tag tag-sage'}>
                  {user.wearable.isSimulated ? 'Simulated preview reading' : 'Imported from your JSON file'}
                </span>
                <span className="meta-line">Synced {new Date(user.wearable.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              </div>
              <div className="grid-4">
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.wearable.restingHrBpm} bpm</div>
                  <div className="stat-label">Resting heart rate</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.wearable.stepsToday.toLocaleString()}</div>
                  <div className="stat-label">Steps today</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.wearable.mindfulMin} min</div>
                  <div className="stat-label">Mindful minutes</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular">{user.wearable.sleepHours} hrs</div>
                  <div className="stat-label">Tracked sleep</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
