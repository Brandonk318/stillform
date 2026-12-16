import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Lock,
  Play,
  ScanFace,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { FACIAL_EXERCISES } from '../data/exercises';
import { MEDIA } from '../data/media';
import { MUSCLES_57, TOTAL_FACIAL_MUSCLE_COUNT } from '../data/muscles57';
import { PROGRAM_TRACKS } from '../data/programs';
import { buildProgramDayRoutine, generateSequence } from '../engine/sequenceEngine';
import { makeId } from '../services/format';
import { createSimulatedMetrics, visionEngine, type VisionMetrics } from '../services/visionEngine';
import { useApp } from '../state/useApp';
import type { DiagnosticScanResult, Exercise, FacialZone, MuscleGroup } from '../types/domain';

type ArZone = 'jawline' | 'double_chin' | 'cheeks' | 'nasolabial' | 'eyes' | 'forehead' | 'neck';

const AR_ZONES: { id: ArZone; label: string; cue: string }[] = [
  { id: 'jawline', label: 'Jawline', cue: 'Glide softly from chin toward the earlobe along the lower mandible.' },
  { id: 'double_chin', label: 'Double Chin', cue: 'Lift the posterior tongue gently ("ng") and keep ears stacked over shoulders.' },
  { id: 'cheeks', label: 'Cheeks', cue: 'Float the apples straight upward while keeping outer eye corners completely calm.' },
  { id: 'nasolabial', label: 'Smile Lines', cue: 'Soften beside the nostril wings, then sweep outward beneath the cheekbones.' },
  { id: 'eyes', label: 'Eyes', cue: 'Trace the bony orbital rim outward with feather-light ring fingers.' },
  { id: 'forehead', label: 'Forehead', cue: 'Glide smoothly outward from center to temples to quiet frown tension.' },
  { id: 'neck', label: 'Neck & Lymph', cue: 'Whisper downward from behind each ear to the soft collarbone hollows.' },
];

export function MirrorPage() {
  const { user, offlineDiag, saveDiagnosticScan, addPhotoEntry, startRoutine, setActiveTab, setArchiveSection, notify } = useApp();
  const [subTab, setSubTab] = useState<'coach' | 'scan' | 'muscles'>('coach');
  const [arZone, setArZone] = useState<ArZone>('jawline');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMsg, setCameraMsg] = useState('');
  const [simBrow, setSimBrow] = useState(false);
  const [simTilt, setSimTilt] = useState(false);
  const [metrics, setMetrics] = useState<VisionMetrics>(() => createSimulatedMetrics(0));
  const [romPeak, setRomPeak] = useState<{ left: number; right: number }>({ left: 0, right: 0 });
  const [romRecording, setRomRecording] = useState(false);
  const romRecordingRef = useRef(false);

  // Diagnostic scan form
  const [skinType, setSkinType] = useState(user.skinProfile.skinType);
  const [sleepAvg, setSleepAvg] = useState(user.skinProfile.sleepHoursAvg);
  const [screenAvg, setScreenAvg] = useState(user.skinProfile.screenHoursAvg);
  const [jawClench, setJawClench] = useState(user.skinProfile.jawClenching);
  const [concerns, setConcerns] = useState<FacialZone[]>(user.skinProfile.primaryConcerns);
  const [scanning, setScanning] = useState(false);

  // 57-muscle explorer
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup>(MUSCLES_57[14]); // Zygomaticus major
  const [muscleFilter, setMuscleFilter] = useState<'all' | 'release' | 'tone' | 'balance'>('all');
  const [inspectedEx, setInspectedEx] = useState<Exercise | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyMetrics = (m: VisionMetrics) => {
    setMetrics(m);
    if (romRecordingRef.current && m.faceDetected) {
      setRomPeak((prev) => ({
        left: Math.max(prev.left, Math.round(Math.max(0, -m.headYawDeg))),
        right: Math.max(prev.right, Math.round(Math.max(0, m.headYawDeg))),
      }));
    }
  };

  // Camera start / stop
  useEffect(() => {
    if (!cameraActive || subTab !== 'coach') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setCameraMsg('Requesting local front camera & loading on-device landmark runtime…');
    });

    if (!navigator.mediaDevices?.getUserMedia) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setCameraMsg('Camera API unavailable in this browser. Using Studio Preview mode instead.');
          setCameraActive(false);
        }
      });
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        await visionEngine.initLandmarker();
        if (!cancelled) {
          setCameraMsg(
            visionEngine.isLandmarkerReady()
              ? '478-point on-device landmarks active (0 bytes uploaded).'
              : 'Live local camera alignment active (landmark model unavailable offline).',
          );
        }
        const loop = (ts: number) => {
          if (cancelled) return;
          if (videoRef.current && videoRef.current.readyState >= 2) {
            applyMetrics(visionEngine.processVideoFrame(videoRef.current, ts));
          }
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraMsg('Camera access was declined or no webcam is connected. Staying in honest Studio Preview mode.');
          setCameraActive(false);
        }
      });

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [cameraActive, subTab]);

  // Simulated studio preview loop when camera is off
  useEffect(() => {
    if (cameraActive || subTab !== 'coach') return;
    let t = 0;
    const id = window.setInterval(() => {
      t += 0.25;
      applyMetrics(createSimulatedMetrics(t, { simulateBrowTension: simBrow, simulateTilt: simTilt }));
    }, 250);
    return () => window.clearInterval(id);
  }, [cameraActive, subTab, simBrow, simTilt]);

  const captureAlignedPhoto = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (cameraActive && videoRef.current && videoRef.current.readyState >= 2) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    } else {
      // Load demo preview photo cleanly
      const img = new Image();
      img.src = MEDIA.mirrorDemo;
      await new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });
      if (img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = '#ECE5DA';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    await addPhotoEntry({
      angle: 'front',
      dataUrl,
      lightingScore: metrics.lightingScore,
      headTiltDeg: metrics.headRollDeg,
      note:
        metrics.mode === 'studio_preview'
          ? 'Sample preview capture (no camera active)'
          : `Captured in Mirror AI · Symmetry ${metrics.symmetryScore}%`,
    });
  };

  const runDiagnosticScan = () => {
    setScanning(true);
    window.setTimeout(() => {
      const focusZones: FacialZone[] =
        concerns.length > 0
          ? concerns.slice(0, 3)
          : jawClench
            ? ['jawline', 'forehead']
            : screenAvg >= 7
              ? ['eyes', 'forehead', 'neck']
              : ['cheeks', 'jawline'];

      let recommendedProgramId = 'prog_full_face_42';
      if (focusZones.includes('eyes')) recommendedProgramId = 'prog_eye_lift_15';
      else if (focusZones.includes('forehead')) recommendedProgramId = 'prog_forehead_28';
      else if (focusZones.includes('jawline') || focusZones.includes('double_chin')) recommendedProgramId = 'prog_jaw_neck_21';

      const source = metrics.mode;
      const sym = metrics.symmetryScore || 91;
      const brow = Math.min(92, Math.max(12, metrics.browFurrowScore + (screenAvg >= 7 ? 14 : 0) + (sleepAvg < 6.5 ? 10 : 0)));

      const result: DiagnosticScanResult = {
        id: makeId('scan'),
        createdAt: new Date().toISOString(),
        source,
        symmetryScore: sym,
        browTensionScore: brow,
        headTiltDeg: metrics.headRollDeg,
        jawBalanceRatio: Number((0.94 + Math.max(-0.04, Math.min(0.04, metrics.headRollDeg * 0.004))).toFixed(2)),
        focusZones,
        recommendedProgramId,
        recommendedStyle: jawClench || brow > 45 ? 'head_to_toe' : 'facial_sculpt',
        summary:
          `Based on your ${source === 'on_device_landmarks' ? 'on-device landmark snapshot' : 'lifestyle inputs & local preview'} ` +
          `(${skinType} skin, ${sleepAvg}h sleep, ${screenAvg}h screen time${jawClench ? ', jaw clenching noted' : ''}), ` +
          `we prioritized ${focusZones.map((z) => z.replace('_', ' ')).join(', ')} with ${skinType === 'dry' || skinType === 'sensitive' ? 'extra-gentle slip & lower pressure' : 'balanced glide and toning'}.`,
        realisticNote:
          'Natural faces are mildly asymmetric and skin texture changes gradually. This diagnostic helps organize a consistent routine—not diagnose medical or dermatological conditions.',
      };

      saveDiagnosticScan(result, {
        skinType,
        sleepHoursAvg: sleepAvg,
        screenHoursAvg: screenAvg,
        jawClenching: jawClench,
        primaryConcerns: focusZones,
      });
      setScanning(false);
    }, 900);
  };

  const toggleConcern = (z: FacialZone) => {
    setConcerns((prev) => (prev.includes(z) ? prev.filter((x) => x !== z) : [...prev, z]));
  };

  const linkedMuscleExercises = useMemo(
    () => FACIAL_EXERCISES.filter((ex) => ex.muscleIds.includes(selectedMuscle.id)).slice(0, 6),
    [selectedMuscle],
  );

  const visibleMuscles = useMemo(
    () => MUSCLES_57.filter((m) => (muscleFilter === 'all' ? true : m.tendency === muscleFilter)),
    [muscleFilter],
  );

  const kp = metrics.keyPoints;
  // Mirror X for live webcam since video is horizontally flipped like a real mirror
  const mx = (p: { x: number }) => (cameraActive ? (1 - p.x) * 300 : p.x * 300);
  const my = (p: { y: number }) => p.y * 400;

  const activeZoneMeta = AR_ZONES.find((z) => z.id === arZone)!;

  return (
    <div className="animate-in">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Privacy-first computer vision · 0 bytes uploaded</p>
          <h1>Mirror AI &amp; 57-Muscle Studio</h1>
          <p>
            Front-camera facial-landmark tracking runs strictly inside your browser tab. Video frames never leave your
            device.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Mirror studio views">
          {([
            ['coach', 'AR Coach & Guard'],
            ['scan', 'Diagnostic Scan'],
            ['muscles', `${TOTAL_FACIAL_MUSCLE_COUNT}-Muscle Map`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`mirror-tab-${id}`}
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

      {/* === AR COACH & MICRO-TENSION GUARD === */}
      {subTab === 'coach' && (
        <div className="split-mirror">
          <div className="stack-md">
            <div className="mirror-frame">
              {cameraActive ? (
                <video ref={videoRef} className="mirrored" playsInline muted autoPlay />
              ) : (
                <img src={MEDIA.mirrorDemo} alt="Simulated front-facing portrait for AR Coach preview" className="mirror-bg" />
              )}

              {/* Live SVG AR Coach Overlay */}
              <svg className="mirror-overlay-svg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <marker id="ar-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M1 1 L8 5 L1 9" stroke="#F0A58C" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </marker>
                  <marker id="ar-arrow-sage" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M1 1 L8 5 L1 9" stroke="#B7DEC0" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </marker>
                </defs>

                {/* Standardized alignment oval & eye horizon */}
                <ellipse cx="150" cy="148" rx="78" ry="102" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeDasharray="5 5" />
                <line x1="64" y1={my(kp.leftEye)} x2="236" y2={my(kp.leftEye)} stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                <line x1="150" y1="36" x2="150" y2="270" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />

                {/* Subtle tracked landmark dots */}
                {metrics.faceDetected &&
                  [kp.leftEye, kp.rightEye, kp.leftBrowInner, kp.rightBrowInner, kp.noseTip, kp.mouthLeft, kp.mouthRight, kp.chin].map(
                    (pt, idx) => (
                      <circle
                        key={idx}
                        cx={mx(pt)}
                        cy={my(pt)}
                        r="2.6"
                        fill={metrics.browAlert && (idx === 2 || idx === 3) ? '#FF9A7A' : '#CFE2D4'}
                      />
                    ),
                  )}

                {/* Directional AR Coach paths */}
                {arZone === 'jawline' && (
                  <>
                    <path d={`M ${mx(kp.chin) - 6} ${my(kp.chin) - 2} Q ${mx(kp.leftJaw)} ${my(kp.leftJaw) + 8} ${mx(kp.leftJaw) - 10} ${my(kp.leftJaw) - 38}`} stroke="#F0A58C" strokeWidth="3.2" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <path d={`M ${mx(kp.chin) + 6} ${my(kp.chin) - 2} Q ${mx(kp.rightJaw)} ${my(kp.rightJaw) + 8} ${mx(kp.rightJaw) + 10} ${my(kp.rightJaw) - 38}`} stroke="#F0A58C" strokeWidth="3.2" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                  </>
                )}

                {arZone === 'double_chin' && (
                  <>
                    <ellipse cx={mx(kp.chin)} cy={my(kp.chin) + 12} rx="26" ry="9" fill="#F0A58C" opacity="0.26" />
                    <path d={`M ${mx(kp.chin)} ${my(kp.chin) + 26} L ${mx(kp.chin)} ${my(kp.chin) - 4}`} stroke="#F0A58C" strokeWidth="3" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <path d={`M ${mx(kp.chin) - 14} ${my(kp.chin) + 10} L ${mx(kp.leftJaw) - 4} ${my(kp.leftJaw) - 4}`} stroke="#B7DEC0" strokeWidth="2.4" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                    <path d={`M ${mx(kp.chin) + 14} ${my(kp.chin) + 10} L ${mx(kp.rightJaw) + 4} ${my(kp.rightJaw) - 4}`} stroke="#B7DEC0" strokeWidth="2.4" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                  </>
                )}

                {arZone === 'cheeks' && (
                  <>
                    <path d={`M ${mx(kp.leftCheek) + 12} ${my(kp.leftCheek) + 8} L ${mx(kp.leftCheek) - 6} ${my(kp.leftCheek) - 18}`} stroke="#F0A58C" strokeWidth="3.2" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <path d={`M ${mx(kp.rightCheek) - 12} ${my(kp.rightCheek) + 8} L ${mx(kp.rightCheek) + 6} ${my(kp.rightCheek) - 18}`} stroke="#F0A58C" strokeWidth="3.2" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <circle cx={mx(kp.leftCheek) + 4} cy={my(kp.leftCheek)} r="14" fill="#F0A58C" opacity="0.22" />
                    <circle cx={mx(kp.rightCheek) - 4} cy={my(kp.rightCheek)} r="14" fill="#F0A58C" opacity="0.22" />
                  </>
                )}

                {arZone === 'nasolabial' && (
                  <>
                    <path d={`M ${mx(kp.mouthLeft) + 2} ${my(kp.mouthLeft) - 8} Q ${mx(kp.leftCheek) + 10} ${my(kp.leftCheek) - 4} ${mx(kp.leftCheek) - 12} ${my(kp.leftCheek) - 20}`} stroke="#F0A58C" strokeWidth="3" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <path d={`M ${mx(kp.mouthRight) - 2} ${my(kp.mouthRight) - 8} Q ${mx(kp.rightCheek) - 10} ${my(kp.rightCheek) - 4} ${mx(kp.rightCheek) + 12} ${my(kp.rightCheek) - 20}`} stroke="#F0A58C" strokeWidth="3" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                  </>
                )}

                {arZone === 'eyes' && (
                  <>
                    <path d={`M ${mx(kp.leftEye) + 18} ${my(kp.leftEye) + 12} Q ${mx(kp.leftEye)} ${my(kp.leftEye) + 18} ${mx(kp.leftEye) - 24} ${my(kp.leftEye) + 2}`} stroke="#B7DEC0" strokeWidth="2.8" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                    <path d={`M ${mx(kp.rightEye) - 18} ${my(kp.rightEye) + 12} Q ${mx(kp.rightEye)} ${my(kp.rightEye) + 18} ${mx(kp.rightEye) + 24} ${my(kp.rightEye) + 2}`} stroke="#B7DEC0" strokeWidth="2.8" fill="none" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                  </>
                )}

                {arZone === 'forehead' && (
                  <>
                    <path d={`M ${mx(kp.forehead)} ${my(kp.forehead) + 22} L ${mx(kp.forehead)} ${my(kp.forehead) - 10}`} stroke="#B7DEC0" strokeWidth="2.8" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                    <path d={`M ${mx(kp.forehead) - 6} ${my(kp.forehead) + 2} L ${mx(kp.leftEye) - 22} ${my(kp.forehead) + 4}`} stroke="#F0A58C" strokeWidth="2.8" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                    <path d={`M ${mx(kp.forehead) + 6} ${my(kp.forehead) + 2} L ${mx(kp.rightEye) + 22} ${my(kp.forehead) + 4}`} stroke="#F0A58C" strokeWidth="2.8" className="guide-arrow" markerEnd="url(#ar-arrow)" />
                  </>
                )}

                {arZone === 'neck' && (
                  <>
                    <path d={`M ${mx(kp.leftJaw) - 6} ${my(kp.leftJaw)} L ${mx(kp.leftJaw) + 8} ${my(kp.chin) + 66}`} stroke="#B7DEC0" strokeWidth="3.2" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                    <path d={`M ${mx(kp.rightJaw) + 6} ${my(kp.rightJaw)} L ${mx(kp.rightJaw) - 8} ${my(kp.chin) + 66}`} stroke="#B7DEC0" strokeWidth="3.2" className="guide-arrow" markerEnd="url(#ar-arrow-sage)" />
                  </>
                )}
              </svg>

              <div className="mirror-hud-top">
                <span className="stage-pill">
                  <Lock size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 5 }} />
                  {metrics.mode === 'on_device_landmarks'
                    ? 'On-device landmarks live'
                    : metrics.mode === 'camera_alignment'
                      ? 'Camera alignment (local)'
                      : 'Studio preview (no camera)'}
                </span>
                <span className="stage-pill tabular">0 B uploaded</span>
              </div>

              <div className={`mirror-hud-bottom ${metrics.browAlert || metrics.neckStrainAlert ? 'alert' : ''}`} aria-live="polite">
                {metrics.feedback}
              </div>
            </div>

            <div className="row">
              <button
                id="mirror-camera-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => setCameraActive((v) => !v)}
              >
                {cameraActive ? <CameraOff size={16} /> : <Camera size={16} />}
                {cameraActive ? 'Turn off camera' : 'Enable local front camera'}
              </button>
              <button
                id="mirror-capture-btn"
                type="button"
                className="btn btn-secondary"
                onClick={captureAlignedPhoto}
              >
                Save aligned photo to Journal
              </button>
            </div>
            {(cameraMsg || metrics.mode === 'camera_alignment') && (
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                {cameraMsg && <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{cameraMsg}</p>}
                {metrics.mode === 'camera_alignment' && (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    style={{ minHeight: 30, padding: '0 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      setArchiveSection('offline');
                      setActiveTab('archive');
                    }}
                  >
                    <Download size={13} aria-hidden="true" />
                    Cache AI model for offline
                  </button>
                )}
              </div>
            )}
            {!offlineDiag.modelCached && (
              <div>
                <button
                  type="button"
                  className="tag tag-sage"
                  style={{ cursor: 'pointer', border: '1px solid var(--line)' }}
                  title="Open Offline Vault to cache the on-device landmark model for offline use"
                  onClick={() => {
                    setArchiveSection('offline');
                    setActiveTab('archive');
                  }}
                >
                  <Lock size={12} aria-hidden="true" />
                  100% local · Cache vision model in Offline Vault
                  <ArrowRight size={12} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Right column: controls & readouts */}
          <div className="stack-md">
            <div className="surface surface-pad stack-md">
              <div>
                <p className="eyebrow">AR Coach overlay</p>
                <h2 style={{ marginTop: 4 }}>Choose guidance vector</h2>
              </div>
              <div className="chip-row">
                {AR_ZONES.map((z) => (
                  <button
                    key={z.id}
                    id={`ar-zone-${z.id}`}
                    type="button"
                    className="chip"
                    aria-pressed={arZone === z.id}
                    onClick={() => setArZone(z.id)}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
              <div className="callout sage">
                <div><strong>{activeZoneMeta.label}:</strong> {activeZoneMeta.cue}</div>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  const boost = arZone === 'neck' ? 'neck_shoulders' : arZone;
                  const rt = generateSequence(
                    { style: 'facial_sculpt', durationMin: 5, level: 'beginner', primaryBoost: boost, secondaryBoost: 'lymphatic', pace: 'steady', restSec: user.defaultRestSec, seed: Date.now() },
                    { contraindications: user.contraindications, hiddenIds: user.hiddenExerciseIds, recentIds: user.recentExerciseIds },
                  );
                  startRoutine(rt);
                }}
              >
                <Play size={14} /> Launch 5-min {activeZoneMeta.label} flow
              </button>
            </div>

            <div className="surface surface-pad stack-md">
              <div className="row-between">
                <div>
                  <p className="eyebrow">Real-time form &amp; micro-tension guard</p>
                  <h2 style={{ marginTop: 4 }}>
                    {metrics.mode === 'studio_preview' ? 'Preview telemetry' : 'Live local metrics'}
                  </h2>
                </div>
                {metrics.mode === 'studio_preview' && <span className="tag">Simulated</span>}
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular" style={{ fontSize: '1.5rem' }}>
                    {metrics.symmetryScore > 0 ? `${metrics.symmetryScore}%` : '—'}
                  </div>
                  <div className="stat-label">Resting symmetry balance</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular" style={{ fontSize: '1.5rem', color: metrics.browAlert ? 'var(--danger)' : undefined }}>
                    {metrics.browFurrowScore > 0 ? `${metrics.browFurrowScore}/100` : '—'}
                  </div>
                  <div className="stat-label">Brow-furrow tension {metrics.browAlert ? '(alert)' : '(calm)'}</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular" style={{ fontSize: '1.5rem', color: metrics.neckStrainAlert ? 'var(--danger)' : undefined }}>
                    {metrics.headRollDeg}°
                  </div>
                  <div className="stat-label">Head lateral tilt angle</div>
                </div>
                <div className="surface-recessed" style={{ padding: 14 }}>
                  <div className="stat-value tabular" style={{ fontSize: '1.5rem' }}>{metrics.lightingScore}%</div>
                  <div className="stat-label">Frontal lighting consistency</div>
                </div>
              </div>

              {!cameraActive && (
                <div className="stack-sm">
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                    Test micro-tension alerts in preview mode:
                  </span>
                  <div className="chip-row">
                    <button id="sim-brow-btn" type="button" className="chip" aria-pressed={simBrow} onClick={() => setSimBrow((v) => !v)}>
                      <AlertTriangle size={14} /> Simulate brow furrow
                    </button>
                    <button id="sim-tilt-btn" type="button" className="chip" aria-pressed={simTilt} onClick={() => setSimTilt((v) => !v)}>
                      Simulate neck tilt
                    </button>
                  </div>
                </div>
              )}

              <hr className="divider" style={{ margin: '6px 0' }} />

              <div className="row-between">
                <div>
                  <strong style={{ fontSize: '0.92rem' }}>Seated neck range-of-motion (ROM)</strong>
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    Peak yaw — Left: <span className="tabular">{romPeak.left}°</span> · Right: <span className="tabular">{romPeak.right}°</span>
                  </p>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${romRecording ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    if (romRecording) {
                      romRecordingRef.current = false;
                      setRomRecording(false);
                      notify(`ROM check saved: L ${romPeak.left}° / R ${romPeak.right}°.`, 'sage');
                    } else {
                      setRomPeak({ left: 0, right: 0 });
                      romRecordingRef.current = true;
                      setRomRecording(true);
                    }
                  }}
                >
                  {romRecording ? 'Stop & save ROM' : 'Measure ROM'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === FACE-STRUCTURE & LIFESTYLE DIAGNOSTIC SCAN === */}
      {subTab === 'scan' && (
        <div className="split-asymmetric">
          <div className="surface surface-pad stack-md">
            <div>
              <p className="eyebrow">Custom plan generator</p>
              <h2 style={{ marginTop: 4 }}>Face-structure &amp; lifestyle check-in</h2>
              <p style={{ marginTop: 4, fontSize: '0.9rem' }}>
                Combines your local alignment snapshot with skin condition and daily habits to recommend a balanced,
                realistic 57-muscle plan.
              </p>
            </div>

            <div className="field">
              <span className="field-label">Skin condition (adjusts massage slip &amp; pressure cues)</span>
              <div className="chip-row">
                {(['balanced', 'dry', 'combination', 'sensitive', 'oily'] as const).map((st) => (
                  <button key={st} type="button" className="chip" aria-pressed={skinType === st} onClick={() => setSkinType(st)}>
                    {`${st[0].toUpperCase()}${st.slice(1)}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-2" style={{ gap: 14 }}>
              <div className="field">
                <label htmlFor="scan-sleep">Average sleep ({sleepAvg} hrs/night)</label>
                <input id="scan-sleep" type="range" min={4} max={10} step={0.5} className="range" value={sleepAvg} onChange={(e) => setSleepAvg(Number(e.target.value))} />
              </div>
              <div className="field">
                <label htmlFor="scan-screen">Daily screen time ({screenAvg} hrs/day)</label>
                <input id="scan-screen" type="range" min={1} max={14} step={1} className="range" value={screenAvg} onChange={(e) => setScreenAvg(Number(e.target.value))} />
              </div>
            </div>

            <div className="switch-row">
              <div>
                <strong>Notice jaw clenching or teeth grinding?</strong>
                <span>Prioritizes masseter unwinding and gentle humming over active jaw work.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={jawClench}
                aria-label="Notice jaw clenching"
                className="switch"
                onClick={() => setJawClench((v) => !v)}
              />
            </div>

            <div className="field">
              <span className="field-label">Primary areas of focus</span>
              <div className="chip-row">
                {([
                  ['jawline', 'Jawline'],
                  ['double_chin', 'Double chin'],
                  ['cheeks', 'Cheeks'],
                  ['nasolabial', 'Smile lines'],
                  ['eyes', 'Eye area'],
                  ['forehead', 'Forehead'],
                  ['tongue', 'Tongue posture'],
                  ['neck', 'Neck'],
                ] as [FacialZone, string][]).map(([z, lbl]) => (
                  <button key={z} type="button" className="chip" aria-pressed={concerns.includes(z)} onClick={() => toggleConcern(z)}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <button
              id="run-diagnostic-btn"
              type="button"
              className="btn btn-primary btn-lg"
              disabled={scanning}
              onClick={runDiagnosticScan}
            >
              <ScanFace size={18} />
              {scanning ? 'Analyzing locally…' : 'Generate my tailored plan (local)'}
            </button>
          </div>

          <aside className="surface surface-pad stack-md">
            <div>
              <p className="eyebrow">Latest local snapshot</p>
              <div className="row-between" style={{ marginTop: 4, gap: 8 }}>
                <span className="meta-line tabular" style={{ fontSize: '0.8rem' }}>
                  {`${user.scanHistory.length} past ${user.scanHistory.length === 1 ? 'snapshot' : 'snapshots'} archived locally`}
                </span>
                <button
                  type="button"
                  className="btn-link"
                  style={{ minHeight: 26, fontSize: '0.8rem' }}
                  onClick={() => {
                    setArchiveSection('saved');
                    setActiveTab('archive');
                  }}
                >
                  Open Archive <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
            {user.latestScan ? (
              <>
                <div className="row">
                  <span className="tag tag-sage"><CheckCircle2 size={13} /> Saved locally</span>
                  <span className="tag">
                    {user.latestScan.source === 'on_device_landmarks' ? 'From live landmarks' : 'From lifestyle + preview'}
                  </span>
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="surface-recessed" style={{ padding: 12 }}>
                    <div className="stat-value tabular" style={{ fontSize: '1.4rem' }}>{user.latestScan.symmetryScore}%</div>
                    <div className="stat-label">Symmetry ratio</div>
                  </div>
                  <div className="surface-recessed" style={{ padding: 12 }}>
                    <div className="stat-value tabular" style={{ fontSize: '1.4rem' }}>{user.latestScan.browTensionScore}/100</div>
                    <div className="stat-label">Estimated brow load</div>
                  </div>
                </div>
                <p style={{ fontSize: '0.92rem' }}>{user.latestScan.summary}</p>
                {(() => {
                  const rec = PROGRAM_TRACKS.find((p) => p.id === user.latestScan?.recommendedProgramId);
                  if (!rec) return null;
                  return (
                    <div className="callout sage" style={{ flexDirection: 'column', gap: 10 }}>
                      <div>
                        <strong>Recommended track: {rec.title}</strong>
                        <div style={{ fontSize: '0.84rem', marginTop: 2 }}>{rec.subtitle} ({rec.durationDays} days · {rec.minutesPerDay})</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const rt = buildProgramDayRoutine(rec.id, 1, user);
                          if (rt) startRoutine(rt);
                        }}
                      >
                        <Play size={14} /> Start Day 1
                      </button>
                    </div>
                  );
                })()}
                <div className="callout">
                  <ShieldCheck size={17} />
                  <div style={{ fontSize: '0.82rem' }}>{user.latestScan.realisticNote}</div>
                </div>
              </>
            ) : (
              <div className="stack-sm">
                <h3>No scan saved yet</h3>
                <p style={{ fontSize: '0.9rem' }}>
                  Complete the quick check-in on the left to tailor your daily Head-to-Toe flow and track baseline
                  symmetry locally.
                </p>
                <button type="button" className="btn-link" onClick={() => setActiveTab('journal')}>
                  Or view photo journal comparisons
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* === INTERACTIVE 57-MUSCLE FACE & NECK MAP === */}
      {subTab === 'muscles' && (
        <div className="surface surface-pad stack-md">
          <div className="row-between">
            <div>
              <p className="eyebrow">Anatomical reference · 27 paired + 3 midline = {TOTAL_FACIAL_MUSCLE_COUNT} muscles</p>
              <h2 style={{ marginTop: 4 }}>Interactive 57-muscle face &amp; neck map</h2>
            </div>
            <div className="chip-row">
              {([
                ['all', 'All (57)'],
                ['release', 'Usually release'],
                ['tone', 'Gentle tone'],
                ['balance', 'Balance'],
              ] as const).map(([f, lbl]) => (
                <button key={f} type="button" className="chip" aria-pressed={muscleFilter === f} onClick={() => setMuscleFilter(f)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="muscle-map-wrap">
            <div style={{ background: 'var(--bg-studio)', borderRadius: 'var(--radius-md)', padding: 14 }}>
              <svg viewBox="0 0 300 380" fill="none" role="img" aria-label="Interactive 57 facial and neck muscles diagram">
                <path d="M116 266 L108 340 C86 350 62 358 44 370 M184 266 L192 340 C214 350 238 358 256 370" stroke="rgba(244,239,232,0.28)" strokeWidth="2" />
                <path d="M150 38 C98 38 72 86 72 152 C72 212 106 270 150 278 C194 270 228 212 228 152 C228 86 202 38 150 38 Z" stroke="rgba(244,239,232,0.55)" strokeWidth="2" />
                <path d="M100 132 C112 125 126 126 135 131 M200 132 C188 125 174 126 165 131" stroke="rgba(244,239,232,0.38)" strokeWidth="1.6" />
                <ellipse cx="116" cy="152" rx="16" ry="7" stroke="rgba(244,239,232,0.32)" strokeWidth="1.4" />
                <ellipse cx="184" cy="152" rx="16" ry="7" stroke="rgba(244,239,232,0.32)" strokeWidth="1.4" />
                <path d="M150 150 L146 186 C148 191 152 191 154 186" stroke="rgba(244,239,232,0.3)" strokeWidth="1.4" />
                <path d="M126 224 C138 218 145 222 150 222 C155 222 162 218 174 224 C162 234 138 234 126 224 Z" stroke="rgba(244,239,232,0.34)" strokeWidth="1.4" />

                {visibleMuscles.map((m) => {
                  const active = selectedMuscle.id === m.id;
                  const fill = m.tendency === 'tone' ? '#E29278' : m.tendency === 'release' ? '#9DC2A6' : '#E0C084';
                  return (
                    <g key={m.id} className="muscle-dot" onClick={() => setSelectedMuscle(m)} role="button" tabIndex={0} aria-label={`${m.name} (${m.count === 2 ? 'paired, 2' : 'midline, 1'})`} onKeyDown={(e) => e.key === 'Enter' && setSelectedMuscle(m)}>
                      {active && <circle cx={m.x} cy={m.y} r="13" fill={fill} opacity="0.32" />}
                      <circle cx={m.x} cy={m.y} r={active ? 7 : 5.2} fill={fill} stroke="#1B1816" strokeWidth="1.5" />
                    </g>
                  );
                })}
              </svg>
              <div className="row" style={{ justifyContent: 'center', marginTop: 8, fontSize: '0.74rem', color: '#C7BEB3' }}>
                <span>● Sage: Release</span>
                <span>● Clay: Tone</span>
                <span>● Ochre: Balance</span>
              </div>
            </div>

            <div className="stack-md">
              <div className="row">
                <span className="tag tag-accent">{selectedMuscle.count === 2 ? 'Paired L/R (2 muscles)' : 'Midline (1 muscle)'}</span>
                <span className={selectedMuscle.tendency === 'release' ? 'tag tag-sage' : 'tag'}>
                  Approach: {selectedMuscle.tendency}
                </span>
                <span className="tag">{selectedMuscle.zone.replace('_', ' ')}</span>
              </div>
              <div>
                <h2>{selectedMuscle.name}</h2>
                <p style={{ fontStyle: 'italic', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>{selectedMuscle.latinName}</p>
              </div>
              <p><strong>Role:</strong> {selectedMuscle.functionSummary}</p>
              <p><strong>Aesthetic context:</strong> {selectedMuscle.aestheticNote}</p>
              <div className="callout sage">
                <div><strong>Care tip:</strong> {selectedMuscle.careTip}</div>
              </div>

              <div>
                <h3 style={{ marginBottom: 8 }}>Targeted exercises ({linkedMuscleExercises.length})</h3>
                <div className="chip-row">
                  {linkedMuscleExercises.map((ex) => (
                    <button key={ex.id} type="button" className="btn btn-secondary btn-sm" onClick={() => setInspectedEx(ex)}>
                      {ex.title}
                    </button>
                  ))}
                </div>
              </div>

              <hr className="divider" style={{ margin: '6px 0' }} />

              <div>
                <span className="eyebrow">Browse all {visibleMuscles.length} groups</span>
                <div className="chip-row" style={{ marginTop: 8, maxHeight: 150, overflowY: 'auto' }}>
                  {visibleMuscles.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="chip"
                      aria-pressed={selectedMuscle.id === m.id}
                      onClick={() => setSelectedMuscle(m)}
                    >
                      {m.name} ({m.count})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {inspectedEx && <ExerciseDetailModal exercise={inspectedEx} onClose={() => setInspectedEx(null)} />}
    </div>
  );
}
