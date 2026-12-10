import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Link2,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Trash2,
  UserPlus,
  Briefcase,
  MapPin,
  Phone,
  FileText,
  Landmark,
  DollarSign,
  Clock,
  Power,
  Search,
  Users,
  X,
  Calendar,
  Sparkles,
  Mail,
  RotateCcw
} from 'lucide-react';
import { format, addMonths } from 'date-fns';
import { cn } from '../lib/utils';
import { ClientRegistration, RegistrationLink } from '../types/registration';
import { WhatsAppIcon } from './WhatsAppIcon';
import { formatBRL, formatBrPhone, formatCurrencyInputBRL, parseCurrencyBRL } from '../utils/brFormatters';

interface OnlineRegistrationTabProps {
  isDark: boolean;
  lenderName?: string;
  activeLink: RegistrationLink | null;
  isGeneratingLink: boolean;
  onGenerateNewLink: () => Promise<void>;
  onToggleLinkActive: (link: RegistrationLink) => Promise<void>;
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
  onRevertRegistration?: (reg: ClientRegistration) => Promise<void>;
  revertingRegId?: string | null;
  onGoToClient: (clientName: string) => void;
}

export const OnlineRegistrationTab: React.FC<OnlineRegistrationTabProps> = ({
  isDark,
  lenderName,
  activeLink,
  isGeneratingLink,
  onGenerateNewLink,
  onToggleLinkActive,
  registrations,
  defaultInterestRate,
  onApproveRegistration,
  onRejectRegistration,
  onDeleteRegistration,
  onRevertRegistration,
  revertingRegId,
  onGoToClient
}) => {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedFieldId, setCopiedFieldId] = useState<string | null>(null);
  const [whatsappTargetPhone, setWhatsappTargetPhone] = useState('');

  // Approval Modal State
  const [approvingReg, setApprovingReg] = useState<ClientRegistration | null>(null);
  const [approvalCapitalStr, setApprovalCapitalStr] = useState('');
  const [approvalInterestStr, setApprovalInterestStr] = useState('');
  const [approvalDate, setApprovalDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [approvalDueDate, setApprovalDueDate] = useState(format(addMonths(new Date(), 1), 'yyyy-MM-dd'));
  const [approvalStatus, setApprovalStatus] = useState<'Pendente' | 'Agendado'>('Pendente');
  const [isApproving, setIsApproving] = useState(false);

  const registrationUrl = useMemo(() => {
    if (!activeLink) return '';
    return `${window.location.origin}/?cadastro=${encodeURIComponent(activeLink.linkId)}`;
  }, [activeLink]);

  const counts = useMemo(() => {
    return {
      pending: registrations.filter((r) => r.status === 'pending').length,
      approved: registrations.filter((r) => r.status === 'approved').length,
      rejected: registrations.filter((r) => r.status === 'rejected').length,
      all: registrations.length
    };
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    let list = registrations;
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.cpf.toLowerCase().includes(q) ||
          r.profession.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q)
      );
    }
    return list;
  }, [registrations, statusFilter, searchTerm]);

  const copyText = (text: string, id?: string) => {
    navigator.clipboard.writeText(text);
    if (id) {
      setCopiedFieldId(id);
      setTimeout(() => setCopiedFieldId(null), 2000);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const resolvedLenderName = useMemo(() => {
    const candidate = (lenderName || activeLink?.lenderName || '').trim();
    if (!candidate || candidate.toLowerCase() === 'nexus private') {
      return 'Credor Autorizado';
    }
    return candidate;
  }, [lenderName, activeLink?.lenderName]);

  const getWhatsAppInviteUrl = () => {
    const message = `*NEXUS PRIVATE*\nCredor: *${resolvedLenderName}*\n\nOlá! Segue o link seguro para você preencher seu cadastro online e solicitação de crédito:\n\n${registrationUrl}\n\nApós enviar seus dados, faremos a análise rapidamente.`;
    const digits = whatsappTargetPhone.replace(/\D/g, '');
    if (digits.length >= 10) {
      const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
      return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
    }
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

  return (
    <div className="space-y-6">
      {/* Link Generator & Sharing Card */}
      <div
        className={cn(
          "rounded-2xl border overflow-hidden transition-colors",
          isDark
            ? "bg-black border-[#3F3F46]"
            : "bg-white border-slate-200 shadow-sm"
        )}
      >
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className={cn(
              "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0",
              isDark ? "bg-white/[0.04] border-[#3F3F46] text-white" : "bg-slate-100 border-slate-200 text-slate-900"
            )}>
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3
                  className={cn(
                    "text-base font-semibold tracking-tight",
                    isDark ? "text-white" : "text-slate-900"
                  )}
                >
                  Link de Cadastro Online
                </h3>
                {activeLink && (
                  <span
                    className={cn(
                      "text-xs font-medium",
                      activeLink.active ? "text-emerald-400" : "text-zinc-400"
                    )}
                  >
                    · {activeLink.active ? 'Ativo' : 'Pausado'}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Envie o link seguro para o cliente preencher dados, renda, chave PIX e valor desejado.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeLink && (
              <button
                type="button"
                onClick={() => onToggleLinkActive(activeLink)}
                className={cn(
                  "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 active:scale-95",
                  activeLink.active
                    ? isDark
                      ? "bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                      : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                    : "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                )}
              >
                <Power className="w-3.5 h-3.5" />
                {activeLink.active ? 'Pausar Link' : 'Reativar Link'}
              </button>
            )}

            <button
              type="button"
              disabled={isGeneratingLink}
              onClick={onGenerateNewLink}
              className={cn(
                "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 active:scale-95",
                isDark
                  ? "bg-white/[0.08] border-white/[0.12] text-white hover:bg-white/[0.14]"
                  : "bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200"
              )}
            >
              <RefreshCw className={cn("w-3.5 h-3.5", isGeneratingLink && "animate-spin")} />
              {activeLink ? 'Gerar Novo Link' : 'Gerar Link'}
            </button>
          </div>
        </div>

        {activeLink ? (
          <div className={cn("border-t divide-y", isDark ? "border-[#27272A] divide-[#27272A]" : "border-slate-100 divide-slate-100")}>
            {/* Presentation Info + URL */}
            <div className="px-5 py-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA] mb-1">
                  <span>Credor exibido:</span>
                  <span className={cn("font-semibold", isDark ? "text-white" : "text-slate-800")}>{resolvedLenderName}</span>
                </div>
                <p
                  className={cn(
                    "text-xs font-mono break-all leading-relaxed select-all",
                    isDark ? "text-[#D4D4D8]" : "text-slate-700"
                  )}
                >
                  {registrationUrl}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(registrationUrl)}
                  className={cn(
                    "flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 active:scale-95",
                    copiedLink
                      ? "bg-emerald-500 text-white"
                      : isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-800"
                  )}
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copiado!' : 'Copiar Link'}
                </button>

                <a
                  href={registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 active:scale-95",
                    isDark
                      ? "bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.08]"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir
                </a>
              </div>
            </div>

            {/* Direct WhatsApp Send Bar */}
            <div className="px-5 py-4 sm:px-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={whatsappTargetPhone}
                  onChange={(e) => setWhatsappTargetPhone(formatBrPhone(e.target.value))}
                  placeholder="WhatsApp do cliente (opcional) — ex: (11) 99999-9999"
                  className={cn(
                    "w-full rounded-xl border pl-10 pr-4 py-2.5 text-xs outline-none transition-colors",
                    isDark
                      ? "bg-white/[0.03] border-white/[0.08] text-white placeholder:text-zinc-500 focus:border-emerald-500/50"
                      : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500"
                  )}
                />
              </div>
              <a
                href={getWhatsAppInviteUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-semibold transition-colors flex items-center justify-center gap-2 active:scale-95 shrink-0"
              >
                <WhatsAppIcon variant="brand" className="w-4 h-4" />
                Enviar Link no WhatsApp
              </a>
            </div>
          </div>
        ) : (
          <div className={cn("p-6 border-t text-center", isDark ? "border-[#27272A]" : "border-slate-100")}>
            <p className="text-xs text-[#D4D4D8]">
              Clique em <strong>Gerar Link</strong> para criar seu link exclusivo de cadastro online.
            </p>
          </div>
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className={cn(
          "inline-flex items-center gap-1 p-1 rounded-xl border overflow-x-auto max-w-full scrollbar-none",
          isDark ? "bg-black border-[#3F3F46]" : "bg-slate-100 border-slate-200"
        )}>
          {(
            [
              { id: 'pending', label: 'Aguardando', count: counts.pending },
              { id: 'approved', label: 'Aprovados', count: counts.approved },
              { id: 'rejected', label: 'Recusados', count: counts.rejected },
              { id: 'all', label: 'Todos', count: counts.all }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0",
                statusFilter === tab.id
                  ? isDark ? "bg-white text-black" : "bg-slate-900 text-white"
                  : isDark ? "text-zinc-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  statusFilter === tab.id
                    ? isDark ? "text-black/60" : "text-white/70"
                    : "text-zinc-500"
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar nome, CPF ou profissão..."
            className={cn(
              "w-full rounded-xl border pl-10 pr-4 py-2 text-xs outline-none transition-colors",
              isDark
                ? "bg-black border-[#3F3F46] text-white placeholder:text-zinc-500 focus:border-[#71717A]"
                : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400"
            )}
          />
        </div>
      </div>

      {/* Registrations List */}
      {filteredRegistrations.length === 0 ? (
        <div
          className={cn(
            "rounded-2xl border p-12 text-center space-y-3",
            isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
          )}
        >
          <UserPlus className={cn("w-7 h-7 mx-auto", isDark ? "text-zinc-600" : "text-slate-400")} />
          <div className="space-y-1">
            <h4
              className={cn(
                "text-sm font-semibold",
                isDark ? "text-white" : "text-slate-900"
              )}
            >
              Nenhuma solicitação {statusFilter === 'pending' ? 'pendente' : 'encontrada'}
            </h4>
            <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">
              Compartilhe seu link acima com seus clientes. Assim que preencherem o cadastro, eles aparecerão aqui para análise imediata.
            </p>
          </div>
        </div>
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
                  "rounded-2xl border overflow-hidden transition-colors flex flex-col justify-between",
                  isDark
                    ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                    : "bg-white border-slate-200 shadow-sm"
                )}
              >
                {/* Header */}
                <div className="p-5 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={cn(
                      "w-10 h-10 rounded-full border flex items-center justify-center font-semibold text-sm uppercase shrink-0",
                      isDark ? "bg-white/[0.06] border-white/[0.1] text-zinc-200" : "bg-slate-100 border-slate-200 text-slate-800"
                    )}>
                      {reg.fullName.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h4
                        className={cn(
                          "text-sm sm:text-base font-semibold tracking-tight break-words leading-snug",
                          isDark ? "text-white" : "text-slate-900"
                        )}
                      >
                        {reg.fullName}
                      </h4>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>Enviado em {submittedDateStr}</span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "text-xs font-semibold shrink-0",
                      reg.status === 'pending'
                        ? isDark ? "text-zinc-300" : "text-slate-700"
                        : reg.status === 'approved'
                        ? "text-emerald-400"
                        : "text-red-400"
                    )}
                  >
                    {reg.status === 'pending'
                      ? 'Aguardando Análise'
                      : reg.status === 'approved'
                      ? 'Crédito Aprovado'
                      : 'Recusado'}
                  </span>
                </div>

                {/* Unified 3-Metric Strip */}
                <div className={cn(
                  "border-t border-b grid grid-cols-2 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x",
                  isDark ? "bg-black border-[#27272A] divide-[#27272A]" : "bg-slate-50/70 border-slate-100 divide-slate-200"
                )}>
                  <div className="px-4 py-3 min-w-0">
                    <span className="text-[11px] font-medium text-[#A1A1AA] block">Valor Solicitado</span>
                    <p className={cn("text-sm sm:text-base font-bold tabular-nums mt-0.5", isDark ? "text-white" : "text-slate-900")}>
                      {formatBRL(reg.requestedAmount)}
                    </p>
                  </div>

                  <div className="px-4 py-3 min-w-0">
                    <span className="text-[11px] font-medium text-[#A1A1AA] block">Renda Mensal</span>
                    <p className={cn("text-sm font-semibold tabular-nums mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                      {formatBRL(reg.monthlyIncome)}
                    </p>
                  </div>

                  <div className="col-span-2 sm:col-span-1 px-4 py-3 min-w-0">
                    <span className="text-[11px] font-medium text-[#A1A1AA] block">CPF</span>
                    <div className="flex items-center justify-between gap-2 mt-0.5 min-w-0">
                      <p className={cn("text-xs font-mono font-medium tabular-nums break-all", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                        {reg.cpf}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyText(reg.cpf, `cpf-${reg.id}`)}
                        className="text-zinc-400 hover:text-white transition-colors shrink-0"
                        title="Copiar CPF"
                      >
                        {copiedFieldId === `cpf-${reg.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Details List */}
                <div className="p-5 space-y-3 text-xs flex-1">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Briefcase className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] text-[#A1A1AA] block">Profissão</span>
                      <span className={cn("font-medium break-words", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                        {reg.profession}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 min-w-0">
                    <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] text-[#A1A1AA] block">Contato / WhatsApp</span>
                        <span className={cn("font-medium tabular-nums whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                          {reg.phone}
                        </span>
                      </div>
                      <a
                        href={getClientWhatsAppUrl(reg, reg.status === 'approved')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-[11px] font-semibold transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        <WhatsAppIcon variant="brand" className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    </div>
                  </div>

                  {reg.email && (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Mail className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] text-[#A1A1AA] block">E-mail</span>
                        <span className={cn("font-medium break-all", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                          {reg.email}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] text-[#A1A1AA] block">Endereço</span>
                      <span className={cn("font-medium break-words", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>
                        {reg.address}
                      </span>
                    </div>
                  </div>

                  <div className={cn("pt-3 border-t flex items-start justify-between gap-3", isDark ? "border-[#27272A]" : "border-slate-100")}>
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <Landmark className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] text-[#A1A1AA] block">
                          Dados para Recebimento ({reg.receivingType === 'PIX' ? 'PIX' : 'Conta Bancária'})
                        </span>
                        <p className={cn("text-xs font-medium break-words mt-0.5", isDark ? "text-white" : "text-slate-900")}>
                          {reg.receivingDetails}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(reg.pixKey || reg.receivingDetails, `pix-${reg.id}`)}
                      className={cn(
                        "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shrink-0 transition-colors flex items-center gap-1",
                        copiedFieldId === `pix-${reg.id}`
                          ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                          : isDark
                          ? "bg-black border-[#3F3F46] text-[#D4D4D8] hover:text-white hover:border-[#71717A]"
                          : "bg-white border-slate-200 text-slate-700"
                      )}
                    >
                      {copiedFieldId === `pix-${reg.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedFieldId === `pix-${reg.id}` ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>

                  {reg.notes && (
                    <div className="flex items-start gap-2.5 pt-1 min-w-0">
                      <FileText className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] text-[#A1A1AA] block">Observações</span>
                        <span className="text-xs text-[#D4D4D8] break-words">{reg.notes}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className={cn("px-5 py-3.5 border-t flex flex-wrap items-center gap-2", isDark ? "border-[#27272A] bg-black" : "border-slate-100 bg-slate-50/50")}>
                  {reg.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openApprovalModal(reg)}
                        className="flex-1 py-2 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-semibold active:scale-95 transition-all flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Aprovar Crédito
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRegistration(reg)}
                        className={cn(
                          "py-2 px-3.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 active:scale-95",
                          isDark
                            ? "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                            : "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
                        )}
                      >
                        <XCircle className="w-4 h-4" />
                        Recusar
                      </button>
                    </>
                  )}

                  {reg.status === 'approved' && (
                    <>
                      <div className="flex-1 text-xs font-semibold text-emerald-400 flex items-center gap-2 tabular-nums min-w-[140px]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Aprovado: {formatBRL(reg.approvedAmount || reg.requestedAmount)}
                        </span>
                      </div>
                      {onRevertRegistration && (
                        <button
                          type="button"
                          disabled={revertingRegId === reg.id}
                          onClick={() => onRevertRegistration(reg)}
                          className={cn(
                            "py-2 px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 active:scale-95 disabled:opacity-50",
                            isDark
                              ? "bg-amber-500/10 border-amber-500/25 text-amber-300 hover:bg-amber-500/20"
                              : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                          )}
                          title="Desfazer aprovação e voltar para Pendente"
                        >
                          <RotateCcw className={cn("w-3.5 h-3.5", revertingRegId === reg.id && "animate-spin")} />
                          <span>{revertingRegId === reg.id ? 'Revertendo...' : 'Reverter'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onGoToClient(reg.fullName)}
                        className={cn(
                          "py-2 px-3.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-95",
                          isDark ? "bg-white/[0.08] hover:bg-white/[0.15] text-white" : "bg-slate-200 hover:bg-slate-300 text-slate-900"
                        )}
                      >
                        <Users className="w-3.5 h-3.5" />
                        Ver em Clientes
                      </button>
                    </>
                  )}

                  {reg.status === 'rejected' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openApprovalModal(reg)}
                        className="flex-1 py-2 px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/25 text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Reanalisar e Aprovar
                      </button>
                      {onRevertRegistration && (
                        <button
                          type="button"
                          disabled={revertingRegId === reg.id}
                          onClick={() => onRevertRegistration(reg)}
                          className={cn(
                            "py-2 px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 active:scale-95 disabled:opacity-50",
                            isDark
                              ? "bg-amber-500/10 border-amber-500/25 text-amber-300 hover:bg-amber-500/20"
                              : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                          )}
                          title="Voltar solicitação para Pendente"
                        >
                          <RotateCcw className={cn("w-3.5 h-3.5", revertingRegId === reg.id && "animate-spin")} />
                          <span>{revertingRegId === reg.id ? 'Revertendo...' : 'Reverter'}</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteRegistration(reg)}
                    className={cn(
                      "p-2 rounded-xl transition-colors active:scale-95",
                      isDark
                        ? "text-zinc-500 hover:text-red-400 hover:bg-red-500/10"
                        : "text-slate-400 hover:text-red-500 hover:bg-red-50"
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

      {/* Credit Approval Modal */}
      {approvingReg && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            onClick={() => setApprovingReg(null)}
            className="absolute inset-0 bg-black/85 backdrop-blur-sm"
          />
          <div className="relative w-full h-dvh sm:h-auto sm:max-h-[90dvh] sm:max-w-lg flex flex-col overflow-hidden bg-[#000000] sm:bg-[#090A0D] border-0 sm:border sm:border-white/[0.12] sm:rounded-3xl rounded-none shadow-2xl">
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 sm:px-7 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-6 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 shrink-0 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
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
                {/* Client Receiving Details for Transfer */}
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
                      {copiedFieldId === 'modal-pix' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {copiedFieldId === 'modal-pix' ? 'Copiado' : 'Copiar Chave'}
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
                        "py-2.5 rounded-xl text-xs font-semibold border transition-colors",
                        approvalStatus === 'Pendente'
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                          : "bg-white/[0.03] border-white/[0.08] text-zinc-400"
                      )}
                    >
                      Liberado Agora
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalStatus('Agendado')}
                      className={cn(
                        "py-2.5 rounded-xl text-xs font-semibold border transition-colors",
                        approvalStatus === 'Agendado'
                          ? "bg-white/[0.12] border-white/30 text-white"
                          : "bg-white/[0.03] border-white/[0.08] text-zinc-400"
                      )}
                    >
                      Agendado
                    </button>
                  </div>
                </div>
              </div>

              {/* Pinned Summary & Action Footer */}
              <div className="shrink-0 border-t border-white/[0.08] bg-[#000000]/95 sm:bg-[#090A0D]/95 backdrop-blur-md px-5 sm:px-7 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 space-y-3">
                <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] text-zinc-500 block">
                      Juros do Ciclo
                    </span>
                    <span className="text-sm font-semibold text-emerald-400 tabular-nums">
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
                  className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs sm:text-sm active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isApproving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      <span>Cadastrando Cliente...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar Aprovação e Cadastrar Cliente</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
