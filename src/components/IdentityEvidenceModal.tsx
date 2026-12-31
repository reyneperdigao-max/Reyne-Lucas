import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  X,
  IdCard,
  ScanFace,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Play,
  Pause,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { IdentityVerificationRecord } from '../types/registration';

interface IdentityEvidenceModalProps {
  record: IdentityVerificationRecord | null;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
}

function formatDateTimePt(iso?: string): string {
  if (!iso) return '';
  try {
    return format(new Date(iso), "dd/MM/yyyy 'às' HH:mm");
  } catch {
    return iso;
  }
}

export const IdentityEvidenceModal: React.FC<IdentityEvidenceModalProps> = ({
  record,
  loading = false,
  error = null,
  onClose
}) => {
  const [activeView, setActiveView] = useState<'document' | 'liveness'>('document');
  const [docSide, setDocSide] = useState<'front' | 'back'>('front');
  const [zoom, setZoom] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);

  const livenessFrames = useMemo(() => {
    if (!record) return [];
    const frames: { id: string; label: string; src: string }[] = [];
    if (record.livenessFrontSnapshot) {
      frames.push({ id: 'center', label: 'Centro (Frente)', src: record.livenessFrontSnapshot });
    }
    if (record.livenessLeftSnapshot) {
      frames.push({ id: 'left', label: 'Rosto à Esquerda', src: record.livenessLeftSnapshot });
    }
    if (record.livenessRightSnapshot) {
      frames.push({ id: 'right', label: 'Rosto à Direita', src: record.livenessRightSnapshot });
    }
    return frames;
  }, [record]);

  const hasFrontDoc = Boolean(record?.idDocumentFront);
  const hasBackDoc = Boolean(record?.idDocumentBack);
  const hasDocument = hasFrontDoc || hasBackDoc;
  const hasLiveness = livenessFrames.length > 0 || record?.livenessStatus === 'verified';

  // Reset view when opening a new record
  useEffect(() => {
    if (!record) return;
    setZoom(1);
    setIsPlaying(false);
    setActiveFrameIdx(0);
    setDocSide(record.idDocumentFront ? 'front' : 'back');
    if (record.idDocumentFront || record.idDocumentBack) {
      setActiveView('document');
    } else if (livenessFrames.length > 0) {
      setActiveView('liveness');
    }
  }, [record?.id, record?.idDocumentFront, record?.idDocumentBack, livenessFrames.length]);

  // Sequence replay loop for guided liveness captures
  useEffect(() => {
    if (!isPlaying || activeView !== 'liveness' || livenessFrames.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveFrameIdx((prev) => (prev + 1) % livenessFrames.length);
    }, 1050);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeView, livenessFrames.length]);

  // Close cleanly with Escape key
  useEffect(() => {
    if (!record && !loading && !error) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, loading, error, onClose]);

  if ((!record && !loading && !error) || typeof document === 'undefined') {
    return null;
  }

  const currentFrame = livenessFrames[activeFrameIdx] || livenessFrames[0];

  const handleZoomOut = () => setZoom((z) => Math.max(1, Math.round((z - 0.35) * 100) / 100));
  const handleZoomIn = () => setZoom((z) => Math.min(2.5, Math.round((z + 0.35) * 100) / 100));
  const handleZoomReset = () => setZoom(1);

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/85 backdrop-blur-sm"
      />

      <div className="relative w-full h-dvh sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl flex flex-col overflow-hidden bg-[#000000] sm:bg-[#090B0F] border-0 sm:border sm:border-white/[0.14] sm:rounded-3xl rounded-none shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-5 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-full bg-white/[0.08] border border-white/[0.2] flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white tracking-tight truncate">
                Evidências de Verificação
              </h3>
              {record && (
                <p className="text-xs text-zinc-400 truncate">
                  {record.clientName}
                  {record.clientCpf ? ` · CPF ${record.clientCpf}` : ''}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-9 h-9 shrink-0 rounded-full bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar px-5 sm:px-6 py-4 sm:py-5 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              <p className="text-xs text-zinc-400">Carregando evidências...</p>
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">Não foi possível carregar</p>
              <p className="text-xs text-zinc-400">{error}</p>
            </div>
          ) : record ? (
            <>
              {/* Clean Switch Tabs */}
              {hasDocument && hasLiveness && (
                <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-white/[0.12] bg-black/50 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('document');
                      setIsPlaying(false);
                    }}
                    className={cn(
                      'flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap',
                      activeView === 'document'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    )}
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    Documento ({record.idDocumentType || 'RG/CNH'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('liveness')}
                    className={cn(
                      'flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap',
                      activeView === 'liveness'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    )}
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    Prova de Vida
                  </button>
                </div>
              )}

              {/* ID Document View with Front/Back Switch & Zoom */}
              {activeView === 'document' && hasDocument && (() => {
                const showingBack = docSide === 'back' && hasBackDoc;
                const activeDocSrc = showingBack ? record.idDocumentBack : record.idDocumentFront;
                const activeDocTimestamp = showingBack
                  ? record.idDocumentBackUploadedAt
                  : record.idDocumentUploadedAt;
                const activeSideLabel = showingBack ? 'Verso' : 'Frente';

                return (
                  <div className="space-y-3">
                    {hasFrontDoc && hasBackDoc && (
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-white/[0.12] bg-black/40 max-w-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setDocSide('front');
                            setZoom(1);
                          }}
                          className={cn(
                            'py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                            !showingBack
                              ? 'bg-white/[0.14] text-white border border-white/[0.22]'
                              : 'text-zinc-400 hover:text-white border border-transparent'
                          )}
                        >
                          Frente
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDocSide('back');
                            setZoom(1);
                          }}
                          className={cn(
                            'py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                            showingBack
                              ? 'bg-white/[0.14] text-white border border-white/[0.22]'
                              : 'text-zinc-400 hover:text-white border border-transparent'
                          )}
                        >
                          Verso
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-300 flex-wrap">
                        <span className="font-semibold text-white">
                          {activeSideLabel} · {record.idDocumentType || 'RG/CNH'}
                        </span>
                        {activeDocTimestamp && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {formatDateTimePt(activeDocTimestamp)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 bg-white/[0.05] border border-white/[0.12] rounded-xl p-1">
                        <button
                          type="button"
                          onClick={handleZoomOut}
                          disabled={zoom <= 1}
                          aria-label="Reduzir zoom"
                          className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35 transition-colors"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] font-mono text-zinc-200 px-1.5 tabular-nums min-w-[42px] text-center">
                          {Math.round(zoom * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={handleZoomIn}
                          disabled={zoom >= 2.5}
                          aria-label="Aumentar zoom"
                          className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35 transition-colors"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                        {zoom > 1 && (
                          <button
                            type="button"
                            onClick={handleZoomReset}
                            aria-label="Ajustar à tela"
                            className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.14] bg-[#050608] overflow-auto max-h-[56dvh] custom-scrollbar">
                      <div
                        className="min-h-[260px] flex items-center justify-center p-2"
                        style={zoom > 1 ? { width: `${Math.round(zoom * 100)}%` } : undefined}
                      >
                        <img
                          src={activeDocSrc}
                          alt={`${activeSideLabel} do documento de ${record.clientName}`}
                          onClick={() => setZoom((z) => (z > 1 ? 1 : 1.75))}
                          className={cn(
                            'w-full h-auto max-h-[52dvh] object-contain rounded-xl transition-transform select-none',
                            zoom > 1 ? 'max-h-none cursor-zoom-out' : 'cursor-zoom-in'
                          )}
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-zinc-500 text-center">
                      Toque na imagem ou use os botões acima para ampliar e conferir os dados.
                    </p>
                  </div>
                );
              })()}

              {/* Liveness Replay View */}
              {activeView === 'liveness' && hasLiveness && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-zinc-300 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        Movimento facial validado
                      </span>
                      {record.livenessCompletedAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {formatDateTimePt(record.livenessCompletedAt)}
                        </span>
                      )}
                    </div>

                    {livenessFrames.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="px-3 py-1.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-95"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isPlaying ? 'Pausar' : 'Reproduzir sequência'}
                      </button>
                    )}
                  </div>

                  {currentFrame ? (
                    <div className="rounded-2xl border border-white/[0.14] bg-[#050608] overflow-hidden">
                      <div className="relative aspect-[4/3] w-full max-h-[42dvh] bg-black flex items-center justify-center overflow-hidden">
                        <img
                          src={currentFrame.src}
                          alt={`${currentFrame.label} - ${record.clientName}`}
                          className="w-full h-full object-contain"
                        />
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/25 text-[11px] font-semibold text-white whitespace-nowrap">
                          {currentFrame.label} · {activeFrameIdx + 1}/{livenessFrames.length}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/[0.12] bg-white/[0.02] p-6 text-center text-xs text-zinc-400">
                      Prova de vida registrada sem miniaturas anexadas.
                    </div>
                  )}

                  {livenessFrames.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5">
                      {livenessFrames.map((frame, idx) => {
                        const selected = idx === activeFrameIdx;
                        return (
                          <button
                            key={frame.id}
                            type="button"
                            onClick={() => {
                              setIsPlaying(false);
                              setActiveFrameIdx(idx);
                            }}
                            className={cn(
                              'rounded-xl overflow-hidden border transition-all text-left bg-black/60',
                              selected
                                ? 'border-white ring-1 ring-white/40'
                                : 'border-white/[0.12] opacity-70 hover:opacity-100'
                            )}
                          >
                            <div className="aspect-[4/3] w-full bg-[#07080B] overflow-hidden">
                              <img
                                src={frame.src}
                                alt={frame.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <p className={cn('text-[10px] font-semibold text-center py-1.5 px-1 truncate', selected ? 'text-white' : 'text-zinc-400')}>
                              {frame.label}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {!hasDocument && !hasLiveness && (
                <div className="py-10 text-center text-xs text-zinc-400">
                  Nenhuma evidência de verificação encontrada para este cliente.
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
};
