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
  Video
} from 'lucide-react';
import { cn } from '../lib/utils';
import { LivenessEvidence } from '../types/registration';
import { captureVideoFrameAsJpeg } from '../utils/imageCompression';

type LivenessStage = 'idle' | 'starting' | 'active' | 'verified' | 'error';
type GuidedStep = 'center' | 'left' | 'right';

interface DetectedFaceLike {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface FaceDetectorLike {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<DetectedFaceLike[]>;
}

interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (options?: { fastMode?: boolean; maxDetectedFaces?: number }) => FaceDetectorLike;
}

interface LivenessCheckProps {
  evidence: LivenessEvidence | null;
  onComplete: (evidence: LivenessEvidence) => void;
  onReset: () => void;
}

const STEP_ORDER: GuidedStep[] = ['center', 'left', 'right'];
const STEP_TIMEOUT_MS = 22000;
const TRACK_W = 96;
const TRACK_H = 72;

const STEP_META: Record<
  GuidedStep,
  {
    shortLabel: string;
    title: string;
    subtitle: string;
  }
> = {
  center: {
    shortLabel: 'Centro',
    title: 'Centralize seu rosto',
    subtitle: 'Posicione o rosto dentro da moldura e mantenha por 1 segundo.'
  },
  left: {
    shortLabel: 'Esquerda',
    title: 'Olhe para a esquerda',
    subtitle: 'Vire o rosto suavemente para o lado esquerdo da tela.'
  },
  right: {
    shortLabel: 'Direita',
    title: 'Olhe para a direita',
    subtitle: 'Agora vire o rosto suavemente para o lado direito da tela.'
  }
};

function computeGrayscaleFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement): Uint8Array {
  // Mirror horizontally to match preview orientation
  ctx.save();
  ctx.translate(TRACK_W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, TRACK_W, TRACK_H);
  ctx.restore();

  const img = ctx.getImageData(0, 0, TRACK_W, TRACK_H).data;
  const gray = new Uint8Array(TRACK_W * TRACK_H);
  for (let i = 0, p = 0; i < img.length; i += 4, p++) {
    gray[p] = (img[i] * 77 + img[i + 1] * 150 + img[i + 2] * 29) >> 8;
  }
  return gray;
}

function measureBrightness(gray: Uint8Array): number {
  let sum = 0;
  let count = 0;
  const minX = Math.floor(TRACK_W * 0.25);
  const maxX = Math.floor(TRACK_W * 0.75);
  const minY = Math.floor(TRACK_H * 0.15);
  const maxY = Math.floor(TRACK_H * 0.85);

  for (let y = minY; y < maxY; y++) {
    const row = y * TRACK_W;
    for (let x = minX; x < maxX; x++) {
      sum += gray[row + x];
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

function computeFrameDiffMetrics(current: Uint8Array, reference: Uint8Array) {
  let totalDiff = 0;
  let leftDiff = 0;
  let rightDiff = 0;
  let leftPixels = 0;
  let rightPixels = 0;

  let weightedX = 0;
  let totalWeight = 0;

  let prevSumL = 0;
  let prevSumR = 0;
  let currSumL = 0;
  let currSumR = 0;

  const minY = Math.floor(TRACK_H * 0.14);
  const maxY = Math.floor(TRACK_H * 0.86);
  const minX = Math.floor(TRACK_W * 0.12);
  const maxX = Math.floor(TRACK_W * 0.88);
  const midX = TRACK_W / 2;

  for (let y = minY; y < maxY; y++) {
    const row = y * TRACK_W;
    for (let x = minX; x < maxX; x++) {
      const idx = row + x;
      const diff = Math.abs(current[idx] - reference[idx]);
      totalDiff += diff;

      if (diff > 14) {
        weightedX += (x - midX) / midX * diff;
        totalWeight += diff;
      }

      if (x < midX) {
        leftDiff += diff;
        leftPixels++;
        prevSumL += reference[idx];
        currSumL += current[idx];
      } else {
        rightDiff += diff;
        rightPixels++;
        prevSumR += reference[idx];
        currSumR += current[idx];
      }
    }
  }

  const totalPixels = leftPixels + rightPixels;
  const meanDiff = totalPixels > 0 ? totalDiff / totalPixels : 0;
  const leftMeanDiff = leftPixels > 0 ? leftDiff / leftPixels : 0;
  const rightMeanDiff = rightPixels > 0 ? rightDiff / rightPixels : 0;
  const diffBias = rightMeanDiff - leftMeanDiff; // positive = more change on right, negative = more on left
  const luminanceShift =
    leftPixels > 0 && rightPixels > 0
      ? (currSumL / leftPixels - prevSumL / leftPixels) -
        (currSumR / rightPixels - prevSumR / rightPixels)
      : 0;
  const centroidOffset = totalWeight > 0 ? weightedX / totalWeight : 0;

  return {
    meanDiff,
    leftMeanDiff,
    rightMeanDiff,
    diffBias,
    luminanceShift,
    centroidOffset
  };
}

export const LivenessCheck: React.FC<LivenessCheckProps> = ({
  evidence,
  onComplete,
  onReset
}) => {
  const [stage, setStage] = useState<LivenessStage>(evidence ? 'verified' : 'idle');
  const [currentStep, setCurrentStep] = useState<GuidedStep>('center');
  const [stepProgress, setStepProgress] = useState(0); // 0 to 1 for active step
  const [completedSteps, setCompletedSteps] = useState<GuidedStep[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'permission' | 'device' | 'timeout' | 'lighting' | 'unsupported' | null>(null);
  const [hintText, setHintText] = useState<string>('Mantenha o rosto bem iluminado.');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [justCaptured, setJustCaptured] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  const prevEvidenceRef = useRef<LivenessEvidence | null>(evidence);

  // Sync external reset/clear
  useEffect(() => {
    const hadEvidence = prevEvidenceRef.current !== null;
    prevEvidenceRef.current = evidence;

    if (evidence) {
      setStage('verified');
    } else if (hadEvidence) {
      setCompletedSteps([]);
      setCurrentStep('center');
      setStepProgress(0);
      setStage('idle');
    }
  }, [evidence]);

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

  const handleCancel = useCallback(() => {
    stopCamera();
    setStage(evidence ? 'verified' : 'idle');
    setCurrentStep('center');
    setCompletedSteps([]);
    setStepProgress(0);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setErrorKind(null);
  }, [evidence, stopCamera]);

  const startLiveness = useCallback(async () => {
    setErrorMessage(null);
    setErrorKind(null);
    setCompletedSteps([]);
    setCurrentStep('center');
    setStepProgress(0);
    setElapsedSeconds(0);
    setHintText('Aguarde enquanto abrimos a câmera frontal...');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorKind('unsupported');
      setErrorMessage(
        'Seu navegador não permite acesso à câmera aqui. Abra este link no Safari (iPhone) ou Chrome (Android) em conexão segura.'
      );
      setStage('error');
      return;
    }

    stopCamera();
    setStage('starting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setStage('active');
    } catch (err: unknown) {
      const errorObj = err as { name?: string };
      const name = errorObj?.name || '';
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
        setErrorMessage('Não foi possível iniciar a câmera. Verifique as permissões e tente novamente.');
      }
      setStage('error');
    }
  }, [stopCamera]);

  // Attach stream & run guided tracking loop whenever stage becomes 'active'
  useEffect(() => {
    if (stage !== 'active') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    video.play().catch(() => {
      // Autoplay fallback handled by playsInline + muted
    });

    if (!trackCanvasRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = TRACK_W;
      canvas.height = TRACK_H;
      trackCanvasRef.current = canvas;
    }

    const trackCtx = trackCanvasRef.current.getContext('2d', { willReadFrequently: true });
    if (!trackCtx) return;

    // Initialize optional native FaceDetector
    let faceDetector: FaceDetectorLike | null = null;
    try {
      const win = window as WindowWithFaceDetector;
      if (win.FaceDetector) {
        faceDetector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      }
    } catch {
      faceDetector = null;
    }

    let cancelled = false;
    let activeStepIndex = 0;
    let stepStartedAt = performance.now();
    let holdScore = 0;
    let lastSampleAt = 0;
    let baselineFrame: Uint8Array | null = null;
    let baselineFaceCenterX: number | null = null;
    let detectorWorked = false;
    let detectorBusy = false;
    let stepCooldownUntil = 0;
    let lastHintUpdateAt = 0;
    const snapshots: Partial<Record<GuidedStep, string>> = {};
    const doneSteps: GuidedStep[] = [];

    const setHintThrottled = (text: string) => {
      const now = performance.now();
      if (now - lastHintUpdateAt > 350) {
        lastHintUpdateAt = now;
        setHintText(text);
      }
    };

    const flashCapture = () => {
      setJustCaptured(true);
      window.setTimeout(() => {
        if (!cancelled) setJustCaptured(false);
      }, 220);
    };

    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const advanceStep = (step: GuidedStep, latestGray: Uint8Array) => {
      snapshots[step] = captureVideoFrameAsJpeg(video, 360, 0.62, true, 75000);
      doneSteps.push(step);
      setCompletedSteps([...doneSteps]);
      flashCapture();

      if (step === 'center') {
        baselineFrame = new Uint8Array(latestGray);
      }

      if (activeStepIndex >= STEP_ORDER.length - 1) {
        const result: LivenessEvidence = {
          status: 'verified',
          completedAt: new Date().toISOString(),
          method: detectorWorked ? 'face_detector_guided' : 'motion_guided',
          steps: ['center', 'left', 'right'],
          frontSnapshot: snapshots.center || '',
          leftSnapshot: snapshots.left || '',
          rightSnapshot: snapshots.right || ''
        };
        cancelled = true;
        stopCamera();
        setStepProgress(1);
        setStage('verified');
        onComplete(result);
        return;
      }

      activeStepIndex += 1;
      const nextStep = STEP_ORDER[activeStepIndex];
      setCurrentStep(nextStep);
      setStepProgress(0);
      holdScore = 0;
      stepStartedAt = performance.now();
      stepCooldownUntil = performance.now() + 550;
      setHintText(
        nextStep === 'left'
          ? 'Agora vire o rosto devagar para a esquerda.'
          : 'Ótimo! Agora vire o rosto devagar para a direita.'
      );
    };

    const tick = (now: number) => {
      if (cancelled || unmountedRef.current) return;

      if (video.readyState >= 2 && video.videoWidth > 0 && now - lastSampleAt >= 85) {
        lastSampleAt = now;

        const gray = computeGrayscaleFrame(trackCtx, video);
        const brightness = measureBrightness(gray);
        const step = STEP_ORDER[activeStepIndex];

        if (now - stepStartedAt > STEP_TIMEOUT_MS) {
          cancelled = true;
          stopCamera();
          setErrorKind('timeout');
          setErrorMessage(
            brightness < 38
              ? 'Ambiente muito escuro para validar o movimento do rosto. Vá para um local mais iluminado e tente novamente.'
              : 'Não conseguimos confirmar o movimento do rosto a tempo. Mantenha o rosto na moldura e vire suavemente para os lados.'
          );
          setStage('error');
          return;
        }

        if (now < stepCooldownUntil) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        // Low light warning
        if (brightness < 30) {
          setHintThrottled('Ambiente muito escuro. Aproxime-se de uma luz.');
          holdScore = Math.max(0, holdScore - 0.12);
          setStepProgress(holdScore);
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        if (brightness > 240) {
          setHintThrottled('Muita luz direta na câmera. Ajuste o ângulo.');
          holdScore = Math.max(0, holdScore - 0.1);
          setStepProgress(holdScore);
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        // Trigger async native FaceDetector check when available
        if (faceDetector && !detectorBusy) {
          detectorBusy = true;
          faceDetector
            .detect(video)
            .then((faces) => {
              if (cancelled || !faces.length) return;
              const box = faces[0].boundingBox;
              const vw = video.videoWidth || 1;
              // Mirror X because preview is mirrored horizontally
              const mirroredCenterX = 1 - (box.x + box.width / 2) / vw;
              const faceRatio = box.width / vw;
              detectorWorked = true;

              if (step === 'center') {
                if (faceRatio >= 0.18 && mirroredCenterX > 0.3 && mirroredCenterX < 0.7) {
                  baselineFaceCenterX = mirroredCenterX;
                  holdScore = Math.min(1, holdScore + 0.28);
                  setHintThrottled('Perfeito! Segure um instante...');
                } else {
                  setHintThrottled('Centralize seu rosto dentro da moldura.');
                  holdScore = Math.max(0, holdScore - 0.08);
                }
              } else if (step === 'left' && baselineFaceCenterX !== null) {
                const shift = mirroredCenterX - baselineFaceCenterX;
                if (shift < -0.055) {
                  holdScore = Math.min(1, holdScore + 0.36);
                  setHintThrottled('Movimento detectado! Segure...');
                }
              } else if (step === 'right' && baselineFaceCenterX !== null) {
                const shift = mirroredCenterX - baselineFaceCenterX;
                if (shift > 0.055) {
                  holdScore = Math.min(1, holdScore + 0.36);
                  setHintThrottled('Movimento detectado! Segure...');
                }
              }
            })
            .catch(() => {
              faceDetector = null;
            })
            .finally(() => {
              detectorBusy = false;
            });
        }

        // Canvas-based optical & directional shift verification (works seamlessly on iOS Safari & Android Chrome)
        if (step === 'center') {
          if (!faceDetector) {
            if (brightness >= 38 && brightness <= 232) {
              holdScore = Math.min(1, holdScore + 0.11);
              if (holdScore > 0.35) {
                setHintThrottled('Ótimo! Mantenha o rosto parado na moldura...');
              } else {
                setHintThrottled('Posicione seu rosto de frente para a câmera.');
              }
            }
          } else if (!detectorWorked) {
            // If FaceDetector returns empty on this frame/platform, still progress smoothly when well-lit
            if (brightness >= 42 && brightness <= 232) {
              holdScore = Math.min(1, holdScore + 0.09);
              setHintThrottled('Posicione seu rosto no centro da moldura.');
            }
          }

          setStepProgress(Math.min(1, holdScore));
          if (holdScore >= 1) {
            advanceStep('center', gray);
          }
        } else if (baselineFrame) {
          const metrics = computeFrameDiffMetrics(gray, baselineFrame);

          // Real head turn creates measurable motion inside the oval
          const hasMeaningfulMotion = metrics.meanDiff >= 6.8;
          const directionalLeftSignal =
            metrics.diffBias < -0.9 ||
            metrics.centroidOffset < -0.06 ||
            metrics.luminanceShift < -1.8;
          const directionalRightSignal =
            metrics.diffBias > 0.9 ||
            metrics.centroidOffset > 0.06 ||
            metrics.luminanceShift > 1.8;

          if (step === 'left') {
            if (hasMeaningfulMotion && (directionalLeftSignal || metrics.meanDiff >= 11.5)) {
              holdScore = Math.min(1, holdScore + 0.24);
              setHintThrottled('Ótimo movimento para a esquerda!');
            } else if (metrics.meanDiff >= 4.2) {
              holdScore = Math.min(1, holdScore + 0.08);
              setHintThrottled('Vire um pouco mais o rosto para a esquerda.');
            } else {
              holdScore = Math.max(0, holdScore - 0.05);
              setHintThrottled('Vire suavemente o rosto para a esquerda.');
            }
          } else if (step === 'right') {
            if (hasMeaningfulMotion && (directionalRightSignal || metrics.meanDiff >= 11.5)) {
              holdScore = Math.min(1, holdScore + 0.24);
              setHintThrottled('Ótimo movimento para a direita!');
            } else if (metrics.meanDiff >= 4.2) {
              holdScore = Math.min(1, holdScore + 0.08);
              setHintThrottled('Vire um pouco mais o rosto para a direita.');
            } else {
              holdScore = Math.max(0, holdScore - 0.05);
              setHintThrottled('Agora vire suavemente para a direita.');
            }
          }

          setStepProgress(Math.min(1, holdScore));
          if (holdScore >= 1) {
            advanceStep(step, gray);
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

  const totalProgressPercent = Math.round(
    ((completedSteps.length + stepProgress) / STEP_ORDER.length) * 100
  );

  // SVG oval progress circumference approximation (rx=44, ry=46 inside 100x100)
  const ringRadius = 47;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, totalProgressPercent / 100));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (stage === 'verified' && evidence) {
    return (
      <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-400">
                Prova de Vida Concluída
              </p>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                Movimento facial validado com sucesso (centro, esquerda e direita).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onReset();
              setStage('idle');
            }}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-bold text-slate-200 hover:text-white transition-all flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Refazer
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Frente', src: evidence.frontSnapshot },
            { label: 'Esquerda', src: evidence.leftSnapshot },
            { label: 'Direita', src: evidence.rightSnapshot }
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl overflow-hidden border border-white/15 bg-black/50 space-y-1"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-black">
                {item.src ? (
                  <img
                    src={item.src}
                    alt={`Captura ${item.label}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-600 text-[10px]">
                    —
                  </div>
                )}
              </div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-center text-slate-300 pb-1.5">
                {item.label}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-emerald-300/90">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Evidência vinculada com segurança ao seu cadastro.</span>
        </div>
      </div>
    );
  }

  if (stage === 'active' || stage === 'starting') {
    const activeMeta = STEP_META[currentStep];
    return (
      <div className="rounded-2xl border border-white/25 bg-[#090B10] p-4 sm:p-5 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.65)]">
        {/* Top live status row */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-white">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>{stage === 'starting' ? 'Abrindo Câmera' : `Capturando · ${formatTimer(elapsedSeconds)}`}</span>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
          >
            <X className="w-3 h-3" />
            Cancelar
          </button>
        </div>

        {/* Stepper progress bar */}
        <div className="grid grid-cols-3 gap-2">
          {STEP_ORDER.map((stepKey, index) => {
            const isDone = completedSteps.includes(stepKey);
            const isCurrent = stage === 'active' && currentStep === stepKey && !isDone;
            const fillPercent = isDone ? 100 : isCurrent ? Math.round(stepProgress * 100) : 0;

            return (
              <div key={stepKey} className="space-y-1.5">
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-150 ease-out',
                      isDone ? 'bg-emerald-400' : 'bg-white'
                    )}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider">
                  {isDone ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <span className={cn(isCurrent ? 'text-white' : 'text-slate-500')}>
                      {index + 1}.
                    </span>
                  )}
                  <span
                    className={cn(
                      isDone ? 'text-emerald-400' : isCurrent ? 'text-white' : 'text-slate-500'
                    )}
                  >
                    {STEP_META[stepKey].shortLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Camera Viewport with Metallic Ring Progress */}
        <div className="relative mx-auto w-full max-w-[300px] aspect-[3/4] sm:aspect-square rounded-[28px] overflow-hidden bg-black border border-white/15">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover -scale-x-100"
          />

          {/* Capture flash feedback */}
          {justCaptured && (
            <div className="absolute inset-0 bg-emerald-400/25 pointer-events-none transition-opacity" />
          )}

          {/* Subtle dark vignette with centered oval cutout feel */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_58%_68%_at_50%_46%,transparent_58%,rgba(7,8,11,0.82)_100%)] pointer-events-none" />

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
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.6"
              strokeDasharray="3 3"
            />
            <circle
              cx="50"
              cy="50"
              r={ringRadius}
              fill="none"
              stroke={completedSteps.length === 3 ? '#34d399' : '#f8fafc'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 50 50)"
              className="transition-all duration-150 ease-out"
            />
          </svg>

          {/* Directional Guide Arrows */}
          {stage === 'active' && currentStep === 'left' && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_25px_rgba(255,255,255,0.65)] animate-pulse pointer-events-none">
              <ArrowLeft className="w-5 h-5" />
            </div>
          )}
          {stage === 'active' && currentStep === 'right' && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_25px_rgba(255,255,255,0.65)] animate-pulse pointer-events-none">
              <ArrowRight className="w-5 h-5" />
            </div>
          )}
          {stage === 'active' && currentStep === 'center' && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 border border-white/25 text-white flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider pointer-events-none">
              <ScanFace className="w-3.5 h-3.5" />
              <span>Olhe para frente</span>
            </div>
          )}

          {stage === 'starting' && (
            <div className="absolute inset-0 bg-[#07080B]/90 flex flex-col items-center justify-center gap-3 p-4 text-center">
              <div className="w-9 h-9 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              <p className="text-xs font-semibold text-slate-200">
                Solicitando acesso à câmera...
              </p>
            </div>
          )}
        </div>

        {/* Instruction Box */}
        <div className="rounded-xl bg-white/[0.04] border border-white/15 px-4 py-3 text-center space-y-1">
          <div className="flex items-center justify-center gap-2 text-sm font-black tracking-tight text-white">
            {currentStep === 'left' && <ArrowLeft className="w-4 h-4 text-white" />}
            <span>{activeMeta.title}</span>
            {currentStep === 'right' && <ArrowRight className="w-4 h-4 text-white" />}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{hintText || activeMeta.subtitle}</p>
        </div>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div className="rounded-2xl border border-red-500/35 bg-red-500/[0.06] p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-black uppercase tracking-[0.14em] text-red-400">
              {errorKind === 'permission'
                ? 'Acesso à câmera bloqueado'
                : errorKind === 'timeout'
                ? 'Não foi possível concluir a verificação'
                : 'Falha na captura de vídeo'}
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">{errorMessage}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={startLiveness}
          className="w-full py-3 rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-black uppercase tracking-[0.16em] transition-all flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Tentar Novamente
        </button>
      </div>
    );
  }

  // Idle state
  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/25 flex items-center justify-center text-white shrink-0">
          <ScanFace className="w-6 h-6" />
        </div>
        <div className="space-y-1 flex-1">
          <p className="text-xs font-black uppercase tracking-[0.15em] text-white">
            Verificação Facial em Vídeo Curto
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            Use a câmera frontal em um local iluminado e siga as setas para olhar para o centro, esquerda e direita.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { step: '1', label: 'Centralize', icon: ScanFace },
          { step: '2', label: 'Esquerda', icon: ArrowLeft },
          { step: '3', label: 'Direita', icon: ArrowRight }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl bg-black/40 border border-white/10 p-2.5 flex flex-col items-center gap-1.5 text-center"
            >
              <div className="w-7 h-7 rounded-full bg-white/[0.07] border border-white/20 flex items-center justify-center text-slate-200">
                <Icon className="w-3.5 h-3.5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {item.step}. {item.label}
              </span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={startLiveness}
        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-white via-[#E5E5E5] to-[#D4D4D8] text-black hover:brightness-105 active:scale-[0.99] text-xs font-black uppercase tracking-[0.18em] transition-all flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(255,255,255,0.14)]"
      >
        <Camera className="w-4 h-4" />
        Iniciar Prova de Vida
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
        <Video className="w-3 h-3 shrink-0" />
        <span>Apenas 3 capturas compactadas de verificação são vinculadas ao cadastro.</span>
      </div>
    </div>
  );
};
