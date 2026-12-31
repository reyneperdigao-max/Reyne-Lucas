import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, ImagePlus, RotateCcw, X, AlertCircle, Loader2 } from 'lucide-react';

export interface DocumentCameraCaptureResult {
  dataUrl: string;
  fileName: string;
  approxBytes: number;
}

interface DocumentCameraModalProps {
  isOpen: boolean;
  side: 'front' | 'back';
  documentType: 'RG' | 'CNH';
  onCapture: (result: DocumentCameraCaptureResult) => void;
  onFallbackFile?: () => void;
  onClose: () => void;
}

const MAX_DATA_URL_LENGTH = 240000;
const MAX_OUTPUT_DIMENSION = 1080;
const FRAME_PADDING_RATIO = 0.05;

function compressCanvasToJpeg(canvas: HTMLCanvasElement, maxLength: number): string {
  const qualities = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34];
  let best = canvas.toDataURL('image/jpeg', 0.82);
  if (best.length <= maxLength) {
    return best;
  }

  for (const quality of qualities) {
    const attempt = canvas.toDataURL('image/jpeg', quality);
    best = attempt;
    if (attempt.length <= maxLength) {
      return attempt;
    }
  }

  // Fallback downscale passes if scene has very high visual detail
  let scale = 0.82;
  while (scale >= 0.32 && best.length > maxLength) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(240, Math.round(canvas.width * scale));
    scaled.height = Math.max(150, Math.round(canvas.height * scale));
    const sctx = scaled.getContext('2d');
    if (!sctx) break;
    sctx.fillStyle = '#0f172a';
    sctx.fillRect(0, 0, scaled.width, scaled.height);
    sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    const attempt = scaled.toDataURL('image/jpeg', Math.max(0.32, Math.min(0.58, scale * 0.7)));
    best = attempt;
    scale -= 0.12;
  }

  return best;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  return Math.max(0, Math.floor((base64.length * 3) / 4));
}

export const DocumentCameraModal: React.FC<DocumentCameraModalProps> = ({
  isOpen,
  side,
  documentType,
  onCapture,
  onFallbackFile,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startRequestRef = useRef(0);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'error'>('initializing');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [capturedPreview, setCapturedPreview] = useState<DocumentCameraCaptureResult | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const sideLabelUpper = side === 'front' ? 'FRENTE' : 'VERSO';
  const sideArticle = side === 'front' ? 'a' : 'o';
  const guideText = `Posicione ${sideArticle} ${sideLabelUpper} do ${documentType} dentro da moldura`;

  const stopStream = useCallback(() => {
    startRequestRef.current += 1;
    const activeStream = streamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors on teardown
        }
      });
      streamRef.current = null;
    }
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    const requestId = startRequestRef.current + 1;
    startRequestRef.current = requestId;

    setCameraState('initializing');
    setErrorMessage('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setErrorMessage(
        'Não foi possível acessar a câmera neste navegador. Você pode escolher uma foto da galeria.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        // Fallback without high resolution constraints for older devices
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      }

      if (requestId !== startRequestRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        videoEl.muted = true;
        videoEl.setAttribute('playsinline', 'true');
        await videoEl.play().catch(() => {
          // Some mobile browsers wait for canplay before resolving play()
        });
      }

      if (requestId === startRequestRef.current) {
        setCameraState('ready');
      }
    } catch (err) {
      if (requestId !== startRequestRef.current) return;
      const errName = err instanceof Error ? err.name : '';
      let msg =
        'Não foi possível abrir a câmera. Verifique as permissões do navegador ou escolha uma foto da galeria.';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        msg =
          'Acesso à câmera bloqueado. Autorize a câmera nas configurações do navegador ou escolha um arquivo da galeria.';
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        msg = 'Nenhuma câmera disponível neste dispositivo. Escolha um arquivo da galeria.';
      }
      setErrorMessage(msg);
      setCameraState('error');
    }
  }, [stopStream]);

  // Body scroll lock & camera lifecycle
  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedPreview(null);
      setErrorMessage('');
      setIsCapturing(false);
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    void startCamera();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopStream();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      stopStream();
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, [isOpen, onClose, startCamera, stopStream]);

  const handleCapturePhoto = useCallback(() => {
    const videoEl = videoRef.current;
    const frameEl = frameRef.current;
    if (!videoEl || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0 || isCapturing) {
      return;
    }

    setIsCapturing(true);
    try {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const videoRect = videoEl.getBoundingClientRect();

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;

      if (frameEl && videoRect.width > 0 && videoRect.height > 0) {
        const frameRect = frameEl.getBoundingClientRect();
        // Map CSS object-cover coordinates from rendered <video> rect back to natural video pixels
        const videoAspect = vw / vh;
        const containerAspect = videoRect.width / videoRect.height;

        let displayedWidth = videoRect.width;
        let displayedHeight = videoRect.height;
        let offsetX = 0;
        let offsetY = 0;

        if (videoAspect > containerAspect) {
          displayedHeight = videoRect.height;
          displayedWidth = displayedHeight * videoAspect;
          offsetX = (videoRect.width - displayedWidth) / 2;
        } else {
          displayedWidth = videoRect.width;
          displayedHeight = displayedWidth / videoAspect;
          offsetY = (videoRect.height - displayedHeight) / 2;
        }

        const scaleX = vw / displayedWidth;
        const scaleY = vh / displayedHeight;

        const rawX = (frameRect.left - videoRect.left - offsetX) * scaleX;
        const rawY = (frameRect.top - videoRect.top - offsetY) * scaleY;
        const rawW = frameRect.width * scaleX;
        const rawH = frameRect.height * scaleY;

        // Add subtle safety margin so document corners aren't accidentally clipped
        const padX = rawW * FRAME_PADDING_RATIO;
        const padY = rawH * FRAME_PADDING_RATIO;

        sx = Math.max(0, Math.floor(rawX - padX));
        sy = Math.max(0, Math.floor(rawY - padY));
        const maxRight = Math.min(vw, Math.ceil(rawX + rawW + padX));
        const maxBottom = Math.min(vh, Math.ceil(rawY + rawH + padY));
        sw = Math.max(100, maxRight - sx);
        sh = Math.max(100, maxBottom - sy);
      }

      let outW = sw;
      let outH = sh;
      if (outW > MAX_OUTPUT_DIMENSION || outH > MAX_OUTPUT_DIMENSION) {
        const ratio = Math.min(MAX_OUTPUT_DIMENSION / outW, MAX_OUTPUT_DIMENSION / outH);
        outW = Math.round(outW * ratio);
        outH = Math.round(outH * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsCapturing(false);
        return;
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, outW, outH);

      const dataUrl = compressCanvasToJpeg(canvas, MAX_DATA_URL_LENGTH);
      const approxBytes = estimateBase64Bytes(dataUrl);
      const docSlug = documentType.toLowerCase();
      const sideSlug = side === 'front' ? 'frente' : 'verso';
      const fileName = `${docSlug}_${sideSlug}_${Date.now()}.jpg`;

      setCapturedPreview({ dataUrl, fileName, approxBytes });
    } finally {
      setIsCapturing(false);
    }
  }, [documentType, isCapturing, side]);

  const handleRetake = useCallback(() => {
    setCapturedPreview(null);
    if (cameraState === 'error' || !streamRef.current) {
      void startCamera();
    }
  }, [cameraState, startCamera]);

  const handleConfirm = useCallback(() => {
    if (!capturedPreview) return;
    const result = capturedPreview;
    stopStream();
    setCapturedPreview(null);
    onCapture(result);
  }, [capturedPreview, onCapture, stopStream]);

  const handleClose = useCallback(() => {
    stopStream();
    setCapturedPreview(null);
    onClose();
  }, [onClose, stopStream]);

  const handleFallbackFile = useCallback(() => {
    stopStream();
    setCapturedPreview(null);
    onClose();
    if (onFallbackFile) {
      window.setTimeout(() => {
        onFallbackFile();
      }, 60);
    }
  }, [onClose, onFallbackFile, stopStream]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fotografar ${side === 'front' ? 'frente' : 'verso'} do ${documentType}`}
      className="fixed inset-0 z-[125] flex flex-col overflow-hidden bg-black select-none"
      style={{ height: '100dvh' }}
    >
      {/* Live Camera Feed (kept mounted during review so retake is instant) */}
      <video
        ref={videoRef}
        playsInline
        autoPlay
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
          cameraState === 'ready' && !capturedPreview ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Top Header Bar */}
      <header
        className="relative z-20 flex items-center justify-between px-4 pb-3"
        style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}
      >
        <div className="min-w-0 pr-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-300">
            {documentType} · {side === 'front' ? 'Etapa 1 de 2' : 'Etapa 2 de 2'}
          </p>
          <p className="mt-0.5 text-sm sm:text-base font-semibold leading-snug text-white drop-shadow-sm">
            {capturedPreview ? `Confira ${sideArticle} ${sideLabelUpper} do ${documentType}` : guideText}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar câmera"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur-md transition active:scale-95 hover:bg-black/70 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Center Guide Area with Darkened Surround & ID-1 Cutout Frame */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-5 overflow-hidden">
        {cameraState === 'error' && !capturedPreview ? (
          <div className="relative z-20 w-full max-w-sm rounded-2xl border border-zinc-600/70 bg-zinc-950/95 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-zinc-500/50 bg-zinc-800/80 text-zinc-200">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-white">Câmera indisponível</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{errorMessage}</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/30 bg-white px-4 py-3 text-sm font-semibold text-zinc-950 transition active:scale-[0.99] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Tentar câmera novamente
              </button>
              {onFallbackFile && (
                <button
                  type="button"
                  onClick={handleFallbackFile}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-500/60 bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 active:scale-[0.99] cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" />
                  Escolher da galeria
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative flex w-full items-center justify-center">
            {/* Centered ID-1 Rectangular Frame (1.586:1 ratio matching RG/CNH) */}
            <div
              ref={frameRef}
              className="relative w-[min(90vw,480px)] max-h-[56dvh] aspect-[1.586/1] rounded-2xl border-2 border-white/90 overflow-visible"
              style={{
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
              }}
            >
              {/* Crisp silver/white corner guides */}
              <span className="pointer-events-none absolute -top-0.5 -left-0.5 h-7 w-7 rounded-tl-2xl border-t-[4px] border-l-[4px] border-white" />
              <span className="pointer-events-none absolute -top-0.5 -right-0.5 h-7 w-7 rounded-tr-2xl border-t-[4px] border-r-[4px] border-white" />
              <span className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-7 w-7 rounded-bl-2xl border-b-[4px] border-l-[4px] border-white" />
              <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-7 w-7 rounded-br-2xl border-b-[4px] border-r-[4px] border-white" />

              {/* Subtle label pill inside top border of frame */}
              {!capturedPreview && (
                <div className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-zinc-300/60 bg-zinc-950/85 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-100">
                  {sideLabelUpper} · {documentType}
                </div>
              )}

              {/* Loading spinner inside frame while camera initializes */}
              {cameraState === 'initializing' && !capturedPreview && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[14px] bg-zinc-950/75 text-zinc-200">
                  <Loader2 className="h-7 w-7 animate-spin text-zinc-200" />
                  <p className="mt-2.5 text-xs font-medium text-zinc-300">Abrindo câmera...</p>
                </div>
              )}

              {/* Frozen Captured Photo Preview */}
              {capturedPreview && (
                <img
                  src={capturedPreview.dataUrl}
                  alt={`Prévia ${sideLabelUpper.toLowerCase()} do ${documentType}`}
                  className="h-full w-full rounded-[14px] object-cover bg-zinc-950"
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tip & Shutter / Confirmation Controls */}
      <footer
        className="relative z-20 flex flex-col items-center gap-4 px-5 pt-3"
        style={{ paddingBottom: 'max(22px, env(safe-area-inset-bottom))' }}
      >
        {cameraState !== 'error' && (
          <p className="text-center text-xs sm:text-sm font-medium text-zinc-200 drop-shadow-sm">
            {capturedPreview
              ? 'Verifique se os dados estão nítidos e legíveis.'
              : 'Retire do plástico e evite reflexos'}
          </p>
        )}

        {capturedPreview ? (
          <div className="flex w-full max-w-sm items-center gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/30 bg-zinc-900/90 px-4 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-zinc-800 active:scale-[0.99] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Refazer
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-zinc-950 shadow-lg transition hover:bg-zinc-100 active:scale-[0.99] cursor-pointer"
            >
              <Check className="h-4 w-4" />
              Usar esta foto
            </button>
          </div>
        ) : cameraState !== 'error' ? (
          <div className="flex w-full max-w-sm items-center justify-between px-4">
            <div className="w-12" aria-hidden="true" />
            <button
              type="button"
              onClick={handleCapturePhoto}
              disabled={cameraState !== 'ready' || isCapturing}
              aria-label={`Capturar ${side === 'front' ? 'frente' : 'verso'} do ${documentType}`}
              className="group relative flex h-[74px] w-[74px] items-center justify-center rounded-full border-[4px] border-white/85 bg-transparent p-1 transition active:scale-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="flex h-full w-full items-center justify-center rounded-full bg-white shadow-lg transition group-hover:bg-zinc-100">
                <Camera className="h-6 w-6 text-zinc-900" />
              </span>
            </button>
            {onFallbackFile ? (
              <button
                type="button"
                onClick={handleFallbackFile}
                aria-label="Escolher arquivo da galeria"
                title="Escolher arquivo"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/50 text-zinc-100 backdrop-blur-md transition hover:bg-black/70 active:scale-95 cursor-pointer"
              >
                <ImagePlus className="h-5 w-5" />
              </button>
            ) : (
              <div className="w-12" aria-hidden="true" />
            )}
          </div>
        ) : null}
      </footer>
    </div>,
    document.body
  );
};
