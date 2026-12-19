import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Link2,
  Copy,
  Check,
  Plus,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Trash2,
  Briefcase,
  MapPin,
  Phone,
  FileText,
  Landmark,
  DollarSign,
  Clock,
  Power,
  Users,
  X,
  Calendar,
  Sparkles,
  Mail,
  IdCard,
  ScanFace,
  ShieldCheck,
  Eye,
  Share2,
  ChevronDown
} from 'lucide-react';
import { format, addMonths } from 'date-fns';
import { cn } from '../lib/utils';
import { ClientRegistration, IdentityVerificationRecord, RegistrationLink } from '../types/registration';
import { WhatsAppIcon } from './WhatsAppIcon';
import { IdentityEvidenceModal } from './IdentityEvidenceModal';
import { formatBRL, formatCurrencyInputBRL, parseCurrencyBRL } from '../utils/brFormatters';

interface OnlineRegistrationTabProps {
  isDark: boolean;
  lenderName?: string;
  links: RegistrationLink[];
  isGeneratingLink: boolean;
  onGenerateNewLink: () => Promise<string | null>;
  onToggleLinkActive: (link: RegistrationLink) => Promise<void>;
  onDeleteLink: (link: RegistrationLink) => Promise<void>;
  registrations: ClientRegistration[];
  defaultInterestRate: number;
  onApproveRegistration: (
    reg: ClientRegistration,
    approval: {
      capital: number;
      interestRatePercent: number;
      date: string;
      dueDate: string;
      status: 'Pendente' | 'Agendado';
    }
  ) => Promise<void>;
  onRejectRegistration: (reg: ClientRegistration) => Promise<void>;
  onDeleteRegistration: (reg: ClientRegistration) => Promise<void>;
  onGoToClient: (clientName: string) => void;
}

type TrackerState = 'done' | 'active' | 'pending';

interface TrackerStepItem {
  id: string;
  label: string;
  shortLabel: string;
  detail: string;
  state: TrackerState;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '';
  try {
    return format(new Date(iso), 'HH:mm');
  } catch {
    return '';
  }
}

function formatShortDateTime(iso?: string): string {
  if (!iso) return '';
  try {
    return format(new Date(iso), "dd/MM 'às' HH:mm");
  } catch {
    return '';
  }
}

function buildLinkProgress(link: RegistrationLink, linkedSubmission: ClientRegistration | null) {
  const p = link.progress;
  const isSubmitted = Boolean(p?.submittedAt || linkedSubmission);
  const isAccessed = Boolean(
    p?.accessedAt ||
      p?.basicDataDone ||
      p?.pixDone ||
      p?.documentDone ||
      p?.livenessDone ||
      p?.clientLabel ||
      isSubmitted
  );
  const basicDone = Boolean(p?.basicDataDone || isSubmitted);
  const pixDone = Boolean(p?.pixDone || isSubmitted);
  const basicAndPixDone = basicDone && pixDone;
  const basicOrPixPartial = (basicDone || pixDone) && !basicAndPixDone;
  const docDone = Boolean(p?.documentDone || linkedSubmission?.idDocumentFront || isSubmitted);
  const livenessDone = Boolean(
    p?.livenessDone || linkedSubmission?.livenessStatus === 'verified' || isSubmitted
  );

  const steps: TrackerStepItem[] = [
    {
      id: 'access',
      label: 'Acesso ao link',
      shortLabel: 'Acesso',
      detail: isAccessed
        ? p?.accessedAt
          ? `Às ${formatShortTime(p.accessedAt)}`
          : 'Aberto'
        : 'Aguardando',
      state: isAccessed ? 'done' : link.active ? 'active' : 'pending'
    },
    {
      id: 'data',
      label: 'Dados básicos e PIX',
      shortLabel: 'Dados / PIX',
      detail: basicAndPixDone
        ? 'Concluído'
        : basicOrPixPartial
        ? basicDone
          ? 'Falta PIX'
          : 'Faltam dados'
        : isAccessed
        ? 'Preenchendo'
        : 'Aguardando',
      state: basicAndPixDone ? 'done' : isAccessed ? 'active' : 'pending'
    },
    {
      id: 'document',
      label: 'Foto da identidade',
      shortLabel: 'Identidade',
      detail: docDone ? 'Enviada' : basicAndPixDone ? 'Pendente' : 'Aguardando',
      state: docDone ? 'done' : basicAndPixDone ? 'active' : 'pending'
    },
    {
      id: 'liveness',
      label: 'Verificação facial',
      shortLabel: 'Facial',
      detail: livenessDone ? 'Validada' : docDone ? 'Pendente' : 'Aguardando',
      state: livenessDone ? 'done' : docDone ? 'active' : 'pending'
    },
    {
      id: 'submitted',
      label: 'Conclusão e envio',
      shortLabel: 'Envio',
      detail: isSubmitted
        ? formatShortTime(p?.submittedAt || linkedSubmission?.submittedAt) || 'Enviado'
        : livenessDone
        ? 'Finalizando'
        : 'Aguardando',
      state: isSubmitted ? 'done' : livenessDone ? 'active' : 'pending'
    }
  ];

  const completedCount = steps.filter((s) => s.state === 'done').length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  const statusText = isSubmitted
    ? 'Concluído'
    : !link.active
    ? 'Pausado'
    : isAccessed
    ? 'Em andamento'
    : 'Aguardando acesso';

  const clientDisplayName =
    linkedSubmission?.fullName || p?.clientLabel || 'Aguardando cliente';

  const lastUpdate = p?.updatedAt || linkedSubmission?.submittedAt || link.createdAt;

  return {
    steps,
    completedCount,
    progressPercent,
    isSubmitted,
    isAccessed,
    statusText,
    clientDisplayName,
    lastUpdate
  };
}

export const OnlineRegistrationTab: React.FC<OnlineRegistrationTabProps> = ({
  isDark,
  lenderName,
  links,
  isGeneratingLink,
  onGenerateNewLink,
  onToggleLinkActive,
  onDeleteLink,
  registrations,
  defaultInterestRate,
  onApproveRegistration,
  onRejectRegistration,
  onDeleteRegistration,
  onGoToClient
}) => {
  // Only show URL / Copy / WhatsApp after the user explicitly generates a link in this session
  const [generatedLinkId, setGeneratedLinkId] = useState<string | null>(null);
  const [expandedShareLinkId, setExpandedShareLinkId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Approval Modal State
  const [approvingReg, setApprovingReg] = useState<ClientRegistration | null>(null);
  const [approvalCapitalStr, setApprovalCapitalStr] = useState('');
  const [approvalInterestStr, setApprovalInterestStr] = useState('');
  const [approvalDate, setApprovalDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [approvalDueDate, setApprovalDueDate] = useState(format(addMonths(new Date(), 1), 'yyyy-MM-dd'));
  const [approvalStatus, setApprovalStatus] = useState<'Pendente' | 'Agendado'>('Pendente');
  const [isApproving, setIsApproving] = useState(false);

  // Identity Evidence Preview Modal State
  const [viewingEvidenceReg, setViewingEvidenceReg] = useState<ClientRegistration | null>(null);

  const registrationsByLinkId = useMemo(() => {
    const map = new Map<string, ClientRegistration>();
    registrations.forEach((reg) => {
      if (reg.linkId && !map.has(reg.linkId)) {
        map.set(reg.linkId, reg);
      }
    });
    return map;
  }, [registrations]);

  const justGeneratedLink = useMemo(() => {
    if (!generatedLinkId) return null;
    return links.find((l) => l.linkId === generatedLinkId || l.id === generatedLinkId) || null;
  }, [generatedLinkId, links]);

  const buildUrl = (linkId: string) =>
    `${window.location.origin}/?cadastro=${encodeURIComponent(linkId)}`;

  const resolvedLenderName = useMemo(() => {
    const candidate = (lenderName || '').trim();
    if (!candidate || candidate.toLowerCase() === 'nexus private') {
      return 'Credor Autorizado';
    }
    return candidate;
  }, [lenderName]);

  const getWhatsAppInviteUrl = (link: RegistrationLink) => {
    const name = (link.lenderName || resolvedLenderName).trim() || 'Credor Autorizado';
    const message = `*NEXUS PRIVATE*\nCredor: *${name}*\n\nOlá! Segue seu link exclusivo e seguro para realizar seu cadastro online:\n\n${buildUrl(link.linkId)}\n\nAssim que enviar, nossa equipe fará a análise.`;
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  };

  const getClientWhatsAppUrl = (reg: ClientRegistration, isApprovalNotice = false) => {
    const digits = reg.phone.replace(/\D/g, '');
    const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
    const firstName = reg.fullName.trim().split(' ')[0];
    const msg = isApprovalNotice
      ? `Olá ${firstName}! Seu cadastro de crédito foi aprovado no valor de ${formatBRL(reg.approvedAmount || reg.requestedAmount)}. Em breve o valor será transferido para os dados informados!`
      : `Olá ${firstName}! Recebemos sua solicitação de crédito no valor de ${formatBRL(reg.requestedAmount)}.`;
    return `https://wa.me/${fullNumber}?text=${encodeURIComponent(msg)}`;
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleGenerateClick = async () => {
    const newId = await onGenerateNewLink();
    if (newId) {
      setGeneratedLinkId(newId);
      setExpandedShareLinkId(null);
    }
  };

  const activeTrackedLinksCount = useMemo(() => {
    return links.filter((l) => l.active && !l.progress?.submittedAt && !registrationsByLinkId.has(l.linkId)).length;
  }, [links, registrationsByLinkId]);

  const counts = useMemo(() => {
    return {
      pending: registrations.filter((r) => r.status === 'pending').length,
      approved: registrations.filter((r) => r.status === 'approved').length,
      rejected: registrations.filter((r) => r.status === 'rejected').length
    };
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    return registrations.filter((r) => r.status === statusFilter);
  }, [registrations, statusFilter]);

  const openApprovalModal = (reg: ClientRegistration) => {
    setApprovingReg(reg);
    setApprovalCapitalStr(
      (reg.requestedAmount || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
    setApprovalInterestStr(String(defaultInterestRate > 0 ? defaultInterestRate : 10));
    setApprovalDate(format(new Date(), 'yyyy-MM-dd'));
    setApprovalDueDate(format(addMonths(new Date(), 1), 'yyyy-MM-dd'));
    setApprovalStatus('Pendente');
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingReg) return;
    const capitalNum = parseCurrencyBRL(approvalCapitalStr);
    const interestNum = parseFloat(approvalInterestStr.replace(',', '.')) || 0;
    if (capitalNum <= 0) return;

    setIsApproving(true);
    try {
      await onApproveRegistration(approvingReg, {
        capital: capitalNum,
        interestRatePercent: interestNum,
        date: approvalDate,
        dueDate: approvalDueDate,
        status: approvalStatus
      });
      setApprovingReg(null);
    } finally {
      setIsApproving(false);
    }
  };

  const previewCapital = parseCurrencyBRL(approvalCapitalStr);
  const previewRate = (parseFloat(approvalInterestStr.replace(',', '.')) || 0) / 100;
  const previewInterest = Math.round(previewCapital * previewRate * 100) / 100;
  const previewTotal = Math.round((previewCapital + previewInterest) * 100) / 100;

  const emptyMessage =
    statusFilter === 'pending'
      ? 'Nenhum cadastro aguardando análise.'
      : statusFilter === 'approved'
      ? 'Nenhum cadastro aprovado.'
      : 'Nenhum cadastro reprovado.';

  return (
    <div className="space-y-5 sm:space-y-6 pb-6 sm:pb-4">
      {/* Main Primary Block: Generate Exclusive Link (No URL/Copy/WhatsApp before generating) */}
      <div
        className={cn(
          'rounded-2xl border overflow-hidden transition-colors',
          isDark ? 'bg-[#090B0F] border-white/[0.14]' : 'bg-white border-slate-200 shadow-sm'
        )}
      >
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={cn(
                'w-10 h-10 rounded-xl border flex items-center justify-center shrink-0',
                isDark
                  ? 'bg-white/[0.06] border-white/[0.16] text-white'
                  : 'bg-slate-100 border-slate-200 text-slate-900'
              )}
            >
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                className={cn(
                  'text-sm sm:text-base font-semibold tracking-tight',
                  isDark ? 'text-white' : 'text-slate-900'
                )}
              >
                Novo Link de Cadastro
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                Cada link é exclusivo para um cliente. Gere abaixo para liberar o envio e acompanhar o progresso em tempo real.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isGeneratingLink}
            onClick={handleGenerateClick}
            className={cn(
              'w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-[0.12em] transition-all flex items-center justify-center gap-2 shrink-0 active:scale-[0.98] disabled:opacity-60',
              isDark
                ? 'bg-gradient-to-r from-white via-zinc-200 to-zinc-300 text-black hover:brightness-105'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            )}
          >
            {isGeneratingLink ? (
              <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
            ) : (
              <Plus className="w-4 h-4 stroke-[2.5]" />
            )}
            <span>
              {isGeneratingLink
                ? 'Gerando...'
                : justGeneratedLink
                ? 'Gerar Outro Link'
                : 'Gerar Link Exclusivo'}
            </span>
          </button>
        </div>

        {/* Share controls appear ONLY after generating a link in this action */}
        {justGeneratedLink && (
          <div
            className={cn(
              'border-t px-5 py-4 sm:px-6 space-y-3',
              isDark ? 'border-white/[0.1] bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-white shrink-0" />
                <span className={cn('text-xs font-semibold truncate', isDark ? 'text-white' : 'text-slate-900')}>
                  Link exclusivo #{justGeneratedLink.linkId.slice(-6).toUpperCase()} pronto para envio
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGeneratedLinkId(null)}
                aria-label="Ocultar link recém-gerado"
                className="p-1 rounded-lg text-zinc-500 hover:text-white transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div
              className={cn(
                'rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2',
                isDark ? 'bg-black/60 border-white/[0.12]' : 'bg-white border-slate-200'
              )}
            >
              <p
                className={cn(
                  'text-[11px] sm:text-xs font-mono break-all select-all leading-relaxed',
                  isDark ? 'text-zinc-200' : 'text-slate-700'
                )}
              >
                {buildUrl(justGeneratedLink.linkId)}
              </p>
              <a
                href={buildUrl(justGeneratedLink.linkId)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir link"
                title="Abrir link"
                className={cn(
                  'p-1.5 rounded-lg border transition-colors shrink-0',
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.12] text-zinc-300 hover:text-white hover:bg-white/[0.1]'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                )}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(buildUrl(justGeneratedLink.linkId), `gen-${justGeneratedLink.linkId}`)}
                className={cn(
                  'py-2.5 px-3.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 active:scale-[0.98]',
                  isDark
                    ? 'bg-white text-black hover:bg-zinc-200'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                )}
              >
                {copiedId === `gen-${justGeneratedLink.linkId}` ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === `gen-${justGeneratedLink.linkId}` ? 'Copiado!' : 'Copiar Link'}
              </button>

              <a
                href={getWhatsAppInviteUrl(justGeneratedLink)}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'py-2.5 px-3.5 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-2 active:scale-[0.98]',
                  isDark
                    ? 'bg-white/[0.08] border-white/[0.2] text-white hover:bg-white/[0.14]'
                    : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                )}
              >
                <WhatsAppIcon variant="current" className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Enviar WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Individual Per-Link Live Tracking */}
      {links.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h4
              className={cn(
                'text-xs font-semibold uppercase tracking-[0.14em]',
                isDark ? 'text-zinc-300' : 'text-slate-700'
              )}
            >
              Acompanhamento por Link
            </h4>
            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
              {activeTrackedLinksCount > 0
                ? `${activeTrackedLinksCount} ${activeTrackedLinksCount === 1 ? 'ativo' : 'ativos'} · ${links.length} no total`
                : `${links.length} ${links.length === 1 ? 'link' : 'links'}`}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {links.map((link) => {
              const linkedSub = registrationsByLinkId.get(link.linkId) || null;
              const info = buildLinkProgress(link, linkedSub);
              const shortCode = link.linkId.slice(-6).toUpperCase();
              const isShareOpen = expandedShareLinkId === link.linkId;

              return (
                <div
                  key={link.id}
                  className={cn(
                    'rounded-2xl border overflow-hidden transition-colors',
                    isDark
                      ? 'bg-[#090B0F] border-white/[0.12] hover:border-white/[0.22]'
                      : 'bg-white border-slate-200 shadow-sm'
                  )}
                >
                  {/* Card Top Header */}
                  <div className="px-4 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full shrink-0',
                            info.isSubmitted
                              ? 'bg-white'
                              : link.active && info.isAccessed
                              ? 'bg-white animate-pulse'
                              : 'bg-zinc-500'
                          )}
                        />
                        <span
                          className={cn(
                            'text-xs sm:text-sm font-semibold truncate',
                            info.clientDisplayName === 'Aguardando cliente'
                              ? 'text-zinc-300'
                              : isDark
                              ? 'text-white'
                              : 'text-slate-900'
                          )}
                        >
                          {info.clientDisplayName}
                        </span>
                        <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                          #{shortCode}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-zinc-500 flex-wrap tabular-nums">
                        <span className={cn(info.isSubmitted || (link.active && info.isAccessed) ? 'text-zinc-300 font-medium' : '')}>
                          {info.statusText}
                        </span>
                        <span>·</span>
                        <span>{info.completedCount}/5 etapas</span>
                        {link.createdAt && (
                          <>
                            <span>·</span>
                            <span>{formatShortDateTime(link.createdAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!info.isSubmitted && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedShareLinkId((prev) =>
                                prev === link.linkId ? null : link.linkId
                              )
                            }
                            aria-label="Opções de envio deste link"
                            title="Enviar ou copiar este link"
                            className={cn(
                              'p-1.5 rounded-lg border transition-colors flex items-center gap-1',
                              isShareOpen
                                ? isDark
                                  ? 'bg-white text-black border-white'
                                  : 'bg-slate-900 text-white border-slate-900'
                                : isDark
                                ? 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:text-white hover:bg-white/[0.1]'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            )}
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <ChevronDown
                              className={cn(
                                'w-3 h-3 transition-transform',
                                isShareOpen && 'rotate-180'
                              )}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleLinkActive(link)}
                            aria-label={link.active ? 'Pausar link' : 'Ativar link'}
                            title={link.active ? 'Pausar link' : 'Ativar link'}
                            className={cn(
                              'p-1.5 rounded-lg border transition-colors',
                              isDark
                                ? 'bg-white/[0.04] border-white/[0.1] text-zinc-400 hover:text-white hover:bg-white/[0.1]'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                            )}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (generatedLinkId === link.linkId || generatedLinkId === link.id) {
                            setGeneratedLinkId(null);
                          }
                          onDeleteLink(link);
                        }}
                        aria-label="Remover link"
                        title="Remover link"
                        className={cn(
                          'p-1.5 rounded-lg transition-colors',
                          isDark
                            ? 'text-zinc-500 hover:text-white hover:bg-white/[0.08]'
                            : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                        )}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Inline Share Drawer (Collapsed by default so screen stays clean) */}
                  {isShareOpen && !info.isSubmitted && (
                    <div
                      className={cn(
                        'px-4 pb-3 pt-1 flex items-center gap-2 border-t',
                        isDark ? 'border-white/[0.06] bg-white/[0.02]' : 'border-slate-100 bg-slate-50'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => copyText(buildUrl(link.linkId), `row-${link.linkId}`)}
                        className={cn(
                          'flex-1 py-2 px-3 rounded-lg text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5',
                          isDark
                            ? 'bg-white text-black hover:bg-zinc-200'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        )}
                      >
                        {copiedId === `row-${link.linkId}` ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === `row-${link.linkId}` ? 'Copiado!' : 'Copiar'}
                      </button>

                      <a
                        href={getWhatsAppInviteUrl(link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          'flex-1 py-2 px-3 rounded-lg border text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5',
                          isDark
                            ? 'bg-white/[0.07] border-white/[0.18] text-white hover:bg-white/[0.14]'
                            : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100'
                        )}
                      >
                        <WhatsAppIcon variant="current" className="w-3 h-3" />
                        WhatsApp
                      </a>
                    </div>
                  )}

                  {/* Progress Bar + 5 Individual Milestones */}
                  <div className={cn('px-4 pb-4 pt-2 border-t space-y-2.5', isDark ? 'border-white/[0.07]' : 'border-slate-100')}>
                    <div className={cn('h-1 rounded-full overflow-hidden', isDark ? 'bg-white/[0.09]' : 'bg-slate-200')}>
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500 ease-out',
                          isDark ? 'bg-gradient-to-r from-zinc-400 via-zinc-100 to-white' : 'bg-slate-900'
                        )}
                        style={{ width: `${info.progressPercent}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                      {info.steps.map((step, idx) => {
                        const isDone = step.state === 'done';
                        const isActive = step.state === 'active';

                        return (
                          <div key={step.id} className="min-w-0 flex flex-col items-center text-center gap-1">
                            <div
                              className={cn(
                                'w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold border transition-colors shrink-0',
                                isDone
                                  ? isDark
                                    ? 'bg-white border-white text-black'
                                    : 'bg-slate-900 border-slate-900 text-white'
                                  : isActive
                                  ? isDark
                                    ? 'border-white/75 text-white bg-transparent'
                                    : 'border-slate-700 text-slate-900 bg-transparent'
                                  : isDark
                                  ? 'border-white/[0.14] text-zinc-600 bg-transparent'
                                  : 'border-slate-200 text-slate-400 bg-transparent'
                              )}
                              title={`${step.label}: ${step.detail}`}
                            >
                              {isDone ? <Check className="w-3 h-3 stroke-[3]" /> : idx + 1}
                            </div>
                            <span
                              className={cn(
                                'text-[9px] sm:text-[10px] font-medium leading-tight truncate w-full',
                                isDone || isActive
                                  ? isDark
                                    ? 'text-zinc-200'
                                    : 'text-slate-900'
                                  : 'text-zinc-500'
                              )}
                            >
                              {step.shortLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact Status Tabs (No Search Bar, No Extra Clutter) */}
      <div className="space-y-3 pt-1">
        <div
          className={cn(
            'inline-flex items-center gap-1 p-1 rounded-xl border w-full sm:w-auto',
            isDark ? 'bg-[#090B0F] border-white/[0.12]' : 'bg-slate-100 border-slate-200'
          )}
        >
          {(
            [
              { id: 'pending', label: 'Aguardando', count: counts.pending },
              { id: 'approved', label: 'Aprovados', count: counts.approved },
              { id: 'rejected', label: 'Reprovados', count: counts.rejected }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                'flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap',
                statusFilter === tab.id
                  ? isDark
                    ? 'bg-white text-black'
                    : 'bg-slate-900 text-white'
                  : isDark
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'text-[11px] tabular-nums',
                  statusFilter === tab.id
                    ? isDark
                      ? 'text-black/60'
                      : 'text-white/70'
                    : 'text-zinc-500'
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Clean Registration List (Quiet single-line empty state) */}
        {filteredRegistrations.length === 0 ? (
          <p className="text-xs text-zinc-500 py-1 px-1">{emptyMessage}</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
            {filteredRegistrations.map((reg) => {
              const submittedDateStr = (() => {
                try {
                  return format(new Date(reg.submittedAt), "dd/MM/yyyy 'às' HH:mm");
                } catch {
                  return reg.submittedAt;
                }
              })();

              return (
                <div
                  key={reg.id}
                  className={cn(
                    'rounded-2xl border overflow-hidden transition-colors flex flex-col justify-between',
                    isDark
                      ? 'bg-[#090B0F] border-white/[0.12] hover:border-white/[0.24]'
                      : 'bg-white border-slate-200 shadow-sm'
                  )}
                >
                  {/* Header */}
                  <div className="p-5 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={cn(
                          'w-10 h-10 rounded-full border flex items-center justify-center font-semibold text-sm uppercase shrink-0',
                          isDark
                            ? 'bg-white/[0.06] border-white/[0.16] text-white'
                            : 'bg-slate-100 border-slate-200 text-slate-800'
                        )}
                      >
                        {reg.fullName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h4
                          className={cn(
                            'text-sm sm:text-base font-semibold tracking-tight break-words leading-snug',
                            isDark ? 'text-white' : 'text-slate-900'
                          )}
                        >
                          {reg.fullName}
                        </h4>
                        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 mt-0.5 tabular-nums flex-wrap">
                          <Clock className="w-3 h-3" />
                          <span>{submittedDateStr}</span>
                          {reg.linkId && (
                            <span className="font-mono text-zinc-500">
                              · #{reg.linkId.slice(-6).toUpperCase()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'text-[11px] font-semibold px-2.5 py-1 rounded-lg border shrink-0',
                        reg.status === 'approved'
                          ? isDark
                            ? 'bg-white/[0.1] border-white/[0.25] text-white'
                            : 'bg-slate-900 border-slate-900 text-white'
                          : reg.status === 'rejected'
                          ? isDark
                            ? 'bg-white/[0.03] border-white/[0.1] text-zinc-400'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                          : isDark
                          ? 'bg-white/[0.05] border-white/[0.16] text-zinc-200'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      )}
                    >
                      {reg.status === 'pending'
                        ? 'Aguardando'
                        : reg.status === 'approved'
                        ? 'Aprovado'
                        : 'Reprovado'}
                    </span>
                  </div>

                  {/* Metric Strip */}
                  <div
                    className={cn(
                      'border-t border-b grid grid-cols-2 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x',
                      isDark
                        ? 'border-white/[0.08] divide-white/[0.08]'
                        : 'bg-slate-50/70 border-slate-100 divide-slate-200'
                    )}
                  >
                    <div className="px-4 py-3 min-w-0">
                      <span className="text-[11px] text-zinc-400 block">Solicitado</span>
                      <p
                        className={cn(
                          'text-sm sm:text-base font-bold tabular-nums mt-0.5',
                          isDark ? 'text-white' : 'text-slate-900'
                        )}
                      >
                        {formatBRL(reg.requestedAmount)}
                      </p>
                    </div>

                    <div className="px-4 py-3 min-w-0">
                      <span className="text-[11px] text-zinc-400 block">Renda</span>
                      <p
                        className={cn(
                          'text-sm font-semibold tabular-nums mt-0.5',
                          isDark ? 'text-zinc-200' : 'text-slate-800'
                        )}
                      >
                        {formatBRL(reg.monthlyIncome)}
                      </p>
                    </div>

                    <div className="col-span-2 sm:col-span-1 px-4 py-3 min-w-0">
                      <span className="text-[11px] text-zinc-400 block">CPF</span>
                      <div className="flex items-center justify-between gap-2 mt-0.5 min-w-0">
                        <p
                          className={cn(
                            'text-xs font-mono font-medium tabular-nums break-all',
                            isDark ? 'text-zinc-200' : 'text-slate-800'
                          )}
                        >
                          {reg.cpf}
                        </p>
                        <button
                          type="button"
                          onClick={() => copyText(reg.cpf, `cpf-${reg.id}`)}
                          className="text-zinc-400 hover:text-white transition-colors shrink-0"
                          title="Copiar CPF"
                        >
                          {copiedId === `cpf-${reg.id}` ? (
                            <Check className="w-3.5 h-3.5 text-white" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="p-5 space-y-3 text-xs flex-1">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Briefcase className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] text-zinc-500 block">Profissão</span>
                        <span
                          className={cn(
                            'font-medium break-words',
                            isDark ? 'text-zinc-200' : 'text-slate-800'
                          )}
                        >
                          {reg.profession}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 min-w-0">
                      <Phone className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] text-zinc-500 block">WhatsApp</span>
                          <span
                            className={cn(
                              'font-medium tabular-nums whitespace-nowrap',
                              isDark ? 'text-zinc-200' : 'text-slate-800'
                            )}
                          >
                            {reg.phone}
                          </span>
                        </div>
                        <a
                          href={getClientWhatsAppUrl(reg, reg.status === 'approved')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            'px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors flex items-center gap-1.5 shrink-0',
                            isDark
                              ? 'bg-white/[0.06] border-white/[0.16] text-white hover:bg-white/[0.12]'
                              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                          )}
                        >
                          <WhatsAppIcon variant="current" className="w-3.5 h-3.5" />
                          Chamar
                        </a>
                      </div>
                    </div>

                    {reg.email && (
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Mail className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] text-zinc-500 block">E-mail</span>
                          <span
                            className={cn(
                              'font-medium break-all',
                              isDark ? 'text-zinc-200' : 'text-slate-800'
                            )}
                          >
                            {reg.email}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2.5 min-w-0">
                      <MapPin className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] text-zinc-500 block">Endereço</span>
                        <span
                          className={cn(
                            'font-medium break-words',
                            isDark ? 'text-zinc-200' : 'text-slate-700'
                          )}
                        >
                          {reg.address}
                        </span>
                      </div>
                    </div>

                    <div
                      className={cn(
                        'pt-3 border-t flex items-start justify-between gap-3',
                        isDark ? 'border-white/[0.08]' : 'border-slate-100'
                      )}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <Landmark className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] text-zinc-500 block">
                            Recebimento ({reg.receivingType === 'PIX' ? 'PIX' : 'Conta'})
                          </span>
                          <p
                            className={cn(
                              'text-xs font-medium break-words mt-0.5',
                              isDark ? 'text-white' : 'text-slate-900'
                            )}
                          >
                            {reg.receivingDetails}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(reg.pixKey || reg.receivingDetails, `pix-${reg.id}`)}
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shrink-0 transition-colors flex items-center gap-1',
                          copiedId === `pix-${reg.id}`
                            ? isDark
                              ? 'bg-white text-black border-white'
                              : 'bg-slate-900 text-white border-slate-900'
                            : isDark
                            ? 'bg-white/[0.04] border-white/[0.14] text-zinc-200 hover:text-white hover:border-white/[0.28]'
                            : 'bg-white border-slate-200 text-slate-700'
                        )}
                      >
                        {copiedId === `pix-${reg.id}` ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === `pix-${reg.id}` ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>

                    {reg.notes && (
                      <div className="flex items-start gap-2.5 pt-1 min-w-0">
                        <FileText className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] text-zinc-500 block">Observações</span>
                          <span className="text-xs text-zinc-300 break-words">{reg.notes}</span>
                        </div>
                      </div>
                    )}

                    {(reg.idDocumentFront || reg.livenessStatus === 'verified') && (
                      <div
                        className={cn(
                          'pt-3 border-t space-y-2',
                          isDark ? 'border-white/[0.08]' : 'border-slate-100'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
                            Identidade verificada
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewingEvidenceReg(reg)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors flex items-center gap-1 shrink-0',
                              isDark
                                ? 'bg-white/[0.06] border-white/[0.16] text-white hover:bg-white/[0.14]'
                                : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                            )}
                          >
                            <Eye className="w-3 h-3" />
                            Ver evidências
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {reg.idDocumentFront && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border',
                                isDark
                                  ? 'bg-white/[0.05] border-white/[0.16] text-zinc-200'
                                  : 'bg-slate-100 border-slate-200 text-slate-700'
                              )}
                            >
                              <IdCard className="w-3.5 h-3.5" />
                              Frente {reg.idDocumentType || 'RG/CNH'}
                            </span>
                          )}
                          {reg.livenessStatus === 'verified' && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border',
                                isDark
                                  ? 'bg-white/[0.05] border-white/[0.16] text-zinc-200'
                                  : 'bg-slate-100 border-slate-200 text-slate-700'
                              )}
                            >
                              <ScanFace className="w-3.5 h-3.5" />
                              Prova de vida
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div
                    className={cn(
                      'px-5 py-3.5 border-t flex flex-wrap items-center gap-2',
                      isDark ? 'border-white/[0.08] bg-black/40' : 'border-slate-100 bg-slate-50/50'
                    )}
                  >
                    {reg.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openApprovalModal(reg)}
                          className={cn(
                            'flex-1 py-2 px-4 rounded-xl text-xs font-semibold active:scale-95 transition-all flex items-center justify-center gap-1.5',
                            isDark
                              ? 'bg-white hover:bg-zinc-200 text-black'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          )}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectRegistration(reg)}
                          className={cn(
                            'py-2 px-3.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 active:scale-95',
                            isDark
                              ? 'bg-white/[0.04] border-white/[0.14] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          )}
                        >
                          <XCircle className="w-4 h-4" />
                          Reprovar
                        </button>
                      </>
                    )}

                    {reg.status === 'approved' && (
                      <>
                        <div
                          className={cn(
                            'flex-1 text-xs font-semibold flex items-center gap-2 tabular-nums min-w-[140px]',
                            isDark ? 'text-white' : 'text-slate-900'
                          )}
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{formatBRL(reg.approvedAmount || reg.requestedAmount)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onGoToClient(reg.fullName)}
                          className={cn(
                            'py-2 px-3.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-95',
                            isDark
                              ? 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                          )}
                        >
                          <Users className="w-3.5 h-3.5" />
                          Ver Cliente
                        </button>
                      </>
                    )}

                    {reg.status === 'rejected' && (
                      <button
                        type="button"
                        onClick={() => openApprovalModal(reg)}
                        className={cn(
                          'flex-1 py-2 px-4 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-2',
                          isDark
                            ? 'bg-white/[0.06] border-white/[0.18] text-white hover:bg-white/[0.14]'
                            : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                        )}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Reanalisar
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteRegistration(reg)}
                      className={cn(
                        'p-2 rounded-xl transition-colors active:scale-95',
                        isDark
                          ? 'text-zinc-500 hover:text-white hover:bg-white/[0.08]'
                          : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                      )}
                      title="Excluir Solicitação"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Credit Approval Modal */}
      {approvingReg && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            onClick={() => setApprovingReg(null)}
            className="absolute inset-0 bg-black/85 backdrop-blur-sm"
          />
          <div className="relative w-full h-dvh sm:h-auto sm:max-h-[90dvh] sm:max-w-lg flex flex-col overflow-hidden bg-[#000000] sm:bg-[#090A0D] border-0 sm:border sm:border-white/[0.14] sm:rounded-3xl rounded-none shadow-2xl">
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 sm:px-7 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-6 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 shrink-0 rounded-full bg-white/[0.08] border border-white/[0.2] flex items-center justify-center text-white">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white tracking-tight truncate">
                    Aprovar Crédito
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">
                    {approvingReg.fullName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApprovingReg(null)}
                aria-label="Fechar"
                className="w-9 h-9 shrink-0 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmApproval} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar px-5 sm:px-7 py-4 sm:py-5 space-y-4">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Dados para Transferência
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(approvingReg.pixKey || approvingReg.receivingDetails, 'modal-pix')}
                      className="shrink-0 text-[11px] font-semibold text-white bg-white/[0.08] hover:bg-white/[0.15] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                    >
                      {copiedId === 'modal-pix' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedId === 'modal-pix' ? 'Copiado' : 'Copiar Chave'}
                    </button>
                  </div>
                  <p className="text-xs font-medium text-white break-words">
                    {approvingReg.receivingDetails}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-zinc-400 tabular-nums">
                    <span>CPF: <strong className="text-zinc-200">{approvingReg.cpf}</strong></span>
                    <span>Renda: <strong className="text-zinc-200">{formatBRL(approvingReg.monthlyIncome)}</strong></span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-medium text-zinc-400 ml-0.5 block">
                      Valor Aprovado (R$)
                    </label>
                    <div className="relative min-w-0">
                      <DollarSign className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={approvalCapitalStr}
                        onChange={(e) => setApprovalCapitalStr(formatCurrencyInputBRL(e.target.value))}
                        className="w-full min-w-0 max-w-full glass-input pl-10 font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-medium text-zinc-400 ml-0.5 block">
                      Taxa de Juros (% a.m.)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={approvalInterestStr}
                      onChange={(e) => setApprovalInterestStr(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))}
                      className="w-full min-w-0 max-w-full glass-input font-mono font-bold tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-medium text-zinc-400 ml-0.5 block">
                      Data de Liberação
                    </label>
                    <div className="relative min-w-0 overflow-hidden rounded-xl sm:rounded-2xl">
                      <Calendar className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                      <input
                        type="date"
                        required
                        value={approvalDate}
                        onChange={(e) => setApprovalDate(e.target.value)}
                        className="w-full min-w-0 max-w-full appearance-none [color-scheme:dark] glass-input pl-10 pr-3 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-medium text-zinc-400 ml-0.5 block">
                      Vencimento
                    </label>
                    <div className="relative min-w-0 overflow-hidden rounded-xl sm:rounded-2xl">
                      <Calendar className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                      <input
                        type="date"
                        required
                        value={approvalDueDate}
                        onChange={(e) => setApprovalDueDate(e.target.value)}
                        className="w-full min-w-0 max-w-full appearance-none [color-scheme:dark] glass-input pl-10 pr-3 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-400 ml-0.5 block">
                    Situação Inicial
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setApprovalStatus('Pendente')}
                      className={cn(
                        'py-2.5 rounded-xl text-xs font-semibold border transition-colors',
                        approvalStatus === 'Pendente'
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.03] border-white/[0.1] text-zinc-400'
                      )}
                    >
                      Liberado Agora
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalStatus('Agendado')}
                      className={cn(
                        'py-2.5 rounded-xl text-xs font-semibold border transition-colors',
                        approvalStatus === 'Agendado'
                          ? 'bg-white/[0.14] border-white/35 text-white'
                          : 'bg-white/[0.03] border-white/[0.1] text-zinc-400'
                      )}
                    >
                      Agendado
                    </button>
                  </div>
                </div>
              </div>

              <div className="shrink-0 border-t border-white/[0.08] bg-[#000000]/95 sm:bg-[#090A0D]/95 backdrop-blur-md px-5 sm:px-7 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 space-y-3">
                <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] text-zinc-500 block">
                      Juros do Ciclo
                    </span>
                    <span className="text-sm font-semibold text-zinc-200 tabular-nums">
                      {formatBRL(previewInterest)}
                    </span>
                  </div>
                  <div className="text-right min-w-0">
                    <span className="text-[11px] text-zinc-500 block">
                      Total a Receber
                    </span>
                    <span className="text-base font-bold text-white tabular-nums">
                      {formatBRL(previewTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isApproving || previewCapital <= 0}
                  className="w-full py-3.5 rounded-xl bg-white hover:bg-zinc-200 text-black font-semibold text-xs sm:text-sm active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isApproving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      <span>Cadastrando Cliente...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar Aprovação</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Reusable Identity Verification Evidence Modal (zoom + liveness sequence replay) */}
      <IdentityEvidenceModal
        record={
          viewingEvidenceReg
            ? ({
                id: viewingEvidenceReg.id,
                uid: viewingEvidenceReg.uid,
                registrationId: viewingEvidenceReg.id,
                loanId: viewingEvidenceReg.loanId,
                clientName: viewingEvidenceReg.fullName,
                clientCpf: viewingEvidenceReg.cpf,
                idDocumentType: viewingEvidenceReg.idDocumentType,
                idDocumentFront: viewingEvidenceReg.idDocumentFront,
                idDocumentFileName: viewingEvidenceReg.idDocumentFileName,
                idDocumentUploadedAt: viewingEvidenceReg.idDocumentUploadedAt,
                livenessStatus: viewingEvidenceReg.livenessStatus,
                livenessCompletedAt: viewingEvidenceReg.livenessCompletedAt,
                livenessMethod: viewingEvidenceReg.livenessMethod,
                livenessSteps: viewingEvidenceReg.livenessSteps,
                livenessFrontSnapshot: viewingEvidenceReg.livenessFrontSnapshot,
                livenessLeftSnapshot: viewingEvidenceReg.livenessLeftSnapshot,
                livenessRightSnapshot: viewingEvidenceReg.livenessRightSnapshot
              } as IdentityVerificationRecord)
            : null
        }
        onClose={() => setViewingEvidenceReg(null)}
      />
    </div>
  );
};
