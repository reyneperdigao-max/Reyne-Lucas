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
  Lock,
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
const ANALYSIS_MAX_WIDTH = 320;
const SAMPLE_INTERVAL_MS = 85;
// MediaPipe's cached VIDEO FaceLandmarker requires strictly increasing timestamps across sessions
let lastLandmarkerTimestampMs = 0;

// Real head-pose validation thresholds (mirrored screen space: left < 0, right > 0)
const CENTER_MAX_YAW_DEG = 10;
const CENTER_MAX_NOSE_RATIO = 0.14;
const CENTER_MAX_PITCH_DEG = 16;
const CENTER_MAX_ROLL_DEG = 16;

const TURN_MIN_YAW_DEG = 18;
const TURN_MIN_DELTA_YAW_DEG = 16;
const TURN_MIN_NOSE_RATIO = 0.22;
const TURN_MIN_DELTA_NOSE_RATIO = 0.17;
const OPPOSITE_MIN_SEPARATION_DEG = 30;
const TURN_MAX_PITCH_DEG = 24;
const TURN_MAX_ROLL_DEG = 24;

const MIN_LIGHT_BRIGHTNESS = 36;
const MAX_LIGHT_BRIGHTNESS = 242;
const MIN_CAPTURE_SHARPNESS = 14;

// Strict eye-openness thresholds (dual check: aspect-corrected EAR + MediaPipe eyeBlink blendshapes)
const CENTER_MIN_EAR = 0.20;
const CENTER_MAX_BLINK = 0.40;
const CENTER_MIN_EYE_SPAN_PX = 10;

const TURN_MIN_VISIBLE_EAR = 0.185;
const TURN_MAX_MIN_BLINK = 0.42;
const TURN_MAX_VISIBLE_BLINK = 0.52;
const TURN_MIN_EYE_SPAN_PX = 8;

const HOLD_REQUIRED_MS: Record<GuidedStep, number> = {
  center: 520,
  left: 420,
  right: 420
};

const STEP_META: Record<
  GuidedStep,
  {
    stepNumber: string;
    shortLabel: string;
    title: string;
    subtitle: string;
    targetBadge: string;
  }
> = {
  center: {
    stepNumber: '1',
    shortLabel: 'Frente',
    title: 'Olhe de frente para a câmera',
    subtitle: 'Centralize o rosto na moldura e aguarde a captura nítida.',
    targetBadge: 'Centro (0°)'
  },
  left: {
    stepNumber: '2',
    shortLabel: 'Esquerda',
    title: 'Vire o rosto para a esquerda',
    subtitle: 'Gire a cabeça em direção à seta esquerda (←) e segure um instante.',
    targetBadge: 'Esquerda (←)'
  },
  right: {
    stepNumber: '3',
    shortLabel: 'Direita',
    title: 'Vire o rosto para a direita',
    subtitle: 'Gire a cabeça em direção à seta direita (→) e segure um instante.',
    targetBadge: 'Direita (→)'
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
  slots: CapturedMap
): {
  valid: boolean;
  message: string;
  hintKind: HintKind;
} {
  if (pose.faceCount === 0 || !pose.hasValidFace) {
    return {
      valid: false,
      message: 'Nenhum rosto detectado. Posicione seu rosto dentro da moldura.',
      hintKind: 'adjust'
    };
  }

  if (pose.faceCount > 1) {
    return {
      valid: false,
      message: 'Mais de um rosto na câmera. Faça a captura sozinho(a).',
      hintKind: 'error'
    };
  }

  if (pose.brightness < MIN_LIGHT_BRIGHTNESS) {
    return {
      valid: false,
      message: 'Ambiente muito escuro. Procure um local mais iluminado.',
      hintKind: 'error'
    };
  }

  if (pose.brightness > MAX_LIGHT_BRIGHTNESS) {
    return {
      valid: false,
      message: 'Luz muito forte na câmera. Ajuste o ângulo para evitar reflexo.',
      hintKind: 'adjust'
    };
  }

  const minWidth = step === 'center' ? 0.22 : 0.16;
  if (pose.box.width < minWidth) {
    return {
      valid: false,
      message: 'Aproxime um pouco mais o rosto da câmera.',
      hintKind: 'adjust'
    };
  }
  if (pose.box.width > 0.84) {
    return {
      valid: false,
      message: 'Afaste um pouco o rosto para caber inteiro na moldura.',
      hintKind: 'adjust'
    };
  }

  if (pose.box.noseX < 0.1 || pose.box.noseX > 0.9 || pose.box.noseY < 0.1 || pose.box.noseY > 0.9) {
    return {
      valid: false,
      message: 'Mantenha o rosto centralizado dentro da moldura.',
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
        message: 'Centralize o rosto no meio da moldura.',
        hintKind: 'adjust'
      };
    }
    if (Math.abs(pose.yawDeg) > CENTER_MAX_YAW_DEG || Math.abs(pose.noseYawRatio) > CENTER_MAX_NOSE_RATIO) {
      return {
        valid: false,
        message: 'Olhe reto para a câmera (sem virar para os lados).',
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
        message: 'Mantenha a cabeça reta (sem inclinar para o ombro).',
        hintKind: 'adjust'
      };
    }
    const eyesCheck = checkEyesOpenForStep('center', pose);
    if (!eyesCheck.open) {
      return {
        valid: false,
        message: 'Mantenha os olhos abertos',
        hintKind: 'eyes_closed'
      };
    }
    if (pose.sharpness < MIN_CAPTURE_SHARPNESS) {
      return {
        valid: false,
        message: 'Fique imóvel por um instante para focar a imagem.',
        hintKind: 'adjust'
      };
    }
    return {
      valid: true,
      message: 'Rosto alinhado! Segure firme...',
      hintKind: 'ok'
    };
  }

  if (step === 'left') {
    if (pose.yawDeg > 10 || pose.noseYawRatio > 0.12) {
      return {
        valid: false,
        message: 'Você virou para a direita. Vire para a ESQUERDA (←).',
        hintKind: 'wrong_dir'
      };
    }

    const deltaYaw = pose.yawDeg - baselineYaw;
    const deltaRatio = pose.noseYawRatio - baselineRatio;
    const rightSlot = slots.right;
    const hasRightSep = !rightSlot || rightSlot.yawDeg - pose.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG;

    if (
      pose.yawDeg > -TURN_MIN_YAW_DEG ||
      deltaYaw > -TURN_MIN_DELTA_YAW_DEG ||
      pose.noseYawRatio > -TURN_MIN_NOSE_RATIO ||
      deltaRatio > -TURN_MIN_DELTA_NOSE_RATIO ||
      !hasRightSep
    ) {
      if (pose.yawDeg <= -10) {
        return {
          valid: false,
          message: 'Quase lá! Vire um pouco mais para a esquerda (←).',
          hintKind: 'adjust'
        };
      }
      return {
        valid: false,
        message: 'Vire o rosto para a esquerda seguindo a seta (←).',
        hintKind: 'adjust'
      };
    }

    if (Math.abs(pose.pitchDeg) > TURN_MAX_PITCH_DEG || Math.abs(pose.rollDeg) > TURN_MAX_ROLL_DEG) {
      return {
        valid: false,
        message: 'Mantenha o rosto na altura dos olhos ao virar para a esquerda.',
        hintKind: 'adjust'
      };
    }

    const eyesCheck = checkEyesOpenForStep('left', pose);
    if (!eyesCheck.open) {
      return {
        valid: false,
        message: 'Mantenha os olhos abertos',
        hintKind: 'eyes_closed'
      };
    }

    if (pose.sharpness < MIN_CAPTURE_SHARPNESS) {
      return {
        valid: false,
        message: 'Segure parado na esquerda para capturar com nitidez...',
        hintKind: 'adjust'
      };
    }

    return {
      valid: true,
      message: 'Esquerda validada! Segure um instante...',
      hintKind: 'ok'
    };
  }

  // step === 'right'
  if (pose.yawDeg < -10 || pose.noseYawRatio < -0.12) {
    return {
      valid: false,
      message: 'Você virou para a esquerda. Vire para a DIREITA (→).',
      hintKind: 'wrong_dir'
    };
  }

  const deltaYaw = pose.yawDeg - baselineYaw;
  const deltaRatio = pose.noseYawRatio - baselineRatio;
  const leftSlot = slots.left;
  const hasLeftSep = !leftSlot || pose.yawDeg - leftSlot.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG;

  if (
    pose.yawDeg < TURN_MIN_YAW_DEG ||
    deltaYaw < TURN_MIN_DELTA_YAW_DEG ||
    pose.noseYawRatio < TURN_MIN_NOSE_RATIO ||
    deltaRatio < TURN_MIN_DELTA_NOSE_RATIO ||
    !hasLeftSep
  ) {
    if (pose.yawDeg >= 10) {
      return {
        valid: false,
        message: 'Quase lá! Vire um pouco mais para a direita (→).',
        hintKind: 'adjust'
      };
    }
    return {
      valid: false,
      message: 'Vire o rosto para a direita seguindo a seta (→).',
      hintKind: 'adjust'
    };
  }

  if (Math.abs(pose.pitchDeg) > TURN_MAX_PITCH_DEG || Math.abs(pose.rollDeg) > TURN_MAX_ROLL_DEG) {
    return {
      valid: false,
      message: 'Mantenha o rosto na altura dos olhos ao virar para a direita.',
      hintKind: 'adjust'
    };
  }

  const eyesCheck = checkEyesOpenForStep('right', pose);
  if (!eyesCheck.open) {
    return {
      valid: false,
      message: 'Mantenha os olhos abertos',
      hintKind: 'eyes_closed'
    };
  }

  if (pose.sharpness < MIN_CAPTURE_SHARPNESS) {
    return {
      valid: false,
      message: 'Segure parado na direita para capturar com nitidez...',
      hintKind: 'adjust'
    };
  }

  return {
    valid: true,
    message: 'Direita validada! Segure um instante...',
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
  const [liveYawDeg, setLiveYawDeg] = useState(0);
  const [hasLiveFace, setHasLiveFace] = useState(false);
  const [hintText, setHintText] = useState<string>('Prepare-se em um ambiente bem iluminado.');
  const [hintKind, setHintKind] = useState<HintKind>('adjust');
  const [startingText, setStartingText] = useState<string>('Preparando verificação facial...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'permission' | 'device' | 'timeout' | 'model' | null>(null);
  const [justCapturedStep, setJustCapturedStep] = useState<GuidedStep | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const capturedRef = useRef<CapturedMap>(captured);
  const requestedInitialStepRef = useRef<GuidedStep>('center');
  const prevEvidenceRef = useRef<LivenessEvidence | null>(evidence);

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
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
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
      stopCamera();
    };
  }, [stopCamera]);

  const startCaptureSession = useCallback(
    async (baseSlots: CapturedMap, targetStep?: GuidedStep) => {
      const nextStep = getNextMissingStep(baseSlots, targetStep) || 'center';
      requestedInitialStepRef.current = nextStep;
      setCurrentStep(nextStep);
      setStepProgress(0);
      setLiveYawDeg(0);
      setHasLiveFace(false);
      setElapsedSeconds(0);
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
          'Seu navegador não permite acesso à câmera aqui. Abra este link no Safari (iPhone) ou Chrome (Android) em conexão segura.'
        );
        setStage('error');
        return;
      }

      stopCamera();
      setStage('starting');
      setStartingText('Abrindo câmera frontal...');

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 640 },
            height: { ideal: 480 }
          },
          audio: false
        });
      } catch (err: unknown) {
        if (unmountedRef.current) return;
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorKind('permission');
          setErrorMessage(
            'Permissão da câmera negada. Libere o acesso à câmera nas configurações do navegador e toque em tentar novamente.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorKind('device');
          setErrorMessage('Nenhuma câmera frontal foi encontrada neste dispositivo.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setErrorKind('device');
          setErrorMessage('A câmera está sendo usada por outro aplicativo. Feche-o e tente novamente.');
        } else {
          setErrorKind('device');
          setErrorMessage('Não foi possível abrir a câmera. Verifique as permissões e tente novamente.');
        }
        setStage('error');
        return;
      }

      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setStartingText('Carregando validação facial de precisão...');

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
          'Não foi possível carregar o validador facial 3D agora. Verifique sua conexão com a internet e toque em Tentar Novamente.'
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

  const handleRetakeSingleStep = useCallback(
    (step: GuidedStep) => {
      // Immediately clear parent verified evidence so form submit cannot proceed with incomplete angles
      onReset();
      const updated: CapturedMap = { ...capturedRef.current };
      delete updated[step];
      setCaptured(updated);
      capturedRef.current = updated;
      startCaptureSession(updated, step);
    },
    [onReset, startCaptureSession]
  );

  const handleCancel = useCallback(() => {
    stopCamera();
    const hasAll = Boolean(
      capturedRef.current.center &&
        capturedRef.current.left &&
        capturedRef.current.right &&
        evidence
    );
    setStage(hasAll ? 'verified' : 'idle');
    setStepProgress(0);
    setLiveYawDeg(0);
    setHasLiveFace(false);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setErrorKind(null);
  }, [evidence, stopCamera]);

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
    let stepCooldownUntil = performance.now() + 300;
    let lastHintAt = 0;
    let lastUiUpdateAt = 0;
    let smoothedYaw = 0;
    let bestCandidate: CapturedSlot | null = null;
    let landmarkerRef: Awaited<ReturnType<typeof loadFaceLandmarker>> | null = null;

    setCurrentStep(activeStep);
    setStepProgress(0);
    setHintKind('adjust');
    setHintText(STEP_META[activeStep].subtitle);

    loadFaceLandmarker()
      .then((lm) => {
        if (!cancelled) landmarkerRef = lm;
      })
      .catch(() => {
        if (!cancelled) {
          stopCamera();
          setErrorKind('model');
          setErrorMessage('Falha ao inicializar o detector facial. Tente novamente.');
          setStage('error');
        }
      });

    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const updateHint = (
      msg: string,
      kind: HintKind,
      force = false
    ) => {
      const now = performance.now();
      if (force || now - lastHintAt > 200) {
        lastHintAt = now;
        setHintText(msg);
        setHintKind(kind);
      }
    };

    const flashCapture = (step: GuidedStep) => {
      setJustCapturedStep(step);
      window.setTimeout(() => {
        if (!cancelled) setJustCapturedStep(null);
      }, 280);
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

        // Final safety check: all 3 valid JPEG frames & distinct angles required
        if (
          front &&
          left &&
          right &&
          isValidJpegDataUrl(front.src) &&
          isValidJpegDataUrl(left.src) &&
          isValidJpegDataUrl(right.src) &&
          left.yawDeg <= -TURN_MIN_YAW_DEG &&
          right.yawDeg >= TURN_MIN_YAW_DEG &&
          right.yawDeg - left.yawDeg >= OPPOSITE_MIN_SEPARATION_DEG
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
            : !left || !isValidJpegDataUrl(left.src) || left.yawDeg > -TURN_MIN_YAW_DEG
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
      stepStartedAt = performance.now();
      stepCooldownUntil = performance.now() + 650;
      updateHint(
        remaining === 'left'
          ? 'Frente capturada! Agora vire para a ESQUERDA (←).'
          : remaining === 'right'
          ? 'Agora vire para a DIREITA (→).'
          : 'Olhe de frente para a câmera.',
        'adjust',
        true
      );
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

        if (now - stepStartedAt > STEP_TIMEOUT_MS) {
          cancelled = true;
          stopCamera();
          setErrorKind('timeout');
          setErrorMessage(
            activeStep === 'center'
              ? 'Não conseguimos confirmar seu rosto de frente a tempo. Posicione-o no centro em local iluminado e tente novamente.'
              : activeStep === 'left'
              ? 'Não conseguimos confirmar o movimento para a esquerda. Vire o rosto de forma visível para o lado esquerdo (←) e tente novamente.'
              : 'Não conseguimos confirmar o movimento para a direita. Vire o rosto de forma visível para o lado direito (→) e tente novamente.'
          );
          setStage('error');
          return;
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

        if (pose.hasValidFace) {
          smoothedYaw = smoothedYaw * 0.45 + pose.yawDeg * 0.55;
        } else {
          smoothedYaw = smoothedYaw * 0.7;
        }

        if (now - lastUiUpdateAt > 65) {
          lastUiUpdateAt = now;
          setLiveYawDeg(smoothedYaw);
          setHasLiveFace(pose.hasValidFace);
        }

        if (now < stepCooldownUntil) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const evalRes = evaluateStepPose(activeStep, pose, capturedRef.current);
        const requiredHold = HOLD_REQUIRED_MS[activeStep];

        if (evalRes.valid) {
          holdAccumMs = Math.min(requiredHold, holdAccumMs + dt);
          updateHint(evalRes.message, evalRes.hintKind);

          // Keep the sharpest valid frame with the clearest open eyes during the steady hold window
          if (
            !bestCandidate ||
            pose.eyes.opennessScore > bestCandidate.eyesOpenScore + 0.08 ||
            (pose.eyes.opennessScore >= bestCandidate.eyesOpenScore - 0.04 &&
              (pose.sharpness > bestCandidate.sharpness ||
                (activeStep === 'left' && pose.yawDeg < bestCandidate.yawDeg - 4) ||
                (activeStep === 'right' && pose.yawDeg > bestCandidate.yawDeg + 4)))
          ) {
            const jpeg = captureVideoFrameAsJpeg(video, 360, 0.64, true, 75000);
            if (isValidJpegDataUrl(jpeg)) {
              bestCandidate = {
                src: jpeg,
                yawDeg: pose.yawDeg,
                noseYawRatio: pose.noseYawRatio,
                sharpness: pose.sharpness,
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
        } else {
          if (evalRes.hintKind === 'eyes_closed') {
            // Immediately discard any candidate frame and pause hold progress whenever eyes close or confidence drops
            bestCandidate = null;
            holdAccumMs = Math.max(0, holdAccumMs - dt * 1.8);
            setStepProgress(holdAccumMs / requiredHold);
            updateHint(evalRes.message, evalRes.hintKind, true);
          } else {
            // Decay slowly on minor wobble, faster on wrong direction or missing face
            const decay = evalRes.hintKind === 'wrong_dir' || evalRes.hintKind === 'error' ? dt * 1.4 : dt * 0.65;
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
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [stage, onComplete, stopCamera]);

  const completedCount = STEP_ORDER.filter((s) => Boolean(captured[s])).length;
  const totalProgressPercent = Math.round(
    ((completedCount + (stage === 'active' ? stepProgress : 0)) / STEP_ORDER.length) * 100
  );

  // Silver SVG progress ring
  const ringRadius = 47;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, totalProgressPercent / 100));

  // Yaw gauge position mapped from [-40°, +40°] to [4%, 96%]
  const gaugeDotPercent = Math.max(4, Math.min(96, 50 + (liveYawDeg / 40) * 46));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderCaptureSlots = (allowRetake: boolean) => (
    <div className="grid grid-cols-3 gap-2.5">
      {STEP_ORDER.map((stepKey) => {
        const slot = captured[stepKey];
        const isCurrent = stage === 'active' && currentStep === stepKey && !slot;

        return (
          <div
            key={stepKey}
            className={cn(
              'rounded-xl overflow-hidden border transition-all bg-[#07080C] flex flex-col',
              slot
                ? 'border-white/35 bg-white/[0.04]'
                : isCurrent
                ? 'border-white/60 ring-1 ring-white/25'
                : 'border-white/10'
            )}
          >
            <div className="relative py-3 px-1.5 w-full flex flex-col items-center justify-center gap-1.5">
              {slot ? (
                <>
                  <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_16px_rgba(255,255,255,0.2)]">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-100">
                    Validado
                  </span>
                </>
              ) : (
                <>
                  <div className="w-7 h-7 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center text-zinc-400">
                    {stepKey === 'center' && <ScanFace className={cn('w-4 h-4', isCurrent && 'text-white')} />}
                    {stepKey === 'left' && <ArrowLeft className={cn('w-4 h-4', isCurrent && 'text-white')} />}
                    {stepKey === 'right' && <ArrowRight className={cn('w-4 h-4', isCurrent && 'text-white')} />}
                  </div>
                  <span className={cn('text-[9px] font-semibold uppercase tracking-wider', isCurrent ? 'text-zinc-200' : 'text-zinc-600')}>
                    {isCurrent ? 'Aguardando' : 'Pendente'}
                  </span>
                </>
              )}
            </div>

            <div className="px-1.5 py-2 flex flex-col items-center justify-center gap-1.5 border-t border-white/[0.08] flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-100 leading-none whitespace-nowrap">
                {STEP_META[stepKey].shortLabel}
              </span>
              {slot && allowRetake && (
                <button
                  type="button"
                  onClick={() => handleRetakeSingleStep(stepKey)}
                  title={`Refazer ${STEP_META[stepKey].shortLabel}`}
                  className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-[9px] font-semibold uppercase tracking-wide text-zinc-300 hover:text-white transition-colors inline-flex items-center justify-center gap-1 leading-none whitespace-nowrap"
                >
                  <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                  Refazer
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  // Verified state: clean discreet confirmation without exposing captured photos or technical details
  if (stage === 'verified' && evidence && captured.center && captured.left && captured.right) {
    if (fullscreenMode) {
      return (
        <div className="flex flex-col items-center justify-center text-center gap-6 py-8 px-4">
          <div className="w-20 h-20 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_40px_rgba(255,255,255,0.22)]">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2 max-w-sm">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Verificação facial concluída
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Os 3 ângulos do rosto foram confirmados com sucesso. Toque abaixo para voltar ao cadastro e finalizar o envio.
            </p>
          </div>
          <div className="w-full max-w-sm space-y-2.5 pt-2">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="w-full py-4 px-5 rounded-2xl bg-white hover:bg-zinc-200 text-black text-sm font-bold transition-all active:scale-[0.99] flex items-center justify-center gap-2 shadow-[0_12px_32px_rgba(255,255,255,0.18)]"
              >
                <CheckCircle2 className="w-4.5 h-4.5" />
                Voltar ao cadastro
              </button>
            )}
            <button
              type="button"
              onClick={handleStartFresh}
              className="w-full py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-zinc-200 transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Refazer verificação
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-white/25 bg-white/[0.04] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(255,255,255,0.2)]">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-[0.14em] text-white">
                Verificação facial concluída
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
                Etapa concluída.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartFresh}
            className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/20 text-[11px] font-bold text-zinc-100 hover:text-white transition-colors flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Refazer
          </button>
        </div>
      </div>
    );
  }

  // Active / Starting camera state
  if (stage === 'active' || stage === 'starting') {
    const activeMeta = STEP_META[currentStep];
    return (
      <div
        className={cn(
          'space-y-4',
          fullscreenMode
            ? 'w-full max-w-md mx-auto'
            : 'rounded-2xl border border-white/25 bg-[#090B0F] p-4 sm:p-5 shadow-[0_18px_50px_rgba(0,0,0,0.65)]'
        )}
      >
        {/* Top live status row */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-200">
            <span>
              {stage === 'starting'
                ? 'Preparando câmera'
                : `Etapa ${activeMeta.stepNumber} de 3 · ${formatTimer(elapsedSeconds)}`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] font-semibold text-zinc-200 hover:text-white flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Cancelar
          </button>
        </div>

        {/* Stepper progress bars */}
        <div className="grid grid-cols-3 gap-2">
          {STEP_ORDER.map((stepKey) => {
            const isDone = Boolean(captured[stepKey]);
            const isCurrent = stage === 'active' && currentStep === stepKey && !isDone;
            const fillPercent = isDone ? 100 : isCurrent ? Math.round(stepProgress * 100) : 0;

            return (
              <div key={stepKey} className="space-y-1.5">
                <div className="h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-150 ease-out',
                      isDone ? 'bg-white' : 'bg-zinc-200'
                    )}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider">
                  {isDone ? (
                    <Lock className="w-3 h-3 text-white shrink-0" />
                  ) : (
                    <span className={cn(isCurrent ? 'text-white' : 'text-zinc-500')}>
                      {STEP_META[stepKey].stepNumber}.
                    </span>
                  )}
                  <span className={cn(isDone || isCurrent ? 'text-white' : 'text-zinc-500')}>
                    {STEP_META[stepKey].shortLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Camera Viewport with Silver Ring Progress */}
        <div
          className={cn(
            'relative mx-auto w-full rounded-[32px] overflow-hidden bg-black border border-white/25',
            fullscreenMode ? 'max-w-[360px] aspect-[3/4] max-h-[52dvh]' : 'max-w-[300px] aspect-[3/4] sm:aspect-square'
          )}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover -scale-x-100"
          />

          {/* Capture flash feedback (silver-white) */}
          {justCapturedStep && (
            <div className="absolute inset-0 bg-white/30 pointer-events-none transition-opacity" />
          )}

          {/* Subtle dark vignette with centered oval cutout */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_56%_68%_at_50%_47%,transparent_58%,rgba(7,8,11,0.82)_100%)] pointer-events-none" />

          {/* Animated SVG progress frame */}
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none p-3"
          >
            <circle
              cx="50"
              cy="50"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.6"
              strokeDasharray="3 3"
            />
            <circle
              cx="50"
              cy="50"
              r={ringRadius}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 50 50)"
              className="transition-all duration-150 ease-out"
            />
          </svg>

          {/* Current Direction Badge */}
          {stage === 'active' && (
            <div className="absolute top-3.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 border border-white/25 text-white flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider pointer-events-none whitespace-nowrap">
              {currentStep === 'left' && <ArrowLeft className="w-3.5 h-3.5" />}
              {currentStep === 'center' && <ScanFace className="w-3.5 h-3.5" />}
              <span>{activeMeta.targetBadge}</span>
              {currentStep === 'right' && <ArrowRight className="w-3.5 h-3.5" />}
            </div>
          )}

          {/* Directional Guide Arrows */}
          {stage === 'active' && currentStep === 'left' && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.65)] animate-pulse pointer-events-none">
              <ArrowLeft className="w-5 h-5" />
            </div>
          )}
          {stage === 'active' && currentStep === 'right' && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.65)] animate-pulse pointer-events-none">
              <ArrowRight className="w-5 h-5" />
            </div>
          )}

          {/* Discreet Eye-Open Warning Overlay */}
          {stage === 'active' && hintKind === 'eyes_closed' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/82 border border-white/35 text-zinc-100 flex items-center gap-1.5 text-[10px] font-bold tracking-wide pointer-events-none whitespace-nowrap shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
              <EyeOff className="w-3.5 h-3.5 text-white shrink-0" />
              <span>Mantenha os olhos abertos</span>
            </div>
          )}

          {stage === 'starting' && (
            <div className="absolute inset-0 bg-[#07080B]/92 flex flex-col items-center justify-center gap-3 p-5 text-center">
              <Loader2 className="w-8 h-8 text-white animate-spin" />
              <p className="text-xs font-semibold text-zinc-200">{startingText}</p>
            </div>
          )}
        </div>

        {/* Live Head Yaw Angle Gauge */}
        {stage === 'active' && (
          <div className="space-y-1.5 px-1">
            <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-400">
              <span className={cn(currentStep === 'left' && 'text-white font-bold')}>← Esquerda</span>
              <span className="tabular-nums text-zinc-200">
                {hasLiveFace ? `Ângulo: ${liveYawDeg > 0 ? '+' : ''}${Math.round(liveYawDeg)}°` : 'Sem rosto'}
              </span>
              <span className={cn(currentStep === 'right' && 'text-white font-bold')}>Direita →</span>
            </div>
            <div className="relative h-2 rounded-full bg-white/[0.08] border border-white/[0.12] overflow-hidden">
              {/* Target Zone highlight */}
              {currentStep === 'center' && (
                <div className="absolute top-0 bottom-0 left-[38%] right-[38%] bg-white/25 rounded-full" />
              )}
              {currentStep === 'left' && (
                <div className="absolute top-0 bottom-0 left-0 w-[30%] bg-white/25 rounded-full" />
              )}
              {currentStep === 'right' && (
                <div className="absolute top-0 bottom-0 right-0 w-[30%] bg-white/25 rounded-full" />
              )}
              {/* Center reference notch */}
              <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/40 -translate-x-1/2" />
              {/* Live position dot */}
              {hasLiveFace && (
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.85)] transition-[left] duration-75"
                  style={{ left: `${gaugeDotPercent}%` }}
                />
              )}
            </div>
          </div>
        )}

        {/* Instruction Box */}
        <div
          className={cn(
            'rounded-xl border px-4 py-3 text-center space-y-1 transition-colors',
            hintKind === 'ok'
              ? 'bg-white/[0.09] border-white/40'
              : hintKind === 'eyes_closed'
              ? 'bg-white/[0.06] border-white/35'
              : hintKind === 'wrong_dir' || hintKind === 'error'
              ? 'bg-white/[0.04] border-zinc-400/50'
              : 'bg-white/[0.03] border-white/15'
          )}
        >
          <div className="flex items-center justify-center gap-2 text-sm font-black tracking-tight text-white">
            {currentStep === 'left' && <ArrowLeft className="w-4 h-4 text-white" />}
            <span>{activeMeta.title}</span>
            {currentStep === 'right' && <ArrowRight className="w-4 h-4 text-white" />}
          </div>
          <p className={cn('text-xs leading-relaxed', hintKind === 'eyes_closed' ? 'text-white font-semibold' : 'text-zinc-300')}>
            {hintText}
          </p>
        </div>

        {/* Live 3-Angle Capture Slots */}
        {renderCaptureSlots(false)}
      </div>
    );
  }

  // Error state
  if (stage === 'error') {
    return (
      <div className="rounded-2xl border border-white/25 bg-white/[0.04] p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-white/[0.08] border border-white/25 flex items-center justify-center text-white shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-black uppercase tracking-[0.14em] text-white">
              {errorKind === 'permission'
                ? 'Acesso à câmera bloqueado'
                : errorKind === 'model'
                ? 'Falha ao carregar validador facial'
                : errorKind === 'timeout'
                ? 'Não foi possível validar o ângulo'
                : 'Falha na captura de vídeo'}
            </p>
            <p className="text-xs text-zinc-300 leading-relaxed">{errorMessage}</p>
          </div>
        </div>

        {completedCount > 0 && renderCaptureSlots(true)}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => startCaptureSession(capturedRef.current)}
            className="flex-1 py-3 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-black uppercase tracking-[0.16em] transition-all flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            {completedCount > 0 ? 'Continuar de onde parou' : 'Tentar Novamente'}
          </button>
          {completedCount > 0 && (
            <button
              type="button"
              onClick={handleStartFresh}
              className="py-3 px-4 rounded-xl bg-white/[0.06] border border-white/20 text-zinc-200 hover:bg-white/[0.12] text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Refazer tudo
            </button>
          )}
        </div>
      </div>
    );
  }

  // Idle state (silver-and-white)
  return (
    <div
      className={cn(
        'space-y-5',
        fullscreenMode
          ? 'w-full max-w-md mx-auto py-4'
          : 'rounded-2xl border border-white/15 bg-white/[0.03] p-4 sm:p-5'
      )}
    >
      {fullscreenMode ? (
        <div className="flex flex-col items-center text-center space-y-4">
          {/* Stylized centered face guide preview */}
          <div className="w-40 h-52 rounded-[999px] border-2 border-dashed border-white/35 bg-white/[0.04] flex flex-col items-center justify-center gap-2 relative">
            <ScanFace className="w-12 h-12 text-white/90" />
            <span className="text-[11px] font-medium text-zinc-300 px-3">
              Enquadre seu rosto aqui
            </span>
          </div>
          <div className="space-y-1.5 max-w-sm">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Confirme sua identidade
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              Fique em um local bem claro, sem óculos escuros ou boné, e siga as 3 direções na tela: frente, esquerda e direita.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/25 flex items-center justify-center text-white shrink-0">
            <ScanFace className="w-6 h-6" />
          </div>
          <div className="space-y-1 flex-1">
            <p className="text-xs font-black uppercase tracking-[0.15em] text-white">
              Verificação Facial em 3 Ângulos
            </p>
            <p className="text-xs text-zinc-300 leading-relaxed">
              O sistema valida a rotação real do rosto em cada direção: 1. Frente, 2. Esquerda e 3. Direita.
            </p>
          </div>
        </div>
      )}

      {completedCount > 0 ? (
        renderCaptureSlots(true)
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { step: '1', label: 'Frente', icon: ScanFace },
            { step: '2', label: 'Esquerda', icon: ArrowLeft },
            { step: '3', label: 'Direita', icon: ArrowRight }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-xl bg-white/[0.04] border border-white/12 p-3 flex flex-col items-center gap-1.5 text-center"
              >
                <div className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/20 flex items-center justify-center text-zinc-100">
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-200 whitespace-nowrap">
                  {item.step}. {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={() =>
            completedCount > 0 ? startCaptureSession(capturedRef.current) : handleStartFresh()
          }
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-white via-[#E5E5E5] to-[#D4D4D8] text-black hover:brightness-105 active:scale-[0.99] text-sm font-bold transition-all flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(255,255,255,0.16)]"
        >
          <Camera className="w-4.5 h-4.5" />
          {completedCount > 0 && completedCount < 3
            ? 'Continuar verificação facial'
            : 'Iniciar verificação facial'}
        </button>

        {fullscreenMode && onExit && (
          <button
            type="button"
            onClick={onExit}
            className="w-full py-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-xs font-semibold text-zinc-300 hover:text-white transition-colors"
          >
            Voltar para o cadastro
          </button>
        )}
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 text-center">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Só conclui após validar os 3 ângulos reais com nitidez e olhos abertos.</span>
      </div>
    </div>
  );
};
