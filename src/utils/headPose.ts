import { FaceLandmarker, FilesetResolver, FaceLandmarkerResult } from '@mediapipe/tasks-vision';

export type GuidedStep = 'center' | 'left' | 'right';

export interface FacePoseMeasurement {
  faceCount: number;
  hasValidFace: boolean;
  /** Yaw in degrees in MIRRORED screen space: negative = left of screen (←), positive = right of screen (→) */
  yawDeg: number;
  /** Pitch in degrees: negative = looking up, positive = looking down */
  pitchDeg: number;
  /** Roll (head tilt) in degrees */
  rollDeg: number;
  /** Horizontal nose offset ratio between cheek edges (-1..+1): negative = left of screen, positive = right of screen */
  noseYawRatio: number;
  /** Horizontal nose offset ratio between eye corners (-1..+1): negative = left of screen, positive = right of screen */
  eyeYawRatio: number;
  /** Normalized bounding box in mirrored canvas coordinates (0..1) */
  box: {
    x: number;
    y: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
    noseX: number;
    noseY: number;
  };
  /** Estimated image sharpness inside the face crop (higher = sharper) */
  sharpness: number;
  /** Mean brightness inside the face crop (0..255) */
  brightness: number;
}

const MEDIAPIPE_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let cachedLandmarker: FaceLandmarker | null = null;
let loadingPromise: Promise<FaceLandmarker> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(errorMessage)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (cachedLandmarker) return cachedLandmarker;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const vision = await withTimeout(
      FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN),
      20000,
      'Tempo esgotado ao carregar o detector facial.'
    );

    const commonOptions = {
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_MODEL_URL
      },
      runningMode: 'VIDEO' as const,
      numFaces: 2,
      minFaceDetectionConfidence: 0.55,
      minFacePresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: false
    };

    try {
      const landmarker = await withTimeout(
        FaceLandmarker.createFromOptions(vision, {
          ...commonOptions,
          baseOptions: {
            ...commonOptions.baseOptions,
            delegate: 'GPU'
          }
        }),
        20000,
        'Tempo esgotado ao inicializar o modelo facial.'
      );
      cachedLandmarker = landmarker;
      return landmarker;
    } catch {
      // Fallback cleanly to CPU delegate (important for older Android WebViews / iOS devices)
      const landmarker = await withTimeout(
        FaceLandmarker.createFromOptions(vision, {
          ...commonOptions,
          baseOptions: {
            ...commonOptions.baseOptions,
            delegate: 'CPU'
          }
        }),
        25000,
        'Tempo esgotado ao inicializar o modelo facial em modo compatível.'
      );
      cachedLandmarker = landmarker;
      return landmarker;
    }
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Measures mean brightness and Laplacian-variance sharpness inside the face crop
 * of the already-mirrored analysis canvas.
 */
function measureRegionQuality(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  xNorm: number,
  yNorm: number,
  wNorm: number,
  hNorm: number
): { brightness: number; sharpness: number } {
  const rx = clamp(Math.floor(xNorm * width), 0, Math.max(0, width - 8));
  const ry = clamp(Math.floor(yNorm * height), 0, Math.max(0, height - 8));
  const rw = clamp(Math.floor(wNorm * width), 8, width - rx);
  const rh = clamp(Math.floor(hNorm * height), 8, height - ry);

  const img = ctx.getImageData(rx, ry, rw, rh).data;
  const gray = new Float32Array(rw * rh);
  let sum = 0;

  for (let i = 0, p = 0; i < img.length; i += 4, p++) {
    const luma = img[i] * 0.299 + img[i + 1] * 0.587 + img[i + 2] * 0.114;
    gray[p] = luma;
    sum += luma;
  }

  const brightness = gray.length > 0 ? sum / gray.length : 0;

  // Compute Laplacian variance on a 2px stride inside the face crop
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < rh - 1; y += 2) {
    const row = y * rw;
    for (let x = 1; x < rw - 1; x += 2) {
      const idx = row + x;
      const lap =
        gray[idx - rw] +
        gray[idx + rw] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }

  if (count <= 1) {
    return { brightness, sharpness: 0 };
  }

  const mean = lapSum / count;
  const variance = Math.max(0, lapSqSum / count - mean * mean);
  return { brightness, sharpness: variance };
}

/**
 * Extracts reliable 3D head pose in MIRRORED screen space from a MediaPipe FaceLandmarker result.
 * Input image MUST already be mirrored horizontally to match the preview video & captured photo.
 */
export function analyzeMirroredFacePose(
  result: FaceLandmarkerResult,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): FacePoseMeasurement {
  const faceCount = result.faceLandmarks ? result.faceLandmarks.length : 0;
  if (faceCount === 0) {
    const fullQuality = measureRegionQuality(ctx, width, height, 0.2, 0.15, 0.6, 0.7);
    return {
      faceCount: 0,
      hasValidFace: false,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      noseYawRatio: 0,
      eyeYawRatio: 0,
      box: { x: 0, y: 0, width: 0, height: 0, centerX: 0, centerY: 0, noseX: 0, noseY: 0 },
      sharpness: 0,
      brightness: fullQuality.brightness
    };
  }

  const lm = result.faceLandmarks[0];
  const nose = lm[1];
  const cheekA = lm[234];
  const cheekB = lm[454];
  const eyeOuterA = lm[33];
  const eyeOuterB = lm[263];
  const forehead = lm[10];
  const chin = lm[152];

  if (!nose || !cheekA || !cheekB || !eyeOuterA || !eyeOuterB || !forehead || !chin) {
    return {
      faceCount,
      hasValidFace: false,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      noseYawRatio: 0,
      eyeYawRatio: 0,
      box: { x: 0, y: 0, width: 0, height: 0, centerX: 0, centerY: 0, noseX: 0, noseY: 0 },
      sharpness: 0,
      brightness: 0
    };
  }

  const leftEdgeX = Math.min(cheekA.x, cheekB.x);
  const rightEdgeX = Math.max(cheekA.x, cheekB.x);
  const topY = Math.min(forehead.y, cheekA.y, cheekB.y);
  const bottomY = Math.max(chin.y, cheekA.y, cheekB.y);

  const faceWidth = Math.max(0.001, rightEdgeX - leftEdgeX);
  const faceHeight = Math.max(0.001, bottomY - topY);
  const centerX = (leftEdgeX + rightEdgeX) / 2;
  const centerY = (topY + bottomY) / 2;

  // Nose-to-cheeks asymmetry (immune to pure head translation!)
  const distLeft = nose.x - leftEdgeX;
  const distRight = rightEdgeX - nose.x;
  const noseYawRatio = clamp((distLeft - distRight) / Math.max(0.001, distLeft + distRight), -1, 1);

  // Nose-to-outer-eyes asymmetry cross-check
  const leftEye = eyeOuterA.x <= eyeOuterB.x ? eyeOuterA : eyeOuterB;
  const rightEye = eyeOuterA.x <= eyeOuterB.x ? eyeOuterB : eyeOuterA;
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeMidY = (leftEye.y + rightEye.y) / 2;
  const eyeSpan = Math.max(0.001, rightEye.x - leftEye.x);
  const eyeYawRatio = clamp((nose.x - eyeMidX) / (eyeSpan * 0.5), -1.5, 1.5);

  // Geometric roll from the two outer eye corners
  const landmarkRollDeg = radToDeg(Math.atan2(rightEye.y - leftEye.y, eyeSpan));

  // Geometric yaw estimate (always matches mirrored screen direction: left < 0, right > 0)
  const landmarkYawDeg = clamp(noseYawRatio * 58, -75, 75);

  // Geometric pitch estimate from nose vertical placement between eyes and chin
  const eyeToChin = Math.max(0.001, chin.y - eyeMidY);
  const noseVertRatio = (nose.y - eyeMidY) / eyeToChin; // ~0.46 neutral
  const landmarkPitchDeg = clamp((noseVertRatio - 0.46) * 90, -60, 60);

  let yawDeg = landmarkYawDeg;
  let pitchDeg = landmarkPitchDeg;
  const rollDeg = landmarkRollDeg;

  const matrix = result.facialTransformationMatrixes?.[0]?.data;
  if (matrix && matrix.length === 16) {
    // Column-major 4x4 transformation matrix: forward vector (+Z of canonical face) is column 2 (m[8], m[9], m[10])
    const fx = matrix[8];
    const fy = matrix[9];
    const fz = matrix[10];
    const denom = Math.max(0.05, Math.abs(fz));
    const rawMatrixYaw = radToDeg(Math.atan2(fx, denom));
    const rawMatrixPitch = radToDeg(Math.atan2(-fy, Math.hypot(fx, fz)));

    // Guarantee sign always matches the mirrored-screen noseYawRatio (left < 0, right > 0)
    if (Math.abs(noseYawRatio) >= 0.08) {
      const sign = noseYawRatio < 0 ? -1 : 1;
      const alignedYaw = Math.abs(rawMatrixYaw) * sign;
      // Blend slightly with geometric yaw only to suppress rare single-frame matrix spikes
      yawDeg = alignedYaw * 0.72 + landmarkYawDeg * 0.28;
    } else {
      yawDeg = clamp(rawMatrixYaw * 0.6 + landmarkYawDeg * 0.4, -75, 75);
    }

    if (Number.isFinite(rawMatrixPitch)) {
      pitchDeg = clamp(rawMatrixPitch, -65, 65);
    }
  }

  const quality = measureRegionQuality(
    ctx,
    width,
    height,
    leftEdgeX,
    topY,
    faceWidth,
    faceHeight
  );

  return {
    faceCount,
    hasValidFace: true,
    yawDeg,
    pitchDeg,
    rollDeg,
    noseYawRatio,
    eyeYawRatio,
    box: {
      x: leftEdgeX,
      y: topY,
      width: faceWidth,
      height: faceHeight,
      centerX,
      centerY,
      noseX: nose.x,
      noseY: nose.y
    },
    sharpness: quality.sharpness,
    brightness: quality.brightness
  };
}
