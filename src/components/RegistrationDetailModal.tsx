import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileText,
  IdCard,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Phone,
  ScanFace,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { ClientRegistration, RegistrationLink } from '../types/registration';
import { WhatsAppIcon } from './WhatsAppIcon';
import { formatBRL } from '../utils/brFormatters';
import { evaluateLinkFunnel, FUNNEL_STEPS } from '../utils/registrationFunnel';

interface RegistrationDetailModalProps {
  registration: ClientRegistration | null;
  linkedLink: RegistrationLink | null;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
  onClose: () => void;
  onOpenEvidence: (reg: ClientRegistration) => void;
  onApprove: (reg: ClientRegistration) => void;
  onReject: (reg: ClientRegistration) => void;
  onDelete: (reg: ClientRegistration) => void;
  onGoToClient: (clientName: string) => void;
  getClientWhatsAppUrl: (reg: ClientRegistration, isApprovalNotice?: boolean) => string;
}

function formatDateTimeFull(iso?: string): string {
  if (!iso) return '—';
  try {
    return format(new Date(iso), "dd/MM/yyyy 'às' HH:mm");
  } catch {
    return iso;
  }
}

export const RegistrationDetailModal: React.FC<RegistrationDetailModalProps> = ({
  registration,
  linkedLink,
  copiedId,
  onCopy,
  onClose,
  onOpenEvidence,
  onApprove,
  onReject,
  onDelete,
  onGoToClient,
  getClientWhatsAppUrl
}) => {
  useEffect(() => {
    if (!registration) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [registration, onClose]);

  const completedSteps = useMemo(() => {
    if (!registration) return [];
    if (linkedLink) {
      const evaluated = evaluateLinkFunnel(linkedLink, registration);
      return FUNNEL_STEPS.filter((_, idx) => evaluated.reached[idx]);
    }
    return [...FUNNEL_STEPS];
  }, [registration, linkedLink]);

  if (!registration || typeof document === 'undefined') return null;

  const shortCode = registration.linkId
    ? `#${registration.linkId.slice(-6).toUpperCase()}`
    : `#${registration.id.slice(-6).toUpperCase()}`;

  const hasDocument = Boolean(registration.idDocumentFront || registration.idDocumentBack);
  const hasLiveness =
    registration.livenessStatus === 'verified' ||
    Boolean(
      registration.livenessFrontSnapshot ||
        registration.livenessLeftSnapshot ||
        registration.livenessRightSnapshot
    );
  const hasEvidence = hasDocument || hasLiveness;

  const statusMeta =
    registration.status === 'approved'
      ? {
          label: 'Aprovado',
          className: 'bg-emerald-500/10 border-emerald-400/30 text-emerald-400'
        }
      : registration.status === 'rejected'
      ? {
          label: 'Reprovado',
          className: 'bg-red-500/10 border-red-400/30 text-red-400'
        }
      : {
          label: 'Aguardando',
          className: 'bg-amber-500/10 border-amber-400/30 text-amber-400'
        };

  return createPortal(
    <div className="fixed inset-0 z-[190] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/85 backdrop-blur-sm"
      />

      <div className="relative w-full h-dvh sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl flex flex-col overflow-hidden bg-[#07080B] border-0 sm:border sm:border-white/[0.14] sm:rounded-3xl rounded-none shadow-2xl">
        {/* Executive Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-white/[0.08] px-5 sm:px-7 pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-6 pb-4 bg-[#0A0C10]">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-full bg-white/[0.05] border border-white/[0.18] flex items-center justify-center text-white font-semibold text-sm uppercase shrink-0">
              {registration.fullName.charAt(0)}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base sm:text-lg font-semibold text-white tracking-tight leading-snug break-words">
                  {registration.fullName}
                </h3>
                <span
                  className={cn(
                    'text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-md border shrink-0',
                    statusMeta.className
                  )}
                >
                  {statusMeta.label}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums flex-wrap">
                <span className="font-mono text-zinc-400">{shortCode}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDateTimeFull(registration.submittedAt)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="w-9 h-9 shrink-0 rounded-full bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Dossier Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar px-5 sm:px-7 py-5 space-y-6">
          {/* Financial Strip */}
          <div className="rounded-2xl border border-white/[0.1] bg-[#0A0C10] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
            <div className="px-4 py-3.5 space-y-1">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">
                {registration.status === 'approved' && registration.approvedAmount
                  ? 'Valor aprovado'
                  : 'Valor solicitado'}
              </span>
              <p className="text-lg font-semibold text-white tabular-nums tracking-tight">
                {formatBRL(
                  registration.status === 'approved' && registration.approvedAmount
                    ? registration.approvedAmount
                    : registration.requestedAmount
                )}
              </p>
              {registration.status === 'approved' &&
                registration.approvedAmount &&
                registration.approvedAmount !== registration.requestedAmount && (
                  <span className="text-[11px] text-zinc-500 tabular-nums block">
                    Solicitado: {formatBRL(registration.requestedAmount)}
                  </span>
                )}
            </div>

            <div className="px-4 py-3.5 space-y-1">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">
                Renda mensal
              </span>
              <p className="text-base font-medium text-zinc-100 tabular-nums tracking-tight">
                {formatBRL(registration.monthlyIncome)}
              </p>
            </div>

            <div className="px-4 py-3.5 space-y-1">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">
                CPF
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-mono font-medium text-zinc-100 tabular-nums">
                  {registration.cpf}
                </span>
                <button
                  type="button"
                  onClick={() => onCopy(registration.cpf, `detail-cpf-${registration.id}`)}
                  className="text-zinc-400 hover:text-white transition-colors shrink-0 p-1 rounded-md hover:bg-white/[0.06]"
                  title="Copiar CPF"
                >
                  {copiedId === `detail-cpf-${registration.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Client Information */}
          <section className="space-y-2.5">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 px-0.5">
              Dados do Cliente
            </h4>

            <div className="rounded-2xl border border-white/[0.09] bg-[#0A0C10] divide-y divide-white/[0.07]">
              <div className="px-4 py-3.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <Briefcase className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="text-[11px] text-zinc-500 block">Profissão</span>
                    <span className="text-xs sm:text-sm font-medium text-zinc-100 break-words leading-snug">
                      {registration.profession || '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-3 min-w-0">
                  <Phone className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="text-[11px] text-zinc-500 block">WhatsApp</span>
                    <span className="text-xs sm:text-sm font-medium text-zinc-100 tabular-nums whitespace-nowrap">
                      {registration.phone}
                    </span>
                  </div>
                </div>
                <a
                  href={getClientWhatsAppUrl(registration, registration.status === 'approved')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.12] text-white text-xs font-medium transition-colors inline-flex items-center gap-1.5 shrink-0"
                >
                  <WhatsAppIcon variant="current" className="w-3.5 h-3.5" />
                  Chamar
                </a>
              </div>

              {registration.email && (
                <div className="px-4 py-3.5 flex items-start gap-3">
                  <Mail className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-zinc-500 block">E-mail</span>
                    <span className="text-xs sm:text-sm font-medium text-zinc-100 break-all">
                      {registration.email}
                    </span>
                  </div>
                </div>
              )}

              <div className="px-4 py-3.5 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] text-zinc-500 block">Endereço completo</span>
                  <span className="text-xs sm:text-sm font-medium text-zinc-200 break-words leading-relaxed">
                    {registration.address || '—'}
                  </span>
                </div>
              </div>

              {registration.notes && (
                <div className="px-4 py-3.5 flex items-start gap-3">
                  <FileText className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-zinc-500 block">Observações</span>
                    <span className="text-xs sm:text-sm text-zinc-300 break-words leading-relaxed">
                      {registration.notes}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Receiving Details / PIX */}
          <section className="space-y-2.5">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 px-0.5">
              Recebimento (
              {registration.receivingType === 'PIX'
                ? registration.pixKeyType
                  ? `PIX ${registration.pixKeyType}`
                  : 'PIX'
                : 'Conta Bancária'}
              )
            </h4>

            <div className="rounded-2xl border border-white/[0.11] bg-[#0A0C10] px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <Landmark className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  {registration.pixKey && (
                    <p className="text-sm font-mono font-semibold text-white break-all">
                      {registration.pixKey}
                    </p>
                  )}
                  <p className="text-xs text-zinc-400 break-words leading-relaxed">
                    {registration.receivingDetails}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onCopy(
                    registration.pixKey || registration.receivingDetails,
                    `detail-pix-${registration.id}`
                  )
                }
                className={cn(
                  'px-3.5 py-2 rounded-xl border text-xs font-semibold shrink-0 transition-colors inline-flex items-center justify-center gap-1.5',
                  copiedId === `detail-pix-${registration.id}`
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-400'
                    : 'bg-white/[0.06] border-white/[0.16] text-white hover:bg-white/[0.14]'
                )}
              >
                {copiedId === `detail-pix-${registration.id}` ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === `detail-pix-${registration.id}`
                  ? 'Copiado'
                  : registration.receivingType === 'PIX'
                  ? 'Copiar PIX'
                  : 'Copiar Dados'}
              </button>
            </div>
          </section>

          {/* Completed Steps */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                Etapas concluídas
              </h4>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {completedSteps.length}/{FUNNEL_STEPS.length}
              </span>
            </div>

            <div className="rounded-2xl border border-white/[0.09] bg-[#0A0C10] px-4 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
              {completedSteps.map((step) => {
                const isFinal = step.order === 9;
                return (
                  <div
                    key={step.id}
                    className="flex items-center gap-2.5 text-xs min-w-0"
                  >
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full flex items-center justify-center shrink-0',
                        isFinal
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-white/[0.1] text-zinc-200'
                      )}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                    <span
                      className={cn(
                        'leading-snug',
                        isFinal ? 'text-emerald-400 font-medium' : 'text-zinc-200'
                      )}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Restricted Internal Evidence Area */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 inline-flex items-center gap-1.5">
                <Lock className="w-3 h-3" />
                Evidências Internas
              </h4>
              <span className="text-[10px] text-zinc-500">
                Visível apenas neste painel
              </span>
            </div>

            <div className="rounded-2xl border border-white/[0.11] bg-[#0A0C10] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2 text-xs text-zinc-200 font-medium">
                  <ShieldCheck
                    className={cn(
                      'w-4 h-4 shrink-0',
                      hasDocument && hasLiveness ? 'text-emerald-400' : 'text-zinc-400'
                    )}
                  />
                  <span>
                    {hasEvidence
                      ? 'Documentação e biometria registradas'
                      : 'Nenhuma evidência anexada neste registro'}
                  </span>
                </div>

                {hasEvidence && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 pl-6">
                    {hasDocument && (
                      <span className="inline-flex items-center gap-1.5">
                        <IdCard className="w-3.5 h-3.5 text-zinc-300" />
                        {registration.idDocumentFront && registration.idDocumentBack
                          ? `Frente e verso ${registration.idDocumentType || 'RG/CNH'}`
                          : registration.idDocumentBack
                          ? `Verso ${registration.idDocumentType || 'RG/CNH'}`
                          : `Frente ${registration.idDocumentType || 'RG/CNH'}`}
                      </span>
                    )}
                    {hasLiveness && (
                      <span className="inline-flex items-center gap-1.5">
                        <ScanFace className="w-3.5 h-3.5 text-zinc-300" />
                        Verificação facial validada
                      </span>
                    )}
                  </div>
                )}
              </div>

              {hasEvidence && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(registration)}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.08] border border-white/[0.18] hover:bg-white/[0.15] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Abrir evidências
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Sticky Executive Action Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-[#0A0C10]/95 backdrop-blur-md px-5 sm:px-7 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 flex flex-wrap items-center gap-2.5">
          {registration.status === 'pending' && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onApprove(registration);
                }}
                className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-gradient-to-r from-white via-zinc-100 to-zinc-300 hover:brightness-105 text-black text-xs font-bold uppercase tracking-[0.08em] transition-all inline-flex items-center justify-center gap-1.5 active:scale-[0.99]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Aprovar Crédito
              </button>
              <button
                type="button"
                onClick={() => {
                  onReject(registration);
                  onClose();
                }}
                className="py-3 px-4 rounded-xl border border-red-500/25 bg-red-500/[0.07] hover:bg-red-500/[0.14] text-red-400 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                Reprovar
              </button>
            </>
          )}

          {registration.status === 'approved' && (
            <>
              <div className="flex-1 min-w-[140px] flex items-center gap-2 text-xs font-semibold text-emerald-400 tabular-nums">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Aprovado · {formatBRL(registration.approvedAmount || registration.requestedAmount)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToClient(registration.fullName);
                }}
                className="py-2.5 px-4 rounded-xl bg-white/[0.08] border border-white/[0.16] hover:bg-white/[0.15] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                Ver Cliente
              </button>
            </>
          )}

          {registration.status === 'rejected' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onApprove(registration);
              }}
              className="flex-1 py-3 px-4 rounded-xl bg-white/[0.08] border border-white/[0.18] hover:bg-white/[0.15] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Reanalisar
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onDelete(registration);
            }}
            aria-label="Excluir cadastro"
            title="Excluir cadastro"
            className="py-2.5 px-3.5 rounded-xl border border-red-500/25 bg-red-500/[0.06] text-red-300 hover:text-red-200 hover:border-red-400/45 hover:bg-red-500/[0.14] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Excluir cadastro</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
