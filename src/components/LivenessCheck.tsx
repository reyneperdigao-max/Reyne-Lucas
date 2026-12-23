import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  CheckCircle2,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  ScanFace,
  AlertCircle,
  ShieldCheck,
  X,
  Loader2,
  EyeOff
} from 'lucide-react';
import { cn } from '../lib/utils';
import { LivenessEvidence } from '../types/registration';
import { captureVideoFrameAsJpeg } from '../utils/imageCompression';
import {
  GuidedStep,
  FacePoseMeasurement,
  loadFaceLandmarker,
  analyzeMirroredFacePose
} from '../utils/headPose';

type LivenessStage = 'idle' | 'starting' | 'active' | 'verified' | 'error';

interface CapturedSlot {
  src: string;
  yawDeg: number;
  noseYawRatio: number;
  sharpness: number;
  brightness?: number;
  eyesOpenScore: number;
  capturedAt: string;
}

type CapturedMap = Partial<Record<GuidedStep, CapturedSlot>>;

interface LivenessCheckProps {
  evidence: LivenessEvidence | null;
  onComplete: (evidence: LivenessEvidence) => void;
  onReset: () => void;
  fullscreenMode?: boolean;
  onExit?: () => void;
}

const STEP_ORDER: GuidedStep[] = ['center', 'left', 'right'];
const STEP_TIMEOUT_MS = 28000;
const STEP_TIMEOUT_LATERAL_MS = 40000;
const ANALYSIS_MAX_WIDTH = 320;
const SAMPLE_INTERVAL_MS = 85;
// MediaPipe's cached VIDEO FaceLandmarker requires strictly increasing timestamps across sessions
let lastLandmarkerTimestampMs = 0;

// Real head-pose validation thresholds (mirrored screen space: left < 0, right > 0)
const CENTER_MAX_YAW_DEG = 10;
const CENTER_MAX_NOSE_RATIO = 0.14;
const CENTER_MAX_PITCH_DEG = 16;
const CENTER_MAX_ROLL_DEG = 16;

// Tolerant natural lateral head-turn thresholds (still requires real opposite-side turn)
const TURN_MIN_YAW_DEG = 11;
const TURN_MIN_DELTA_YAW_DEG = 10;
const TURN_MIN_NOSE_RATIO = 0.13;
const TURN_MIN_DELTA_NOSE_RATIO = 0.10;
const OPPOSITE_MIN_SEPARATION_DEG = 20;
const TURN_MAX_PITCH_DEG = 30;
const TURN_MAX_ROLL_DEG = 30;

const MIN_LIGHT_BRIGHTNESS = 36;
const MAX_LIGHT_BRIGHTNESS = 242;
const MIN_CAPTURE_SHARPNESS = 10;
const CENTER_MIN_CAPTURE_SHARPNESS = 20;
const CENTER_FALLBACK_SHARPNESS = 13;
const CENTER_WARMUP_MS = 1800;
const CENTER_FALLBACK_AFTER_MS = 5000;
const CENTER_MAX_MOTION_DELTA = 0.032;

// Eye-openness thresholds (dual check: aspect-corrected EAR + MediaPipe eyeBlink blendshapes)
const CENTER_MIN_EAR = 0.20;
const CENTER_MAX_BLINK = 0.40;
const CENTER_MIN_EYE_SPAN_PX = 10;

// Slightly more forgiving on lateral perspective while still blocking closed eyes/squinting
const TURN_MIN_VISIBLE_EAR = 0.155;
const TURN_MAX_MIN_BLINK = 0.50;
const TURN_MAX_VISIBLE_BLINK = 0.60;
const TURN_MIN_EYE_SPAN_PX = 7;

const HOLD_REQUIRED_MS: Record<GuidedStep, number> = {
  center: 950,
  left: 360,
  right: 360
};

const STEP_META: Record<
  GuidedStep,
  {
    stepNumber: string;
    shortLabel: string;
    title: string;
    subtitle: string;
  }
> = {
  center: {
    stepNumber: '1',
    shortLabel: 'Frente',
    title: 'Posicione o rosto no centro',
    subtitle: 'Mantenha o rosto de frente para a câmera, com os olhos abertos.'
  },
  left: {
    stepNumber: '2',
    shortLabel: 'Esquerda',
    title: 'Vire o rosto para a esquerda',
    subtitle: 'Vire o rosto suavemente para a esquerda, mantendo os olhos abertos.'
  },
  right: {
    stepNumber: '3',
    shortLabel: 'Direita',
    title: 'Vire o rosto para a direita',
    subtitle: 'Vire o rosto suavemente para a direita, mantendo os olhos abertos.'
  }
};

function isValidJpegDataUrl(src: unknown): src is string {
  return (
    typeof src === 'string' &&
    src.startsWith('data:image/jpeg;base64,') &&
    src.length > 200
  );
}

function getNextMissingStep(slots: CapturedMap, preferred?: GuidedStep): GuidedStep | null {
  if (preferred && !slots[preferred]) return preferred;
  for (const step of STEP_ORDER) {
    if (!slots[step]) return step;
  }
  return null;
}

type HintKind = 'ok' | 'adjust' | 'wrong_dir' | 'eyes_closed' | 'error';

/**
 * Verifies that eyes are clearly open for the active step.
 * - Center (frontal): BOTH eyes must have confident open EAR & low blink score.
 * - Left/Right (lateral): the camera-facing visible eye must be clearly open,
 *   protecting against closed eyes, squinting, winking, or sleeping faces.
 */
function checkEyesOpenForStep(
  step: GuidedStep,
  pose: FacePoseMeasurement
): { open: boolean; lowConfidence: boolean } {
  const { eyes } = pose;
  if (!eyes.hasConfidence) {
    return { open: false, lowConfidence: true };
  }

  if (step === 'center') {
    if (eyes.leftEyeSpanPx < CENTER_MIN_EYE_SPAN_PX || eyes.rightEyeSpanPx < CENTER_MIN_EYE_SPAN_PX) {
      return { open: false, lowConfidence: true };
    }
    if (eyes.leftEyeEar < CENTER_MIN_EAR || eyes.rightEyeEar < CENTER_MIN_EAR) {
      return { open: false, lowConfidence: false };
    }
    if (eyes.blendshapeAvailable) {
      const bLeft = eyes.eyeBlinkLeft ?? 1;
      const bRight = eyes.eyeBlinkRight ?? 1;
      if (bLeft > CENTER_MAX_BLINK || bRight > CENTER_MAX_BLINK) {
        return { open: false, lowConfidence: false };
      }
    } else {
      // Without blendshapes, require a slightly stronger EAR margin to avoid false positives
      if (eyes.leftEyeEar < CENTER_MIN_EAR + 0.025 || eyes.rightEyeEar < CENTER_MIN_EAR + 0.025) {
        return { open: false, lowConfidence: false };
      }
    }
    return { open: true, lowConfidence: false };
  }

  // Lateral step ('left' or 'right'): validate the near-camera visible eye
  const visibleSpan =
    eyes.visibleEyeSide === 'right' ? eyes.rightEyeSpanPx : eyes.leftEyeSpanPx;
  if (visibleSpan < TURN_MIN_EYE_SPAN_PX) {
    return { open: false, lowConfidence: true };
  }
  if (eyes.visibleEyeEar < TURN_MIN_VISIBLE_EAR) {
    return { open: false, lowConfidence: false };
  }
  if (eyes.blendshapeAvailable) {
    const bLeft = eyes.eyeBlinkLeft ?? 1;
    const bRight = eyes.eyeBlinkRight ?? 1;
    const minBlink = Math.min(bLeft, bRight);
    const visBlink = eyes.visibleEyeBlink ?? 1;
    // Block if both eyes look closed/squinting or if the camera-facing eye is clearly blinking/closed
    if (minBlink > TURN_MAX_MIN_BLINK || visBlink > TURN_MAX_VISIBLE_BLINK) {
      return { open: false, lowConfidence: false };
    }
  } else {
    if (eyes.visibleEyeEar < TURN_MIN_VISIBLE_EAR + 0.025) {
      return { open: false, lowConfidence: false };
    }
  }

  return { open: true, lowConfidence: false };
}

function evaluateStepPose(
  step: GuidedStep,
  pose: FacePoseMeasurement,
  slots: CapturedMap,
  minSharpnessOverride?: number,
  suppressWrongDir = false
): {
  valid: boolean;
  message: string;
  hintKind: HintKind;
} {
  if (pose.faceCount === 0 || !pose.hasValidFace) {
    return {
      valid: false,
      message: 'Encaixe seu rosto dentro da moldura.',
      hintKind: 'adjust'
    };
  }

  if (pose.faceCount > 1) {
    return {
      valid: false,
      message: 'Apenas uma pessoa deve aparecer na câmera.',
      hintKind: 'error'
    };
  }

  if (pose.brightness < MIN_LIGHT_BRIGHTNESS) {
    return {
      valid: false,
      message: 'Procure um local um pouco mais iluminado.',
      hintKind: 'error'
    };
  }

  if (pose.brightness > MAX_LIGHT_BRIGHTNESS) {
    return {
      valid: false,
      message: 'Ajuste o ângulo para evitar excesso de luz.',
      hintKind: 'adjust'
    };
  }

  const minWidth = step === 'center' ? 0.22 : 0.16;
  if (pose.box.width < minWidth) {
    return {
      valid: false,
      message: 'Aproxime um pouco o rosto da câmera.',
      hintKind: 'adjust'
    };
  }
  if (pose.box.width > 0.84) {
    return {
      valid: false,
      message: 'Afaste um pouco o rosto da câmera.',
      hintKind: 'adjust'
    };
  }

  if (pose.box.noseX < 0.1 || pose.box.noseX > 0.9 || pose.box.noseY < 0.1 || pose.box.noseY > 0.9) {
    return {
      valid: false,
      message: 'Centralize seu rosto na moldura.',
      hintKind: 'adjust'
    };
  }

  const centerSlot = slots.center;
  const baselineYaw = centerSlot ? centerSlot.yawDeg : 0;
  const baselineRatio = centerSlot ? centerSlot.noseYawRatio : 0;

  if (step === 'center') {
    if (pose.box.centerX < 0.26 || pose.box.centerX > 0.74 || pose.box.centerY < 0.2 || pose.box.centerY > 0.8) {
      return {
        valid: false,
        message: 'Centralize seu rosto no meio da moldura.',
        hintKind: 'adjust'
      };
    }
    if (Math.abs(pose.yawDeg) > CENTER_MAX_YAW_DEG || Math.abs(pose.noseYawRatio) > CENTER_MAX_NOSE_RATIO) {
      return {
        valid: false,
        message: 'Mantenha o rosto de frente para a câmera.',
        hintKind: 'adjust'
      };
    }
    if (Math.abs(pose.pitchDeg) > CENTER_MAX_PITCH_DEG) {
      return {
        valid: false,
        message: pose.pitchDeg > 0 ? 'Levante um pouco o queixo.' : 'Abaixe um pouco o queixo.',
        hintKind: 'adjust'
      };
    }
    if (Math.abs(pose.rollDeg) > CENTER_MAX_ROLL_DEG) {
      return {
        valid: false,
        message: 'Mantenha a cabeça reta.',
        hintKind: 'adjust'
      };
    }
    const eyesCheck = checkEyesOpenForStep('center', pose);
    if (!eyesCheck.open) {
      return {
        valid: false,
        message: 'Mantenha os olhos abertos.',
        hintKind: 'eyes_closed'
      };
    }
    const requiredCenterSharpness = minSharpnessOverride ?? CENTER_MIN_CAPTURE_SHARPNESS;
    if (pose.sharpness < requiredCenterSharpness) {
      return {
        valid: false,
        message: 'Imagem sem nitidez. Mantenha o celular firme e bem iluminado.',
        hintKind: 'adjust'
      };
    }
    return {
      valid: true,
      message: 'Perfeito, mantenha o rosto firme...',
      hintKind: 'ok'
    };
  }

  if (step === 'left') {
    if (!suppressWrongDir && (pose.yawDeg > 14 || pose.noseYawRatio > 0.16)) {
      return {
        valid: false,
        message: 'Vire o rosto para o outro lado, para a esquerda.',
        hintKind: 'wrong_dir'
      };
    }

    const deltaYaw = pose.yawDeg - baselineYaw;
    const deltaRatio = pose.noseYawRatio - baselineRatio;
    const rightSlot = slots.right;
    const hasRightSep =
      !rightSlot ||
      rightSlot.yawDeg - pose.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG ||
      rightSlot.noseYawRatio - pose.noseYawRatio >= TURN_MIN_NOSE_RATIO * 1.8;

    const dirAgreement = pose.yawDeg <= -6 && pose.noseYawRatio <= -0.07;
    const meetsYaw = pose.yawDeg <= -TURN_MIN_YAW_DEG && deltaYaw <= -TURN_MIN_DELTA_YAW_DEG;
    const meetsRatio = pose.noseYawRatio <= -TURN_MIN_NOSE_RATIO && deltaRatio <= -TURN_MIN_DELTA_NOSE_RATIO;

    if (!dirAgreement || (!meetsYaw && !meetsRatio) || !hasRightSep) {
      if (pose.yawDeg <= -6 || pose.noseYawRatio <= -0.07) {
        return {
          valid: false,
          message: 'Quase lá, vire só um pouco mais o rosto para a esquerda.',
          hintKind: 'adjust'
        };
      }
      return {
        valid: false,
        message: 'Vire o rosto suavemente para a esquerda, mantendo os olhos abertos.',
        hintKind: 'adjust'
      };
    }

    if (Math.abs(pose.pitchDeg) > TURN_MAX_PITCH_DEG || Math.abs(pose.rollDeg) > TURN_MAX_ROLL_DEG) {
      return {
        valid: false,
        message: 'Mantenha a cabeça reta ao virar o rosto.',
        hintKind: 'adjust'
      };
    }

    const eyesCheck = checkEyesOpenForStep('left', pose);
    if (!eyesCheck.open) {
      return {
        valid: false,
        message: 'Mantenha os olhos abertos.',
        hintKind: 'eyes_closed'
      };
    }

    if (pose.sharpness < MIN_CAPTURE_SHARPNESS) {
      return {
        valid: false,
        message: 'Segure um instante para estabilizar a imagem.',
        hintKind: 'adjust'
      };
    }

    return {
      valid: true,
      message: 'Ótimo, mantenha o rosto assim por um instante...',
      hintKind: 'ok'
    };
  }

  // step === 'right'
  if (!suppressWrongDir && (pose.yawDeg < -14 || pose.noseYawRatio < -0.16)) {
    return {
      valid: false,
      message: 'Vire o rosto para o outro lado, para a direita.',
      hintKind: 'wrong_dir'
    };
  }

  const deltaYaw = pose.yawDeg - baselineYaw;
  const deltaRatio = pose.noseYawRatio - baselineRatio;
  const leftSlot = slots.left;
  const hasLeftSep =
    !leftSlot ||
    pose.yawDeg - leftSlot.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG ||
    pose.noseYawRatio - leftSlot.noseYawRatio >= TURN_MIN_NOSE_RATIO * 1.8;

  const dirAgreement = pose.yawDeg >= 6 && pose.noseYawRatio >= 0.07;
  const meetsYaw = pose.yawDeg >= TURN_MIN_YAW_DEG && deltaYaw >= TURN_MIN_DELTA_YAW_DEG;
  const meetsRatio = pose.noseYawRatio >= TURN_MIN_NOSE_RATIO && deltaRatio >= TURN_MIN_DELTA_NOSE_RATIO;

  if (!dirAgreement || (!meetsYaw && !meetsRatio) || !hasLeftSep) {
    if (pose.yawDeg >= 6 || pose.noseYawRatio >= 0.07) {
      return {
        valid: false,
        message: 'Quase lá, vire só um pouco mais o rosto para a direita.',
        hintKind: 'adjust'
      };
    }
    return {
      valid: false,
      message: 'Vire o rosto suavemente para a direita, mantendo os olhos abertos.',
      hintKind: 'adjust'
    };
  }

  if (Math.abs(pose.pitchDeg) > TURN_MAX_PITCH_DEG || Math.abs(pose.rollDeg) > TURN_MAX_ROLL_DEG) {
    return {
      valid: false,
      message: 'Mantenha a cabeça reta ao virar o rosto.',
      hintKind: 'adjust'
    };
  }

  const eyesCheck = checkEyesOpenForStep('right', pose);
  if (!eyesCheck.open) {
    return {
      valid: false,
      message: 'Mantenha os olhos abertos.',
      hintKind: 'eyes_closed'
    };
  }

  if (pose.sharpness < MIN_CAPTURE_SHARPNESS) {
    return {
      valid: false,
      message: 'Segure um instante para estabilizar a imagem.',
      hintKind: 'adjust'
    };
  }

  return {
    valid: true,
    message: 'Ótimo, mantenha o rosto assim por um instante...',
    hintKind: 'ok'
  };
}

export const LivenessCheck: React.FC<LivenessCheckProps> = ({
  evidence,
  onComplete,
  onReset,
  fullscreenMode = false,
  onExit
}) => {
  const [stage, setStage] = useState<LivenessStage>(evidence ? 'verified' : 'idle');
  const [captured, setCaptured] = useState<CapturedMap>(() =>
    evidence
      ? {
          center: evidence.frontSnapshot
            ? {
                src: evidence.frontSnapshot,
                yawDeg: 0,
                noseYawRatio: 0,
                sharpness: 50,
                eyesOpenScore: 1,
                capturedAt: evidence.completedAt
              }
            : undefined,
          left: evidence.leftSnapshot
            ? {
                src: evidence.leftSnapshot,
                yawDeg: -24,
                noseYawRatio: -0.32,
                sharpness: 50,
                eyesOpenScore: 1,
                capturedAt: evidence.completedAt
              }
            : undefined,
          right: evidence.rightSnapshot
            ? {
                src: evidence.rightSnapshot,
                yawDeg: 24,
                noseYawRatio: 0.32,
                sharpness: 50,
                eyesOpenScore: 1,
                capturedAt: evidence.completedAt
              }
            : undefined
        }
      : {}
  );
  const [currentStep, setCurrentStep] = useState<GuidedStep>('center');
  const [stepProgress, setStepProgress] = useState(0); // 0..1 hold fill for current step
  const [hintText, setHintText] = useState<string>(STEP_META.center.subtitle);
  const [hintKind, setHintKind] = useState<HintKind>('adjust');
  const [startingText, setStartingText] = useState<string>('Abrindo câmera...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'permission' | 'device' | 'timeout' | 'model' | null>(null);
  const [justCapturedStep, setJustCapturedStep] = useState<GuidedStep | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const capturedRef = useRef<CapturedMap>(captured);
  const requestedInitialStepRef = useRef<GuidedStep>('center');
  const prevEvidenceRef = useRef<LivenessEvidence | null>(evidence);
  const autoExitTimerRef = useRef<number | null>(null);
  const onExitRef = useRef<(() => void) | undefined>(onExit);
  const justCompletedSessionRef = useRef(false);

  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  useEffect(() => {
    capturedRef.current = captured;
  }, [captured]);

  // Sync external reset/update without overwriting live angle metadata
  useEffect(() => {
    const hadEvidence = prevEvidenceRef.current !== null;
    prevEvidenceRef.current = evidence;

    if (evidence && stage !== 'active' && stage !== 'starting') {
      setStage('verified');
    } else if (!evidence && hadEvidence && stage === 'verified') {
      setCaptured({});
      capturedRef.current = {};
      setCurrentStep('center');
      setStepProgress(0);
      setStage('idle');
    }
  }, [evidence, stage]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (autoExitTimerRef.current !== null) {
        window.clearTimeout(autoExitTimerRef.current);
        autoExitTimerRef.current = null;
      }
      stopCamera();
    };
  }, [stopCamera]);

  // Auto-return to registration shortly after completing facial verification
  useEffect(() => {
    if (stage !== 'verified' || !fullscreenMode || !justCompletedSessionRef.current) {
      return;
    }
    if (autoExitTimerRef.current !== null) {
      window.clearTimeout(autoExitTimerRef.current);
    }
    autoExitTimerRef.current = window.setTimeout(() => {
      autoExitTimerRef.current = null;
      justCompletedSessionRef.current = false;
      if (!unmountedRef.current && onExitRef.current) {
        onExitRef.current();
      }
    }, 1700);

    return () => {
      if (autoExitTimerRef.current !== null) {
        window.clearTimeout(autoExitTimerRef.current);
        autoExitTimerRef.current = null;
      }
    };
  }, [stage, fullscreenMode]);

  const startCaptureSession = useCallback(
    async (baseSlots: CapturedMap, targetStep?: GuidedStep) => {
      const nextStep = getNextMissingStep(baseSlots, targetStep) || 'center';
      requestedInitialStepRef.current = nextStep;
      setCurrentStep(nextStep);
      setStepProgress(0);
      setErrorMessage(null);
      setErrorKind(null);
      setHintKind('adjust');
      setHintText(STEP_META[nextStep].subtitle);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setErrorKind('device');
        setErrorMessage(
          'Seu navegador não permite acesso à câmera aqui. Abra este link no Safari ou Chrome em conexão segura.'
        );
        setStage('error');
        return;
      }

      stopCamera();
      setStage('starting');
      setStartingText('Abrindo câmera...');

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch (err: unknown) {
        if (unmountedRef.current) return;
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorKind('permission');
          setErrorMessage(
            'A câmera não está liberada. Permita o acesso nas configurações do navegador e tente novamente.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorKind('device');
          setErrorMessage('Nenhuma câmera frontal foi encontrada neste dispositivo.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setErrorKind('device');
          setErrorMessage('A câmera está sendo usada por outro aplicativo. Feche-o e tente novamente.');
        } else {
          setErrorKind('device');
          setErrorMessage('Não foi possível abrir a câmera agora. Verifique as permissões e tente novamente.');
        }
        setStage('error');
        return;
      }

      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setStartingText('Preparando verificação...');

      try {
        await loadFaceLandmarker();
      } catch {
        if (unmountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopCamera();
        setErrorKind('model');
        setErrorMessage(
          'Não foi possível preparar a verificação agora. Verifique sua conexão e tente novamente.'
        );
        setStage('error');
        return;
      }

      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      setStage('active');
    },
    [stopCamera]
  );

  const handleStartFresh = useCallback(() => {
    onReset();
    const empty: CapturedMap = {};
    setCaptured(empty);
    capturedRef.current = empty;
    startCaptureSession(empty, 'center');
  }, [onReset, startCaptureSession]);

  const handleCancel = useCallback(() => {
    stopCamera();
    setStepProgress(0);
    setErrorMessage(null);
    setErrorKind(null);
    if (fullscreenMode && onExit) {
      onExit();
      return;
    }
    const hasAll = Boolean(
      capturedRef.current.center &&
        capturedRef.current.left &&
        capturedRef.current.right &&
        evidence
    );
    setStage(hasAll ? 'verified' : 'idle');
  }, [evidence, fullscreenMode, onExit, stopCamera]);

  // Attach video stream and run real 3D head-pose validation loop
  useEffect(() => {
    if (stage !== 'active') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    video.play().catch(() => {
      // Autoplay fallback handled by playsInline + muted
    });

    if (!analysisCanvasRef.current) {
      analysisCanvasRef.current = document.createElement('canvas');
    }
    const analysisCanvas = analysisCanvasRef.current;
    const analysisCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
    if (!analysisCtx) return;

    let cancelled = false;
    let activeStep: GuidedStep =
      getNextMissingStep(capturedRef.current, requestedInitialStepRef.current) || 'center';
    let stepStartedAt = performance.now();
    let holdAccumMs = 0;
    let lastSampleAt = 0;
    let videoReadyWarmupDone = activeStep !== 'center';
    let warmupUntil = 0;
    let stepCooldownUntil = activeStep === 'center' ? 0 : performance.now() + 450;
    let lastHintAt = 0;
    let bestCandidate: CapturedSlot | null = null;
    let prevNose: { x: number; y: number } | null = null;
    let landmarkerRef: Awaited<ReturnType<typeof loadFaceLandmarker>> | null = null;

    setCurrentStep(activeStep);
    setStepProgress(0);
    setHintKind('adjust');
    setHintText(
      activeStep === 'center'
        ? 'Ajustando foco e iluminação...'
        : STEP_META[activeStep].subtitle
    );

    loadFaceLandmarker()
      .then((lm) => {
        if (!cancelled) landmarkerRef = lm;
      })
      .catch(() => {
        if (!cancelled) {
          stopCamera();
          setErrorKind('model');
          setErrorMessage('Não foi possível iniciar a verificação facial. Tente novamente.');
          setStage('error');
        }
      });

    const updateHint = (
      msg: string,
      kind: HintKind,
      force = false
    ) => {
      const now = performance.now();
      if (force || now - lastHintAt > 220) {
        lastHintAt = now;
        setHintText(msg);
        setHintKind(kind);
      }
    };

    const flashCapture = (step: GuidedStep) => {
      setJustCapturedStep(step);
      window.setTimeout(() => {
        if (!cancelled) setJustCapturedStep(null);
      }, 420);
    };

    const lockCurrentStep = (step: GuidedStep, slot: CapturedSlot) => {
      const nextSlots: CapturedMap = {
        ...capturedRef.current,
        [step]: slot
      };
      capturedRef.current = nextSlots;
      setCaptured(nextSlots);
      flashCapture(step);
      bestCandidate = null;
      holdAccumMs = 0;

      const remaining = getNextMissingStep(nextSlots);
      if (!remaining) {
        const front = nextSlots.center;
        const left = nextSlots.left;
        const right = nextSlots.right;

        // Final safety check: all 3 valid JPEG frames & distinct opposite angles required
        const leftAngleOk =
          Boolean(left) &&
          (left.yawDeg <= -TURN_MIN_YAW_DEG || left.noseYawRatio <= -TURN_MIN_NOSE_RATIO);
        const rightAngleOk =
          Boolean(right) &&
          (right.yawDeg >= TURN_MIN_YAW_DEG || right.noseYawRatio >= TURN_MIN_NOSE_RATIO);
        const oppositeAngleOk =
          Boolean(left && right) &&
          (right.yawDeg - left.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG ||
            right.noseYawRatio - left.noseYawRatio >= TURN_MIN_NOSE_RATIO * 1.8);

        if (
          front &&
          left &&
          right &&
          isValidJpegDataUrl(front.src) &&
          isValidJpegDataUrl(left.src) &&
          isValidJpegDataUrl(right.src) &&
          leftAngleOk &&
          rightAngleOk &&
          oppositeAngleOk
        ) {
          const result: LivenessEvidence = {
            status: 'verified',
            completedAt: new Date().toISOString(),
            method: 'face_detector_guided',
            steps: ['center', 'left', 'right'],
            frontSnapshot: front.src,
            leftSnapshot: left.src,
            rightSnapshot: right.src
          };
          cancelled = true;
          justCompletedSessionRef.current = true;
          stopCamera();
          setStepProgress(1);
          setStage('verified');
          onComplete(result);
          return;
        }

        // If any angle unexpectedly failed final guard, restart from the invalid step
        const fallbackStep: GuidedStep =
          !front || !isValidJpegDataUrl(front.src)
            ? 'center'
            : !left || !isValidJpegDataUrl(left.src) || !leftAngleOk
            ? 'left'
            : 'right';
        const cleaned = { ...nextSlots };
        delete cleaned[fallbackStep];
        capturedRef.current = cleaned;
        setCaptured(cleaned);
        activeStep = fallbackStep;
        setCurrentStep(activeStep);
        setStepProgress(0);
        stepStartedAt = performance.now();
        stepCooldownUntil = performance.now() + 450;
        updateHint(STEP_META[activeStep].subtitle, 'adjust', true);
        return;
      }

      activeStep = remaining;
      setCurrentStep(activeStep);
      setStepProgress(0);
      prevNose = null;
      stepStartedAt = performance.now();
      stepCooldownUntil = performance.now() + 620;
      updateHint(STEP_META[remaining].subtitle, 'adjust', true);
    };

    const tick = (now: number) => {
      if (cancelled || unmountedRef.current) return;

      if (
        landmarkerRef &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        now - lastSampleAt >= SAMPLE_INTERVAL_MS
      ) {
        const dt = lastSampleAt === 0 ? SAMPLE_INTERVAL_MS : Math.min(180, now - lastSampleAt);
        lastSampleAt = now;

        // Start real camera warmup/stabilization ONLY after real video frames are rendering
        if (activeStep === 'center' && !videoReadyWarmupDone) {
          videoReadyWarmupDone = true;
          warmupUntil = now + CENTER_WARMUP_MS;
          stepStartedAt = now;
          updateHint('Ajustando foco e iluminação...', 'adjust', true);
        }

        if (activeStep === 'center' && now < warmupUntil) {
          const secsWarm = Math.max(1, Math.ceil((warmupUntil - now) / 1000));
          setStepProgress(0);
          updateHint(`Estabilizando câmera (${secsWarm}s)...`, 'adjust');
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const activeTimeoutMs = activeStep === 'center' ? STEP_TIMEOUT_MS : STEP_TIMEOUT_LATERAL_MS;
        if (now - stepStartedAt > activeTimeoutMs) {
          // Only trigger timeout error if no valid capture candidate is actively being held
          if (holdAccumMs > 60 && bestCandidate) {
            stepStartedAt = now - activeTimeoutMs + 4000;
          } else {
            cancelled = true;
            stopCamera();
            setErrorKind('timeout');
            setErrorMessage(
              activeStep === 'center'
                ? 'Não conseguimos capturar uma foto frontal nítida. Procure um local iluminado, mantenha o celular firme e tente novamente.'
                : activeStep === 'left'
                ? 'Não detectamos o rosto virado para a esquerda dentro do tempo limite. Tente novamente em local iluminado.'
                : 'Não detectamos o rosto virado para a direita dentro do tempo limite. Tente novamente em local iluminado.'
            );
            setStage('error');
            return;
          }
        }

        // Draw mirrored frame into lightweight analysis canvas so landmarks match preview & saved JPEG 1:1
        const aspect = video.videoHeight / video.videoWidth;
        const targetW = ANALYSIS_MAX_WIDTH;
        const targetH = Math.max(180, Math.round(targetW * aspect));
        if (analysisCanvas.width !== targetW || analysisCanvas.height !== targetH) {
          analysisCanvas.width = targetW;
          analysisCanvas.height = targetH;
        }

        analysisCtx.save();
        analysisCtx.translate(targetW, 0);
        analysisCtx.scale(-1, 1);
        analysisCtx.drawImage(video, 0, 0, targetW, targetH);
        analysisCtx.restore();

        let pose: FacePoseMeasurement;
        try {
          const ts = Math.max(Math.floor(now), lastLandmarkerTimestampMs + 1);
          lastLandmarkerTimestampMs = ts;
          const result = landmarkerRef.detectForVideo(analysisCanvas, ts);
          pose = analyzeMirroredFacePose(result, analysisCtx, targetW, targetH);
        } catch {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        if (now < stepCooldownUntil) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        // Detect sudden movement during frontal capture to prevent motion blur
        let hasCenterMotionShake = false;
        if (activeStep === 'center' && pose.hasValidFace && prevNose) {
          const moveDist = Math.hypot(pose.box.noseX - prevNose.x, pose.box.noseY - prevNose.y);
          if (moveDist > CENTER_MAX_MOTION_DELTA) {
            hasCenterMotionShake = true;
          }
        }
        prevNose = pose.hasValidFace ? { x: pose.box.noseX, y: pose.box.noseY } : null;

        const centerElapsedAfterWarmup =
          activeStep === 'center' && videoReadyWarmupDone
            ? now - warmupUntil
            : 0;
        const centerSharpnessThreshold =
          centerElapsedAfterWarmup > CENTER_FALLBACK_AFTER_MS
            ? CENTER_FALLBACK_SHARPNESS
            : CENTER_MIN_CAPTURE_SHARPNESS;

        const suppressWrongDir = activeStep !== 'center' && now - stepStartedAt < 1200;
        const evalRes = evaluateStepPose(
          activeStep,
          pose,
          capturedRef.current,
          activeStep === 'center' ? centerSharpnessThreshold : undefined,
          suppressWrongDir
        );
        const requiredHold = HOLD_REQUIRED_MS[activeStep];

        if (evalRes.valid && !hasCenterMotionShake) {
          holdAccumMs = Math.min(requiredHold, holdAccumMs + dt);
          if (activeStep === 'center') {
            const secsLeft = Math.max(1, Math.ceil((requiredHold - holdAccumMs) / 1000));
            updateHint(`Mantenha o rosto firme · capturando em ${secsLeft}s`, 'ok');
          } else {
            updateHint(evalRes.message, evalRes.hintKind);
          }

          // Keep the sharpest valid frame with clear open eyes during the steady hold window
          const isBetterCenterCandidate =
            activeStep === 'center' &&
            bestCandidate !== null &&
            pose.sharpness > bestCandidate.sharpness + 1.5 &&
            pose.eyes.opennessScore >= bestCandidate.eyesOpenScore - 0.08;
          const isBetterLateralCandidate =
            activeStep !== 'center' &&
            bestCandidate !== null &&
            pose.eyes.opennessScore >= bestCandidate.eyesOpenScore - 0.04 &&
            (pose.sharpness > bestCandidate.sharpness ||
              (activeStep === 'left' && pose.yawDeg < bestCandidate.yawDeg - 4) ||
              (activeStep === 'right' && pose.yawDeg > bestCandidate.yawDeg + 4));

          if (
            !bestCandidate ||
            isBetterCenterCandidate ||
            isBetterLateralCandidate ||
            pose.eyes.opennessScore > bestCandidate.eyesOpenScore + 0.08
          ) {
            const jpeg =
              activeStep === 'center'
                ? captureVideoFrameAsJpeg(video, 640, 0.82, true, 160000)
                : captureVideoFrameAsJpeg(video, 480, 0.74, true, 95000);
            if (isValidJpegDataUrl(jpeg)) {
              bestCandidate = {
                src: jpeg,
                yawDeg: pose.yawDeg,
                noseYawRatio: pose.noseYawRatio,
                sharpness: pose.sharpness,
                brightness: pose.brightness,
                eyesOpenScore: pose.eyes.opennessScore,
                capturedAt: new Date().toISOString()
              };
            }
          }

          const progress = Math.min(1, holdAccumMs / requiredHold);
          setStepProgress(progress);

          if (holdAccumMs >= requiredHold && bestCandidate) {
            lockCurrentStep(activeStep, bestCandidate);
          }
        } else if (hasCenterMotionShake) {
          holdAccumMs = Math.max(0, holdAccumMs - dt * 1.4);
          setStepProgress(holdAccumMs / requiredHold);
          updateHint('Fique imóvel por um instante para evitar foto tremida.', 'adjust', true);
        } else {
          if (evalRes.hintKind === 'eyes_closed') {
            if (activeStep === 'center') {
              bestCandidate = null;
            }
            const blinkDecay = activeStep === 'center' ? dt * 1.4 : dt * 0.85;
            holdAccumMs = Math.max(0, holdAccumMs - blinkDecay);
            setStepProgress(holdAccumMs / requiredHold);
            updateHint(evalRes.message, evalRes.hintKind, true);
          } else {
            const decay =
              evalRes.hintKind === 'wrong_dir' || evalRes.hintKind === 'error'
                ? dt * 1.0
                : activeStep === 'center'
                ? dt * 0.65
                : dt * 0.4;
            holdAccumMs = Math.max(0, holdAccumMs - decay);
            if (holdAccumMs === 0) {
              bestCandidate = null;
            }
            setStepProgress(holdAccumMs / requiredHold);
            updateHint(evalRes.message, evalRes.hintKind);
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [stage, onComplete, stopCamera]);

  const completedCount = STEP_ORDER.filter((s) => Boolean(captured[s])).length;
  const isAligned = stage === 'active' && hintKind === 'ok';

  // Oval SVG progress stroke matching the vertical oval viewport (viewBox 0 0 100 132)
  const ovalRx = 47;
  const ovalRy = 63;
  // Ramanujan approximation for ellipse perimeter
  const ovalH = Math.pow(ovalRx - ovalRy, 2) / Math.pow(ovalRx + ovalRy, 2);
  const ovalPerimeter = Math.PI * (ovalRx + ovalRy) * (1 + (3 * ovalH) / (10 + Math.sqrt(4 - 3 * ovalH)));
  const ovalDashOffset = ovalPerimeter * (1 - Math.min(1, Math.max(0, stepProgress)));

  // Verified state: brief confirmation with auto-return to registration (no redo button)
  if (stage === 'verified' && evidence && captured.center && captured.left && captured.right) {
    if (fullscreenMode) {
      return (
        <div className="w-full max-w-sm mx-auto flex flex-col items-center justify-center text-center gap-7 py-8 px-2">
          <div className="w-20 h-20 rounded-full bg-white text-[#090B0F] flex items-center justify-center shadow-[0_0_48px_rgba(255,255,255,0.2)]">
            <CheckCircle2 className="w-10 h-10 stroke-[2]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white [text-wrap:balance]">
              Verificação concluída
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs mx-auto">
              Sua identidade foi confirmada. Retornando ao cadastro...
            </p>
          </div>
          {onExit && (
            <button
              type="button"
              onClick={() => {
                if (autoExitTimerRef.current !== null) {
                  window.clearTimeout(autoExitTimerRef.current);
                  autoExitTimerRef.current = null;
                }
                justCompletedSessionRef.current = false;
                onExit();
              }}
              className="w-full min-h-[48px] py-3 px-6 rounded-2xl border border-white/20 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 text-sm font-medium transition-colors active:scale-[0.99] flex items-center justify-center whitespace-nowrap"
            >
              Voltar ao cadastro
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-white text-[#090B0F] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">
            Verificação concluída
          </p>
          <p className="text-xs text-zinc-400">
            Identidade confirmada.
          </p>
        </div>
      </div>
    );
  }

  // Active / Starting camera state — clean, focused, single step indicator
  if (stage === 'active' || stage === 'starting') {
    const activeMeta = STEP_META[currentStep];
    const isCapturingFlash = Boolean(justCapturedStep);
    const isWarmingUp = stage === 'active' && currentStep === 'center' && hintText.startsWith('Estabilizando');
    const stepStatusLabel =
      stage === 'starting'
        ? 'Preparando câmera'
        : isCapturingFlash
        ? 'Ângulo capturado'
        : hintKind === 'eyes_closed'
        ? 'Mantenha os olhos abertos'
        : hintKind === 'wrong_dir'
        ? 'Direção oposta'
        : hintKind === 'error'
        ? 'Ajuste a iluminação'
        : isAligned
        ? stepProgress >= 0.5
          ? 'Verificando...'
          : 'Movimento detectado'
        : currentStep === 'center'
        ? isWarmingUp
          ? 'Estabilizando'
          : 'Enquadre o rosto'
        : 'Aguardando movimento';

    return (
      <div
        className={cn(
          'flex flex-col w-full mx-auto',
          fullscreenMode
            ? 'max-w-md justify-between gap-5 py-1'
            : 'max-w-sm gap-4 rounded-2xl border border-white/15 bg-[#090B0F] p-4 sm:p-5'
        )}
      >
        {/* Single compact top step indicator */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-zinc-200 tabular-nums truncate inline-flex items-center">
              {stage === 'starting' ? (
                'Preparando câmera'
              ) : (
                <>
                  <span>Etapa {activeMeta.stepNumber} de 3</span>
                  <span className="mx-2 text-zinc-600" aria-hidden="true">·</span>
                  <span className="text-white font-semibold inline-flex items-center gap-1">
                    {currentStep === 'left' && <ArrowLeft className="w-3.5 h-3.5 text-zinc-300 shrink-0" aria-hidden="true" />}
                    {activeMeta.shortLabel}
                    {currentStep === 'right' && <ArrowRight className="w-3.5 h-3.5 text-zinc-300 shrink-0" aria-hidden="true" />}
                  </span>
                </>
              )}
            </p>

            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
            {STEP_ORDER.map((stepKey) => {
              const isDone = Boolean(captured[stepKey]);
              const isCurrent = stage === 'active' && currentStep === stepKey && !isDone;
              const widthPct = isDone ? 100 : isCurrent ? Math.round(stepProgress * 100) : 0;

              return (
                <div key={stepKey} className="h-1 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-150 ease-out"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Dominant centered oval camera frame */}
        <div className="relative flex items-center justify-center my-1">
          <div
            className={cn(
              'relative w-full overflow-hidden rounded-[999px] bg-[#0B0D12] border transition-all duration-300',
              fullscreenMode
                ? 'max-w-[290px] sm:max-w-[320px] aspect-[3/4] max-h-[56dvh]'
                : 'max-w-[240px] aspect-[3/4]',
              isCapturingFlash
                ? 'border-white shadow-[0_0_44px_rgba(255,255,255,0.32),0_24px_60px_rgba(0,0,0,0.55)]'
                : isAligned
                ? 'border-white/80 shadow-[0_0_32px_rgba(255,255,255,0.18),0_24px_60px_rgba(0,0,0,0.55)]'
                : 'border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.55)]'
            )}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover -scale-x-100"
            />

            {/* Subtle soft flash when a step is captured */}
            {isCapturingFlash && (
              <div className="absolute inset-0 bg-white/25 pointer-events-none transition-opacity duration-300" />
            )}

            {/* Subtle edge vignette keeping focus centered */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_62%_64%_at_50%_48%,transparent_58%,rgba(6,7,11,0.55)_100%)] pointer-events-none" />

            {/* Oval scanning & progressive verification arc hugging the camera frame */}
            <svg
              viewBox="0 0 100 132"
              className="absolute inset-0 w-full h-full pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <ellipse
                cx="50"
                cy="66"
                rx={ovalRx}
                ry={ovalRy}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1.2"
              />
              {stage === 'active' && !isCapturingFlash && stepProgress <= 0.01 && (
                <ellipse
                  cx="50"
                  cy="66"
                  rx={ovalRx}
                  ry={ovalRy}
                  fill="none"
                  stroke="rgba(255,255,255,0.55)"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeDasharray={`42 ${Math.max(10, ovalPerimeter - 42)}`}
                  transform="rotate(-90 50 66)"
                  className="nexus-oval-scan"
                />
              )}
              {stage === 'active' && (stepProgress > 0.01 || isCapturingFlash) && (
                <ellipse
                  cx="50"
                  cy="66"
                  rx={ovalRx}
                  ry={ovalRy}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray={ovalPerimeter}
                  strokeDashoffset={isCapturingFlash ? 0 : ovalDashOffset}
                  transform="rotate(-90 50 66)"
                  className="transition-[stroke-dashoffset] duration-150 ease-out"
                />
              )}
            </svg>

            {/* Discreet captured confirmation badge inside bottom of oval frame */}
            {stage === 'active' && isCapturingFlash && (
              <div className="absolute inset-x-0 bottom-0 pt-10 pb-5 px-6 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex flex-col items-center justify-end gap-1.5 pointer-events-none">
                <div className="w-8 h-8 rounded-full bg-white text-[#090B0F] flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.45)]">
                  <CheckCircle2 className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-white leading-tight text-center">
                  Ângulo capturado
                </span>
              </div>
            )}

            {/* Animated directional cue inside bottom of oval frame on lateral steps */}
            {stage === 'active' &&
              !isCapturingFlash &&
              (currentStep === 'left' || currentStep === 'right') &&
              hintKind !== 'eyes_closed' && (
                <div className="absolute inset-x-0 bottom-0 pt-10 pb-4 sm:pb-5 px-6 bg-gradient-to-t from-black/82 via-black/45 to-transparent flex flex-col items-center justify-end gap-1.5 pointer-events-none">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors duration-200',
                      isAligned
                        ? 'bg-white/25 border-white/75 text-white shadow-[0_0_18px_rgba(255,255,255,0.28)]'
                        : 'bg-white/12 border-white/25 text-zinc-100',
                      !isAligned && (currentStep === 'left' ? 'nexus-nudge-left' : 'nexus-nudge-right')
                    )}
                  >
                    {currentStep === 'left' ? (
                      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-[11px] sm:text-xs font-medium text-zinc-100 leading-tight text-center max-w-[162px]">
                    {isAligned
                      ? stepProgress >= 0.5
                        ? 'Verificando...'
                        : 'Movimento detectado'
                      : currentStep === 'left'
                      ? 'Vire o rosto para a esquerda'
                      : 'Vire o rosto para a direita'}
                  </span>
                </div>
              )}

            {/* Discreet eye-open prompt inside frame when needed */}
            {stage === 'active' && !isCapturingFlash && hintKind === 'eyes_closed' && (
              <div className="absolute inset-x-0 bottom-0 pt-10 pb-5 px-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-center gap-1.5 text-xs font-medium text-white pointer-events-none">
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Mantenha os olhos abertos</span>
              </div>
            )}

            {stage === 'starting' && (
              <div className="absolute inset-0 bg-[#080A0F]/90 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <Loader2 className="w-7 h-7 text-zinc-100 animate-spin" />
                <p className="text-xs font-medium text-zinc-300">{startingText}</p>
              </div>
            )}
          </div>
        </div>

        {/* Clean single guidance block with live stage status */}
        <div className="text-center space-y-1.5 px-2 min-h-[72px] flex flex-col justify-center">
          <p
            className={cn(
              'text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors',
              isCapturingFlash || isAligned ? 'text-white' : 'text-zinc-400'
            )}
          >
            {stepStatusLabel}
          </p>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-white [text-wrap:balance]">
            {stage === 'starting' ? 'Aguarde um instante' : activeMeta.title}
          </h2>
          <p
            className={cn(
              'text-xs sm:text-sm leading-relaxed max-w-xs mx-auto transition-colors',
              isCapturingFlash || hintKind === 'ok'
                ? 'text-white font-medium'
                : hintKind === 'eyes_closed' || hintKind === 'wrong_dir'
                ? 'text-zinc-100'
                : 'text-zinc-400'
            )}
          >
            {stage === 'starting'
              ? 'Liberando o vídeo frontal para iniciar.'
              : isCapturingFlash
              ? 'Avançando para a próxima etapa...'
              : hintText}
          </p>
        </div>
      </div>
    );
  }

  // Error state — calm, clear recovery
  if (stage === 'error') {
    return (
      <div
        className={cn(
          'w-full mx-auto flex flex-col items-center text-center gap-6',
          fullscreenMode
            ? 'max-w-sm py-8 px-2'
            : 'max-w-sm rounded-2xl border border-white/15 bg-white/[0.03] p-5'
        )}
      >
        <div className="w-16 h-16 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center text-zinc-100">
          <AlertCircle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-white [text-wrap:balance]">
            {errorKind === 'permission'
              ? 'Permissão da câmera necessária'
              : errorKind === 'model'
              ? 'Não foi possível preparar a verificação'
              : errorKind === 'timeout'
              ? 'Não conseguimos confirmar agora'
              : 'Não foi possível abrir a câmera'}
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed max-w-xs mx-auto">
            {errorMessage}
          </p>
          {completedCount > 0 && (
            <p className="text-xs text-zinc-500 pt-1 tabular-nums">
              {completedCount} de 3 etapas já confirmadas
            </p>
          )}
        </div>

        <div className="w-full space-y-2.5">
          <button
            type="button"
            onClick={() => startCaptureSession(capturedRef.current)}
            className="w-full min-h-[50px] py-3.5 px-6 rounded-2xl bg-white hover:bg-zinc-200 text-[#090B0F] text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            {completedCount > 0 ? 'Continuar verificação' : 'Tentar novamente'}
          </button>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={handleStartFresh}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              Recomeçar do início
            </button>
          )}

          {fullscreenMode && onExit && (
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
            >
              Voltar ao cadastro
            </button>
          )}
        </div>
      </div>
    );
  }

  // Idle state — clean, focused bank-app entry with zero duplicate step cards
  return (
    <div
      className={cn(
        'w-full mx-auto flex flex-col items-center text-center',
        fullscreenMode
          ? 'max-w-sm gap-7 py-6 px-2'
          : 'max-w-sm gap-5 rounded-2xl border border-white/15 bg-white/[0.03] p-5'
      )}
    >
      {/* Centered oval silhouette guide */}
      <div
        className={cn(
          'rounded-[999px] border border-dashed border-white/30 bg-white/[0.02] flex flex-col items-center justify-center gap-3',
          fullscreenMode ? 'w-48 h-64 sm:w-52 sm:h-68' : 'w-32 h-42'
        )}
      >
        <ScanFace className={cn('text-zinc-100 stroke-[1.5]', fullscreenMode ? 'w-12 h-12' : 'w-9 h-9')} />
        {fullscreenMode && (
          <span className="text-xs font-medium text-zinc-400 px-5 leading-snug">
            Seu rosto aparecerá aqui
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white [text-wrap:balance]">
          Confirme sua identidade
        </h2>
        <p className="text-sm text-zinc-400 leading-relaxed max-w-xs mx-auto">
          Em local iluminado, sem óculos escuros ou boné, vire o rosto com naturalidade mantendo os olhos abertos.
        </p>
        <p className="text-xs text-zinc-500 pt-0.5 tabular-nums">
          {completedCount > 0 && completedCount < 3
            ? `${completedCount} de 3 etapas concluídas`
            : 'Frente · Esquerda · Direita'}
        </p>
      </div>

      <div className="w-full space-y-2.5 pt-1">
        <button
          type="button"
          onClick={() =>
            completedCount > 0 ? startCaptureSession(capturedRef.current) : handleStartFresh()
          }
          className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-gradient-to-b from-white to-[#E4E4E7] hover:brightness-105 text-[#090B0F] active:scale-[0.99] text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-[0_12px_32px_rgba(255,255,255,0.12)] whitespace-nowrap"
        >
          <Camera className="w-4.5 h-4.5 shrink-0" />
          {completedCount > 0 && completedCount < 3
            ? 'Continuar verificação'
            : 'Iniciar câmera'}
        </button>

        {fullscreenMode && onExit && (
          <button
            type="button"
            onClick={onExit}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
          >
            Voltar ao cadastro
          </button>
        )}
      </div>

      <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Verificação segura com seus dados protegidos</span>
      </p>
    </div>
  );
};
