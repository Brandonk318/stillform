export type VisionEngineMode = 'on_device_landmarks' | 'camera_alignment' | 'studio_preview';

export type LandmarkPoint = { x: number; y: number; z?: number };

export type VisionMetrics = {
  mode: VisionEngineMode;
  faceDetected: boolean;
  symmetryScore: number; // 0..100
  browFurrowScore: number; // 0..100 (higher = more tension)
  browAlert: boolean;
  headRollDeg: number; // + tilt right, - tilt left
  headYawDeg: number; // estimated yaw for ROM tracking
  neckStrainAlert: boolean;
  jawOpenRatio: number;
  lightingScore: number; // 0..100
  distanceStatus: 'good' | 'too_close' | 'too_far';
  feedback: string;
  keyPoints: {
    leftEye: LandmarkPoint;
    rightEye: LandmarkPoint;
    leftBrowInner: LandmarkPoint;
    rightBrowInner: LandmarkPoint;
    noseTip: LandmarkPoint;
    mouthLeft: LandmarkPoint;
    mouthRight: LandmarkPoint;
    chin: LandmarkPoint;
    forehead: LandmarkPoint;
    leftCheek: LandmarkPoint;
    rightCheek: LandmarkPoint;
    leftJaw: LandmarkPoint;
    rightJaw: LandmarkPoint;
  };
};

// Default normalized anchor coordinates matched to src/assets/images/mirror-demo.jpg (3:4 portrait)
export const DEMO_KEYPOINTS: VisionMetrics['keyPoints'] = {
  forehead: { x: 0.5, y: 0.24 },
  leftBrowInner: { x: 0.455, y: 0.305 },
  rightBrowInner: { x: 0.545, y: 0.305 },
  leftEye: { x: 0.415, y: 0.34 },
  rightEye: { x: 0.585, y: 0.34 },
  noseTip: { x: 0.5, y: 0.415 },
  leftCheek: { x: 0.385, y: 0.43 },
  rightCheek: { x: 0.615, y: 0.43 },
  mouthLeft: { x: 0.43, y: 0.478 },
  mouthRight: { x: 0.57, y: 0.478 },
  leftJaw: { x: 0.365, y: 0.495 },
  rightJaw: { x: 0.635, y: 0.495 },
  chin: { x: 0.5, y: 0.56 },
};

export function createSimulatedMetrics(t: number, options?: { simulateBrowTension?: boolean; simulateTilt?: boolean }): VisionMetrics {
  const drift = Math.sin(t * 0.9) * 0.004;
  const roll = options?.simulateTilt ? 8.2 + Math.sin(t * 1.4) * 1.1 : Math.sin(t * 0.6) * 0.9;
  const yaw = Math.sin(t * 0.45) * 3.5;
  const browFurrow = options?.simulateBrowTension ? 74 + Math.sin(t * 2) * 5 : 18 + Math.sin(t * 0.7) * 4;
  const symmetry = Math.round(92 - Math.abs(roll) * 0.9 + Math.cos(t * 0.5) * 1.2);

  let feedback = 'Preview studio · Soft brow, balanced cheeks, and level head alignment.';
  if (browFurrow > 58) feedback = 'Micro-Tension Guard: Inner brows drawing together — soften your forehead on the exhale.';
  else if (Math.abs(roll) > 6) feedback = 'Posture cue: Head tilting slightly — float the crown gently back to center.';

  return {
    mode: 'studio_preview',
    faceDetected: true,
    symmetryScore: Math.max(60, Math.min(99, symmetry)),
    browFurrowScore: Math.round(browFurrow),
    browAlert: browFurrow > 58,
    headRollDeg: Number(roll.toFixed(1)),
    headYawDeg: Number(yaw.toFixed(1)),
    neckStrainAlert: Math.abs(roll) > 6.5,
    jawOpenRatio: 0.04,
    lightingScore: 88,
    distanceStatus: 'good',
    feedback,
    keyPoints: {
      ...DEMO_KEYPOINTS,
      leftBrowInner: { x: DEMO_KEYPOINTS.leftBrowInner.x + (browFurrow > 58 ? 0.018 : drift), y: DEMO_KEYPOINTS.leftBrowInner.y + (browFurrow > 58 ? 0.01 : 0) },
      rightBrowInner: { x: DEMO_KEYPOINTS.rightBrowInner.x - (browFurrow > 58 ? 0.018 : drift), y: DEMO_KEYPOINTS.rightBrowInner.y + (browFurrow > 58 ? 0.01 : 0) },
    },
  };
}

type FaceLandmarkerLike = {
  detectForVideo: (video: HTMLVideoElement, timestampMs: number) => {
    faceLandmarks?: LandmarkPoint[][];
    faceBlendshapes?: { categories?: { categoryName: string; score: number }[] }[];
  };
  close?: () => void;
};

const MODEL_URLS = [
  './models/face_landmarker.task',
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
];

async function getCachedModelObjectUrl(): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open('stillform-models-v1');
    for (const u of MODEL_URLS) {
      const match = await cache.match(u);
      if (match) {
        const blob = await match.blob();
        return URL.createObjectURL(blob);
      }
    }
    return null;
  } catch {
    return null;
  }
}

function dist(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * 100% on-device facial-landmark processor.
 * Video frames are read strictly in-memory on the user's browser; zero bytes of camera video or imagery are ever uploaded.
 */
export class OnDeviceVisionEngine {
  private landmarker: FaceLandmarkerLike | null = null;
  private loadingPromise: Promise<boolean> | null = null;
  private sampleCanvas: HTMLCanvasElement | null = null;
  private cachedBlobUrl: string | null = null;
  public readonly uploadedCameraBytes = 0;

  public async initLandmarker(): Promise<boolean> {
    if (this.landmarker) return true;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks('./mediapipe-wasm');
        const cachedUrl = await getCachedModelObjectUrl();
        const candidates = cachedUrl ? [cachedUrl, ...MODEL_URLS] : MODEL_URLS;
        if (cachedUrl) this.cachedBlobUrl = cachedUrl;

        for (const modelUrl of candidates) {
          for (const delegate of ['GPU', 'CPU'] as const) {
            try {
              const instance = await vision.FaceLandmarker.createFromOptions(fileset, {
                baseOptions: {
                  modelAssetPath: modelUrl,
                  delegate,
                },
                runningMode: 'VIDEO',
                numFaces: 1,
                outputFaceBlendshapes: true,
              });
              this.landmarker = instance as unknown as FaceLandmarkerLike;
              return true;
            } catch {
              // Try next delegate or model URL
            }
          }
        }
        return false;
      } catch {
        return false;
      }
    })();

    return this.loadingPromise;
  }

  public isLandmarkerReady(): boolean {
    return this.landmarker !== null;
  }

  private sampleLighting(video: HTMLVideoElement): number {
    try {
      if (!this.sampleCanvas) {
        this.sampleCanvas = document.createElement('canvas');
        this.sampleCanvas.width = 48;
        this.sampleCanvas.height = 48;
      }
      const ctx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return 75;
      ctx.drawImage(video, 0, 0, 48, 48);
      const { data } = ctx.getImageData(8, 8, 32, 32);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = sum / (data.length / 4); // 0..255
      // Ideal frontal portrait luma around 115..185
      if (avg >= 110 && avg <= 190) return Math.round(85 + (1 - Math.abs(avg - 150) / 40) * 14);
      if (avg < 110) return Math.max(15, Math.round((avg / 110) * 80));
      return Math.max(40, Math.round(100 - ((avg - 190) / 65) * 50));
    } catch {
      return 75;
    }
  }

  public processVideoFrame(video: HTMLVideoElement, timestampMs: number): VisionMetrics {
    const lightingScore = this.sampleLighting(video);
    if (!this.landmarker || video.readyState < 2) {
      return {
        mode: 'camera_alignment',
        faceDetected: true,
        symmetryScore: 0,
        browFurrowScore: 0,
        browAlert: false,
        headRollDeg: 0,
        headYawDeg: 0,
        neckStrainAlert: false,
        jawOpenRatio: 0,
        lightingScore,
        distanceStatus: 'good',
        feedback:
          lightingScore < 55
            ? 'Camera Alignment Mode (local) · Face a window or softer frontal light for clearer guidance.'
            : 'Camera Alignment Mode (local) · Center eyes along the guide line. (Landmark model loads when online.)',
        keyPoints: DEMO_KEYPOINTS,
      };
    }

    const res = this.landmarker.detectForVideo(video, timestampMs);
    const lm = res.faceLandmarks?.[0];
    if (!lm || lm.length < 400) {
      return {
        mode: 'on_device_landmarks',
        faceDetected: false,
        symmetryScore: 0,
        browFurrowScore: 0,
        browAlert: false,
        headRollDeg: 0,
        headYawDeg: 0,
        neckStrainAlert: false,
        jawOpenRatio: 0,
        lightingScore,
        distanceStatus: 'too_far',
        feedback: 'Step gently into the center oval so landmarks can lock on.',
        keyPoints: DEMO_KEYPOINTS,
      };
    }

    // Standard MediaPipe 478 FaceMesh landmark indices
    const leftEye = lm[33];
    const rightEye = lm[263];
    const leftBrowInner = lm[107];
    const rightBrowInner = lm[336];
    const noseTip = lm[1];
    const mouthLeft = lm[61];
    const mouthRight = lm[291];
    const upperLip = lm[13];
    const lowerLip = lm[14];
    const chin = lm[152];
    const forehead = lm[10];
    const leftCheek = lm[234];
    const rightCheek = lm[454];
    const leftJaw = lm[172];
    const rightJaw = lm[397];

    const eyeSpan = Math.max(0.001, dist(leftEye, rightEye));
    const headRollDeg = (Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI;

    // Estimate yaw from nose asymmetry between cheeks
    const leftNose = dist(noseTip, leftCheek);
    const rightNose = dist(noseTip, rightCheek);
    const headYawDeg = ((leftNose - rightNose) / Math.max(0.001, leftNose + rightNose)) * 90;

    // Blendshape brow down when available, else normalized brow-inner gap
    const blends = res.faceBlendshapes?.[0]?.categories ?? [];
    const getBlend = (name: string) => blends.find((c) => c.categoryName === name)?.score ?? 0;
    const browDownBlend = (getBlend('browDownLeft') + getBlend('browDownRight')) * 50;
    const browGapRatio = dist(leftBrowInner, rightBrowInner) / eyeSpan;
    const geometricBrow = Math.max(0, Math.min(100, (0.34 - browGapRatio) * 520));
    const browFurrowScore = Math.round(blends.length > 0 ? Math.min(100, browDownBlend * 1.4) : geometricBrow);

    // Facial symmetry (mouth-corner & brow vertical alignment normalized after removing head roll)
    const mouthTilt = Math.abs(mouthRight.y - mouthLeft.y - (rightEye.y - leftEye.y)) / eyeSpan;
    const browTilt = Math.abs(rightBrowInner.y - leftBrowInner.y - (rightEye.y - leftEye.y)) / eyeSpan;
    const symmetryScore = Math.round(Math.max(55, Math.min(99, 98 - (mouthTilt + browTilt) * 190)));

    const jawOpenRatio = dist(upperLip, lowerLip) / eyeSpan;
    const distanceStatus: VisionMetrics['distanceStatus'] =
      eyeSpan < 0.14 ? 'too_far' : eyeSpan > 0.34 ? 'too_close' : 'good';

    const browAlert = browFurrowScore > 48;
    const neckStrainAlert = Math.abs(headRollDeg) > 7.5;

    let feedback = 'Great calm form — brow relaxed and head stacked cleanly.';
    if (browAlert) feedback = 'Micro-Tension Guard: Brows knitting slightly — soften between the eyebrows on your exhale.';
    else if (neckStrainAlert) feedback = 'Neck-Strain Guard: Head tilting to one side — level your ears over your shoulders.';
    else if (distanceStatus === 'too_far') feedback = 'Move a little closer so the on-device guide can track subtle movements.';
    else if (distanceStatus === 'too_close') feedback = 'Ease back slightly so your full face and collarbone fit inside the oval.';
    else if (lightingScore < 50) feedback = 'Slightly dim — facing soft frontal light improves symmetry tracking.';

    return {
      mode: 'on_device_landmarks',
      faceDetected: true,
      symmetryScore,
      browFurrowScore,
      browAlert,
      headRollDeg: Number(headRollDeg.toFixed(1)),
      headYawDeg: Number(headYawDeg.toFixed(1)),
      neckStrainAlert,
      jawOpenRatio: Number(jawOpenRatio.toFixed(3)),
      lightingScore,
      distanceStatus,
      feedback,
      keyPoints: {
        leftEye,
        rightEye,
        leftBrowInner,
        rightBrowInner,
        noseTip,
        mouthLeft,
        mouthRight,
        chin,
        forehead,
        leftCheek,
        rightCheek,
        leftJaw,
        rightJaw,
      },
    };
  }

  public dispose(): void {
    try {
      this.landmarker?.close?.();
    } catch {
      // Ignore
    }
    if (this.cachedBlobUrl) {
      URL.revokeObjectURL(this.cachedBlobUrl);
      this.cachedBlobUrl = null;
    }
    this.landmarker = null;
    this.loadingPromise = null;
  }
}

export const visionEngine = new OnDeviceVisionEngine();
