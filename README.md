# Stillform

Privacy-first guided facial sculpting, 57-muscle face yoga, bed Pilates, chair & desk mobility, Wall Pilates, Tai Chi walking, and restorative somatic yoga — built as a responsive, offline-capable React + TypeScript PWA with **100% on-device computer vision** and **eyes-free spatial audio coaching**.

## Core Capabilities

- **Unified "Head-to-Toe Gentle Routine" Engine** — Seamlessly links facial and neck sculpting with seated desk mobility, bed Pilates, Wall Pilates, and restorative yoga, adapted daily to energy, mood, and available time.
- **913 Unique, Safety-Tagged Exercises** — 149 facial & neck exercises (jawline toning, double-chin/submental posture, cheek lifting, nasolabial fold smoothing, eye-area firming, forehead relaxation, tongue posture / "mewing", lymphatic drainage, stress-relief breathing, and neck sculpting) plus 764 low-impact body exercises (Bed Pilates morning & bedtime, Chair Yoga & workouts, Wall Pilates, Tai Chi Walking, Restorative & Somatic Yoga, Wheelchair Adaptive, and Senior/Recovery tracks).
- **Interactive 57-Muscle Face & Neck Map** — 27 bilateral paired muscles + 3 midline structures (`57` total), grouped by care tendency (*release*, *tone*, *balance*) and linked directly to targeted exercises.
- **Algorithmic Sequence Generator** — 1,633,500 unique parameter combinations (11 styles, 3–60 min durations, 5 levels, primary & secondary Boost selectors, 3 paces, 0–20s rest intervals) avoiding recently completed moves.
- **10 Multi-Week Bootcamps & Adaptive Tracks + 8 Quick Micro-Routines** — Including *15-Day Bright Eye Lift*, *28-Day Forehead Jumpstart*, *6-Week Full-Face Bootcamp*, *21-Day Jawline & Neck Sculpt*, *28-Day Bed Pilates Challenge*, *30-Day Senior Chair Mobility*, *28-Day Wheelchair Adaptive Flow*, *28-Day Wall Pilates Posture*, *21-Day Gentle Recovery & Somatic*, and *21-Day Tai Chi Walking*.
- **Automated Injury & Contraindication Guardrails** — 11 toggleable profiles (cervical spine/neck pain, TMJ, vertigo, knee pain, lower back, shoulder, wrist, wheelchair/seated-only, post-op facial, glaucoma, pregnancy/avoid flat supine) that block and substitute unsafe movements (e.g., hiding head-lifting bed crunches for neck pain and heavy jaw presses for TMJ).
- **Interactive Session Player & Eyes-Free Bed Mode** — Guided animated SVG directional vectors, optional local split mirror, instant `Easier / Standard / Harder` switching, one-tap mid-workout pose swaps (preserving progress & streak), customizable timers/rests, and independent **Web Speech API** voice + offline **Web Audio API** ambient soundscapes with stereo-panned left/right chimes.
- **Privacy-First Mirror AI Studio** — Uses `@mediapipe/tasks-vision` `FaceLandmarker` locally in the browser (WASM served via Vite plugin from `node_modules/@mediapipe/tasks-vision/wasm`, zero video uploaded). Displays exact active engine mode (`On-device landmarks live`, `Camera alignment (local)`, or `Studio preview (no camera)`). Includes AR Coach lifting overlays, micro-tension guard (brow-furrow & head-tilt alerts), neck ROM measurement, and a face-structure/lifestyle diagnostic scan.
- **Journal & Holistic Tracking** — Standardized before/after photo comparison (overlay slider & side-by-side) stored strictly in `IndexedDB`, AM/PM skincare routine tracker with massage-slip indicators, hydration, sleep, non-restrictive meal notes, and a 28-day consistency heatmap.
- **Accessibility & Transparent Account Management** — Fast 3-step skippable onboarding (no email gate or hard paywall), AAA high-contrast mode, `16px / 18px / 20px` text scaling, 52px tap targets, reduced motion, bedtime warm dim theme, offline routine downloads (`IndexedDB` + Service Worker), portable JSON backup export/import, and one-click pause/cancel subscription controls.

## Local-Build Integration Boundaries

This repository ships as a fully working **local-first build** with zero required backend keys. The following external features are modeled cleanly via adapters (`src/services/adapters.ts`, `src/services/storage.ts`) and clearly labeled in the UI:

| Area | Current Local Behavior | Production Integration |
| --- | --- | --- |
| Auth & cross-device sync | Local profile (`localStorage`) + JSON export/import | Firebase Auth + Firestore, or Supabase |
| Billing & receipt restore | Sandbox pause/resume/cancel & sample restore receipts | Stripe + Apple StoreKit / Google Play Billing |
| Wearables (HealthKit / Google Fit / Garmin) | Real JSON snapshot import + simulated preview sync | Native mobile wrapper (Capacitor / React Native) |
| Live two-way instructor classes | Schedule, RSVP, camera-off-by-default lobby + matching on-demand playback | WebRTC signaling/SFU (e.g., LiveKit / Daily) |
| Community & 1-on-1 coaching | Local posts/replies & simulated local coach preview replies | Cloud database + messaging backend |
| On-device `face_landmarker.task` model | Loads `/models/face_landmarker.task` first, then Google Storage CDN; falls back to Camera Alignment Mode offline | Optionally place `face_landmarker.task` in `public/models/` for 100% air-gapped landmark inference |

## Development

```bash
npm install
npm run dev      # Start local dev server (http://localhost:5173)
npm test         # Run Vitest domain & safety unit tests
npm run build    # Type-check (tsc -b) and build production bundle to dist/
npm run preview  # Preview production build (http://localhost:4173)
npm run lint     # Run oxlint
```

## Disclaimer

Stillform offers general wellness, facial relaxation, and gentle mobility guidance. It is not medical advice, dermatological diagnosis, or physical therapy. Always follow guidance from a qualified clinician after injury, surgery, or stroke.
