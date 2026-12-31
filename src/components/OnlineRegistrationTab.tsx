import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Link2,
  Copy,
  Check,
  Plus,
  ExternalLink,
  CheckCircle2,
  Trash2,
  DollarSign,
  Clock,
  Power,
  Users,
  X,
  Calendar,
  Sparkles,
  ShieldCheck,
  ChevronRight
} from 'lucide-react';
import { format, addMonths } from 'date-fns';
import { cn } from '../lib/utils';
import { ClientRegistration, IdentityVerificationRecord, RegistrationLink } from '../types/registration';
import { WhatsAppIcon } from './WhatsAppIcon';
import { IdentityEvidenceModal } from './IdentityEvidenceModal';
import { RegistrationDetailModal } from './RegistrationDetailModal';
import { formatBRL, formatCurrencyInputBRL, parseCurrencyBRL } from '../utils/brFormatters';
import {
  evaluateLinkFunnel,
  FUNNEL_STEPS,
  isIsoWithinPeriod
} from '../utils/registrationFunnel';

type PeriodDays = 7 | 30 | 90;

const PERIOD_OPTIONS: { value: PeriodDays; label: string }[] = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' }
];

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

function formatShortDateTime(iso?: string): string {
  if (!iso) return '';
  try {
    return format(new Date(iso), "dd/MM 'às' HH:mm");
  } catch {
    return '';
  }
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
  const [periodDays, setPeriodDays] = useState<PeriodDays>(30);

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
  const [approvalError, setApprovalError] = useState<string | null>(null);

  // Identity Evidence Preview Modal State & Full Detail Modal State
  const [viewingEvidenceReg, setViewingEvidenceReg] = useState<ClientRegistration | null>(null);
  const [selectedDetailReg, setSelectedDetailReg] = useState<ClientRegistration | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<
    | { type: 'registration'; reg: ClientRegistration }
    | { type: 'link'; link: RegistrationLink; linkedReg?: ClientRegistration | null }
    | null
  >(null);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);

  const handleConfirmDeleteTarget = async () => {
    if (!deletingTarget || isDeletingTarget) return;
    setIsDeletingTarget(true);
    try {
      if (deletingTarget.type === 'registration') {
        await Promise.resolve(onDeleteRegistration(deletingTarget.reg));
        if (selectedDetailReg?.id === deletingTarget.reg.id) {
          setSelectedDetailReg(null);
        }
      } else {
        if (
          generatedLinkId === deletingTarget.link.linkId ||
          generatedLinkId === deletingTarget.link.id
        ) {
          setGeneratedLinkId(null);
        }
        if (deletingTarget.linkedReg) {
          await Promise.resolve(onDeleteRegistration(deletingTarget.linkedReg));
          if (selectedDetailReg?.id === deletingTarget.linkedReg.id) {
            setSelectedDetailReg(null);
          }
        } else {
          await Promise.resolve(onDeleteLink(deletingTarget.link));
        }
      }
      setDeletingTarget(null);
    } finally {
      setIsDeletingTarget(false);
    }
  };

  const linksByLinkId = useMemo(() => {
    const map = new Map<string, RegistrationLink>();
    links.forEach((link) => {
      if (link.linkId && !map.has(link.linkId)) {
        map.set(link.linkId, link);
      }
    });
    return map;
  }, [links]);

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
    }
  };

  const periodLinks = useMemo(() => {
    return links.filter((link) => isIsoWithinPeriod(link.createdAt, periodDays));
  }, [links, periodDays]);

  const periodRegistrations = useMemo(() => {
    return registrations.filter((reg) => isIsoWithinPeriod(reg.submittedAt, periodDays));
  }, [registrations, periodDays]);

  const summary = useMemo(() => {
    const periodLinkIds = new Set(periodLinks.map((l) => l.linkId));
    let inProgress = 0;
    let completed = 0;

    periodLinks.forEach((link) => {
      const linkedSub = registrationsByLinkId.get(link.linkId) || null;
      const info = evaluateLinkFunnel(link, linkedSub);
      if (info.isSubmitted) {
        completed += 1;
      } else if (info.isAccessed) {
        inProgress += 1;
      }
    });

    const orphanSubmitted = periodRegistrations.filter(
      (r) => !r.linkId || !periodLinkIds.has(r.linkId)
    ).length;

    const approved = periodRegistrations.filter((r) => r.status === 'approved').length;

    return {
      created: periodLinks.length + orphanSubmitted,
      inProgress,
      completed: completed + orphanSubmitted,
      approved
    };
  }, [periodLinks, periodRegistrations, registrationsByLinkId]);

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
    setApprovalError(null);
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
    if (!approvingReg || isApproving) return;
    const capitalNum = parseCurrencyBRL(approvalCapitalStr);
    const interestNum = parseFloat(approvalInterestStr.replace(',', '.')) || 0;
    if (capitalNum <= 0) return;

    setIsApproving(true);
    setApprovalError(null);
    try {
      await onApproveRegistration(approvingReg, {
        capital: capitalNum,
        interestRatePercent: interestNum,
        date: approvalDate,
        dueDate: approvalDueDate,
        status: approvalStatus
      });
      setApprovingReg(null);
    } catch (err) {
      setApprovalError(
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível aprovar este cadastro agora. Tente novamente.'
      );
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
    <div className="space-y-6 pb-10 sm:pb-6">
      {/* Top Header: Primary Generate Link Action + Period Filter */}
      <div
        className={cn(
          'rounded-2xl border overflow-hidden transition-colors',
          isDark ? 'bg-[#090B0F] border-white/[0.12]' : 'bg-white border-slate-200 shadow-sm'
        )}
      >
        <div className="p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5',
                  isDark
                    ? 'bg-white/[0.06] border-white/[0.14] text-white'
                    : 'bg-slate-100 border-slate-200 text-slate-900'
                )}
              >
                <Link2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3
                  className={cn(
                    'text-sm sm:text-base font-semibold tracking-tight',
                    isDark ? 'text-white' : 'text-slate-900'
                  )}
                >
                  Cadastro Online
                </h3>
                <p className={cn('text-xs mt-0.5 leading-relaxed', isDark ? 'text-zinc-400' : 'text-slate-500')}>
                  Gere links exclusivos e acompanhe o que cada cliente já concluiu.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isGeneratingLink}
              onClick={handleGenerateClick}
              className={cn(
                'w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-[0.12em] transition-all flex items-center justify-center gap-2 shrink-0 active:scale-[0.98] disabled:opacity-60',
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
                  : 'Gerar Link'}
              </span>
            </button>
          </div>

          <div
            className={cn(
              'pt-3 border-t flex items-center justify-between gap-3 flex-wrap',
              isDark ? 'border-white/[0.07]' : 'border-slate-100'
            )}
          >
            <span className={cn('text-[11px] font-medium', isDark ? 'text-zinc-500' : 'text-slate-400')}>
              Período de referência
            </span>
            <div
              className={cn(
                'inline-flex items-center p-1 rounded-xl border w-full sm:w-auto shrink-0',
                isDark ? 'bg-black/40 border-white/[0.1]' : 'bg-slate-100 border-slate-200'
              )}
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriodDays(opt.value)}
                  className={cn(
                    'flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                    periodDays === opt.value
                      ? isDark
                        ? 'bg-white text-black'
                        : 'bg-slate-900 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Share controls appear immediately at the top ONLY after generating a link */}
        {justGeneratedLink && (
          <div
            className={cn(
              'border-t px-4 py-4 sm:px-5 space-y-3',
              isDark ? 'border-white/[0.1] bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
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

      {/* Essential Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={cn(
            'rounded-2xl border p-4 space-y-1',
            isDark ? 'bg-[#090B0F] border-white/[0.11]' : 'bg-white border-slate-200 shadow-sm'
          )}
        >
          <span className={cn('text-[11px] font-medium block', isDark ? 'text-zinc-400' : 'text-slate-500')}>
            Links criados
          </span>
          <p className={cn('text-xl sm:text-2xl font-bold tabular-nums tracking-tight', isDark ? 'text-white' : 'text-slate-900')}>
            {summary.created}
          </p>
        </div>

        <div
          className={cn(
            'rounded-2xl border p-4 space-y-1',
            isDark ? 'bg-[#090B0F] border-white/[0.11]' : 'bg-white border-slate-200 shadow-sm'
          )}
        >
          <span className={cn('text-[11px] font-medium block', isDark ? 'text-zinc-400' : 'text-slate-500')}>
            Em andamento
          </span>
          <p
            className={cn(
              'text-xl sm:text-2xl font-bold tabular-nums tracking-tight',
              summary.inProgress > 0 ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900'
            )}
          >
            {summary.inProgress}
          </p>
        </div>

        <div
          className={cn(
            'rounded-2xl border p-4 space-y-1',
            isDark ? 'bg-[#090B0F] border-white/[0.11]' : 'bg-white border-slate-200 shadow-sm'
          )}
        >
          <span className={cn('text-[11px] font-medium block', isDark ? 'text-zinc-400' : 'text-slate-500')}>
            Concluídos
          </span>
          <p
            className={cn(
              'text-xl sm:text-2xl font-bold tabular-nums tracking-tight',
              summary.completed > 0 ? 'text-emerald-400' : isDark ? 'text-white' : 'text-slate-900'
            )}
          >
            {summary.completed}
          </p>
        </div>

        <div
          className={cn(
            'rounded-2xl border p-4 space-y-1',
            isDark ? 'bg-[#090B0F] border-white/[0.11]' : 'bg-white border-slate-200 shadow-sm'
          )}
        >
          <span className={cn('text-[11px] font-medium block', isDark ? 'text-zinc-400' : 'text-slate-500')}>
            Aprovados
          </span>
          <p
            className={cn(
              'text-xl sm:text-2xl font-bold tabular-nums tracking-tight',
              summary.approved > 0 ? 'text-emerald-400' : isDark ? 'text-white' : 'text-slate-900'
            )}
          >
            {summary.approved}
          </p>
        </div>
      </div>

      {/* Individual Per-Link Tracking — Executive Minimalist Summary */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h4
            className={cn(
              'text-[11px] font-semibold uppercase tracking-[0.16em]',
              isDark ? 'text-zinc-400' : 'text-slate-600'
            )}
          >
            Acompanhamento por Link
          </h4>
          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
            {periodLinks.length} {periodLinks.length === 1 ? 'link' : 'links'} · {periodDays}d
          </span>
        </div>

        {periodLinks.length === 0 ? (
          <div
            className={cn(
              'rounded-2xl border px-5 py-6 text-center',
              isDark ? 'bg-[#0A0C10] border-white/[0.08]' : 'bg-white border-slate-200'
            )}
          >
            <p className="text-xs text-zinc-500">
              Nenhum link criado nos últimos {periodDays} dias.
            </p>
          </div>
        ) : (
          <div
            className={cn(
              'rounded-2xl border overflow-hidden divide-y',
              isDark
                ? 'bg-[#0A0C10] border-white/[0.1] divide-white/[0.07]'
                : 'bg-white border-slate-200 divide-slate-100 shadow-sm'
            )}
          >
            {periodLinks.map((link) => {
              const linkedSub = registrationsByLinkId.get(link.linkId) || null;
              const info = evaluateLinkFunnel(link, linkedSub);
              const shortCode = link.linkId.slice(-6).toUpperCase();
              const isClickable = Boolean(linkedSub);

              return (
                <div
                  key={link.id}
                  onClick={isClickable && linkedSub ? () => setSelectedDetailReg(linkedSub) : undefined}
                  role={isClickable ? 'button' : undefined}
                  tabIndex={isClickable ? 0 : undefined}
                  onKeyDown={
                    isClickable && linkedSub
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDetailReg(linkedSub);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'px-4 sm:px-5 py-4 transition-colors',
                    isClickable &&
                      (isDark
                        ? 'cursor-pointer hover:bg-white/[0.03] focus:outline-none focus:bg-white/[0.04]'
                        : 'cursor-pointer hover:bg-slate-50')
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Client Identity & Current Status */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={cn(
                            'w-1.5 h-1.5 rounded-full shrink-0',
                            info.isSubmitted
                              ? 'bg-emerald-400'
                              : link.active && info.isAccessed
                              ? 'bg-amber-400'
                              : 'bg-zinc-500'
                          )}
                        />
                        <span
                          className={cn(
                            'text-sm font-semibold leading-snug tracking-tight break-words',
                            info.clientDisplayName === 'Aguardando cliente'
                              ? isDark
                                ? 'text-zinc-300'
                                : 'text-slate-600'
                              : isDark
                              ? 'text-white'
                              : 'text-slate-900'
                          )}
                        >
                          {info.clientDisplayName}
                        </span>
                        <span
                          className={cn(
                            'text-[11px] font-medium shrink-0',
                            info.isSubmitted
                              ? 'text-emerald-400'
                              : link.active && info.isAccessed
                              ? 'text-amber-400'
                              : 'text-zinc-500'
                          )}
                        >
                          {info.statusText}
                        </span>
                      </div>

                      <div className="flex items-center gap-x-2 gap-y-0.5 pl-4 text-[11px] text-zinc-500 tabular-nums flex-wrap">
                        <span className={cn('font-semibold', info.isSubmitted ? 'text-emerald-400' : isDark ? 'text-zinc-300' : 'text-slate-700')}>
                          {info.completedCount}/9 etapas
                        </span>
                        <span>·</span>
                        <span className="font-mono">#{shortCode}</span>
                        <span>·</span>
                        <span>Atualizado {formatShortDateTime(info.lastUpdate)}</span>
                      </div>
                    </div>

                    {/* Right: Aligned Actions & Primary Cue */}
                    <div className="flex items-center gap-2 shrink-0">
                      {!info.isSubmitted && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLinkActive(link);
                          }}
                          aria-label={link.active ? 'Pausar link' : 'Ativar link'}
                          title={link.active ? 'Pausar link' : 'Ativar link'}
                          className={cn(
                            'p-1.5 rounded-lg border transition-colors',
                            isDark
                              ? 'bg-white/[0.03] border-white/[0.09] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                          )}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (info.isSubmitted) {
                            setDeletingTarget({
                              type: 'link',
                              link,
                              linkedReg: linkedSub || null
                            });
                          } else {
                            if (generatedLinkId === link.linkId || generatedLinkId === link.id) {
                              setGeneratedLinkId(null);
                            }
                            onDeleteLink(link);
                          }
                        }}
                        aria-label={info.isSubmitted ? 'Excluir cadastro' : 'Remover link'}
                        title={info.isSubmitted ? 'Excluir cadastro' : 'Remover link'}
                        className={cn(
                          'p-1.5 rounded-lg transition-colors',
                          isDark
                            ? 'text-zinc-500 hover:text-red-400 hover:bg-red-500/[0.08]'
                            : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                        )}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {isClickable && linkedSub && (
                        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                      )}
                    </div>
                  </div>

                  {/* Real-time 9-step Executive Checklist */}
                  {(() => {
                    const nextIncompleteIdx = info.reached.findIndex((done) => !done);
                    return (
                      <div
                        className={cn(
                          'ml-4 mt-3.5 rounded-xl border px-3.5 py-3',
                          isDark
                            ? 'bg-white/[0.02] border-white/[0.08]'
                            : 'bg-slate-50/80 border-slate-200/90'
                        )}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                          {FUNNEL_STEPS.map((step, idx) => {
                            const isDone = info.reached[idx];
                            const isCurrent =
                              !info.isSubmitted && link.active && idx === nextIncompleteIdx;
                            const isFinalStep = idx === FUNNEL_STEPS.length - 1;

                            return (
                              <div
                                key={step.id}
                                className="flex items-center gap-2 min-w-0"
                              >
                                {isDone ? (
                                  <CheckCircle2
                                    className={cn(
                                      'w-3.5 h-3.5 shrink-0',
                                      isFinalStep && info.isSubmitted
                                        ? 'text-emerald-400'
                                        : isDark
                                        ? 'text-zinc-100'
                                        : 'text-slate-900'
                                    )}
                                  />
                                ) : isCurrent ? (
                                  <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                                  </span>
                                ) : (
                                  <span
                                    className={cn(
                                      'w-3.5 h-3.5 rounded-full border shrink-0',
                                      isDark ? 'border-white/[0.2]' : 'border-slate-300'
                                    )}
                                  />
                                )}
                                <span
                                  className={cn(
                                    'text-[11.5px] leading-tight truncate',
                                    isDone
                                      ? isFinalStep && info.isSubmitted
                                        ? 'text-emerald-400 font-semibold'
                                        : isDark
                                        ? 'text-zinc-100 font-medium'
                                        : 'text-slate-900 font-medium'
                                      : isCurrent
                                      ? 'text-amber-300 font-medium'
                                      : 'text-zinc-500'
                                  )}
                                >
                                  {step.label}
                                </span>
                                {isCurrent && (
                                  <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-amber-400/90 shrink-0">
                                    atual
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Subtle Footer: Amount cue on submitted OR Quick Copy/WhatsApp on pending */}
                  <div className="pl-4 mt-3 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-[11px] text-zinc-500">
                      {info.isSubmitted
                        ? 'Cadastro finalizado'
                        : info.nextStageLabel
                        ? `Próxima etapa: ${info.nextStageLabel}`
                        : ''}
                    </span>

                    {isClickable && linkedSub ? (
                      <div className="flex items-center gap-3 tabular-nums">
                        <span
                          className={cn(
                            'text-xs font-semibold',
                            isDark ? 'text-white' : 'text-slate-900'
                          )}
                        >
                          {formatBRL(linkedSub.requestedAmount)}
                        </span>
                        <span className="text-[11px] text-zinc-400 font-medium">
                          Abrir cadastro
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyText(buildUrl(link.linkId), `row-${link.linkId}`);
                          }}
                          className={cn(
                            'px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-colors inline-flex items-center gap-1.5',
                            isDark
                              ? 'bg-white/[0.04] border-white/[0.12] text-zinc-200 hover:bg-white/[0.1] hover:text-white'
                              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                          )}
                        >
                          {copiedId === `row-${link.linkId}` ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedId === `row-${link.linkId}` ? 'Copiado' : 'Copiar'}
                        </button>

                        <a
                          href={getWhatsAppInviteUrl(link)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1.5',
                            isDark
                              ? 'bg-white text-black hover:bg-zinc-200'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          )}
                        >
                          <WhatsAppIcon variant="current" className="w-3 h-3" />
                          WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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

        {/* Executive Compact Registration List — click any card for full dossier */}
        {filteredRegistrations.length === 0 ? (
          <div
            className={cn(
              'rounded-2xl border px-5 py-6 text-center',
              isDark ? 'bg-[#0A0C10] border-white/[0.08]' : 'bg-white border-slate-200'
            )}
          >
            <p className="text-xs text-zinc-500">{emptyMessage}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3.5">
            {filteredRegistrations.map((reg) => {
              const submittedDateStr = (() => {
                try {
                  return format(new Date(reg.submittedAt), "dd/MM/yyyy 'às' HH:mm");
                } catch {
                  return reg.submittedAt;
                }
              })();
              const hasIdentity = Boolean(
                reg.idDocumentFront || reg.idDocumentBack || reg.livenessStatus === 'verified'
              );
              const primaryAmount =
                reg.status === 'approved' && reg.approvedAmount
                  ? reg.approvedAmount
                  : reg.requestedAmount;

              return (
                <div
                  key={reg.id}
                  onClick={() => setSelectedDetailReg(reg)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDetailReg(reg);
                    }
                  }}
                  className={cn(
                    'rounded-2xl border overflow-hidden transition-all flex flex-col justify-between cursor-pointer group focus:outline-none',
                    isDark
                      ? 'bg-[#0A0C10] border-white/[0.11] hover:border-white/[0.28] hover:bg-[#0D1016] focus:border-white/[0.3]'
                      : 'bg-white border-slate-200 hover:border-slate-400 shadow-sm'
                  )}
                >
                  {/* Header */}
                  <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={cn(
                          'w-10 h-10 rounded-full border flex items-center justify-center font-semibold text-sm uppercase shrink-0',
                          isDark
                            ? 'bg-white/[0.04] border-white/[0.16] text-white'
                            : 'bg-slate-100 border-slate-200 text-slate-800'
                        )}
                      >
                        {reg.fullName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h4
                          className={cn(
                            'text-sm sm:text-[15px] font-semibold tracking-tight break-words leading-snug',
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
                        'text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-md border shrink-0',
                        reg.status === 'approved'
                          ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-400'
                          : reg.status === 'rejected'
                          ? 'bg-red-500/10 border-red-400/30 text-red-400'
                          : 'bg-amber-500/10 border-amber-400/30 text-amber-400'
                      )}
                    >
                      {reg.status === 'pending'
                        ? 'Aguardando'
                        : reg.status === 'approved'
                        ? 'Aprovado'
                        : 'Reprovado'}
                    </span>
                  </div>

                  {/* Clean Aligned Financial Row */}
                  <div
                    className={cn(
                      'mx-5 py-3 border-t flex items-end justify-between gap-4 tabular-nums',
                      isDark ? 'border-white/[0.07]' : 'border-slate-100'
                    )}
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">
                        {reg.status === 'approved' && reg.approvedAmount ? 'Aprovado' : 'Solicitado'}
                      </span>
                      <p
                        className={cn(
                          'text-base sm:text-lg font-semibold tracking-tight mt-0.5',
                          isDark ? 'text-white' : 'text-slate-900'
                        )}
                      >
                        {formatBRL(primaryAmount)}
                      </p>
                    </div>

                    <div className="text-right min-w-0">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">
                        Renda
                      </span>
                      <p
                        className={cn(
                          'text-sm font-medium mt-0.5',
                          isDark ? 'text-zinc-300' : 'text-slate-700'
                        )}
                      >
                        {formatBRL(reg.monthlyIncome)}
                      </p>
                    </div>
                  </div>

                  {/* Minimal Footer */}
                  <div
                    className={cn(
                      'px-5 py-3.5 border-t flex items-center justify-between gap-2',
                      isDark ? 'border-white/[0.07] bg-white/[0.015]' : 'border-slate-100 bg-slate-50/60'
                    )}
                  >
                    <div className="min-w-0 flex items-center gap-2 text-[11px] text-zinc-400">
                      {hasIdentity ? (
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck
                            className={cn(
                              'w-3.5 h-3.5 shrink-0',
                              (reg.idDocumentFront || reg.idDocumentBack) && reg.livenessStatus === 'verified'
                                ? 'text-emerald-400'
                                : 'text-zinc-400'
                            )}
                          />
                          <span className="truncate">Identidade verificada</span>
                        </span>
                      ) : (
                        <span className="font-mono text-zinc-500 truncate">{reg.cpf}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {reg.status === 'pending' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openApprovalModal(reg);
                          }}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all active:scale-95',
                            isDark
                              ? 'bg-white text-black hover:bg-zinc-200'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          )}
                        >
                          Aprovar
                        </button>
                      )}

                      {reg.status === 'approved' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onGoToClient(reg.fullName);
                          }}
                          className={cn(
                            'px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-colors inline-flex items-center gap-1',
                            isDark
                              ? 'bg-white/[0.05] border-white/[0.14] text-zinc-200 hover:bg-white/[0.12] hover:text-white'
                              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                          )}
                        >
                          <Users className="w-3 h-3" />
                          Cliente
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingTarget({ type: 'registration', reg });
                        }}
                        aria-label="Excluir cadastro"
                        title="Excluir cadastro"
                        className={cn(
                          'p-1.5 rounded-lg border transition-colors',
                          isDark
                            ? 'border-white/[0.08] text-zinc-500 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/[0.08]'
                            : 'border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50'
                        )}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-400 group-hover:text-white transition-colors">
                        Detalhes
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Executive Registration Dossier Modal */}
      <RegistrationDetailModal
        registration={selectedDetailReg}
        linkedLink={
          selectedDetailReg?.linkId ? linksByLinkId.get(selectedDetailReg.linkId) || null : null
        }
        copiedId={copiedId}
        onCopy={copyText}
        onClose={() => setSelectedDetailReg(null)}
        onOpenEvidence={(reg) => setViewingEvidenceReg(reg)}
        onApprove={(reg) => openApprovalModal(reg)}
        onReject={(reg) => onRejectRegistration(reg)}
        onDelete={(reg) => setDeletingTarget({ type: 'registration', reg })}
        onGoToClient={onGoToClient}
        getClientWhatsAppUrl={getClientWhatsAppUrl}
      />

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

                {approvalError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs font-medium">
                    {approvalError}
                  </div>
                )}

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
                idDocumentBack: viewingEvidenceReg.idDocumentBack,
                idDocumentBackFileName: viewingEvidenceReg.idDocumentBackFileName,
                idDocumentBackUploadedAt: viewingEvidenceReg.idDocumentBackUploadedAt,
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

      {/* Delete Registration Confirmation Modal */}
      {deletingTarget && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[260] flex items-center justify-center p-4">
          <div
            onClick={() => {
              if (!isDeletingTarget) setDeletingTarget(null);
            }}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-reg-title"
            className="relative w-full max-w-sm rounded-2xl bg-[#0D0F14] border border-white/[0.14] shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/[0.1] border border-red-500/25 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3
                  id="delete-reg-title"
                  className="text-sm sm:text-base font-bold text-white leading-tight"
                >
                  Excluir cadastro
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Tem certeza que deseja excluir este cadastro? Ele será removido da lista.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5 text-xs space-y-0.5">
              <p className="font-semibold text-white truncate">
                {deletingTarget.type === 'registration'
                  ? deletingTarget.reg.fullName
                  : deletingTarget.linkedReg?.fullName ||
                    deletingTarget.link.progress?.clientLabel ||
                    `Cadastro #${(deletingTarget.link.linkId || deletingTarget.link.id).slice(-6).toUpperCase()}`}
              </p>
              <p className="text-zinc-400 font-mono">
                {deletingTarget.type === 'registration'
                  ? `${formatBRL(deletingTarget.reg.requestedAmount)} · ${deletingTarget.reg.cpf}`
                  : deletingTarget.linkedReg
                  ? `${formatBRL(deletingTarget.linkedReg.requestedAmount)} · ${deletingTarget.linkedReg.cpf}`
                  : `Link #${(deletingTarget.link.linkId || deletingTarget.link.id).slice(-6).toUpperCase()}`}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isDeletingTarget}
                onClick={() => setDeletingTarget(null)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-semibold text-zinc-200 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeletingTarget}
                onClick={() => void handleConfirmDeleteTarget()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isDeletingTarget ? 'Excluindo...' : 'Excluir cadastro'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
