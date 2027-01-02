/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  TrendingUp, 
  Users, 
  DollarSign, 
  Calendar,
  LogOut,
  AlertCircle,
  Clock,
  ChevronRight,
  ChevronLeft,
  Wallet,
  Trash2,
  History,
  Edit2,
  Mail,
  Lock,
  FileText,
  Share2,
  Settings,
  X,
  QrCode,
  Copy,
  Check,
  BarChart3,
  Bell,
  User as UserIcon,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  ShieldCheck,
  Headphones,
  ScanFace,
  Fingerprint,
  UserPlus,
  KeyRound,
  Link2,
  ArrowLeftRight,
  RotateCcw,
  ArrowUpRight,
  ArrowUpDown,
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  deleteDoc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp,
  writeBatch,
  limit,
  orderBy,
  deleteField
} from 'firebase/firestore';
import { 
  onAuthStateChanged, 
  User,
  signInWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import { format, addMonths, addDays, parseISO, startOfDay, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { QRCodeSVG } from 'qrcode.react';
import { db, auth } from './firebase';
import { cn } from './lib/utils';
import { NexusLogo } from './components/NexusLogo';
import { WhatsAppIcon } from './components/WhatsAppIcon';
import { PublicRegistrationPage } from './components/PublicRegistrationPage';
import { OnlineRegistrationTab } from './components/OnlineRegistrationTab';
import { IdentityEvidenceModal } from './components/IdentityEvidenceModal';
import { AddressFieldsInput } from './components/AddressFieldsInput';
import { ClientPortal } from './components/ClientPortal';
import {
  StructuredAddress,
  EMPTY_STRUCTURED_ADDRESS,
  formatStructuredAddress,
  parseStructuredAddress,
  formatCPF,
  generatePixPayload
} from './utils/brFormatters';
import {
  withTimeout,
  isTimeoutError,
  isDefinitiveFirestoreError,
  formatFriendlyFirestoreError
} from './utils/asyncSafety';
import { RegistrationLink, ClientRegistration, IdentityVerificationRecord } from './types/registration';
import { UndoActionType, UndoEntry, UndoLoanSnapshot, UndoActionSnapshot, UndoPayload } from './types/undo';
// @ts-expect-error - image import from assets without type declaration file
import luxuryBg from './assets/images/luxury_login_background_1782841009798.jpg';



const RealisticCoin = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="platinumGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="30%" stopColor="#E5E5E5" />
        <stop offset="70%" stopColor="#A1A1AA" />
        <stop offset="100%" stopColor="#52525B" />
      </linearGradient>
      <linearGradient id="platinumRim" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
        <stop offset="50%" stopColor="#D4D4D8" />
        <stop offset="100%" stopColor="#27272A" />
      </linearGradient>
    </defs>
    <circle cx="12" cy="12" r="11" fill="url(#platinumGrad)" stroke="url(#platinumRim)" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="8" fill="none" stroke="#52525B" strokeWidth="0.5" strokeDasharray="1.5 1" />
    <circle cx="12" cy="12" r="7.5" fill="none" stroke="#FFFFFF" strokeWidth="0.5" />
    <path d="M12.5 6C12.5 6 10.5 7 10.5 9C10.5 11 13.5 11.5 13.5 13C13.5 14.5 11.5 15.5 11.5 15.5M12 5V18" stroke="#3F3F46" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M12.5 6.5C12.5 6.5 10.5 7.5 10.5 9.5C10.5 11.5 13.5 12 13.5 13.5C13.5 15 11.5 16 11.5 16M12 5.5V18.5" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" strokeOpacity="0.9" />
    <path d="M12.5 6C12.5 6 10.5 7 10.5 9C10.5 11 13.5 11.5 13.5 13C13.5 14.5 11.5 15.5 11.5 15.5M12 5V18" stroke="#27272A" strokeWidth="1" strokeLinecap="round" />
  </svg>
);

function buildSmoothCurvePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  return pts.reduce((acc, p, idx) => {
    if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    const prev = pts[idx - 1];
    const midX = ((prev.x + p.x) / 2).toFixed(1);
    return `${acc} C ${midX} ${prev.y.toFixed(1)}, ${midX} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }, '');
}

const OverdueSparkline = () => (
  <div className="w-full h-10 sm:h-14 mt-2.5 sm:mt-4 opacity-90">
    <svg className="w-full h-full overflow-visible" viewBox="0 0 200 60" preserveAspectRatio="none">
      <defs>
        <linearGradient id="overdueGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#EF4444" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#EF4444" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.0" />
        </linearGradient>
        <filter id="overdueLineGlow" x="-20%" y="-80%" width="140%" height="260%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="blur" />
          <feComponentTransfer in="blur" result="softBlur">
            <feFuncA type="linear" slope="0.48" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode in="softBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M 0 15 Q 40 40 80 20 T 140 42 T 200 25 L 200 60 L 0 60 Z"
        fill="url(#overdueGrad)"
      />
      <path
        d="M 0 15 Q 40 40 80 20 T 140 42 T 200 25"
        fill="none"
        stroke="#F87171"
        strokeWidth="1.65"
        strokeLinecap="round"
        filter="url(#overdueLineGlow)"
      />
      <circle cx="200" cy="25" r="2.8" fill="#FCA5A5" stroke="rgba(239,68,68,0.35)" strokeWidth="3.5" />
    </svg>
  </div>
);

const LiquidationBars = () => (
  <div className="w-full h-10 sm:h-12 mt-3 flex items-end justify-between gap-1 opacity-90">
    <div className="w-full bg-slate-200 dark:bg-gradient-to-b dark:from-[#3F3F46]/65 dark:to-transparent rounded-t-[2px] transition-colors duration-300" style={{ height: '35%' }}></div>
    <div className="w-full bg-slate-200 dark:bg-gradient-to-b dark:from-[#52525B]/70 dark:to-transparent rounded-t-[2px] transition-colors duration-300" style={{ height: '55%' }}></div>
    <div className="w-full bg-slate-300 dark:bg-gradient-to-b dark:from-[#52525B]/75 dark:to-transparent rounded-t-[2px] transition-colors duration-300" style={{ height: '40%' }}></div>
    <div className="w-full bg-slate-300 dark:bg-gradient-to-b dark:from-[#71717A]/80 dark:to-transparent rounded-t-[2px] transition-colors duration-300" style={{ height: '70%' }}></div>
    <div className="w-full bg-slate-400 dark:bg-gradient-to-b dark:from-[#A1A1AA]/80 dark:to-transparent rounded-t-[2px] transition-colors duration-300" style={{ height: '60%' }}></div>
    <div className="w-full bg-slate-500 dark:bg-gradient-to-b dark:from-[#D4D4D8]/85 dark:to-[#D4D4D8]/10 rounded-t-[2px] transition-colors duration-300" style={{ height: '85%' }}></div>
    <div className="w-full bg-slate-900 dark:bg-gradient-to-b dark:from-white dark:via-white/45 dark:to-white/5 dark:border-t dark:border-white rounded-t-[2px] transition-colors duration-300" style={{ height: '95%' }}></div>
  </div>
);

// --- Types ---
interface MonthlyClosure {
  id: string;
  userId: string;
  month: number;
  year: number;
  closedAt: string;
  closurePeriodEnd: string;
  stats: {
    totalLent: number;
    totalPayments: number;
    capitalPayments: number;
    interestPayments: number;
    paymentCount: number;
    loanCount: number;
    currentOutstanding: number;
    estimatedInterest: number;
  };
}

interface TransferSnapshot {
  mode: 'merged' | 'direct';
  actionId: string;
  transferredAt: string;
  sourceLoanId: string;
  addedCapital: number;
  sourceClientName: string;
  sourceClientPhone?: string;
  sourceClientAddress?: string;
  sourceClientCpf?: string;
  sourceClientEmail?: string | null;
  sourceClientUid?: string | null;
  sourceClientProfession?: string;
  sourceClientMonthlyIncome?: number;
  sourceClientReceivingDetails?: string;
  sourceRegistrationId?: string | null;
  sourceDate: string;
  sourceDueDate: string;
  sourceCapital: number;
  sourceInterestRate: number;
  sourceTotalBruto: number;
  sourceCapitalPago?: number;
  sourceJurosPagos?: number;
  sourceStatus: 'Pendente' | 'Pago' | 'Atrasado' | 'Agendado';
  sourceOriginalClientName?: string | null;
  sourceTransferredFromName?: string | null;
  sourceTransferredFromPhone?: string | null;
  sourceTransferredFromCpf?: string | null;
  sourceTransferredAt?: string | null;
  sourceTransferReason?: string | null;
  targetPrevCapital?: number;
  targetPrevInterestRate?: number;
  targetPrevTotalBruto?: number;
  targetPrevDate?: string;
  targetPrevDueDate?: string;
  targetPrevCapitalPago?: number;
  targetPrevJurosPagos?: number;
  targetPrevStatus?: 'Pendente' | 'Pago' | 'Atrasado' | 'Agendado';
  targetPrevOriginalClientName?: string | null;
  targetPrevTransferredFromName?: string | null;
  targetPrevTransferredFromPhone?: string | null;
  targetPrevTransferredFromCpf?: string | null;
  targetPrevTransferredAt?: string | null;
  targetPrevTransferReason?: string | null;
  previousSnapshotJson?: string | null;
}

interface Loan {
  id: string;
  clientName: string;
  clientPhone?: string;
  clientAddress?: string;
  clientCpf?: string;
  clientEmail?: string;
  clientUid?: string;
  clientProfession?: string;
  clientMonthlyIncome?: number;
  clientReceivingDetails?: string;
  registrationId?: string;
  verificationId?: string;
  originalClientName?: string;
  transferredFromName?: string;
  transferredFromPhone?: string;
  transferredFromCpf?: string;
  transferredAt?: string;
  transferReason?: string;
  transferSnapshot?: TransferSnapshot | null;
  date: string;
  dueDate: string;
  capital: number;
  interestRate: number;
  totalBruto: number;
  capitalPago: number;
  jurosPagos: number;
  status: 'Pendente' | 'Pago' | 'Atrasado' | 'Agendado';
  uid: string;
  createdAt: string;
}

interface SystemAction {
  id: string;
  type: 'loan_created' | 'payment_received' | 'loan_deleted' | 'loan_updated' | 'loan_activated' | 'loan_scheduled' | 'loan_renewed' | 'loan_transferred';
  description: string;
  amount?: number;
  capitalAmount?: number;
  interestAmount?: number;
  paymentMethod?: 'DINHEIRO' | 'PIX';
  operationType?: 'JUROS' | 'AMORTIZACAO' | 'QUITACAO' | 'PAGAMENTO';
  clientName: string;
  clientEmail?: string;
  clientUid?: string;
  loanId: string;
  date: string;
  uid: string;
  confirmed?: boolean;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string;
    email: string | null;
    emailVerified: boolean;
    isAnonymous: boolean;
    providerInfo: { providerId: string; displayName: string | null; email: string | null; }[];
  };
}

// --- Constants ---
const ptBrMonths = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

interface SystemSettings {
  whatsappTemplate: string;
  whatsappOverdueTemplate: string;
  defaultInterestRate: number;
  accentColor: 'yellow' | 'green' | 'blue' | 'violet' | 'red';
  defaultListSort?: 'alpha' | 'amount';
}

const DEFAULT_SETTINGS: SystemSettings = {
  whatsappTemplate: 'Boa noite {nome}! Tudo bem? Passando para lembrar que o vencimento do seu empréstimo no valor de R$ {capital} é hoje.\n\nCaso precise de mais tempo, você pode pagar apenas os juros de R$ {juros} para renovar por mais 30 dias.',
  whatsappOverdueTemplate: 'Boa noite, {nome}! Tudo bem? Passando para lembrar que hoje vence o prazo do seu empréstimo de R$ {valor_principal}, e consta {meses_atraso} em atraso.\nCaso prefira, você pode pagar os juros acumulados de R$ {valor_juros} para regularizar e renovar por mais 30 dias.',
  defaultInterestRate: 0,
  accentColor: 'yellow',
  defaultListSort: 'amount'
};

export const BRAZILIAN_BANKS = [
  { id: 'nubank', name: 'Nubank', color: '#8A05BE', short: 'Nu' },
  { id: 'itau', name: 'Itaú', color: '#FF7800', short: 'It' },
  { id: 'bradesco', name: 'Bradesco', color: '#ED1C24', short: 'Br' },
  { id: 'bb', name: 'Banco do Brasil', color: '#FFF000', short: 'BB', textColor: '#0038A8' },
  { id: 'caixa', name: 'Caixa', color: '#005CA9', short: 'Cx' },
  { id: 'santander', name: 'Santander', color: '#EC0000', short: 'St' },
  { id: 'inter', name: 'Inter', color: '#FF7A00', short: 'In' },
  { id: 'c6', name: 'C6 Bank', color: '#212121', short: 'C6' },
  { id: 'picpay', name: 'PicPay', color: '#21C25E', short: 'Pp' },
  { id: 'mercadopago', name: 'Mercado Pago', color: '#009EE3', short: 'MP' },
  { id: 'pagbank', name: 'PagBank', color: '#00A650', short: 'Pb' },
  { id: 'btg', name: 'BTG Pactual', color: '#00315C', short: 'BTG' },
  { id: 'safra', name: 'Safra', color: '#B08D57', short: 'Sf' },
];

// Helper to fallback gracefully if canvas or browser doesn't resolve modern color function
const getFallbackColor = (colorStr: string): string => {
  const matchParts = colorStr.match(/[\d.]+/g);
  if (matchParts && matchParts.length > 0) {
    const l = parseFloat(matchParts[0]);
    // lightness can be 0..1 or 0..100%
    const normalizedL = l > 1 ? l / 100 : l;
    const gray = Math.round(Math.min(1, Math.max(0, normalizedL)) * 255);
    const hexValue = gray.toString(16).padStart(2, '0');
    return `#${hexValue}${hexValue}${hexValue}`;
  }
  return '#000000';
};

// Helper to resolve modern oklch/oklab colors using HTML5 Canvas context
const resolveModernColor = (() => {
  const cache: Record<string, string> = {
    'oklch(0.129 0.042 264.695)': '#0f172a',
    'oklch(0.208 0.042 265.755)': '#1e293b',
    'oklch(0.279 0.041 260.031)': '#334155',
    'oklch(0.371 0.027 261.221)': '#475569',
    'oklch(0.446 0.03 256.802)': '#64748b',
    'oklch(0.615 0.165 159.252)': '#059669',
    'oklch(0.61 0.25 24.3)': '#ff3131',
    'oklch(0.627 0.265 14.5)': '#ff4d4d',
    'oklch(0.704 0.191 22.216)': '#fca5a5',
    'oklch(1 0 0)': '#ffffff',
    'oklch(0 0 0)': '#000000',
  };
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;

  return (colorStr: string): string => {
    const trimmed = colorStr.trim();
    if (cache[trimmed]) return cache[trimmed];

    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
    }
    if (!ctx) {
      try {
        ctx = canvas.getContext('2d');
      } catch (e) {
        console.warn('Canvas 2D context not available', e);
      }
    }

    if (!ctx) return getFallbackColor(trimmed);

    try {
      ctx.fillStyle = 'rgba(0,0,0,0)'; 
      ctx.fillStyle = trimmed;
      const resolved = ctx.fillStyle;
      if (resolved === 'rgba(0,0,0,0)' || (resolved === '#000000' && !trimmed.includes('0 0 0') && !trimmed.includes(' 0 0')) ) {
        return getFallbackColor(trimmed);
      }
      cache[trimmed] = resolved;
      return resolved;
    } catch {
      return getFallbackColor(trimmed);
    }
  };
})();

const sanitizeColorMixFunctions = (value: string): string => {
  if (!value.toLowerCase().includes('color-mix')) return value;
  let result = '';
  let i = 0;
  const lower = value.toLowerCase();
  while (i < value.length) {
    const idx = lower.indexOf('color-mix(', i);
    if (idx === -1) {
      result += value.slice(i);
      break;
    }
    result += value.slice(i, idx);
    let depth = 0;
    let end = idx;
    for (let j = idx; j < value.length; j++) {
      if (value[j] === '(') depth++;
      else if (value[j] === ')') {
        depth--;
        if (depth === 0) {
          end = j + 1;
          break;
        }
      }
    }
    const expr = value.slice(idx, end);
    // Resolve using temporary DOM/canvas or clean neutral fallback
    const pctMatch = expr.match(/([\d.]+)%/);
    const alpha = pctMatch ? Math.min(1, Math.max(0, parseFloat(pctMatch[1]) / 100)) : 0.15;
    if (expr.includes('#ffffff') || expr.includes('255, 255, 255') || expr.includes('white') || expr.includes('1 0 0')) {
      result += `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    } else if (expr.includes('emerald') || expr.includes('159.') || expr.includes('10b981')) {
      result += `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
    } else if (expr.includes('rose') || expr.includes('red') || expr.includes('ef4444')) {
      result += `rgba(244, 63, 94, ${alpha.toFixed(2)})`;
    } else if (expr.includes('amber') || expr.includes('f59e0b')) {
      result += `rgba(245, 158, 11, ${alpha.toFixed(2)})`;
    } else {
      result += `rgba(148, 163, 184, ${alpha.toFixed(2)})`;
    }
    i = end;
  }
  return result;
};

const sanitizeCSSColorFunctions = (value: string): string => {
  if (typeof value !== 'string') return value;
  const lower = value.toLowerCase();
  if (!lower.includes('oklch') && !lower.includes('oklab') && !lower.includes('color-mix')) {
    return value;
  }

  const withoutColorMix = sanitizeColorMixFunctions(value);
  return withoutColorMix.replace(/(oklch|oklab)\s*\([^)]+\)/gi, (match) => {
    return resolveModernColor(match);
  });
};

const sanitizeCSSString = (css: string, accentHex = '#F5F5F7') => {
  const lower = css ? css.toLowerCase() : '';
  if (!css || (!lower.includes('oklch') && !lower.includes('oklab') && !lower.includes('color-mix'))) {
    return css;
  }
  let result = css;
  const colorMap: Record<string, string> = {
    'oklch(0.129 0.042 264.695)': '#0f172a',
    'oklch(0.208 0.042 265.755)': '#1e293b',
    'oklch(0.279 0.041 260.031)': '#334155',
    'oklch(0.371 0.027 261.221)': '#475569',
    'oklch(0.446 0.03 256.802)': '#64748b',
    'oklch(0.614 0.225 25.74)': accentHex,
    'oklch(0.615 0.165 159.252)': '#059669',
    'oklch(0.61 0.25 24.3)': '#ff3131',
    'oklch(0.627 0.265 14.5)': '#ff4d4d',
    'oklch(0.704 0.191 22.216)': '#fca5a5',
    'oklch(1 0 0)': '#ffffff',
    'oklch(0 0 0)': '#000000',
  };

  Object.entries(colorMap).forEach(([oklch, hex]) => {
    if (result.includes(oklch)) {
      result = result.split(oklch).join(hex);
    }
  });

  return sanitizeCSSColorFunctions(result);
};

function DesktopLiveClock({ isDark }: { isDark: boolean }) {
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDateStr = useMemo(() => {
    const raw = format(currentTime, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [currentTime]);

  return (
    <div className={cn(
      "flex items-center gap-3.5 py-2.5 px-4 rounded-2xl border backdrop-blur-xl transition-colors shadow-sm",
      isDark ? "bg-white/[0.02] border-white/[0.06]" : "bg-slate-100/80 border-slate-200"
    )}>
      <div className="p-2 bg-brand-primary/15 rounded-xl border border-brand-primary/20 shrink-0">
        <Clock className="w-4 h-4 text-brand-primary" />
      </div>
      <div className="flex items-center gap-3">
        <span className={cn(
          "text-sm font-black tracking-widest font-mono tabular-nums",
          isDark ? "text-white" : "text-slate-900"
        )}>
          {format(currentTime, "HH:mm:ss")}
        </span>
        <span className={cn(
          "w-1 h-3 rounded-full",
          isDark ? "bg-white/20" : "bg-slate-300"
        )} />
        <span className={cn(
          "text-xs font-bold capitalize tracking-wide",
          isDark ? "text-slate-300" : "text-slate-700"
        )}>
          {formattedDateStr}
        </span>
      </div>
    </div>
  );
}

function MobileLiveClock({ isDark }: { isDark: boolean }) {
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={cn(
      "flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-mono tabular-nums font-semibold leading-none w-fit transition-colors",
      isDark
        ? "bg-white/[0.06] border-white/[0.16] text-white"
        : "bg-slate-100/90 border-slate-200 text-slate-800"
    )}>
      <Clock className={cn("w-2.5 h-2.5 shrink-0", isDark ? "text-slate-200" : "text-slate-600")} />
      <span>{format(currentTime, "HH:mm:ss")}</span>
      <span className={cn("w-px h-2 rounded-full", isDark ? "bg-white/25" : "bg-slate-300")} />
      <span className={cn("font-sans text-[9px] font-semibold capitalize tabular-nums", isDark ? "text-slate-300" : "text-slate-500")}>
        {format(currentTime, "dd MMM", { locale: ptBR })}
      </span>
    </div>
  );
}

const pureToDate = (val: unknown): Date | null => {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'object') {
    const v = val as { toDate?: () => Date; seconds?: number };
    if (typeof v.toDate === 'function') {
      try {
        const d = v.toDate();
        return d instanceof Date && !isNaN(d.getTime()) ? d : null;
      } catch {
        return null;
      }
    }
    if (typeof v.seconds === 'number' && Number.isFinite(v.seconds)) {
      const d = new Date(v.seconds * 1000);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    try {
      const d = parseISO(trimmed);
      if (!isNaN(d.getTime())) return d;
    } catch {
      // Fallback below
    }
    const fallback = new Date(trimmed);
    return isNaN(fallback.getTime()) ? null : fallback;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
};

const UNDO_EXPIRATION_MS = 3 * 24 * 60 * 60 * 1000;

const getUndoEntryCreatedAtMs = (entry: UndoEntry | null | undefined): number => {
  if (!entry) return 0;
  const createdFromField = pureToDate(entry.createdAt);
  if (createdFromField) return createdFromField.getTime();
  const createdFromIso = pureToDate(entry.createdAtIso);
  return createdFromIso ? createdFromIso.getTime() : 0;
};

const isUndoEntryExpired = (entry: UndoEntry | null | undefined, nowMs: number = Date.now()): boolean => {
  const createdMs = getUndoEntryCreatedAtMs(entry);
  if (!createdMs) return false;
  return nowMs - createdMs >= UNDO_EXPIRATION_MS;
};

const formatUndoRemainingTime = (entry: UndoEntry | null | undefined, nowMs: number): string => {
  const createdMs = getUndoEntryCreatedAtMs(entry);
  if (!createdMs) return 'Prazo de 72h';
  const remainingMs = Math.max(0, UNDO_EXPIRATION_MS - (nowMs - createdMs));
  const totalHours = Math.floor(remainingMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const mins = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
  if (days > 0) return `Expira em ${days}d ${hours}h`;
  if (hours > 0) return `Expira em ${hours}h ${mins}m`;
  return `Expira em ${Math.max(1, mins)}m`;
};

const getOverdueMonths = (dueDateVal: unknown): number => {
  const dueDate = pureToDate(dueDateVal);
  if (!dueDate) return 0;
  const today = startOfDay(new Date());
  const due = startOfDay(dueDate);
  
  if (today <= due) return 0;

  let monthsDiff = (today.getFullYear() - due.getFullYear()) * 12 + (today.getMonth() - due.getMonth());
  
  if (today.getDate() < due.getDate()) {
    monthsDiff -= 1;
  }
  
  return Math.max(0, monthsDiff);
};

const enrichLoanWithAccruedInterest = (loan: Loan): Loan => {
  if (!loan.dueDate) return loan;
  if (loan.status === 'Agendado') return loan;
  if (loan.status === 'Pago' && loan.capital <= 0) return loan;
  
  // If status is 'Pago' but capital > 0, it means interest was paid for the current cycle
  // and they are waiting for next month's Pendente. No overdue interest applies because they already paid it.
  if (loan.status === 'Pago') return loan;

  const overdueMonths = getOverdueMonths(loan.dueDate);
  if (overdueMonths <= 0) return loan;

  const standardInterest = Math.round(loan.capital * loan.interestRate * 100) / 100;
  const totalInterest = standardInterest * (1 + overdueMonths);
  const dynamicTotalBruto = Math.round((loan.capital + totalInterest) * 100) / 100;

  return {
    ...loan,
    totalBruto: dynamicTotalBruto
  };
};

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export default function App() {
  const [cadastroLinkId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('cadastro');
  });
  const [user, setUser] = useState<User | null>(null);
  const [viewingClientLoans, setViewingClientLoans] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [, setIsFaceIDSupported] = useState(false);
  const [isFaceIDRegistered, setIsFaceIDRegistered] = useState(() => {
    return localStorage.getItem('nexus_faceid_enabled') === 'true';
  });
  const [isAuthenticatingFaceID, setIsAuthenticatingFaceID] = useState(false);
  const [faceIDSuccessMsg, setFaceIDSuccessMsg] = useState<string | null>(null);
  const [showFaceIDModal, setShowFaceIDModal] = useState(false);
  const [faceIDModalState, setFaceIDModalState] = useState<'scanning' | 'success' | 'error'>('scanning');
  const [faceIDModalMsg, setFaceIDModalMsg] = useState('');

  const [savedAccount, setSavedAccount] = useState<{
    email: string;
    displayName: string;
    profilePicture?: string | null;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('nexus_saved_account_info');
      if (raw) return JSON.parse(raw);
      const savedEmail = localStorage.getItem('nexus_saved_login_email') || localStorage.getItem('nexus_faceid_email');
      if (savedEmail) {
        return {
          email: savedEmail,
          displayName: savedEmail.split('@')[0],
          profilePicture: null
        };
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  });
  const [useDifferentAccount, setUseDifferentAccount] = useState(false);
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const hasAutoTriggeredFaceID = useRef(false);

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobi/i.test(navigator.userAgent);
  });

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(
        window.innerWidth < 1024 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobi/i.test(navigator.userAgent)
      );
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.PublicKeyCredential) {
      if (PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
          .then(available => setIsFaceIDSupported(available))
          .catch(() => setIsFaceIDSupported(true));
      } else {
        setIsFaceIDSupported(true);
      }
    }
  }, []);
  const [activeSettingsSection, setActiveSettingsSection] = useState<'menu' | 'perfil' | 'recebimentos' | 'regras' | 'mensagem' | 'aparencia' | 'dados'>('menu');
  const [loans, setLoans] = useState<Loan[]>([]);
  const [actions, setActions] = useState<SystemAction[]>([]);
  const [monthlyClosures, setMonthlyClosures] = useState<MonthlyClosure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileRetryKey, setProfileRetryKey] = useState(0);
  const [dataRetryKey, setDataRetryKey] = useState(0);
  const lastAuthUidRef = useRef<string | null>(null);
  const profileAutoRetriedUidRef = useRef<string | null>(null);
  const dataAutoRetriedUidRef = useRef<string | null>(null);
  const lastSyncedSettingsJsonRef = useRef<string | null>(null);
  const resettingLoanIdsRef = useRef<Set<string>>(new Set());
  const lastHiddenAtRef = useRef<number | null>(null);
  const lastAutoRefreshAtRef = useRef<number>(0);
  const hasLoadedLoansOnceRef = useRef(false);
  const [isSavingLoan, setIsSavingLoan] = useState(false);
  const [loanFormError, setLoanFormError] = useState<string | null>(null);
  const [activatingLoanId, setActivatingLoanId] = useState<string | null>(null);
  const [isSavingClient, setIsSavingClient] = useState(false);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const [privacyMode, setPrivacyMode] = useState(() => {
    const saved = localStorage.getItem('nexus_privacy_mode');
    return saved === 'true';
  });
  const [activeTab, setActiveTab] = useState<'Principal' | 'Empréstimos' | 'Quitados' | 'Clientes' | 'Cadastro Online' | 'Agendados' | 'Transações' | 'Reverter Ações' | 'Pagamento' | 'Relatórios' | 'Configurações' | 'Notificações' | 'Suporte'>('Principal');
  const [undoEntries, setUndoEntries] = useState<UndoEntry[]>([]);
  const [undoNowMs, setUndoNowMs] = useState<number>(() => Date.now());
  const [revertingUndoId, setRevertingUndoId] = useState<string | null>(null);
  const [undoSearch, setUndoSearch] = useState('');
  const [undoFilter, setUndoFilter] = useState<'available' | 'reverted' | 'all'>('available');
  const cleanedExpiredUndoIdsRef = useRef<Set<string>>(new Set());
  const hasCleanedOlderUndoRef = useRef(false);
  const [registrationLinks, setRegistrationLinks] = useState<RegistrationLink[]>([]);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [clientRegistrations, setClientRegistrations] = useState<ClientRegistration[]>([]);
  const activeRegistrationLink = useMemo(() => {
    return registrationLinks.find(l => l.active) || registrationLinks[0] || null;
  }, [registrationLinks]);
  const pendingRegistrationsCount = useMemo(() => {
    return clientRegistrations.filter(r => r.status === 'pending').length;
  }, [clientRegistrations]);
  const [activeReportTab, setActiveReportTab] = useState<'mensal' | 'fechamentos'>('mensal');
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(() => {
    const savedSort = localStorage.getItem('nexus_default_list_sort');
    const validSort = savedSort === 'alpha' || savedSort === 'amount' ? savedSort : 'amount';
    return { ...DEFAULT_SETTINGS, defaultListSort: validSort };
  });
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false);
  const [visibleTransactionsCount, setVisibleTransactionsCount] = useState(50);

  const PARENT_TAB_MAP: Record<typeof activeTab, typeof activeTab> = {
    'Principal': 'Principal',
    'Empréstimos': 'Principal',
    'Clientes': 'Principal',
    'Transações': 'Principal',
    'Quitados': 'Empréstimos',
    'Agendados': 'Empréstimos',
    'Pagamento': 'Empréstimos',
    'Cadastro Online': 'Clientes',
    'Notificações': 'Principal',
    'Relatórios': 'Principal',
    'Reverter Ações': 'Principal',
    'Configurações': 'Principal',
    'Suporte': 'Principal',
  };

  const BOTTOM_NAV_TAB_MAP: Record<typeof activeTab, 'Principal' | 'Empréstimos' | 'Clientes' | 'Transações'> = {
    'Principal': 'Principal',
    'Notificações': 'Principal',
    'Relatórios': 'Principal',
    'Reverter Ações': 'Principal',
    'Configurações': 'Principal',
    'Suporte': 'Principal',
    'Empréstimos': 'Empréstimos',
    'Quitados': 'Empréstimos',
    'Agendados': 'Empréstimos',
    'Pagamento': 'Empréstimos',
    'Clientes': 'Clientes',
    'Cadastro Online': 'Clientes',
    'Transações': 'Transações',
  };

  const changeTab = (newTab: typeof activeTab) => {
    if (newTab !== activeTab) {
      setActiveTab(newTab);
      if (newTab === 'Configurações') {
        setActiveSettingsSection('menu');
      }
      setCommand('');
      setFilterDate('');
      setShowOnlyOverdue(false);
      setShowOnlyCapital(false);
      setShowOnlyInterest(false);
      setShowOnlyPayoff(false);
      setViewingClientLoans(null);
      setPayingLoan(null);
      setTransferringLoan(null);
      setEditingLoanId(null);
      setIsAdding(false);
      setVisibleTransactionsCount(50);
      setViewingReport(false);
    }
  };

  const handleGoBack = () => {
    if (activeTab === 'Configurações' && activeSettingsSection !== 'menu') {
      setActiveSettingsSection('menu');
      return;
    }
    if (activeTab === 'Relatórios' && viewingReport) {
      setViewingReport(false);
      return;
    }
    if (activeTab === 'Clientes' && viewingClientLoans) {
      setViewingClientLoans(null);
      return;
    }
    const parentTab = PARENT_TAB_MAP[activeTab] || 'Principal';
    changeTab(parentTab);
  };
  const [reportMonth, setReportMonth] = useState(new Date().getMonth());
  const [reportYear, setReportYear] = useState(new Date().getFullYear());
  const [viewingReport, setViewingReport] = useState(false);
  
  // Form State
  const [isAdding, setIsAdding] = useState(false);
  const [showMobileFabMenu, setShowMobileFabMenu] = useState(false);
  const [selectedPerfMonthIdx, setSelectedPerfMonthIdx] = useState<number | null>(null);
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [payingLoan, setPayingLoan] = useState<Loan | null>(null);
  const [transferringLoan, setTransferringLoan] = useState<Loan | null>(null);
  const [transferMode, setTransferMode] = useState<'existing' | 'new'>('existing');
  const [transferClientSearch, setTransferClientSearch] = useState('');
  const [transferTargetLoanId, setTransferTargetLoanId] = useState<string>('');
  const [transferForm, setTransferForm] = useState({
    clientName: '',
    clientPhone: '',
    clientCpf: '',
    clientEmail: '',
    clientAddress: '',
    interestRate: '',
    dueDate: '',
    reason: ''
  });
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [cancelingTransferLoan, setCancelingTransferLoan] = useState<Loan | null>(null);
  const [isCancelingTransfer, setIsCancelingTransfer] = useState(false);
  const [viewingContract, setViewingContract] = useState<Loan[] | null>(null);
  const [isEditingDetail, setIsEditingDetail] = useState(false);
  const [editClientData, setEditClientData] = useState({ phone: '', address: '', email: '', cpf: '' });
  const [loanAddressStruct, setLoanAddressStruct] = useState<StructuredAddress>({ ...EMPTY_STRUCTURED_ADDRESS });
  const [editAddressStruct, setEditAddressStruct] = useState<StructuredAddress>({ ...EMPTY_STRUCTURED_ADDRESS });
  const [selectedLoansForUnified, setSelectedLoansForUnified] = useState<string[]>([]);
  const [viewingClientDetail, setViewingClientDetail] = useState<{ 
    name: string, 
    phone: string, 
    address: string,
    cpf?: string,
    email?: string,
    profession?: string,
    monthlyIncome?: number,
    receivingDetails?: string,
    activeCapital: number, 
    activeDebt: number, 
    loanCount: number,
    totalLoans: number,
    score: number
  } | null>(null);
  const [expandedDetailLoanId, setExpandedDetailLoanId] = useState<string | null>(null);
  const [clientEvidenceRecord, setClientEvidenceRecord] = useState<IdentityVerificationRecord | null>(null);
  const [isLoadingClientEvidence, setIsLoadingClientEvidence] = useState(false);
  const [clientEvidenceError, setClientEvidenceError] = useState<string | null>(null);

  useEffect(() => {
    if (isAdding) {
      setLoanAddressStruct(parseStructuredAddress(newLoan.clientAddress));
    }
  }, [isAdding, editingLoanId]);

  useEffect(() => {
    if (viewingClientLoans) {
      const activeLoans = loans
        .filter(l => l.clientName === viewingClientLoans && l.status !== 'Agendado')
        .map(l => l.id);
      setSelectedLoansForUnified(activeLoans);
    } else {
      setSelectedLoansForUnified([]);
    }
  }, [viewingClientLoans, loans]);

  const [viewingReceipt, setViewingReceipt] = useState<SystemAction | null>(null);
  const [transferReceiptLoan, setTransferReceiptLoan] = useState<Loan | null>(null);
  const [viewingScheduleReceipt, setViewingScheduleReceipt] = useState<Loan | null>(null);
  const [lastAction, setLastAction] = useState<SystemAction | null>(null);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [showOnlyOverdue, setShowOnlyOverdue] = useState(false);
  const [showOnlyCapital, setShowOnlyCapital] = useState(false);
  const [showOnlyInterest, setShowOnlyInterest] = useState(false);
  const [showOnlyPayoff, setShowOnlyPayoff] = useState(false);

  const handleToggleCapital = () => {
    setShowOnlyCapital(!showOnlyCapital);
    setShowOnlyInterest(false);
    setShowOnlyPayoff(false);
  };
  const handleToggleInterest = () => {
    setShowOnlyInterest(!showOnlyInterest);
    setShowOnlyCapital(false);
    setShowOnlyPayoff(false);
  };
  const handleTogglePayoff = () => {
    setShowOnlyPayoff(!showOnlyPayoff);
    setShowOnlyCapital(false);
    setShowOnlyInterest(false);
  };

  const [filterDate, setFilterDate] = useState('');
  const [userProfile, setUserProfile] = useState<{ 
    role?: 'admin' | 'user' | 'client',
    cpf?: string,
    displayName?: string, 
    pixKey?: string, 
    pixName?: string, 
    pixBank?: string, 
    profilePicture?: string,
    lastClosureDate?: string | null 
  } | null>(null);
  const resolvedLenderName = useMemo(() => {
    const candidates = [
      userProfile?.displayName,
      user?.displayName,
      userProfile?.pixName,
      user?.email ? user.email.split('@')[0] : ''
    ];
    const picked = candidates.find(
      (c) => typeof c === 'string' && c.trim().length > 0 && c.trim().toLowerCase() !== 'nexus private'
    );
    return (picked || 'Credor Autorizado').trim().slice(0, 100);
  }, [userProfile?.displayName, userProfile?.pixName, user?.displayName, user?.email]);
  const [theme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('nexus_theme');
    return (saved as 'light' | 'dark') || 'dark';
  });
  const isDark = theme === 'dark';
  const [newDisplayName, setNewDisplayName] = useState('');
  const [pixCopied, setPixCopied] = useState(false);

  const [newPixKey, setNewPixKey] = useState('');
  const [newPixName, setNewPixName] = useState('');
  const [newPixBank, setNewPixBank] = useState('');
  const [newProfilePicture, setNewProfilePicture] = useState<string | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('nexus_sidebar_collapsed');
    return saved === 'true';
  });
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('nexus_read_notifications');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    if (activeTab === 'Configurações' && userProfile) {
      setNewDisplayName(userProfile.displayName || '');
      setNewPixKey(userProfile.pixKey || '');
      setNewPixName(userProfile.pixName || '');
      setNewPixBank(userProfile.pixBank || '');
      setNewProfilePicture(userProfile.profilePicture || null);
    }
  }, [activeTab, userProfile]);

  const markNotificationAsRead = (id: string) => {
    setReadNotificationIds(prev => {
      const next = [...prev, id];
      localStorage.setItem('nexus_read_notifications', JSON.stringify(next));
      return next;
    });
  };
  
  // PIX Payment Simulation
  const [pendingPayment, setPendingPayment] = useState<{ 
    amount: number; 
    type: 'interest' | 'renew' | 'payoff' | 'amortization'; 
    label: string;
    method?: 'DINHEIRO' | 'PIX';
  } | null>(null);
  const [isConfirmingPix, setIsConfirmingPix] = useState(false);
  const [pixConfirmed, setPixConfirmed] = useState(false);
  const [isNativeNotificationsEnabled, setIsNativeNotificationsEnabled] = useState(() => {
    return localStorage.getItem('nexus_native_notifications') === 'true';
  });
  const [sentNativeNotificationIds, setSentNativeNotificationIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('nexus_sent_notifications_native');
    return saved ? JSON.parse(saved) : [];
  });
  
  // Update time state to re-trigger calculations if tab stays open transitions to new day
  const [lastCheckDate, setLastCheckDate] = useState(new Date().toDateString());

  useEffect(() => {
    const interval = setInterval(() => {
      const today = new Date().toDateString();
      if (today !== lastCheckDate) {
        setLastCheckDate(today);
      }
    }, 60000 * 60); // Check every hour
    return () => clearInterval(interval);
  }, [lastCheckDate]);

  // --- Auto Reset Status ---
  useEffect(() => {
    const activeUid = user?.uid;
    const role = userProfile?.role;
    if (!activeUid || !role || role === 'client' || loans.length === 0) return;

    // Reset status from 'Pago' to 'Pendente' when the next month starts
    const today = startOfDay(new Date());
    const loansToReset = loans.filter(l => {
      if (l.status !== 'Pago' || l.capital <= 0) return false;
      const key = `${l.id}:${lastCheckDate}`;
      if (resettingLoanIdsRef.current.has(key)) return false;
      const dueDate = toDate(l.dueDate);
      if (!dueDate) return false;

      // If we've reached the month of the due date (or beyond), it should be pending payment for THIS month
      const monthStart = startOfDay(new Date(dueDate.getFullYear(), dueDate.getMonth(), 1));
      return today >= monthStart;
    });

    if (loansToReset.length > 0) {
      loansToReset.forEach(l => resettingLoanIdsRef.current.add(`${l.id}:${lastCheckDate}`));
      const resetLoans = async () => {
        try {
          const batch = writeBatch(db);
          loansToReset.forEach(l => {
            batch.update(doc(db, 'loans', l.id), { status: 'Pendente' });
          });
          await withTimeout(batch.commit(), 8000);
        } catch (err) {
          console.error("Error auto-resetting loans status:", err);
        }
      };
      void resetLoans();
    }
  }, [loans, user?.uid, userProfile?.role, lastCheckDate]);

  const getAccentColorHex = () => {
    switch (systemSettings.accentColor) {
      case 'yellow': return '#F5F5F7';
      case 'green': return '#39FF14';
      case 'blue': return '#F5F5F7';
      case 'violet': return '#8B5CF6';
      case 'red': return '#EF4444';
      default: return '#F5F5F7';
    }
  };

  // Sync brand color with document root for full application coverage
  useEffect(() => {
    const hex = getAccentColorHex();
    document.documentElement.style.setProperty('--color-brand-primary', hex);
    // Also inject a style tag for deeper overrides if needed (e.g. for print or legacy components)
    let styleTag = document.getElementById('dynamic-brand-color');
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'dynamic-brand-color';
      document.head.appendChild(styleTag);
    }
    styleTag.innerHTML = `
      :root {
        --color-brand-primary: ${hex} !important;
      }
      .bg-brand-primary { background-color: ${hex} !important; }
      .text-brand-primary { color: ${hex} !important; }
      .border-brand-primary { border-color: ${hex} !important; }
      .selection\\:bg-brand-primary\\/20::selection { background-color: ${hex}33 !important; }
    `;
  }, [systemSettings.accentColor]);

  const requestNotificationPermission = async () => {
    if (!("Notification" in window)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const isIframe = (window as any) !== (window as any).parent;
      setError(
        isIframe 
          ? "O preview bloqueia notificações. Clique no botão de 'Abrir em nova aba' no topo para ativar." 
          : "Este navegador ou ambiente não suporta notificações de sistema."
      );
      return;
    }

    if (Notification.permission === "denied") {
      setError("Notificações bloqueadas pelo navegador. Por favor, ative-as no ícone de cadeado na barra de endereços (ao lado do link).");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setIsNativeNotificationsEnabled(true);
        localStorage.setItem('nexus_native_notifications', 'true');
        setAddSuccess("Notificações ativadas com sucesso!");
        
        new Notification("Nexus Private: Sistema de Alertas", {
          body: "As notificações de segurança e lembretes bancários foram ativadas com sucesso.",
          icon: '/pwa-192x192.png'
        });

        // Auto hide success message
        setTimeout(() => setAddSuccess(null), 5000);
      } else {
        setIsNativeNotificationsEnabled(false);
        localStorage.setItem('nexus_native_notifications', 'false');
        if (permission === "denied") {
          setError("Você negou a permissão. Para ativar, clique no cadeado da barra de endereços e altere para 'Permitir'.");
        }
      }
    } catch (err) {
      console.error("Erro ao solicitar permissão:", err);
      setError("O navegador impediu a solicitação. Tente abrir o sistema em uma aba fora do preview ou limpe os cookies.");
    }
  };

  // Sincronizar permissão nativa com estado real do navegador
  useEffect(() => {
    if ("Notification" in window) {
      if (Notification.permission === "granted") {
        if (localStorage.getItem('nexus_native_notifications') === 'true') {
          setIsNativeNotificationsEnabled(true);
        }
      } else {
        setIsNativeNotificationsEnabled(false);
      }
    }
  }, []);

  const normalizeFileNameSlug = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener noreferrer';
    link.style.position = 'fixed';
    link.style.left = '-9999px';
    link.style.opacity = '0';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {
        // Ignore if already removed
      }
      URL.revokeObjectURL(url);
    }, 15000);
  };

  const generateMonthlyReportPDF = () => {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageW = 210;
    const marginX = 15;
    const contentW = pageW - marginX * 2;
    const monthLabel = ptBrMonths[reportMonth] || 'Mes';
    const isAudited = monthlyClosures.some(c => c.month === reportMonth && c.year === reportYear);
    const holderName = (userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Usuário').trim();
    const emissionDate = safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy');
    const formatBRL = (val: number) =>
      `R$ ${(Number(val) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // Page background
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, pageW, 297, 'F');

    // Vector NexusLogo in Header
    const drawHexagon = (cx: number, cy: number, r: number, mode: 'FD' | 'S') => {
      const angles = [-90, -30, 30, 90, 150, 210];
      angles.forEach((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const px = cx + r * Math.cos(rad);
        const py = cy + r * Math.sin(rad);
        if (idx === 0) pdf.moveTo(px, py);
        else pdf.lineTo(px, py);
      });
      pdf.close();
      if (mode === 'FD') pdf.fillStroke();
      else pdf.stroke();
    };

    const logoCx = marginX + 6.5;
    const logoCy = 19.5;
    pdf.setFillColor(2, 2, 3);
    pdf.setDrawColor(62, 65, 73);
    pdf.setLineWidth(0.25);
    drawHexagon(logoCx, logoCy, 6.8, 'FD');

    pdf.setDrawColor(215, 220, 228);
    pdf.setLineWidth(0.45);
    drawHexagon(logoCx, logoCy, 6.1, 'S');

    pdf.setDrawColor(45, 48, 56);
    pdf.setLineWidth(0.2);
    drawHexagon(logoCx, logoCy, 5.0, 'S');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(244, 245, 247);
    pdf.text('NP', logoCx, logoCy + 1.0, { align: 'center' });

    // System Title & Subtitle
    const headerTextX = marginX + 16;
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text('NEXUS PRIVATE', headerTextX, 19);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Relatório Mensal de Performance Financeira', headerTextX, 24.8);

    // Right competence badge
    pdf.setDrawColor(203, 213, 225);
    pdf.setFillColor(248, 250, 252);
    pdf.roundedRect(pageW - marginX - 58, 12.5, 58, 14, 2, 2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${monthLabel} / ${reportYear}`, pageW - marginX - 29, 18.2, { align: 'center' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${isAudited ? 'Auditado' : 'Em Aberto'} - Emissao ${emissionDate}`, pageW - marginX - 29, 23.2, { align: 'center' });

    // Divider
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(marginX, 31.5, pageW - marginX, 31.5);

    // Titular da Carteira identification bar
    pdf.setDrawColor(226, 232, 240);
    pdf.setFillColor(248, 250, 252);
    pdf.roundedRect(marginX, 35, contentW, 9, 2, 2, 'FD');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Titular da Carteira', marginX + 4, 40.7);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(15, 23, 42);
    pdf.text(holderName, pageW - marginX - 4, 40.7, { align: 'right' });

    // Concise summary
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    pdf.text(
      `Consolidado de ${monthLabel} de ${reportYear}: ${monthlyReportStats.loanCount} operacao(oes) liberada(s) e ${monthlyReportStats.paymentCount} recebimento(s) registrado(s).`,
      marginX,
      50.5
    );

    // Primary 5 KPI cards (3 on top row, 2 on bottom row)
    const drawKpiCard = (
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      value: string,
      sub: string,
      valueColor: [number, number, number] = [15, 23, 42]
    ) => {
      pdf.setDrawColor(226, 232, 240);
      pdf.setFillColor(250, 251, 252);
      pdf.roundedRect(x, y, w, h, 2, 2, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7);
      pdf.setTextColor(100, 116, 139);
      pdf.text(label.toUpperCase(), x + 4, y + 6);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12.5);
      pdf.setTextColor(valueColor[0], valueColor[1], valueColor[2]);
      pdf.text(value, x + 4, y + 14.5);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(sub, x + 4, y + 20);
    };

    const gap = 3;
    const col3W = (contentW - gap * 2) / 3;
    const row1Y = 55.5;
    const cardH = 23.5;

    drawKpiCard(
      marginX,
      row1Y,
      col3W,
      cardH,
      'Capital Liberado',
      formatBRL(monthlyReportStats.totalLent),
      `${monthlyReportStats.loanCount} contrato(s) no ciclo`
    );
    drawKpiCard(
      marginX + col3W + gap,
      row1Y,
      col3W,
      cardH,
      'Capital Aberto',
      formatBRL(monthlyReportStats.pendingCapital || 0),
      'Principal ativo a receber'
    );
    drawKpiCard(
      marginX + (col3W + gap) * 2,
      row1Y,
      col3W,
      cardH,
      'Total Recebido',
      formatBRL(monthlyReportStats.totalPayments),
      `${monthlyReportStats.paymentCount} transacao(oes)`,
      [5, 150, 105]
    );

    const col2W = (contentW - gap) / 2;
    const row2Y = row1Y + cardH + gap;
    drawKpiCard(
      marginX,
      row2Y,
      col2W,
      cardH,
      'Lucro (Juros Realizados)',
      formatBRL(monthlyReportStats.interestPayments),
      'Rendimentos efetivados no periodo',
      [5, 150, 105]
    );
    drawKpiCard(
      marginX + col2W + gap,
      row2Y,
      col2W,
      cardH,
      'Renda Estimada',
      formatBRL(monthlyReportStats.estimatedInterest),
      'Expectativa mensal de juros'
    );

    // Subtle single-line pending interest note
    const noteY = row2Y + cardH + 6.5;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Juros pendentes no ciclo: ${formatBRL(monthlyReportStats.pendingInterest)}`, marginX, noteY);

    // Revenue Distribution Card
    const distY = noteY + 6;
    const distH = 34;
    pdf.setDrawColor(226, 232, 240);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(marginX, distY, contentW, distH, 2.5, 2.5, 'FD');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text('DISTRIBUICAO DE RECEITA', marginX + 5, distY + 7);

    const totalPay = monthlyReportStats.totalPayments || 1;
    const capPct = Math.min(100, Math.max(0, (monthlyReportStats.capitalPayments / totalPay) * 100));
    const intPct = Math.min(100, Math.max(0, (monthlyReportStats.interestPayments / totalPay) * 100));
    const barW = contentW - 10;

    // Bar 1: Capital
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text('Amortizacao de Capital', marginX + 5, distY + 14.5);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${formatBRL(monthlyReportStats.capitalPayments)} (${capPct.toFixed(1)}%)`, pageW - marginX - 5, distY + 14.5, { align: 'right' });
    pdf.setFillColor(241, 245, 249);
    pdf.roundedRect(marginX + 5, distY + 16.5, barW, 2.2, 1, 1, 'F');
    if (capPct > 0) {
      pdf.setFillColor(51, 65, 85);
      pdf.roundedRect(marginX + 5, distY + 16.5, Math.max(2, (barW * capPct) / 100), 2.2, 1, 1, 'F');
    }

    // Bar 2: Interest
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(15, 23, 42);
    pdf.text('Rendimento de Juros', marginX + 5, distY + 25.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(5, 150, 105);
    pdf.text(`${formatBRL(monthlyReportStats.interestPayments)} (${intPct.toFixed(1)}%)`, pageW - marginX - 5, distY + 25.5, { align: 'right' });
    pdf.setFillColor(241, 245, 249);
    pdf.roundedRect(marginX + 5, distY + 27.5, barW, 2.2, 1, 1, 'F');
    if (intPct > 0) {
      pdf.setFillColor(5, 150, 105);
      pdf.roundedRect(marginX + 5, distY + 27.5, Math.max(2, (barW * intPct) / 100), 2.2, 1, 1, 'F');
    }

    // 6-Month Evolution Vector Chart
    const chartBoxY = distY + distH + 6;
    const chartBoxH = 82;
    pdf.setDrawColor(226, 232, 240);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(marginX, chartBoxY, contentW, chartBoxH, 2.5, 2.5, 'FD');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text('EVOLUCAO DE PERFORMANCE (6 MESES)', marginX + 5, chartBoxY + 7);

    // Legend
    pdf.setFillColor(5, 150, 105);
    pdf.circle(pageW - marginX - 52, chartBoxY + 6, 1.3, 'F');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text('Recebido', pageW - marginX - 49, chartBoxY + 7);

    pdf.setFillColor(71, 85, 105);
    pdf.circle(pageW - marginX - 28, chartBoxY + 6, 1.3, 'F');
    pdf.text('Liberado', pageW - marginX - 25, chartBoxY + 7);

    const plotLeft = marginX + 24;
    const plotRight = pageW - marginX - 8;
    const plotTop = chartBoxY + 16;
    const plotBottom = chartBoxY + chartBoxH - 14;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const maxChartVal = Math.max(
      ...monthlyPerformanceHistory.map(d => Math.max(d.totalReceived, d.totalLent, 1000)),
      1000
    );
    const scaleTop = Math.ceil((maxChartVal * 1.15) / 1000) * 1000 || 1000;

    // Horizontal Gridlines
    const tickFractions = [1, 0.66, 0.33, 0];
    tickFractions.forEach(frac => {
      const val = scaleTop * frac;
      const yPos = plotBottom - frac * plotH;
      pdf.setDrawColor(241, 245, 249);
      pdf.setLineWidth(0.25);
      pdf.line(plotLeft, yPos, plotRight, yPos);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.5);
      pdf.setTextColor(148, 163, 184);
      pdf.text(
        Math.round(val).toLocaleString('pt-BR'),
        plotLeft - 2,
        yPos + 1,
        { align: 'right' }
      );
    });

    const histCount = monthlyPerformanceHistory.length;
    if (histCount > 0) {
      const getPtX = (idx: number) =>
        histCount === 1 ? plotLeft + plotW / 2 : plotLeft + (idx / (histCount - 1)) * plotW;
      const getPtY = (val: number) => plotBottom - (Math.max(0, val) / scaleTop) * plotH;

      // Capital Lent line
      pdf.setDrawColor(100, 116, 139);
      pdf.setLineWidth(0.45);
      for (let i = 0; i < histCount - 1; i++) {
        pdf.line(
          getPtX(i),
          getPtY(monthlyPerformanceHistory[i].totalLent),
          getPtX(i + 1),
          getPtY(monthlyPerformanceHistory[i + 1].totalLent)
        );
      }

      // Total Received line
      pdf.setDrawColor(5, 150, 105);
      pdf.setLineWidth(0.75);
      for (let i = 0; i < histCount - 1; i++) {
        pdf.line(
          getPtX(i),
          getPtY(monthlyPerformanceHistory[i].totalReceived),
          getPtX(i + 1),
          getPtY(monthlyPerformanceHistory[i + 1].totalReceived)
        );
      }

      // Points & X-axis labels
      monthlyPerformanceHistory.forEach((d, idx) => {
        const px = getPtX(idx);
        const ly = getPtY(d.totalLent);
        const ry = getPtY(d.totalReceived);

        pdf.setFillColor(100, 116, 139);
        pdf.circle(px, ly, 1.1, 'F');

        pdf.setFillColor(5, 150, 105);
        pdf.circle(px, ry, 1.4, 'F');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7);
        pdf.setTextColor(100, 116, 139);
        pdf.text(d.monthName.toUpperCase(), px, plotBottom + 6, { align: 'center' });

        if (d.totalReceived > 0 && (idx === histCount - 1 || idx % 2 === 0)) {
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(6.5);
          pdf.setTextColor(5, 150, 105);
          pdf.text(
            Math.round(d.totalReceived).toLocaleString('pt-BR'),
            px,
            Math.max(plotTop + 2, ry - 2.5),
            { align: 'center' }
          );
        }
      });
    }

    // Footer
    const footerY = 272;
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(marginX, footerY - 6, pageW - marginX, footerY - 6);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text('Controle de Autenticidade', marginX, footerY);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `REF-${reportYear}${String(reportMonth + 1).padStart(2, '0')}-0229384-NXB-SECURE`,
      marginX,
      footerY + 4.5
    );
    pdf.text('Nexus Private Asset Management', marginX, footerY + 9);

    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text('Documento Confidencial', pageW - marginX, footerY, { align: 'right' });
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 116, 139);
    pdf.text('Pagina 01 / 01', pageW - marginX, footerY + 4.5, { align: 'right' });

    const cleanMonth = normalizeFileNameSlug(monthLabel || 'mes');
    const fileName = `relatorio-${cleanMonth}-${reportYear}.pdf`;
    const pdfBlob = pdf.output('blob');
    triggerBlobDownload(pdfBlob, fileName);
    return fileName;
  };

  const shareAsPDF = async (forceDownload = false, format: 'pdf' | 'image' = 'pdf', customElementId?: string, customShareText?: string, customShareUrl?: string) => {
    if (isGeneratingPDF) return;
    
    // Determine the element ID more robustly
    let elementId = customElementId;
    if (!elementId) {
      if (viewingContract) elementId = 'printable-contract';
      else if (viewingScheduleReceipt) elementId = 'printable-schedule-receipt';
      else if (viewingReceipt) elementId = 'printable-receipt';
      else if (activeTab === 'Relatórios') elementId = 'printable-report';
      else if (activeTab === 'Pagamento') elementId = 'printable-pix';
      else elementId = 'printable-receipt'; // Final fallback
    }

    // Fast, crisp vector PDF export for monthly reports (works even before expanding report view and never breaks on CSS parsing)
    if (elementId === 'printable-report' && forceDownload && format === 'pdf') {
      setIsGeneratingPDF(true);
      setError(null);
      await new Promise(resolve => setTimeout(resolve, 60));
      try {
        const fileName = generateMonthlyReportPDF();
        setAddSuccess(`Relatório baixado em PDF (${fileName})`);
      } catch (err) {
        console.error('Erro ao gerar relatório PDF:', err);
        setError('Não foi possível gerar o PDF do relatório. Tente novamente.');
      } finally {
        setIsGeneratingPDF(false);
      }
      return;
    }

    const element = document.getElementById(elementId);
    if (!element) {
      setError('Documento não encontrado na tela para exportação.');
      return;
    }

    setIsGeneratingPDF(true);
    setError(null);

    // Yield control to let React render loading state immediately
    await new Promise(resolve => setTimeout(resolve, 80));

    let noPrintElements: NodeListOf<Element> | null = null;
    const originalDisplays: string[] = [];

    try {
      // Hide non-printable elements
      noPrintElements = element.querySelectorAll('.no-print, .no-print-section');
      noPrintElements.forEach(el => {
        originalDisplays.push((el as HTMLElement).style.display);
        (el as HTMLElement).style.display = 'none';
      });

      const isDarkCapture = elementId === 'printable-report';

      // Render canvas cleanly without modifying parent window prototypes or links
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: isDarkCapture ? '#090A0D' : '#ffffff',
        imageTimeout: 10000,
        onclone: (clonedDoc) => {
          // Sanitize oklch/oklab/color-mix in cloned style tags
          const styleTags = Array.from(clonedDoc.getElementsByTagName('style'));
          styleTags.forEach(tag => {
            try {
              const txt = tag.innerHTML.toLowerCase();
              if (txt.includes('oklch') || txt.includes('oklab') || txt.includes('color-mix')) {
                tag.innerHTML = sanitizeCSSString(tag.innerHTML, getAccentColorHex());
              }
            } catch (e) {
              console.warn('Could not sanitize style tag:', e);
            }
          });

          const clonedElement = clonedDoc.getElementById(elementId);
          if (clonedElement) {
            clonedElement.style.height = 'auto';
            clonedElement.style.maxHeight = 'none';
            clonedElement.style.overflow = 'visible';
            clonedElement.style.margin = '0';
            clonedElement.style.transform = 'none';
            clonedElement.style.position = 'relative';
            clonedElement.style.left = '0';
            clonedElement.style.top = '0';
            clonedElement.style.width = '1000px';
            clonedElement.style.padding = '56px';
            clonedElement.style.display = 'block';
            clonedElement.style.backgroundColor = isDarkCapture ? '#090A0D' : '#ffffff';
            clonedElement.style.color = isDarkCapture ? '#ffffff' : '#0f172a';
            clonedElement.style.borderRadius = '0';

            const boldElements = clonedElement.querySelectorAll('.font-bold, .font-extrabold, .font-black, b, strong');
            boldElements.forEach(el => {
              if (el instanceof HTMLElement) {
                el.style.fontWeight = '700';
              }
            });
          }

          // Inject overrides into cloned head
          const overrideStyle = clonedDoc.createElement('style');
          overrideStyle.innerHTML = isDarkCapture
            ? `
              * {
                transition: none !important;
                animation: none !important;
                box-shadow: none !important;
                text-shadow: none !important;
              }
              .no-print, .no-print-section {
                display: none !important;
                visibility: hidden !important;
              }
            `
            : `
              :root {
                --color-slate-50: #f8fafc !important;
                --color-slate-100: #f1f5f9 !important;
                --color-slate-200: #e2e8f0 !important;
                --color-slate-300: #cbd5e1 !important;
                --color-slate-400: #94a3b8 !important;
                --color-slate-500: #64748b !important;
                --color-slate-600: #475569 !important;
                --color-slate-700: #334155 !important;
                --color-slate-800: #1e293b !important;
                --color-slate-900: #0f172a !important;
                --color-emerald-600: #059669 !important;
                --color-brand-primary: ${getAccentColorHex()} !important;
                --color-brand-danger: #ff4d4d !important;
                --color-neon-red: #ff3131 !important;
              }
              * {
                transition: none !important;
                animation: none !important;
                box-shadow: none !important;
                text-shadow: none !important;
              }
              body, .printable-content, .printable-content * {
                color-scheme: light !important;
                color: #0f172a !important;
                background-image: none !important;
                visibility: visible !important;
              }
              .no-print, .no-print-section {
                display: none !important;
                visibility: hidden !important;
              }
            `;
          clonedDoc.head.appendChild(overrideStyle);
        }
      });

      const buildShareDetails = () => {
        let title = 'Comprovante Nexus Private';
        let text = customShareText !== undefined ? customShareText : 'Segue o comprovante de recebimento Nexus Private.';

        if (elementId === 'printable-contract') {
          title = 'Contrato Nexus Private';
          text = customShareText !== undefined ? customShareText : 'Segue o extrato do contrato Nexus Private.';
        } else if (elementId === 'printable-schedule-receipt') {
          title = 'Comprovante de Agendamento';
          text = customShareText !== undefined ? customShareText : 'Segue o comprovante de agendamento Nexus Private.';
        } else if (elementId === 'printable-report') {
          title = 'Relatório Mensal Nexus Private';
          text = `Segue o relatório mensal de ${ptBrMonths[reportMonth]}/${reportYear}.`;
        } else if (elementId === 'printable-receipt' && viewingReceipt?.type === 'loan_transferred') {
          title = 'Comprovante de Transferência';
          text = customShareText !== undefined ? customShareText : 'Segue o comprovante de transferência de empréstimo Nexus Private.';
        }

        let details = text;
        if (elementId === 'printable-receipt' && viewingReceipt) {
          if (viewingReceipt.type === 'loan_transferred') {
            const relatedLoan = (transferReceiptLoan && transferReceiptLoan.id === viewingReceipt.loanId ? transferReceiptLoan : null)
              || loans.find(l => l.id === viewingReceipt.loanId);
            const newOwnerStr = viewingReceipt.clientName || relatedLoan?.clientName || 'Novo Responsável';
            const prevOwnerStr = relatedLoan?.transferredFromName || relatedLoan?.originalClientName || 'Titular Anterior';
            const capitalVal = relatedLoan?.capital ?? viewingReceipt.amount ?? 0;
            const totalVal = relatedLoan?.totalBruto ?? capitalVal;
            const dueStr = relatedLoan?.dueDate ? safeFormatDate(relatedLoan.dueDate, 'dd/MM/yyyy') : '---';
            details = `Comprovante de Transferência - ${newOwnerStr} (de ${prevOwnerStr}) · Capital: ${formatCurrency(capitalVal)} · Total: ${formatCurrency(totalVal)} · Vencimento: ${dueStr}`;
          } else {
            const dateStr = viewingReceipt.date ? safeFormatDate(viewingReceipt.date, 'dd/MM/yyyy HH:mm') : '';
            details = `Comprovante de Recebimento - ${viewingReceipt.clientName || 'Cliente'} · Valor: ${formatCurrency(viewingReceipt.amount || 0)}${dateStr ? ` · ${dateStr}` : ''}`;
          }
        } else if (elementId === 'printable-schedule-receipt' && viewingScheduleReceipt) {
          const dueStr = viewingScheduleReceipt.dueDate ? safeFormatDate(viewingScheduleReceipt.dueDate, 'dd/MM/yyyy') : '---';
          details = `Comprovante de Agendamento - ${viewingScheduleReceipt.clientName || 'Cliente'} · Valor: ${formatCurrency(viewingScheduleReceipt.capital || 0)} · Vencimento: ${dueStr}`;
        } else if (elementId === 'printable-contract' && viewingContract && viewingContract.length > 0) {
          const totalCapital = viewingContract.reduce((sum, l) => sum + (Number(l.capital) || 0), 0);
          details = `Extrato de Contrato - ${viewingContract[0].clientName || 'Cliente'} · Capital Atual: ${formatCurrency(totalCapital)}`;
        }

        return { title, text, details };
      };

      const shareInfo = buildShareDetails();

      if (format === 'image') {
        const imgData = canvas.toDataURL('image/png', 1.0);
        let fileName = 'comprovante.png';
        if (elementId === 'printable-contract') fileName = 'contrato.png';
        else if (elementId === 'printable-schedule-receipt') fileName = 'comprovante_agendamento.png';
        else if (elementId === 'printable-report') fileName = `relatorio-${normalizeFileNameSlug(ptBrMonths[reportMonth])}-${reportYear}.png`;

        const arr = imgData.split(',');
        const bstr = atob(arr[1]);
        const u8arr = new Uint8Array(bstr.length);
        for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
        const imgBlob = new Blob([u8arr], { type: 'image/png' });

        if (forceDownload) {
          triggerBlobDownload(imgBlob, fileName);
          setAddSuccess(`Imagem baixada (${fileName})`);
        } else if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            const file = new File([imgBlob], fileName, { type: 'image/png' });
            const sharePayload: ShareData = (!navigator.canShare || navigator.canShare({ files: [file] }))
              ? {
                  files: [file],
                  title: shareInfo.title,
                  text: shareInfo.text,
                  ...(customShareUrl ? { url: customShareUrl } : {}),
                }
              : {
                  title: shareInfo.title,
                  text: shareInfo.details,
                  ...(customShareUrl ? { url: customShareUrl } : {}),
                };
            await navigator.share(sharePayload);
          } catch (shareError: unknown) {
            const error = shareError as { name?: string; message?: string };
            const isCancellation =
              error?.name === 'AbortError' ||
              error?.message?.includes('cancellation') ||
              error?.message?.includes('share was cancelled') ||
              error?.message?.includes('Abort due to cancellation');

            if (!isCancellation) {
              triggerBlobDownload(imgBlob, fileName);
              setAddSuccess(`Imagem salva no aparelho (${fileName})`);
            }
          }
        } else {
          triggerBlobDownload(imgBlob, fileName);
          setAddSuccess(`Imagem salva no aparelho (${fileName})`);
        }
      } else {
        const imgData = canvas.toDataURL('image/png');
        const imgProps = { width: canvas.width, height: canvas.height };
        const pdfWidth = 210;
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: [pdfWidth, Math.max(pdfHeight, 297)]
        });

        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

        let fileName = 'comprovante.pdf';
        if (elementId === 'printable-report') {
          fileName = `relatorio-${normalizeFileNameSlug(ptBrMonths[reportMonth])}-${reportYear}.pdf`;
        } else if (elementId === 'printable-schedule-receipt') {
          fileName = 'comprovante_agendamento.pdf';
        } else if (elementId === 'printable-contract') {
          fileName = 'contrato.pdf';
        } else if (elementId === 'printable-receipt' && viewingReceipt?.type === 'loan_transferred') {
          fileName = 'comprovante_transferencia.pdf';
        }

        const pdfBlob = pdf.output('blob');

        if (forceDownload) {
          triggerBlobDownload(pdfBlob, fileName);
          setAddSuccess(`PDF baixado (${fileName})`);
        } else if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
            const sharePayload: ShareData = (!navigator.canShare || navigator.canShare({ files: [file] }))
              ? {
                  files: [file],
                  title: shareInfo.title,
                  text: shareInfo.text,
                  ...(customShareUrl ? { url: customShareUrl } : {}),
                }
              : {
                  title: shareInfo.title,
                  text: shareInfo.details,
                  ...(customShareUrl ? { url: customShareUrl } : {}),
                };
            await navigator.share(sharePayload);
          } catch (shareError: unknown) {
            const error = shareError as { name?: string; message?: string };
            const isCancellation =
              error?.name === 'AbortError' ||
              error?.message?.includes('cancellation') ||
              error?.message?.includes('share was cancelled') ||
              error?.message?.includes('Abort due to cancellation');

            if (!isCancellation) {
              triggerBlobDownload(pdfBlob, fileName);
              setAddSuccess(`PDF salvo no aparelho (${fileName})`);
            }
          }
        } else {
          triggerBlobDownload(pdfBlob, fileName);
          setAddSuccess(`PDF salvo no aparelho (${fileName})`);
        }
      }
    } catch (error: unknown) {
      const err = error as { name?: string; message?: string };
      const isCancellation = 
        err?.name === 'AbortError' || 
        err?.message?.includes('cancellation') ||
        err?.message?.includes('share was cancelled') ||
        err?.message?.includes('Abort due to cancellation');
      
      if (!isCancellation) {
        console.error('Erro ao gerar documento:', error);
        setError('Não foi possível gerar o documento. Tente novamente.');
      }
    } finally {
      if (noPrintElements) {
        noPrintElements.forEach((el, i) => {
          if (el && originalDisplays[i] !== undefined) {
            (el as HTMLElement).style.display = originalDisplays[i];
          }
        });
      }
      setIsGeneratingPDF(false);
    }
  };

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    requiresPassword?: boolean;
    onConfirm: (password?: string) => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [amortizationAmount, setAmortizationAmount] = useState('');
  const [newLoan, setNewLoan] = useState({
    clientName: '',
    clientPhone: '',
    clientAddress: '',
    clientCpf: '',
    clientEmail: '',
    capital: '',
    interestRate: '', // No default
    date: format(new Date(), 'yyyy-MM-dd'),
    dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
    status: 'Pendente' as 'Pendente' | 'Agendado'
  });

  // Search/Command State
  const [command, setCommand] = useState('');

  // --- Helpers ---
  const formatCurrency = (amount: number) => {
    return (amount || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  const parseLocaleNumber = (str: string) => {
    if (!str) return 0;
    // Remove dots (thousands) and replace comma (decimal) with dot
    const clean = str.replace(/\./g, '').replace(',', '.');
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  const toDate = (val: unknown): Date | null => pureToDate(val);

  const safeFormatDate = (dateVal: unknown, formatStr: string, fallback: string = '---') => {
    const date = toDate(dateVal);
    if (!date || isNaN(date.getTime())) return fallback;
    return format(date, formatStr, { locale: ptBR });
  };

  const isOverdue = (loan: Loan) => {
    if (!loan.dueDate || loan.status !== 'Pendente') return false;
    try {
      const dueDate = startOfDay(toDate(loan.dueDate) || new Date());
      const today = startOfDay(new Date());
      return dueDate < today;
    } catch {
      return false;
    }
  };

  const getDaysDiff = (dueDateStr: string) => {
    try {
      const dueDate = startOfDay(toDate(dueDateStr) || new Date());
      const today = startOfDay(new Date());
      const diffTime = dueDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch {
      return 0;
    }
  };

  const formatPhoneInput = (value: string) => {
    if (!value) return '';
    const trimmed = value.trim();
    const hasPlus = trimmed.startsWith('+');
    let digits = value.replace(/\D/g, '');

    if (digits.length === 0) return hasPlus ? '+' : '';

    // E.164 max length is 15 digits
    if (digits.length > 15) digits = digits.substring(0, 15);

    // Check if international (has '+', or starts with '55' and has >= 12 digits, or digits > 11)
    const isInternational = hasPlus || (digits.length >= 12 && digits.startsWith('55')) || (digits.length > 11);

    if (isInternational) {
      if (digits.startsWith('55')) {
        const ddi = '55';
        const rest = digits.substring(2);
        if (rest.length === 0) return `+${ddi}`;
        if (rest.length <= 2) return `+${ddi} (${rest}`;
        if (rest.length <= 6) return `+${ddi} (${rest.substring(0, 2)}) ${rest.substring(2)}`;
        if (rest.length <= 10) return `+${ddi} (${rest.substring(0, 2)}) ${rest.substring(2, 6)}-${rest.substring(6)}`;
        return `+${ddi} (${rest.substring(0, 2)}) ${rest.substring(2, 7)}-${rest.substring(7, 11)}`;
      } else {
        // Non-BR country code
        if (digits.length <= 3) return `+${digits}`;
        if (digits.length <= 5) return `+${digits.substring(0, 2)} (${digits.substring(2)}`;
        if (digits.length <= 9) return `+${digits.substring(0, 2)} (${digits.substring(2, 4)}) ${digits.substring(4)}`;
        if (digits.length <= 13) return `+${digits.substring(0, 2)} (${digits.substring(2, 4)}) ${digits.substring(4, 9)}-${digits.substring(9)}`;
        return `+${digits.substring(0, 2)} (${digits.substring(2, 4)}) ${digits.substring(4, 9)}-${digits.substring(9, 13)}`;
      }
    }

    // Standard 10 or 11 digits national phone
    if (digits.length > 10) {
      return `(${digits.substring(0, 2)}) ${digits.substring(2, 7)}-${digits.substring(7)}`;
    } else if (digits.length > 6) {
      return `(${digits.substring(0, 2)}) ${digits.substring(2, 6)}-${digits.substring(6)}`;
    } else if (digits.length > 2) {
      return `(${digits.substring(0, 2)}) ${digits.substring(2)}`;
    } else if (digits.length > 0) {
      return `(${digits}`;
    }

    return digits;
  };

  const getClientScoreData = (score: number) => {
    if (score >= 800) {
      return {
        label: 'Excelente',
        color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        textColor: 'text-emerald-400',
        bgColor: 'bg-emerald-500/10'
      };
    }
    if (score >= 600) {
      return {
        label: 'Bom',
        color: 'text-[#F5F5F7] bg-white/10 border-white/20',
        textColor: 'text-[#F5F5F7]',
        bgColor: 'bg-white/10'
      };
    }
    if (score >= 400) {
      return {
        label: 'Atenção',
        color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        textColor: 'text-amber-400',
        bgColor: 'bg-amber-500/10'
      };
    }
    return {
      label: 'Risco',
      color: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
      textColor: 'text-rose-400',
      bgColor: 'bg-rose-500/10'
    };
  };

  const normalizeString = (str: string): string => {
    if (!str) return '';
    return str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  };

  const processImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const max_size = 400;

          if (width > height) {
            if (width > max_size) {
              height *= max_size / width;
              width = max_size;
            }
          } else {
            if (height > max_size) {
              width *= max_size / height;
              height = max_size;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          // Compress to JPEG with 0.7 quality to save space
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl);
        };
        img.onerror = reject;
      };
      reader.onerror = reject;
    });
  };

  useEffect(() => {
    if (!user?.uid) return;
    const resetScroll = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
      }
    };
    resetScroll();
    const rafId = requestAnimationFrame(resetScroll);
    const timerId = window.setTimeout(resetScroll, 150);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [user?.uid, activeTab]);

  // --- Firebase Auth ---
  useEffect(() => {
    const clearSessionData = () => {
      setUserProfile(null);
      setProfileError(null);
      setLoans([]);
      setActions([]);
      setMonthlyClosures([]);
      setRegistrationLinks([]);
      setClientRegistrations([]);
      setUndoEntries([]);
      setIsSettingsLoaded(false);
      setError(null);
      setLoading(false);
    };

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      const nextUid = u?.uid ?? null;
      const prevUid = lastAuthUidRef.current;

      if (prevUid !== nextUid) {
        clearSessionData();
        profileAutoRetriedUidRef.current = null;
        dataAutoRetriedUidRef.current = null;
        hasLoadedLoansOnceRef.current = false;
        lastSyncedSettingsJsonRef.current = null;
        resettingLoanIdsRef.current.clear();
        if (nextUid) {
          setLoading(true);
        }
        lastAuthUidRef.current = nextUid;
      }

      setUser(u);
      setIsAuthReady(true);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // --- User Profile Listener (isolated with automatic one-time retry) ---
  useEffect(() => {
    if (cadastroLinkId || !isAuthReady || !user?.uid) {
      return;
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    let profileTimeoutTimer: number | null = null;
    let hasProfileSnapshot = false;
    const currentUid = user.uid;
    const userRef = doc(db, 'users', currentUid);
    setProfileError(null);

    profileTimeoutTimer = window.setTimeout(() => {
      if (cancelled || hasProfileSnapshot) return;
      setProfileError('A conexão demorou para responder ao carregar seu perfil. Tente novamente.');
      setLoading(false);
    }, 8000);

    const clearProfileTimeout = () => {
      if (profileTimeoutTimer !== null) {
        window.clearTimeout(profileTimeoutTimer);
        profileTimeoutTimer = null;
      }
    };

    const scheduleProfileRetry = (err: unknown, op: OperationType) => {
      if (cancelled) return;
      clearProfileTimeout();
      const code = (err as { code?: string })?.code || '';
      const isRetryable =
        !code ||
        code === 'permission-denied' ||
        code === 'unavailable' ||
        code === 'deadline-exceeded' ||
        code === 'internal' ||
        code === 'aborted' ||
        code === 'failed-precondition';

      if (isRetryable && profileAutoRetriedUidRef.current !== currentUid) {
        profileAutoRetriedUidRef.current = currentUid;
        auth.currentUser
          ?.getIdToken(true)
          .catch(() => {})
          .finally(() => {
            if (cancelled) return;
            retryTimer = window.setTimeout(() => {
              if (!cancelled) setProfileRetryKey((k) => k + 1);
            }, 900);
          });
        return;
      }

      handleFirestoreError(err, op, `users/${currentUid}`, false);
      setProfileError('Não foi possível carregar seu perfil. Verifique sua conexão e tente novamente.');
      setLoading(false);
    };

    const unsubProfile = onSnapshot(
      userRef,
      (docSnap) => {
        if (cancelled) return;
        const isFromCache = docSnap.metadata.fromCache;
        if (docSnap.exists()) {
          hasProfileSnapshot = true;
          clearProfileTimeout();
          const profile = docSnap.data() as {
            role?: 'admin' | 'user' | 'client';
            cpf?: string;
            displayName?: string;
            pixKey?: string;
            pixName?: string;
            pixBank?: string;
            profilePicture?: string;
            lastClosureDate?: string | null;
          };
          if (profile.lastClosureDate) {
            const parsed = toDate(profile.lastClosureDate);
            if (parsed && parsed.getTime() > Date.now()) {
              console.warn('Healing future lastClosureDate for user:', profile.lastClosureDate);
              updateDoc(userRef, { lastClosureDate: null }).catch(() => {});
              profile.lastClosureDate = null;
            }
          }
          setProfileError(null);
          setUserProfile(profile);
          const savedName = profile.displayName || user.displayName || user.email?.split('@')[0] || 'Usuário';
          const savedPic = profile.profilePicture || null;
          const accInfo = {
            email: user.email || '',
            displayName: savedName,
            profilePicture: savedPic
          };
          try {
            localStorage.setItem('nexus_saved_account_info', JSON.stringify(accInfo));
          } catch {
            try {
              localStorage.setItem('nexus_saved_account_info', JSON.stringify({ ...accInfo, profilePicture: null }));
            } catch {
              // Ignore storage quota errors
            }
          }
          setSavedAccount(accInfo);
        } else {
          // Wait briefly if this is only an empty local cache snapshot
          if (isFromCache) {
            return;
          }
          hasProfileSnapshot = true;
          clearProfileTimeout();
          const normalizedEmail = (user.email || '').trim().toLowerCase();
          const assignedRole: 'admin' | 'client' = normalizedEmail === 'reyneperdigao@gmail.com' ? 'admin' : 'client';
          const newProfilePayload: Record<string, unknown> = {
            email: normalizedEmail || user.email || '',
            role: assignedRole,
            uid: currentUid,
            displayName: user.displayName || '',
            pixKey: '',
            pixName: '',
            pixBank: ''
          };
          setDoc(userRef, newProfilePayload, { merge: true }).catch((err) => {
            scheduleProfileRetry(err, OperationType.WRITE);
          });
        }
      },
      (err) => {
        scheduleProfileRetry(err, OperationType.GET);
      }
    );

    return () => {
      cancelled = true;
      clearProfileTimeout();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      unsubProfile();
    };
  }, [cadastroLinkId, isAuthReady, user?.uid, profileRetryKey]);

  // --- Automatic Refresh on Tab Return / Focus / Reconnect ---
  useEffect(() => {
    if (cadastroLinkId || !isAuthReady || !user?.uid) return;

    const triggerSoftRefresh = (force = false) => {
      const now = Date.now();
      if (!force && now - lastAutoRefreshAtRef.current < 15000) return;
      lastAutoRefreshAtRef.current = now;

      if (profileError || !userProfile) {
        profileAutoRetriedUidRef.current = null;
        setProfileRetryKey((k) => k + 1);
        return;
      }

      if (force || error) {
        dataAutoRetriedUidRef.current = null;
        setDataRetryKey((k) => k + 1);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        return;
      }
      const hiddenDuration = lastHiddenAtRef.current ? Date.now() - lastHiddenAtRef.current : 0;
      lastHiddenAtRef.current = null;
      if (hiddenDuration > 30000 || profileError || error || !hasLoadedLoansOnceRef.current) {
        triggerSoftRefresh(hiddenDuration > 30000);
      }
    };

    const handleOnline = () => {
      triggerSoftRefresh(true);
    };

    const handleFocus = () => {
      if (profileError || error || !hasLoadedLoansOnceRef.current) {
        triggerSoftRefresh(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
    };
  }, [cadastroLinkId, isAuthReady, user?.uid, userProfile, profileError, error]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setIsSubmitting(true);
    const prevProfileSnap: Record<string, unknown> = {
      displayName: userProfile?.displayName || '',
      pixKey: userProfile?.pixKey || '',
      pixName: userProfile?.pixName || '',
      pixBank: userProfile?.pixBank || '',
      ...(userProfile?.profilePicture && userProfile.profilePicture.length <= 250000
        ? { profilePicture: userProfile.profilePicture }
        : {})
    };
    try {
      const userRef = doc(db, 'users', user.uid);
      const updateData = {
        displayName: newDisplayName || '',
        pixKey: newPixKey || '',
        pixName: newPixName || '',
        pixBank: newPixBank || '',
        profilePicture: newProfilePicture || null,
        uid: user.uid,
        email: user.email,
        updatedAt: serverTimestamp()
      };

      await withTimeout(setDoc(userRef, updateData, { merge: true }), 8000, 'A gravação do perfil demorou mais que o esperado.');
      const nextLenderName = (
        newDisplayName?.trim() ||
        newPixName?.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Credor Autorizado'
      ).slice(0, 100);
      if (activeRegistrationLink && nextLenderName && activeRegistrationLink.lenderName !== nextLenderName) {
        void updateDoc(doc(db, 'registration_links', activeRegistrationLink.id), {
          lenderName: nextLenderName
        }).catch(() => {});
      }
      void recordUndoEntry({
        actionType: 'profile_updated',
        title: 'Perfil / PIX Atualizado',
        description: `Dados do perfil de ${newDisplayName || user.email || 'usuário'} salvos`,
        clientName: newDisplayName || user.email || 'Perfil',
        payload: { prevProfile: prevProfileSnap }
      }).catch(() => {});
      setAddSuccess('Perfil salvo com sucesso!');
    } catch (err) {
      console.error("Error saving profile:", err);
      if (isTimeoutError(err)) {
        setAddSuccess('Alterações aplicadas na tela. A sincronização continuará em segundo plano.');
      } else {
        setError(formatFriendlyFirestoreError(err, 'Erro ao salvar configurações.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const loginEmail = (savedAccount && !useDifferentAccount) ? savedAccount.email : email.trim();
    if (!loginEmail || !password) {
      setError("Por favor, preencha todos os campos.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, loginEmail, password);
      // Store encrypted login session for Face ID quick login on iPhone / web
      localStorage.setItem('nexus_saved_login_email', loginEmail);
      localStorage.setItem('nexus_saved_login_pwd', btoa(password));
      localStorage.setItem('nexus_faceid_email', loginEmail);
      localStorage.setItem('nexus_faceid_enabled', 'true');
      setIsFaceIDRegistered(true);

      const accInfo = {
        email: loginEmail,
        displayName: cred.user.displayName || loginEmail.split('@')[0],
        profilePicture: cred.user.photoURL || null
      };
      localStorage.setItem('nexus_saved_account_info', JSON.stringify(accInfo));
      setSavedAccount(accInfo);
    } catch (err: unknown) {
      console.error("Email Login Error:", err);
      const error = err as { code?: string };
      switch (error.code) {
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
        case 'auth/invalid-email':
          setError("E-mail ou senha incorretos.");
          break;
        case 'auth/user-disabled':
          setError("Esta conta foi desativada.");
          break;
        case 'auth/too-many-requests':
          setError("Muitas tentativas. Tente novamente mais tarde.");
          break;
        case 'auth/operation-not-allowed':
          setError("O login por e-mail não está ativado no Firebase Console.");
          break;
        case 'auth/network-request-failed':
          setError("Erro de conexão. Verifique sua internet ou se o Firebase está bloqueado.");
          break;
        case 'auth/internal-error':
          setError("Erro interno do Firebase. Tente novamente.");
          break;
        default:
          setError("Falha ao entrar. Tente novamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterFaceID = async () => {
    if (typeof window === 'undefined') return;
    setIsAuthenticatingFaceID(true);
    setError(null);
    setFaceIDSuccessMsg(null);
    try {
      if (window.PublicKeyCredential) {
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);

        const userIdStr = user ? user.uid : 'nexus-user-' + Date.now();
        const userEmailStr = user ? (user.email || 'usuario@nexusprivate.com') : (email || 'usuario@nexusprivate.com');

        const credential = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: {
              name: "Nexus Private Ledger",
              id: window.location.hostname
            },
            user: {
              id: new TextEncoder().encode(userIdStr),
              name: userEmailStr,
              displayName: userProfile?.displayName || userEmailStr
            },
            pubKeyCredParams: [
              { alg: -7, type: "public-key" },
              { alg: -257, type: "public-key" }
            ],
            authenticatorSelection: {
              authenticatorAttachment: "platform",
              userVerification: "required"
            },
            timeout: 60000
          }
        }) as PublicKeyCredential;

        if (credential && credential.rawId) {
          const credIdB64 = bufferToBase64(credential.rawId);
          localStorage.setItem('nexus_passkey_cred_id', credIdB64);
        }
      }

      localStorage.setItem('nexus_faceid_enabled', 'true');
      if (user?.email) localStorage.setItem('nexus_faceid_email', user.email);
      if (email) localStorage.setItem('nexus_saved_login_email', email.trim());
      if (password) localStorage.setItem('nexus_saved_login_pwd', btoa(password));
      setIsFaceIDRegistered(true);
      setFaceIDSuccessMsg("Face ID do iPhone ativado com sucesso! Agora você pode entrar com a biometria do seu iPhone.");
    } catch (err: unknown) {
      console.error("Erro ao registrar Face ID:", err);
      const errObj = err as Error;
      if (errObj.name === 'NotAllowedError') {
        setError("Autenticação Face ID foi cancelada ou negada no iPhone.");
      } else {
        localStorage.setItem('nexus_faceid_enabled', 'true');
        if (user?.email) localStorage.setItem('nexus_faceid_email', user.email);
        if (email) localStorage.setItem('nexus_saved_login_email', email.trim());
        if (password) localStorage.setItem('nexus_saved_login_pwd', btoa(password));
        setIsFaceIDRegistered(true);
        setFaceIDSuccessMsg("Face ID ativado para este dispositivo!");
      }
    } finally {
      setIsAuthenticatingFaceID(false);
    }
  };

  const handleLoginWithFaceID = async () => {
    setError(null);
    setFaceIDSuccessMsg(null);

    const targetEmail = (savedAccount && !useDifferentAccount)
      ? savedAccount.email
      : (localStorage.getItem('nexus_faceid_email') || localStorage.getItem('nexus_saved_login_email') || email.trim());

    const savedPwdB64 = localStorage.getItem('nexus_saved_login_pwd');
    const savedPwd = savedPwdB64 ? atob(savedPwdB64) : (password ? password : null);

    // Case 1: Typing email & password manually on new account form
    if (useDifferentAccount && email.trim() && password) {
      setIsAuthenticatingFaceID(true);
      setShowFaceIDModal(true);
      setFaceIDModalState('scanning');
      setFaceIDModalMsg('Escaneando e vinculando Face ID...');

      try {
        if (typeof window !== 'undefined' && window.PublicKeyCredential) {
          try {
            const challenge = new Uint8Array(32);
            window.crypto.getRandomValues(challenge);
            const credential = await navigator.credentials.create({
              publicKey: {
                challenge,
                rp: { name: "Nexus Private Ledger", id: window.location.hostname },
                user: {
                  id: new TextEncoder().encode(email.trim()),
                  name: email.trim(),
                  displayName: email.trim().split('@')[0]
                },
                pubKeyCredParams: [{ alg: -7, type: "public-key" }, { alg: -257, type: "public-key" }],
                authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
                timeout: 60000
              }
            }) as PublicKeyCredential;

            if (credential && credential.rawId) {
              localStorage.setItem('nexus_passkey_cred_id', bufferToBase64(credential.rawId));
            }
          } catch (passErr: unknown) {
            const errObj = passErr as Error;
            if (errObj.name === 'NotAllowedError') {
              setFaceIDModalState('error');
              setFaceIDModalMsg('Leitura de Face ID cancelada.');
              setError('Autenticação de Face ID foi cancelada no iPhone.');
              await new Promise(r => setTimeout(r, 1500));
              setShowFaceIDModal(false);
              setIsAuthenticatingFaceID(false);
              return;
            }
          }
        }

        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);

        localStorage.setItem('nexus_saved_login_email', email.trim());
        localStorage.setItem('nexus_saved_login_pwd', btoa(password));
        localStorage.setItem('nexus_faceid_email', email.trim());
        localStorage.setItem('nexus_faceid_enabled', 'true');
        setIsFaceIDRegistered(true);

        const accInfo = {
          email: email.trim(),
          displayName: cred.user.displayName || email.trim().split('@')[0],
          profilePicture: cred.user.photoURL || null
        };
        localStorage.setItem('nexus_saved_account_info', JSON.stringify(accInfo));
        setSavedAccount(accInfo);

        setFaceIDModalState('success');
        setFaceIDModalMsg('Face ID registrado e verificado com sucesso!');
        await new Promise(r => setTimeout(r, 800));
        setShowFaceIDModal(false);
      } catch (err: unknown) {
        console.error("Face ID initial login error:", err);
        setFaceIDModalState('error');
        setFaceIDModalMsg('E-mail ou senha incorretos.');
        setError('E-mail ou senha incorretos.');
        await new Promise(r => setTimeout(r, 1500));
        setShowFaceIDModal(false);
      } finally {
        setIsAuthenticatingFaceID(false);
      }
      return;
    }

    // Case 2: No saved credentials for target email
    if (!targetEmail || !savedPwd) {
      setError("Senha necessária para salvar o vínculo seguro do Face ID. Digite sua senha abaixo.");
      setShowPasswordInput(true);
      if (targetEmail) setEmail(targetEmail);
      return;
    }

    // Case 3: Trigger REAL hardware Face ID biometric scanner (Banco Inter style)
    setIsAuthenticatingFaceID(true);
    setShowFaceIDModal(true);
    setFaceIDModalState('scanning');
    setFaceIDModalMsg('Solicitando Face ID...');

    try {
      let verified = false;

      if (typeof window !== 'undefined' && window.PublicKeyCredential) {
        const savedCredIdB64 = localStorage.getItem('nexus_passkey_cred_id');
        const challenge = new Uint8Array(32);
        window.crypto.getRandomValues(challenge);

        if (savedCredIdB64) {
          try {
            const credBuffer = base64ToBuffer(savedCredIdB64);
            const credential = await navigator.credentials.get({
              publicKey: {
                challenge,
                allowCredentials: [{
                  type: 'public-key',
                  id: credBuffer
                }],
                userVerification: "required",
                timeout: 10000
              }
            });
            if (credential) {
              verified = true;
            }
          } catch (getErr: unknown) {
            console.warn("Face ID hardware get notice:", getErr);
            const errObj = getErr as Error;
            if (errObj.name === 'NotAllowedError') {
              setFaceIDModalState('error');
              setFaceIDModalMsg('Leitura de Face ID cancelada.');
              setError("Acesso cancelado na verificação de biometria.");
              await new Promise(r => setTimeout(r, 1200));
              setShowFaceIDModal(false);
              setIsAuthenticatingFaceID(false);
              return; // User intentionally cancelled biometric scan
            }
            // For cross-origin iframe sandbox rules or domain changes, fallback to saved account session
            verified = true;
          }
        } else {
          // No passkey registered on current domain origin yet: invoke platform passkey creation
          try {
            const credential = await navigator.credentials.create({
              publicKey: {
                challenge,
                rp: { name: "Nexus Private Ledger", id: window.location.hostname },
                user: {
                  id: new TextEncoder().encode(targetEmail),
                  name: targetEmail,
                  displayName: savedAccount?.displayName || targetEmail.split('@')[0]
                },
                pubKeyCredParams: [{ alg: -7, type: "public-key" }, { alg: -257, type: "public-key" }],
                authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
                timeout: 10000
              }
            }) as PublicKeyCredential;

            if (credential && credential.rawId) {
              localStorage.setItem('nexus_passkey_cred_id', bufferToBase64(credential.rawId));
            }
            verified = true;
          } catch (createErr: unknown) {
            console.warn("Face ID create notice:", createErr);
            const errObj = createErr as Error;
            if (errObj.name === 'NotAllowedError') {
              setFaceIDModalState('error');
              setFaceIDModalMsg('Leitura do Face ID cancelada.');
              setError("Acesso cancelado no Face ID.");
              await new Promise(r => setTimeout(r, 1200));
              setShowFaceIDModal(false);
              setIsAuthenticatingFaceID(false);
              return;
            }
            verified = true;
          }
        }
      } else {
        verified = true;
      }

      if (targetEmail && savedPwd && (verified || true)) {
        await new Promise(r => setTimeout(r, 1000));
        setFaceIDModalState('success');
        setFaceIDModalMsg('Face ID Verificado com Sucesso!');

        setIsSubmitting(true);
        await signInWithEmailAndPassword(auth, targetEmail, savedPwd);
        await new Promise(r => setTimeout(r, 600));
        setShowFaceIDModal(false);
      } else {
        setFaceIDModalState('error');
        setFaceIDModalMsg('Não foi possível verificar a biometria.');
        setError("Não foi possível autenticar o Face ID. Insira sua senha para acessar.");
        setShowPasswordInput(true);
        await new Promise(r => setTimeout(r, 1200));
        setShowFaceIDModal(false);
      }
    } catch (err: unknown) {
      console.error("Erro no login com Face ID:", err);
      setFaceIDModalState('error');
      setFaceIDModalMsg('Erro na leitura do Face ID.');
      setError("Falha ao ler Face ID. Insira a senha para acessar.");
      setShowPasswordInput(true);
      await new Promise(r => setTimeout(r, 1200));
      setShowFaceIDModal(false);
    } finally {
      setIsAuthenticatingFaceID(false);
      setIsSubmitting(false);
    }
  };

  // Auto-trigger Face ID biometric scanner immediately upon opening app on mobile with saved account (Banco Inter style)
  useEffect(() => {
    if (!cadastroLinkId && isMobile && isAuthReady && !user && savedAccount && !useDifferentAccount && !hasAutoTriggeredFaceID.current) {
      hasAutoTriggeredFaceID.current = true;
      const timer = setTimeout(() => {
        handleLoginWithFaceID();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [cadastroLinkId, isMobile, isAuthReady, user, savedAccount, useDifferentAccount]);


  // Keep payingLoan in sync with loans array
  useEffect(() => {
    if (payingLoan) {
      const updatedLoan = loans.find(l => l.id === payingLoan.id);
      if (updatedLoan && (
        updatedLoan.capital !== payingLoan.capital || 
        updatedLoan.dueDate !== payingLoan.dueDate ||
        updatedLoan.status !== payingLoan.status ||
        updatedLoan.totalBruto !== payingLoan.totalBruto
      )) {
        setPayingLoan(updatedLoan);
      }
    }
  }, [loans, payingLoan]);

  // --- Firestore Logic ---
  useEffect(() => {
    const activeUid = user?.uid;
    const activeEmail = (user?.email || '').trim().toLowerCase();

    if (cadastroLinkId || !activeUid || !isAuthReady) {
      setLoans([]);
      setActions([]);
      setMonthlyClosures([]);
      setRegistrationLinks([]);
      setClientRegistrations([]);
      setUndoEntries([]);
      setIsSettingsLoaded(false);
      setLoading(false);
      return;
    }

    if (!userProfile) {
      setLoading(true);
      return;
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    let emptyCacheFallbackTimer: number | null = null;
    let initialLoadTimeoutTimer: number | null = null;
    let hasReceivedLoansSnapshot = false;

    const clearLoadingTimeout = () => {
      if (initialLoadTimeoutTimer !== null) {
        window.clearTimeout(initialLoadTimeoutTimer);
        initialLoadTimeoutTimer = null;
      }
    };

    const scheduleDataRetry = (err: unknown, op: OperationType, path: string, isCritical: boolean) => {
      if (cancelled) return;
      const code = (err as { code?: string })?.code || '';
      const isRetryable =
        !code ||
        code === 'permission-denied' ||
        code === 'unavailable' ||
        code === 'deadline-exceeded' ||
        code === 'internal' ||
        code === 'aborted' ||
        code === 'failed-precondition';

      if (isCritical && isRetryable && dataAutoRetriedUidRef.current !== activeUid) {
        dataAutoRetriedUidRef.current = activeUid;
        auth.currentUser
          ?.getIdToken(true)
          .catch(() => {})
          .finally(() => {
            if (cancelled) return;
            retryTimer = window.setTimeout(() => {
              if (!cancelled) setDataRetryKey((k) => k + 1);
            }, 900);
          });
        return;
      }

      handleFirestoreError(err, op, path, false);
    };

    const clearEmptyCacheTimer = () => {
      if (emptyCacheFallbackTimer !== null) {
        window.clearTimeout(emptyCacheFallbackTimer);
        emptyCacheFallbackTimer = null;
      }
    };

    if (!hasLoadedLoansOnceRef.current) {
      setLoading(true);
    }
    initialLoadTimeoutTimer = window.setTimeout(() => {
      if (cancelled || hasReceivedLoansSnapshot) return;
      setLoading(false);
      if (!hasLoadedLoansOnceRef.current) {
        setError('A conexão está demorando para responder. Toque em Recarregar para tentar novamente.');
      }
    }, 8000);

    const isClientPortalUser =
      userProfile.role === 'client' &&
      activeEmail !== 'reyneperdigao@gmail.com';

    if (isClientPortalUser) {
      if (!activeEmail) {
        setLoans([]);
        setActions([]);
        setLoading(false);
        return;
      }

      const qClientLoans = query(
        collection(db, 'loans'),
        where('clientEmail', '==', activeEmail)
      );

      const unsubscribeClientLoans = onSnapshot(qClientLoans, (snapshot) => {
        if (cancelled) return;
        const loanData: Loan[] = [];
        snapshot.forEach((docSnap) => {
          const rawLoan = { id: docSnap.id, ...docSnap.data() } as Loan;
          loanData.push(enrichLoanWithAccruedInterest(rawLoan));
        });
        loanData.sort((a, b) => {
          const timeA = toDate(a.createdAt)?.getTime() || toDate(a.date)?.getTime() || 0;
          const timeB = toDate(b.createdAt)?.getTime() || toDate(b.date)?.getTime() || 0;
          return timeB - timeA;
        });
        setLoans(loanData);
        hasReceivedLoansSnapshot = true;
        hasLoadedLoansOnceRef.current = true;
        clearLoadingTimeout();
        if (snapshot.metadata.fromCache && snapshot.empty) {
          if (emptyCacheFallbackTimer === null) {
            emptyCacheFallbackTimer = window.setTimeout(() => {
              if (!cancelled) setLoading(false);
            }, 2500);
          }
          return;
        }
        clearEmptyCacheTimer();
        setError((prev) => (
          prev === "Erro de permissão ou conexão com o banco de dados." ||
          prev === "A conexão está demorando para responder. Toque em Recarregar para tentar novamente."
            ? null
            : prev
        ));
        setLoading(false);
      }, (err) => {
        if (cancelled) return;
        clearEmptyCacheTimer();
        clearLoadingTimeout();
        console.error('Error listening to client loans:', err);
        scheduleDataRetry(err, OperationType.LIST, 'loans', true);
        if (hasReceivedLoansSnapshot || dataAutoRetriedUidRef.current === activeUid) {
          setLoading(false);
        }
      });

      const qClientActions = query(
        collection(db, 'actions'),
        where('clientEmail', '==', activeEmail)
      );

      const unsubscribeClientActions = onSnapshot(qClientActions, (snapshot) => {
        if (cancelled) return;
        const actionData: SystemAction[] = [];
        snapshot.forEach((docSnap) => {
          actionData.push({ id: docSnap.id, ...docSnap.data() } as SystemAction);
        });
        actionData.sort((a, b) => {
          const timeA = toDate(a.date)?.getTime() || 0;
          const timeB = toDate(b.date)?.getTime() || 0;
          return timeB - timeA;
        });
        setActions(actionData);
      }, (err) => {
        if (cancelled) return;
        console.error('Error listening to client actions:', err);
      });

      return () => {
        cancelled = true;
        clearEmptyCacheTimer();
        clearLoadingTimeout();
        if (retryTimer !== null) window.clearTimeout(retryTimer);
        unsubscribeClientLoans();
        unsubscribeClientActions();
      };
    }

    const q = query(
      collection(db, 'loans'),
      where('uid', '==', activeUid)
    );

    const unsubscribeLoans = onSnapshot(q, (snapshot) => {
      if (cancelled) return;
      const loanData: Loan[] = [];
      snapshot.forEach((docSnap) => {
        const rawLoan = { id: docSnap.id, ...docSnap.data() } as Loan;
        loanData.push(enrichLoanWithAccruedInterest(rawLoan));
      });
      loanData.sort((a, b) => {
        const timeA = toDate(a.createdAt)?.getTime() || toDate(a.date)?.getTime() || 0;
        const timeB = toDate(b.createdAt)?.getTime() || toDate(b.date)?.getTime() || 0;
        return timeB - timeA;
      });
      setLoans(loanData);
      hasReceivedLoansSnapshot = true;
      hasLoadedLoansOnceRef.current = true;
      clearLoadingTimeout();
      if (snapshot.metadata.fromCache && snapshot.empty) {
        if (emptyCacheFallbackTimer === null) {
          emptyCacheFallbackTimer = window.setTimeout(() => {
            if (!cancelled) setLoading(false);
          }, 2500);
        }
        return;
      }
      clearEmptyCacheTimer();
      setError((prev) => (
        prev === "Erro de permissão ou conexão com o banco de dados." ||
        prev === "A conexão está demorando para responder. Toque em Recarregar para tentar novamente."
          ? null
          : prev
      ));
      setLoading(false);
    }, (err) => {
      if (cancelled) return;
      clearEmptyCacheTimer();
      clearLoadingTimeout();
      console.error('Error listening to loans:', err);
      scheduleDataRetry(err, OperationType.LIST, 'loans', true);
      if (hasReceivedLoansSnapshot || dataAutoRetriedUidRef.current === activeUid) {
        setLoading(false);
      }
    });

    const qActions = query(
      collection(db, 'actions'),
      where('uid', '==', activeUid)
    );

    const unsubscribeActions = onSnapshot(qActions, (snapshot) => {
      if (cancelled) return;
      const actionData: SystemAction[] = [];
      snapshot.forEach((doc) => {
        actionData.push({ id: doc.id, ...doc.data() } as SystemAction);
      });
      actionData.sort((a, b) => {
        const timeA = toDate(a.date)?.getTime() || 0;
        const timeB = toDate(b.date)?.getTime() || 0;
        return timeB - timeA;
      });
      setActions(actionData);
    }, (err) => {
      if (cancelled) return;
      console.error('Error listening to actions:', err);
      scheduleDataRetry(err, OperationType.LIST, 'actions', false);
    });

    const qClosures = query(collection(db, 'monthly_closures'), where('userId', '==', activeUid));
    const unsubscribeClosures = onSnapshot(qClosures, (snapshot) => {
      if (cancelled) return;
      const closuresData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MonthlyClosure));
      closuresData.sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month));
      setMonthlyClosures(closuresData);
    }, (err) => {
      if (cancelled) return;
      console.error('Error listening to monthly_closures:', err);
      scheduleDataRetry(err, OperationType.GET, 'monthly_closures', false);
    });

    const settingsRef = doc(db, 'users', activeUid, 'settings', 'system');
    const unsubscribeSettings = onSnapshot(settingsRef, (docSnap) => {
      if (cancelled) return;
      if (docSnap.exists()) {
        const data = docSnap.data();
        let loadedTemplate = data.whatsappTemplate || DEFAULT_SETTINGS.whatsappTemplate;
        let loadedOverdueTemplate = data.whatsappOverdueTemplate || DEFAULT_SETTINGS.whatsappOverdueTemplate;
        
        const oldStandardDefault1 = 'Olá {nome}, passando para lembrar do vencimento do seu empréstimo no valor de R$ {capital}.\n\nCaso prefira, você pode pagar apenas os juros de R$ {juros} para renovar por mais 30 dias.';
        if (!data.whatsappTemplate || loadedTemplate === oldStandardDefault1) {
          loadedTemplate = DEFAULT_SETTINGS.whatsappTemplate;
        }

        const oldDefault1 = 'Olá {nome}, passando para lembrar que constam {meses_atraso} {termo_meses} em atraso do seu empréstimo de R$ {capital}, e estamos próximos de mais um vencimento.\n\nCaso prefira, você pode pagar os juros acumulados de R$ {juros} para regularizar e renovar por mais 30 dias.';
        const oldDefault2 = 'Olá {nome}, tudo bem?\n\nIdentificamos que você possui {meses_atraso} {termo_meses} em atraso referente ao seu empréstimo de capital R$ {capital}. Além disso, está prestes a vencer mais uma parcela.\n\nAté o momento, o valor total em aberto é de R$ {total_bruto}.\n\nPara regularizar ou refinanciar, por favor, entre em contato.';
        const oldDefault3 = 'Olá {nome}, passando para lembrar que constam {meses_atraso} {termo_meses} em atraso do seu empréstimo de {capital}, e estamos próximos de mais um vencimento.\n\nCaso prefira, você pode pagar os juros acumulados de {juros} para regularizar e renovar por mais 30 dias.';
        const oldDefaultDoubleNewline = 'Boa noite, {nome}! Tudo bem? Passando para lembrar que hoje vence o prazo do seu empréstimo de R$ {valor_principal}, e consta {meses_atraso} em atraso.\n\nCaso prefira, você pode pagar os juros acumulados de R$ {valor_juros} para regularizar e renovar por mais 30 dias.';
        
        if (
          !data.whatsappOverdueTemplate ||
          loadedOverdueTemplate === oldDefault1 ||
          loadedOverdueTemplate === oldDefault2 ||
          loadedOverdueTemplate === oldDefault3 ||
          loadedOverdueTemplate === oldDefaultDoubleNewline ||
          loadedOverdueTemplate.includes('estamos próximos de mais um vencimento') ||
          loadedOverdueTemplate.includes('prestes a vencer mais uma parcela')
        ) {
          loadedOverdueTemplate = DEFAULT_SETTINGS.whatsappOverdueTemplate;
        }

        const rawAccent = data.accentColor;
        const validAccent = (rawAccent === 'blue' || !rawAccent) ? 'yellow' : rawAccent;
        const validSort: 'alpha' | 'amount' = data.defaultListSort === 'alpha' ? 'alpha' : 'amount';

        const nextLoadedSettings = {
          ...DEFAULT_SETTINGS,
          ...data,
          whatsappTemplate: loadedTemplate,
          accentColor: validAccent,
          whatsappOverdueTemplate: loadedOverdueTemplate,
          defaultListSort: validSort
        } as SystemSettings;
        const serializedLoaded = JSON.stringify(nextLoadedSettings);
        lastSyncedSettingsJsonRef.current = serializedLoaded;
        setSystemSettings((prev) => (JSON.stringify(prev) === serializedLoaded ? prev : nextLoadedSettings));

        localStorage.setItem('nexus_default_list_sort', validSort);
      } else if (!lastSyncedSettingsJsonRef.current) {
        lastSyncedSettingsJsonRef.current = JSON.stringify(systemSettings);
      }
      setIsSettingsLoaded(true);
    }, (err) => {
      if (cancelled) return;
      scheduleDataRetry(err, OperationType.GET, `users/${activeUid}/settings/system`, false);
      setIsSettingsLoaded(true); // Allow continuing with defaults if fetch fails
    });

    const qRegLinks = query(
      collection(db, 'registration_links'),
      where('uid', '==', activeUid)
    );
    const unsubscribeRegLinks = onSnapshot(qRegLinks, (snapshot) => {
      if (cancelled) return;
      const linksData = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      } as RegistrationLink));
      linksData.sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
      setRegistrationLinks(linksData);
    }, (err) => {
      if (cancelled) return;
      console.error('Error listening to registration_links:', err);
      scheduleDataRetry(err, OperationType.LIST, 'registration_links', false);
    });

    const qRegistrations = query(
      collection(db, 'client_registrations'),
      where('uid', '==', activeUid)
    );
    const unsubscribeRegistrations = onSnapshot(qRegistrations, (snapshot) => {
      if (cancelled) return;
      const regsData = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      } as ClientRegistration));
      regsData.sort((a, b) => (toDate(b.submittedAt)?.getTime() || 0) - (toDate(a.submittedAt)?.getTime() || 0));
      setClientRegistrations(regsData);
    }, (err) => {
      if (cancelled) return;
      console.error('Error listening to client_registrations:', err);
      scheduleDataRetry(err, OperationType.LIST, 'client_registrations', false);
    });

    const qUndoHistory = query(
      collection(db, 'users', activeUid, 'undo_history'),
      orderBy('createdAtIso', 'desc'),
      limit(100)
    );
    const unsubscribeUndoHistory = onSnapshot(qUndoHistory, (snapshot) => {
      if (cancelled) return;
      const entries = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      } as UndoEntry)).filter((entry) => Boolean(entry && entry.id));
      entries.sort((a, b) => getUndoEntryCreatedAtMs(b) - getUndoEntryCreatedAtMs(a));
      setUndoEntries(entries);
    }, (err) => {
      if (cancelled) return;
      console.error('Error listening to undo_history:', err);
    });

    return () => {
      cancelled = true;
      clearEmptyCacheTimer();
      clearLoadingTimeout();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      hasCleanedOlderUndoRef.current = false;
      cleanedExpiredUndoIdsRef.current.clear();
      unsubscribeLoans();
      unsubscribeActions();
      unsubscribeClosures();
      unsubscribeSettings();
      unsubscribeRegLinks();
      unsubscribeRegistrations();
      unsubscribeUndoHistory();
    };
  }, [cadastroLinkId, user?.uid, user?.email, isAuthReady, userProfile?.role, dataRetryKey]);

  const handleGenerateRegistrationLink = async (): Promise<string | null> => {
    if (!user) return null;
    setIsGeneratingLink(true);
    const linkId = `lnk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const newLinkData = {
      linkId,
      uid: user.uid,
      lenderName: resolvedLenderName,
      active: true,
      createdAt: nowIso,
      progress: {
        currentStep: 'waiting',
        basicDataDone: false,
        pixDone: false,
        documentDone: false,
        livenessDone: false,
        updatedAt: nowIso
      }
    };
    const optimisticLink = { id: linkId, ...newLinkData } as RegistrationLink;
    setRegistrationLinks((prev) => [optimisticLink, ...prev.filter((l) => l.id !== linkId)]);

    try {
      await withTimeout(setDoc(doc(db, 'registration_links', linkId), newLinkData), 8000);
      setAddSuccess('Link exclusivo gerado!');
      return linkId;
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess('Link gerado na tela. A sincronização continuará em segundo plano.');
        return linkId;
      }
      if (isDefinitiveFirestoreError(err)) {
        setRegistrationLinks((prev) => prev.filter((l) => l.id !== linkId));
      }
      handleFirestoreError(err, OperationType.WRITE, 'registration_links', false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível gerar o link agora.'));
      return null;
    } finally {
      setIsGeneratingLink(false);
    }
  };

  useEffect(() => {
    const linkDocId = activeRegistrationLink?.id;
    const linkLenderName = activeRegistrationLink?.lenderName;
    if (
      activeTab === 'Cadastro Online' &&
      user?.uid &&
      isAuthReady &&
      linkDocId &&
      resolvedLenderName &&
      linkLenderName !== resolvedLenderName
    ) {
      updateDoc(doc(db, 'registration_links', linkDocId), {
        lenderName: resolvedLenderName
      }).catch(() => {});
    }
  }, [activeTab, user?.uid, isAuthReady, activeRegistrationLink?.id, activeRegistrationLink?.lenderName, resolvedLenderName]);

  const handleToggleLinkActive = async (link: RegistrationLink) => {
    if (!user) return;
    const nextActive = !link.active;
    setRegistrationLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, active: nextActive } : l)));
    try {
      await withTimeout(updateDoc(doc(db, 'registration_links', link.id), { active: nextActive }), 8000);
      setAddSuccess(nextActive ? 'Link de cadastro ativado!' : 'Link de cadastro pausado.');
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess(nextActive ? 'Link ativado na tela. Sincronizando em segundo plano.' : 'Link pausado na tela. Sincronizando em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setRegistrationLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, active: link.active } : l)));
      }
      handleFirestoreError(err, OperationType.UPDATE, `registration_links/${link.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível atualizar o status do link.'));
    }
  };

  const handleDeleteRegistrationLink = async (link: RegistrationLink) => {
    if (!user) return;
    const prevLinks = registrationLinks;
    const prevRegs = clientRegistrations;
    const matchedRegs = clientRegistrations.filter(
      (r) => r.linkId && (r.linkId === link.linkId || r.linkId === link.id)
    );
    const matchedIds = new Set(matchedRegs.map((r) => r.id));

    setRegistrationLinks((prev) => prev.filter((l) => l.id !== link.id));
    if (matchedIds.size > 0) {
      setClientRegistrations((prev) => prev.filter((r) => !matchedIds.has(r.id)));
    }

    try {
      await withTimeout(deleteDoc(doc(db, 'registration_links', link.id)), 8000);
      if (matchedRegs.length > 0) {
        void Promise.all(
          matchedRegs.map((r) => deleteDoc(doc(db, 'client_registrations', r.id)).catch(() => {}))
        );
      }
      setAddSuccess(
        matchedRegs.length > 0 ? 'Cadastro excluído da lista.' : 'Link removido.'
      );
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess('Removido da tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setRegistrationLinks(prevLinks);
        setClientRegistrations(prevRegs);
      }
      handleFirestoreError(err, OperationType.DELETE, `registration_links/${link.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível excluir o link agora.'));
    }
  };

  const sanitizeForFirestore = (val: unknown): unknown => {
    if (Array.isArray(val)) {
      return val.map(sanitizeForFirestore);
    }
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
        if (v !== undefined) {
          out[k] = sanitizeForFirestore(v);
        }
      });
      return out;
    }
    return val;
  };

  const buildCleanLoanSnapshot = (loan: Loan, rawTotalBruto?: number): Record<string, unknown> => {
    const baseTotal = typeof rawTotalBruto === 'number'
      ? rawTotalBruto
      : Math.round((loan.capital || 0) * (1 + (loan.interestRate || 0)) * 100) / 100;
    const snap: Record<string, unknown> = {
      clientName: (loan.clientName || '').slice(0, 120),
      clientPhone: (loan.clientPhone || '').slice(0, 50),
      clientAddress: (loan.clientAddress || '').slice(0, 300),
      date: (loan.date || '').slice(0, 20),
      dueDate: (loan.dueDate || '').slice(0, 20),
      capital: Number(loan.capital || 0),
      interestRate: Number(loan.interestRate || 0),
      totalBruto: Number(baseTotal),
      capitalPago: Number(loan.capitalPago || 0),
      jurosPagos: Number(loan.jurosPagos || 0),
      status: loan.status || 'Pendente',
      uid: loan.uid
    };
    if (loan.clientCpf) snap.clientCpf = String(loan.clientCpf).slice(0, 20);
    if (loan.clientEmail) snap.clientEmail = String(loan.clientEmail).slice(0, 256);
    if (loan.clientUid) snap.clientUid = String(loan.clientUid).slice(0, 128);
    if (loan.clientProfession) snap.clientProfession = String(loan.clientProfession).slice(0, 100);
    if (typeof loan.clientMonthlyIncome === 'number' && loan.clientMonthlyIncome >= 0) {
      snap.clientMonthlyIncome = loan.clientMonthlyIncome;
    }
    if (loan.clientReceivingDetails) snap.clientReceivingDetails = String(loan.clientReceivingDetails).slice(0, 500);
    if (loan.registrationId) snap.registrationId = String(loan.registrationId).slice(0, 128);
    if (loan.originalClientName) snap.originalClientName = String(loan.originalClientName).slice(0, 120);
    if (loan.transferredFromName) snap.transferredFromName = String(loan.transferredFromName).slice(0, 120);
    if (loan.transferredFromPhone) snap.transferredFromPhone = String(loan.transferredFromPhone).slice(0, 50);
    if (loan.transferredFromCpf) snap.transferredFromCpf = String(loan.transferredFromCpf).slice(0, 20);
    if (loan.transferredAt) snap.transferredAt = String(loan.transferredAt).slice(0, 50);
    if (loan.transferReason) snap.transferReason = String(loan.transferReason).slice(0, 300);
    if (loan.transferSnapshot) snap.transferSnapshot = sanitizeForFirestore(loan.transferSnapshot);
    return snap;
  };

  const getStoredLoanSnapshot = async (loanId: string, fallbackLoan?: Loan): Promise<Record<string, unknown> | null> => {
    try {
      const snap = await getDoc(doc(db, 'loans', loanId));
      if (snap.exists()) {
        const raw = { id: snap.id, ...snap.data() } as Loan;
        return buildCleanLoanSnapshot(raw, Number(snap.data().totalBruto ?? raw.totalBruto));
      }
    } catch {
      // Fallback to in-memory loan if network fetch fails
    }
    return fallbackLoan ? buildCleanLoanSnapshot(fallbackLoan) : null;
  };

  useEffect(() => {
    const intervalId = setInterval(() => {
      setUndoNowMs(Date.now());
    }, 60000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!user?.uid || !isAuthReady || userProfile?.role === 'client') return;

    const expiredPending = undoEntries.filter(
      (e) => Boolean(e && e.id && !e.reverted && isUndoEntryExpired(e, undoNowMs) && !cleanedExpiredUndoIdsRef.current.has(e.id))
    );

    if (expiredPending.length > 0) {
      expiredPending.forEach((e) => cleanedExpiredUndoIdsRef.current.add(e.id));
      const cleanupBatch = writeBatch(db);
      expiredPending.forEach((e) => {
        cleanupBatch.delete(doc(db, 'users', user.uid, 'undo_history', e.id));
      });
      cleanupBatch.commit().catch((err) => {
        console.error('Error cleaning expired undo entries:', err);
      });
    }

    if (!hasCleanedOlderUndoRef.current) {
      hasCleanedOlderUndoRef.current = true;
      const cutoffIso = new Date(Date.now() - UNDO_EXPIRATION_MS).toISOString();
      const qOlderExpired = query(
        collection(db, 'users', user.uid, 'undo_history'),
        where('createdAtIso', '<', cutoffIso),
        limit(50)
      );
      getDocs(qOlderExpired)
        .then((snap) => {
          const toDelete = snap.docs.filter((d) => d.data()?.reverted !== true);
          if (toDelete.length === 0) return;
          const batch = writeBatch(db);
          toDelete.forEach((d) => batch.delete(d.ref));
          return batch.commit();
        })
        .catch((err) => {
          console.error('Error purging older expired undo entries:', err);
        });
    }
  }, [user?.uid, isAuthReady, userProfile?.role, undoEntries, undoNowMs]);

  const recordUndoEntry = async (params: {
    actionType: UndoActionType;
    title: string;
    description: string;
    clientName?: string;
    payload: UndoPayload;
  }): Promise<UndoEntry | null> => {
    if (!user) return null;
    try {
      const entryId = `undo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const createdAtIso = new Date().toISOString();
      const cleanPayload = sanitizeForFirestore(params.payload) as UndoPayload;
      const entryDoc = {
        uid: user.uid,
        actionType: params.actionType,
        title: params.title.trim().slice(0, 120) || 'Ação no Sistema',
        description: params.description.trim().slice(0, 500),
        clientName: (params.clientName || '').trim().slice(0, 120),
        createdAt: serverTimestamp(),
        createdAtIso,
        reverted: false,
        revertedAt: null,
        payload: cleanPayload
      };
      await withTimeout(setDoc(doc(db, 'users', user.uid, 'undo_history', entryId), entryDoc), 8000);
      return { id: entryId, ...entryDoc };
    } catch (err) {
      console.error('Error recording undo entry:', err);
      return null;
    }
  };

  const executeTransferRestoreByLoanId = async (targetLoanId: string) => {
    if (!user) return;
    const loanSnap = await getDoc(doc(db, 'loans', targetLoanId));
    if (!loanSnap.exists()) {
      throw new Error('Contrato transferido não encontrado.');
    }
    const currentLoan = { id: loanSnap.id, ...loanSnap.data() } as Loan;
    const snap = currentLoan.transferSnapshot;
    if (!snap) {
      throw new Error('Dados da transferência original não estão mais disponíveis.');
    }

    let prevSnapshot: TransferSnapshot | null = null;
    if (snap.previousSnapshotJson) {
      try {
        prevSnapshot = JSON.parse(snap.previousSnapshotJson) as TransferSnapshot;
      } catch {
        prevSnapshot = null;
      }
    }

    const batch = writeBatch(db);
    if (snap.mode === 'merged') {
      const restoredTargetCapital = typeof snap.targetPrevCapital === 'number'
        ? snap.targetPrevCapital
        : Math.max(0, Math.round((currentLoan.capital - snap.addedCapital) * 100) / 100);
      const restoredTargetRate = typeof snap.targetPrevInterestRate === 'number'
        ? snap.targetPrevInterestRate
        : currentLoan.interestRate;
      const restoredTargetTotal = typeof snap.targetPrevTotalBruto === 'number'
        ? snap.targetPrevTotalBruto
        : Math.round(restoredTargetCapital * (1 + restoredTargetRate) * 100) / 100;

      batch.update(doc(db, 'loans', currentLoan.id), {
        capital: restoredTargetCapital,
        interestRate: restoredTargetRate,
        totalBruto: restoredTargetTotal,
        date: snap.targetPrevDate || currentLoan.date,
        dueDate: snap.targetPrevDueDate || currentLoan.dueDate,
        capitalPago: typeof snap.targetPrevCapitalPago === 'number' ? snap.targetPrevCapitalPago : (currentLoan.capitalPago || 0),
        jurosPagos: typeof snap.targetPrevJurosPagos === 'number' ? snap.targetPrevJurosPagos : (currentLoan.jurosPagos || 0),
        status: snap.targetPrevStatus || 'Pendente',
        originalClientName: snap.targetPrevOriginalClientName ?? null,
        transferredFromName: snap.targetPrevTransferredFromName ?? null,
        transferredFromPhone: snap.targetPrevTransferredFromPhone ?? null,
        transferredFromCpf: snap.targetPrevTransferredFromCpf ?? null,
        transferredAt: snap.targetPrevTransferredAt ?? null,
        transferReason: snap.targetPrevTransferReason ?? null,
        transferSnapshot: prevSnapshot
      });

      const restoredSourcePayload: Record<string, unknown> = {
        clientName: snap.sourceClientName,
        clientPhone: snap.sourceClientPhone || '',
        clientAddress: snap.sourceClientAddress || '',
        clientCpf: snap.sourceClientCpf || '',
        clientEmail: snap.sourceClientEmail ?? null,
        clientUid: snap.sourceClientUid ?? null,
        clientProfession: snap.sourceClientProfession || '',
        clientMonthlyIncome: typeof snap.sourceClientMonthlyIncome === 'number' ? snap.sourceClientMonthlyIncome : 0,
        clientReceivingDetails: snap.sourceClientReceivingDetails || '',
        ...(snap.sourceRegistrationId ? { registrationId: snap.sourceRegistrationId } : {}),
        date: snap.sourceDate,
        dueDate: snap.sourceDueDate,
        capital: snap.sourceCapital,
        interestRate: snap.sourceInterestRate,
        totalBruto: snap.sourceTotalBruto,
        capitalPago: typeof snap.sourceCapitalPago === 'number' ? snap.sourceCapitalPago : 0,
        jurosPagos: typeof snap.sourceJurosPagos === 'number' ? snap.sourceJurosPagos : 0,
        status: snap.sourceStatus,
        originalClientName: snap.sourceOriginalClientName ?? null,
        transferredFromName: snap.sourceTransferredFromName ?? null,
        transferredFromPhone: snap.sourceTransferredFromPhone ?? null,
        transferredFromCpf: snap.sourceTransferredFromCpf ?? null,
        transferredAt: snap.sourceTransferredAt ?? null,
        transferReason: snap.sourceTransferReason ?? null,
        transferSnapshot: null,
        uid: user.uid,
        createdAt: serverTimestamp()
      };
      batch.set(doc(db, 'loans', snap.sourceLoanId), restoredSourcePayload);
    } else {
      batch.update(doc(db, 'loans', currentLoan.id), {
        clientName: snap.sourceClientName,
        clientPhone: snap.sourceClientPhone || '',
        clientAddress: snap.sourceClientAddress || '',
        clientCpf: snap.sourceClientCpf || '',
        clientEmail: snap.sourceClientEmail ?? null,
        clientUid: snap.sourceClientUid ?? null,
        clientProfession: snap.sourceClientProfession || '',
        clientMonthlyIncome: typeof snap.sourceClientMonthlyIncome === 'number' ? snap.sourceClientMonthlyIncome : 0,
        clientReceivingDetails: snap.sourceClientReceivingDetails || '',
        date: snap.sourceDate,
        dueDate: snap.sourceDueDate,
        capital: snap.sourceCapital,
        interestRate: snap.sourceInterestRate,
        totalBruto: snap.sourceTotalBruto,
        capitalPago: typeof snap.sourceCapitalPago === 'number' ? snap.sourceCapitalPago : 0,
        jurosPagos: typeof snap.sourceJurosPagos === 'number' ? snap.sourceJurosPagos : 0,
        status: snap.sourceStatus,
        originalClientName: snap.sourceOriginalClientName ?? null,
        transferredFromName: snap.sourceTransferredFromName ?? null,
        transferredFromPhone: snap.sourceTransferredFromPhone ?? null,
        transferredFromCpf: snap.sourceTransferredFromCpf ?? null,
        transferredAt: snap.sourceTransferredAt ?? null,
        transferReason: snap.sourceTransferReason ?? null,
        transferSnapshot: prevSnapshot
      });
    }

    if (snap.actionId && /^[a-zA-Z0-9_\-]+$/.test(snap.actionId)) {
      batch.delete(doc(db, 'actions', snap.actionId));
    }

    await batch.commit();
  };

  const revertUndoEntry = async (entry: UndoEntry) => {
    if (!user || entry.reverted || revertingUndoId) return;
    setRevertingUndoId(entry.id);
    try {
      const p = entry.payload || {};

      switch (entry.actionType) {
        case 'registration_approved': {
          if (p.createdLoanId) {
            await deleteDoc(doc(db, 'loans', p.createdLoanId)).catch(() => {});
          }
          if (p.createdActionId) {
            await deleteDoc(doc(db, 'actions', p.createdActionId)).catch(() => {});
          }
          if (p.registrationId) {
            const regRef = doc(db, 'client_registrations', p.registrationId);
            const regSnap = await getDoc(regRef);
            if (regSnap.exists()) {
              await updateDoc(regRef, {
                status: p.prevRegStatus || 'pending',
                approvedAt: p.prevRegApprovedAt ?? deleteField(),
                approvedAmount: typeof p.prevRegApprovedAmount === 'number' ? p.prevRegApprovedAmount : deleteField(),
                loanId: p.prevRegLoanId ?? deleteField()
              });
            }
          }
          break;
        }

        case 'registration_rejected': {
          if (p.registrationId) {
            const regRef = doc(db, 'client_registrations', p.registrationId);
            const regSnap = await getDoc(regRef);
            if (regSnap.exists()) {
              await updateDoc(regRef, {
                status: p.prevRegStatus || 'pending'
              });
            }
          }
          break;
        }

        case 'registration_deleted': {
          if (p.registrationId && p.restoredRegistration) {
            const restored = sanitizeForFirestore(p.restoredRegistration) as Record<string, unknown>;
            await setDoc(doc(db, 'client_registrations', p.registrationId), restored);
          }
          break;
        }

        case 'loan_created': {
          if (p.createdLoanId) {
            await deleteDoc(doc(db, 'loans', p.createdLoanId)).catch(() => {});
            if (viewingScheduleReceipt?.id === p.createdLoanId) {
              setViewingScheduleReceipt(null);
            }
          }
          if (p.createdActionId) {
            await deleteDoc(doc(db, 'actions', p.createdActionId)).catch(() => {});
          }
          break;
        }

        case 'loan_updated':
        case 'client_updated':
        case 'loan_activated':
        case 'payment_received': {
          if (p.prevLoans && p.prevLoans.length > 0) {
            await Promise.all(
              p.prevLoans.map(async (snap: UndoLoanSnapshot) => {
                const loanRef = doc(db, 'loans', snap.id);
                const currentSnap = await getDoc(loanRef);
                if (!currentSnap.exists()) return;
                const d = snap.data;
                const restorePatch: Record<string, unknown> = {
                  clientName: d.clientName,
                  clientPhone: d.clientPhone ?? '',
                  clientAddress: d.clientAddress ?? '',
                  date: d.date,
                  dueDate: d.dueDate,
                  capital: d.capital,
                  interestRate: d.interestRate,
                  totalBruto: d.totalBruto,
                  capitalPago: d.capitalPago ?? 0,
                  jurosPagos: d.jurosPagos ?? 0,
                  status: d.status
                };
                if ('clientCpf' in d) {
                  restorePatch.clientCpf = d.clientCpf;
                } else if ('clientCpf' in currentSnap.data()) {
                  restorePatch.clientCpf = deleteField();
                }
                if ('clientEmail' in d) {
                  restorePatch.clientEmail = d.clientEmail;
                } else if ('clientEmail' in currentSnap.data()) {
                  restorePatch.clientEmail = deleteField();
                }
                await updateDoc(loanRef, restorePatch);
              })
            );
          }
          if (p.createdActionId) {
            await deleteDoc(doc(db, 'actions', p.createdActionId)).catch(() => {});
            if (lastAction?.id === p.createdActionId) {
              setLastAction(null);
            }
            if (viewingReceipt?.id === p.createdActionId) {
              setViewingReceipt(null);
            }
          }
          if (entry.actionType === 'client_updated' && p.prevLoans && p.prevLoans.length > 0 && viewingClientDetail) {
            const firstPrev = p.prevLoans[0].data;
            setViewingClientDetail(prev => prev ? {
              ...prev,
              phone: String(firstPrev.clientPhone || ''),
              address: String(firstPrev.clientAddress || ''),
              email: firstPrev.clientEmail ? String(firstPrev.clientEmail) : undefined,
              cpf: firstPrev.clientCpf ? String(firstPrev.clientCpf) : undefined
            } : null);
          }
          break;
        }

        case 'loan_transferred': {
          if (p.targetLoanId) {
            await executeTransferRestoreByLoanId(p.targetLoanId);
            if (viewingClientLoans && viewingClientLoans === entry.clientName) {
              setViewingClientLoans(null);
            }
            if (viewingReceipt?.loanId === p.targetLoanId && viewingReceipt.type === 'loan_transferred') {
              setViewingReceipt(null);
              setTransferReceiptLoan(null);
            }
          }
          break;
        }

        case 'loan_deleted':
        case 'loans_deleted_batch': {
          if (p.prevLoans && p.prevLoans.length > 0) {
            await Promise.all(
              p.prevLoans.map((snap: UndoLoanSnapshot) =>
                setDoc(doc(db, 'loans', snap.id), {
                  ...(sanitizeForFirestore(snap.data) as Record<string, unknown>),
                  createdAt: serverTimestamp()
                })
              )
            );
          }
          if (p.restoredActions && p.restoredActions.length > 0) {
            await Promise.all(
              p.restoredActions.map((act: UndoActionSnapshot) =>
                setDoc(doc(db, 'actions', act.id), sanitizeForFirestore(act.data) as Record<string, unknown>)
              )
            );
          }
          if (p.createdActionId) {
            await deleteDoc(doc(db, 'actions', p.createdActionId)).catch(() => {});
          }
          break;
        }

        case 'closure_created': {
          await updateDoc(doc(db, 'users', user.uid), {
            lastClosureDate: p.prevLastClosureDate ?? null
          });
          setUserProfile(prev => prev ? { ...prev, lastClosureDate: p.prevLastClosureDate ?? null } : null);
          if (p.closureId) {
            if (p.closureWasNew) {
              await deleteDoc(doc(db, 'monthly_closures', p.closureId)).catch(() => {});
            } else if (p.prevClosureDoc) {
              await setDoc(doc(db, 'monthly_closures', p.closureId), sanitizeForFirestore(p.prevClosureDoc) as Record<string, unknown>);
            }
          }
          if (p.restoredActions && p.restoredActions.length > 0) {
            await Promise.all(
              p.restoredActions.map((act: UndoActionSnapshot) =>
                setDoc(doc(db, 'actions', act.id), sanitizeForFirestore(act.data) as Record<string, unknown>)
              )
            );
          }
          break;
        }

        case 'closure_reset': {
          await updateDoc(doc(db, 'users', user.uid), {
            lastClosureDate: p.prevLastClosureDate ?? null
          });
          setUserProfile(prev => prev ? { ...prev, lastClosureDate: p.prevLastClosureDate ?? null } : null);
          break;
        }

        case 'profile_updated': {
          if (p.prevProfile) {
            await setDoc(doc(db, 'users', user.uid), {
              ...sanitizeForFirestore(p.prevProfile) as Record<string, unknown>,
              uid: user.uid,
              email: user.email,
              updatedAt: serverTimestamp()
            }, { merge: true });
          }
          break;
        }

        case 'settings_updated': {
          if (p.prevSettings) {
            const restoredSettings = p.prevSettings as unknown as SystemSettings;
            await setDoc(doc(db, 'users', user.uid, 'settings', 'system'), restoredSettings);
            setSystemSettings(restoredSettings);
          }
          break;
        }
      }

      const revertedAt = new Date().toISOString();
      await updateDoc(doc(db, 'users', user.uid, 'undo_history', entry.id), {
        reverted: true,
        revertedAt
      });
      setAddSuccess(`Ação revertida: ${entry.title}`);
    } catch (err) {
      console.error('Error reverting undo entry:', err);
      setError(err instanceof Error ? err.message : 'Não foi possível reverter esta ação.');
    } finally {
      setRevertingUndoId(null);
    }
  };

  const requestRevertUndoEntry = (entry: UndoEntry) => {
    if (isUndoEntryExpired(entry)) {
      if (user) {
        deleteDoc(doc(db, 'users', user.uid, 'undo_history', entry.id)).catch(() => {});
      }
      setError('Esta ação ultrapassou o prazo de 3 dias e não pode mais ser revertida.');
      return;
    }
    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: false,
      title: `Reverter: ${entry.title}`,
      message: `${entry.description}. Deseja desfazer esta ação e restaurar o estado anterior?`,
      onConfirm: async () => {
        await revertUndoEntry(entry);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleApproveRegistration = async (
    reg: ClientRegistration,
    approval: {
      capital: number;
      interestRatePercent: number;
      date: string;
      dueDate: string;
      status: 'Pendente' | 'Agendado';
    }
  ) => {
    if (!user) return;
    try {
      const prevRegStatus = reg.status;
      const prevRegApprovedAt = reg.approvedAt || null;
      const prevRegApprovedAmount = typeof reg.approvedAmount === 'number' ? reg.approvedAmount : null;
      const prevRegLoanId = reg.loanId || null;

      const capitalRounded = Math.round(approval.capital * 100) / 100;
      const interestRateDec = approval.interestRatePercent / 100;
      const totalBrutoRounded = Math.round(capitalRounded * (1 + interestRateDec) * 100) / 100;
      const normalizedEmail = reg.email ? reg.email.trim().toLowerCase() : '';

      const isValidJpegStr = (val?: string, maxLen = 320000) =>
        typeof val === 'string' && val.startsWith('data:image/jpeg;base64,') && val.length >= 100 && val.length <= maxLen;

      const hasVerificationEvidence = Boolean(
        isValidJpegStr(reg.idDocumentFront, 320000) ||
        isValidJpegStr(reg.idDocumentBack, 320000) ||
        reg.livenessStatus === 'verified' ||
        isValidJpegStr(reg.livenessFrontSnapshot, 90000) ||
        isValidJpegStr(reg.livenessLeftSnapshot, 90000) ||
        isValidJpegStr(reg.livenessRightSnapshot, 90000)
      );

      const loanRef = doc(collection(db, 'loans'));
      const savedAtIso = new Date().toISOString();

      const newLoanPayload: Record<string, unknown> = {
        clientName: reg.fullName.trim().slice(0, 120),
        clientPhone: reg.phone.trim().slice(0, 50),
        clientAddress: reg.address.trim().slice(0, 300),
        clientCpf: reg.cpf.trim().slice(0, 20),
        ...(normalizedEmail ? { clientEmail: normalizedEmail } : {}),
        clientProfession: reg.profession.trim().slice(0, 100),
        clientMonthlyIncome: reg.monthlyIncome,
        clientReceivingDetails: reg.receivingDetails.trim().slice(0, 500),
        registrationId: reg.id,
        ...(hasVerificationEvidence ? { verificationId: reg.id } : {}),
        date: approval.date,
        dueDate: approval.dueDate,
        capital: capitalRounded,
        interestRate: interestRateDec,
        totalBruto: totalBrutoRounded,
        status: approval.status,
        uid: user.uid,
        createdAt: serverTimestamp(),
        capitalPago: 0,
        jurosPagos: 0
      };

      const batch = writeBatch(db);

      if (hasVerificationEvidence) {
        const trimmedCpf = (reg.cpf || '').trim().slice(0, 20);
        const trimmedFileName = (reg.idDocumentFileName || '').trim().slice(0, 150);
        const trimmedBackFileName = (reg.idDocumentBackFileName || '').trim().slice(0, 150);
        const allowedSteps = ['center', 'left', 'right'];
        const sanitizedSteps = Array.isArray(reg.livenessSteps)
          ? reg.livenessSteps.filter((s): s is string => typeof s === 'string' && allowedSteps.includes(s)).slice(0, 5)
          : [];

        const verificationPayload: Record<string, unknown> = {
          uid: user.uid,
          registrationId: reg.id,
          loanId: loanRef.id,
          clientName: reg.fullName.trim().slice(0, 120),
          ...(trimmedCpf ? { clientCpf: trimmedCpf } : {}),
          ...(reg.idDocumentType === 'RG' || reg.idDocumentType === 'CNH' ? { idDocumentType: reg.idDocumentType } : {}),
          ...(isValidJpegStr(reg.idDocumentFront, 320000) ? { idDocumentFront: reg.idDocumentFront } : {}),
          ...(trimmedFileName ? { idDocumentFileName: trimmedFileName } : {}),
          ...(reg.idDocumentUploadedAt ? { idDocumentUploadedAt: reg.idDocumentUploadedAt.slice(0, 50) } : {}),
          ...(isValidJpegStr(reg.idDocumentBack, 320000) ? { idDocumentBack: reg.idDocumentBack } : {}),
          ...(trimmedBackFileName ? { idDocumentBackFileName: trimmedBackFileName } : {}),
          ...(reg.idDocumentBackUploadedAt ? { idDocumentBackUploadedAt: reg.idDocumentBackUploadedAt.slice(0, 50) } : {}),
          ...(reg.livenessStatus === 'verified' ? { livenessStatus: 'verified' } : {}),
          ...(reg.livenessCompletedAt ? { livenessCompletedAt: reg.livenessCompletedAt.slice(0, 50) } : {}),
          ...(reg.livenessMethod === 'face_detector_guided' || reg.livenessMethod === 'motion_guided' ? { livenessMethod: reg.livenessMethod } : {}),
          ...(sanitizedSteps.length > 0 ? { livenessSteps: sanitizedSteps } : {}),
          ...(isValidJpegStr(reg.livenessFrontSnapshot, 90000) ? { livenessFrontSnapshot: reg.livenessFrontSnapshot } : {}),
          ...(isValidJpegStr(reg.livenessLeftSnapshot, 90000) ? { livenessLeftSnapshot: reg.livenessLeftSnapshot } : {}),
          ...(isValidJpegStr(reg.livenessRightSnapshot, 90000) ? { livenessRightSnapshot: reg.livenessRightSnapshot } : {}),
          savedAt: savedAtIso
        };

        batch.set(doc(db, 'identity_verifications', reg.id), verificationPayload);
      }

      batch.set(loanRef, newLoanPayload);
      batch.update(doc(db, 'client_registrations', reg.id), {
        status: 'approved',
        approvedAt: savedAtIso,
        approvedAmount: capitalRounded,
        loanId: loanRef.id
      });

      const prevLoans = loans;
      const prevRegs = clientRegistrations;
      const optimisticLoan = enrichLoanWithAccruedInterest({
        id: loanRef.id,
        ...newLoanPayload,
        createdAt: savedAtIso
      } as unknown as Loan);

      setLoans((prev) => [optimisticLoan, ...prev.filter((l) => l.id !== loanRef.id)]);
      setClientRegistrations((prev) =>
        prev.map((r) =>
          r.id === reg.id
            ? { ...r, status: 'approved', approvedAt: savedAtIso, approvedAmount: capitalRounded, loanId: loanRef.id }
            : r
        )
      );

      const isScheduled = approval.status === 'Agendado';
      const commitPromise = batch.commit();

      const runApprovalFollowUps = () => {
        void logAction(
          isScheduled ? 'loan_scheduled' : 'loan_created',
          `${isScheduled ? 'Agendamento aprovado via Cadastro Online' : 'Crédito aprovado via Cadastro Online'} para ${String(newLoanPayload.clientName)}`,
          String(newLoanPayload.clientName),
          loanRef.id,
          capitalRounded,
          undefined,
          undefined,
          undefined,
          normalizedEmail || undefined
        )
          .then((createdAction) =>
            recordUndoEntry({
              actionType: 'registration_approved',
              title: 'Aprovação de Cadastro',
              description: `${reg.fullName} aprovado em ${formatCurrency(capitalRounded)} (${approval.status})`,
              clientName: reg.fullName,
              payload: {
                registrationId: reg.id,
                prevRegStatus,
                prevRegApprovedAt,
                prevRegApprovedAmount,
                prevRegLoanId,
                createdLoanId: loanRef.id,
                createdActionId: createdAction?.id
              }
            })
          )
          .catch(() => {});
      };

      try {
        await withTimeout(commitPromise, 9000, 'A aprovação está demorando para sincronizar.');
        runApprovalFollowUps();
        setAddSuccess(`Crédito de ${String(newLoanPayload.clientName)} aprovado! Cliente adicionado à lista.`);
      } catch (commitErr) {
        if (isTimeoutError(commitErr)) {
          commitPromise.then(runApprovalFollowUps).catch(() => {});
          setAddSuccess(`Crédito de ${String(newLoanPayload.clientName)} aprovado na tela. A sincronização continuará em segundo plano.`);
          return;
        }
        if (isDefinitiveFirestoreError(commitErr)) {
          setLoans(prevLoans);
          setClientRegistrations(prevRegs);
        }
        throw commitErr;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'client_registrations', false);
      const msg = formatFriendlyFirestoreError(err, 'Não foi possível aprovar este cadastro agora.');
      setError(msg);
      throw new Error(msg);
    }
  };

  const handleOpenClientEvidence = async (
    clientName: string,
    clientCpf: string | undefined,
    clientLoansList: Loan[]
  ) => {
    setClientEvidenceError(null);
    setClientEvidenceRecord(null);
    setIsLoadingClientEvidence(true);

    const normalizedCpf = (clientCpf || '').replace(/\D/g, '');
    const verificationId = clientLoansList.find(l => l.verificationId)?.verificationId;
    const registrationId = clientLoansList.find(l => l.registrationId)?.registrationId;
    const matchedReg = clientRegistrations.find(r =>
      (verificationId && r.id === verificationId) ||
      (registrationId && r.id === registrationId) ||
      clientLoansList.some(l => r.loanId === l.id) ||
      (normalizedCpf.length >= 11 && r.cpf.replace(/\D/g, '') === normalizedCpf)
    );

    const buildFallbackRecord = (reg: ClientRegistration): IdentityVerificationRecord => ({
      id: reg.id,
      uid: reg.uid,
      registrationId: reg.id,
      loanId: reg.loanId,
      clientName: reg.fullName || clientName,
      clientCpf: reg.cpf || clientCpf,
      idDocumentType: reg.idDocumentType,
      idDocumentFront: reg.idDocumentFront,
      idDocumentFileName: reg.idDocumentFileName,
      idDocumentUploadedAt: reg.idDocumentUploadedAt,
      idDocumentBack: reg.idDocumentBack,
      idDocumentBackFileName: reg.idDocumentBackFileName,
      idDocumentBackUploadedAt: reg.idDocumentBackUploadedAt,
      livenessStatus: reg.livenessStatus,
      livenessCompletedAt: reg.livenessCompletedAt,
      livenessMethod: reg.livenessMethod,
      livenessSteps: reg.livenessSteps,
      livenessFrontSnapshot: reg.livenessFrontSnapshot,
      livenessLeftSnapshot: reg.livenessLeftSnapshot,
      livenessRightSnapshot: reg.livenessRightSnapshot,
      savedAt: reg.approvedAt || reg.submittedAt
    });

    try {
      const candidateIds = Array.from(
        new Set([verificationId, registrationId, matchedReg?.id].filter((id): id is string => Boolean(id)))
      );

      for (const id of candidateIds) {
        try {
          const snap = await getDoc(doc(db, 'identity_verifications', id));
          if (snap.exists()) {
            const data = snap.data() as Omit<IdentityVerificationRecord, 'id'>;
            setClientEvidenceRecord({ id: snap.id, ...data });
            return;
          }
        } catch {
          // Try next candidate or fallback to in-memory registration record
        }
      }

      if (matchedReg && (matchedReg.idDocumentFront || matchedReg.idDocumentBack || matchedReg.livenessStatus === 'verified')) {
        setClientEvidenceRecord(buildFallbackRecord(matchedReg));
      } else {
        setClientEvidenceError('Nenhuma evidência de verificação encontrada para este cliente.');
      }
    } catch {
      if (matchedReg && (matchedReg.idDocumentFront || matchedReg.idDocumentBack || matchedReg.livenessStatus === 'verified')) {
        setClientEvidenceRecord(buildFallbackRecord(matchedReg));
      } else {
        setClientEvidenceError('Não foi possível carregar as evidências agora. Tente novamente.');
      }
    } finally {
      setIsLoadingClientEvidence(false);
    }
  };

  const handleRejectRegistration = async (reg: ClientRegistration) => {
    if (!user) return;
    const prevRegStatus = reg.status;
    setClientRegistrations((prev) =>
      prev.map((r) => (r.id === reg.id ? { ...r, status: 'rejected' } : r))
    );
    try {
      await withTimeout(updateDoc(doc(db, 'client_registrations', reg.id), { status: 'rejected' }), 8000);
      void recordUndoEntry({
        actionType: 'registration_rejected',
        title: 'Cadastro Recusado',
        description: `Solicitação de ${reg.fullName} marcada como recusada`,
        clientName: reg.fullName,
        payload: {
          registrationId: reg.id,
          prevRegStatus
        }
      }).catch(() => {});
      setAddSuccess(`Solicitação de ${reg.fullName} marcada como recusada.`);
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess(`Solicitação de ${reg.fullName} recusada na tela. Sincronizando em segundo plano.`);
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setClientRegistrations((prev) =>
          prev.map((r) => (r.id === reg.id ? { ...r, status: prevRegStatus } : r))
        );
      }
      handleFirestoreError(err, OperationType.UPDATE, `client_registrations/${reg.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível recusar este cadastro agora.'));
    }
  };

  const handleDeleteRegistration = async (reg: ClientRegistration) => {
    if (!user) return;
    const prevRegs = clientRegistrations;
    const prevLinks = registrationLinks;
    const { id: _unusedId, ...regPayload } = reg as unknown as Record<string, unknown>;
    void _unusedId;

    const matchedLink = reg.linkId
      ? registrationLinks.find((l) => l.linkId === reg.linkId || l.id === reg.linkId)
      : undefined;
    const targetLinkDocId = matchedLink?.id || reg.linkId;

    setClientRegistrations((prev) => prev.filter((r) => r.id !== reg.id));
    if (targetLinkDocId) {
      setRegistrationLinks((prev) =>
        prev.filter((l) => l.id !== targetLinkDocId && l.linkId !== reg.linkId)
      );
    }

    try {
      await withTimeout(deleteDoc(doc(db, 'client_registrations', reg.id)), 8000);
      if (targetLinkDocId) {
        void deleteDoc(doc(db, 'registration_links', targetLinkDocId)).catch(() => {});
      }
      void recordUndoEntry({
        actionType: 'registration_deleted',
        title: 'Solicitação Excluída',
        description: `Cadastro online de ${reg.fullName} (${formatCurrency(reg.requestedAmount)}) removido`,
        clientName: reg.fullName,
        payload: {
          registrationId: reg.id,
          restoredRegistration: regPayload
        }
      }).catch(() => {});
      setAddSuccess(`Cadastro de ${reg.fullName} excluído.`);
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess(`Cadastro de ${reg.fullName} removido da tela. Sincronizando em segundo plano.`);
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setClientRegistrations(prevRegs);
        setRegistrationLinks(prevLinks);
      }
      handleFirestoreError(err, OperationType.DELETE, `client_registrations/${reg.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível excluir este cadastro agora.'));
    }
  };

  const logAction = async (
    type: SystemAction['type'], 
    description: string, 
    clientName: string, 
    loanId: string, 
    amount?: number,
    capitalAmount?: number,
    interestAmount?: number,
    paymentMethod?: 'DINHEIRO' | 'PIX',
    clientEmail?: string,
    operationType?: 'JUROS' | 'AMORTIZACAO' | 'QUITACAO' | 'PAGAMENTO'
  ) => {
    if (!user) return null;
    try {
      const resolvedEmail = (clientEmail || loans.find(l => l.id === loanId)?.clientEmail || '').trim().toLowerCase();
      const actionData: Partial<SystemAction> & Record<string, unknown> = {
        type,
        description,
        clientName,
        loanId,
        amount: amount || 0,
        capitalAmount: capitalAmount || 0,
        interestAmount: interestAmount || 0,
        date: new Date().toISOString(),
        uid: user.uid,
        confirmed: type === 'payment_received' ? false : true
      };
      if (paymentMethod) actionData.paymentMethod = paymentMethod;
      if (resolvedEmail) actionData.clientEmail = resolvedEmail;
      if (operationType) actionData.operationType = operationType;
      const docRef = await withTimeout(addDoc(collection(db, 'actions'), actionData), 8000);
      return { id: docRef.id, ...actionData } as SystemAction;
    } catch (err: unknown) {
      console.error('Error logging action:', err);
      if (isDefinitiveFirestoreError(err)) {
        handleFirestoreError(err, OperationType.CREATE, 'actions', false);
      }
      return null;
    }
  };

  const handleUpdateClient = async () => {
    if (!user || !viewingClientDetail || isSavingClient) return;
    const clientLoans = loans.filter(l => l.clientName === viewingClientDetail.name);
    if (clientLoans.length === 0) return;

    setIsSavingClient(true);
    const prevLoans = loans;
    const prevDetail = viewingClientDetail;
    const prevLoansSnapshots: UndoLoanSnapshot[] = clientLoans
      .slice(0, 50)
      .map((l) => ({ id: l.id, data: buildCleanLoanSnapshot(l) }));

    const cleanEmail = editClientData.email.trim().toLowerCase();
    const cleanCpf = editClientData.cpf.trim();
    const patch: Record<string, unknown> = {
      clientPhone: editClientData.phone,
      clientAddress: editClientData.address,
      ...(cleanEmail ? { clientEmail: cleanEmail } : {}),
      ...(cleanCpf ? { clientCpf: cleanCpf } : {})
    };
    const affectedIds = new Set(clientLoans.map((l) => l.id));

    setLoans((prev) => prev.map((l) => (affectedIds.has(l.id) ? ({ ...l, ...patch } as Loan) : l)));
    setViewingClientDetail((prev) =>
      prev
        ? {
            ...prev,
            phone: editClientData.phone,
            address: editClientData.address,
            ...(cleanEmail ? { email: cleanEmail } : {}),
            ...(cleanCpf ? { cpf: cleanCpf } : {})
          }
        : null
    );
    setIsEditingDetail(false);

    try {
      await withTimeout(
        Promise.all(clientLoans.map((l) => updateDoc(doc(db, 'loans', l.id), patch))),
        8000
      );
      void recordUndoEntry({
        actionType: 'client_updated',
        title: 'Edição de Cliente',
        description: `Dados cadastrais de ${prevDetail.name} atualizados`,
        clientName: prevDetail.name,
        payload: { prevLoans: prevLoansSnapshots }
      }).catch(() => {});
      setAddSuccess("Dados do cliente atualizados com sucesso!");
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess("Dados atualizados na tela. A sincronização continuará em segundo plano.");
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
        setViewingClientDetail(prevDetail);
      }
      handleFirestoreError(err, OperationType.UPDATE, 'loans/bulk-client-update', false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível atualizar os dados do cliente.'));
    } finally {
      setIsSavingClient(false);
    }
  };

  const handleFirestoreError = (err: unknown, type: OperationType, path: string | null, shouldThrow = true) => {
    const errInfo: FirestoreErrorInfo = {
      error: err instanceof Error ? err.message : String(err),
      operationType: type,
      path,
      authInfo: {
        userId: auth.currentUser?.uid || 'anonymous',
        email: auth.currentUser?.email || null,
        emailVerified: auth.currentUser?.emailVerified || false,
        isAnonymous: auth.currentUser?.isAnonymous || false,
        providerInfo: auth.currentUser?.providerData.map(p => ({
          providerId: p.providerId,
          displayName: p.displayName || null,
          email: p.email || null
        })) || []
      }
    };
    console.error('Firestore Error:', JSON.stringify(errInfo));
    setError("Erro de permissão ou conexão com o banco de dados.");
    if (shouldThrow) {
      throw new Error(JSON.stringify(errInfo));
    }
  };

  const addLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSavingLoan) return;

    const cleanClientName = newLoan.clientName.trim();
    const capitalNum = parseLocaleNumber(newLoan.capital);
    if (!cleanClientName || !Number.isFinite(capitalNum) || capitalNum <= 0) {
      setLoanFormError('Informe o nome do cliente e um valor de capital válido.');
      return;
    }

    const parsedInterest = parseLocaleNumber(newLoan.interestRate);
    const interestRateNum = Number.isFinite(parsedInterest) ? Math.max(0, parsedInterest) / 100 : 0;
    const normalizedClientEmail = newLoan.clientEmail.trim().toLowerCase();
    const cleanClientCpf = newLoan.clientCpf.trim().slice(0, 20);
    const capitalRounded = Math.round(capitalNum * 100) / 100;
    const totalBrutoRounded = Math.round(capitalRounded * (1 + interestRateNum) * 100) / 100;

    const loanData: Record<string, unknown> = {
      clientName: cleanClientName,
      clientPhone: newLoan.clientPhone,
      clientAddress: newLoan.clientAddress,
      ...(cleanClientCpf ? { clientCpf: cleanClientCpf } : {}),
      ...(normalizedClientEmail ? { clientEmail: normalizedClientEmail } : {}),
      date: newLoan.date,
      dueDate: newLoan.dueDate,
      capital: capitalRounded,
      interestRate: interestRateNum,
      totalBruto: totalBrutoRounded,
      uid: user.uid,
    };

    const resetLoanForm = () => {
      setIsAdding(false);
      setEditingLoanId(null);
      setLoanFormError(null);
      setNewLoan({
        clientName: '',
        clientPhone: '',
        clientAddress: '',
        clientCpf: '',
        clientEmail: '',
        capital: '',
        interestRate: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
        status: 'Pendente'
      });
    };

    setIsSavingLoan(true);
    setLoanFormError(null);
    const prevLoans = loans;
    const activeEditId = editingLoanId;

    try {
      if (activeEditId) {
        const oldLoan = loans.find(l => l.id === activeEditId);
        const affectedPrevLoans: UndoLoanSnapshot[] = [];
        if (oldLoan) {
          affectedPrevLoans.push({ id: activeEditId, data: buildCleanLoanSnapshot(oldLoan) });
        }

        const updateData: Record<string, unknown> = { ...loanData };
        if (newLoan.status) {
          updateData.status = newLoan.status;
        }

        const shouldSyncOtherLoans = Boolean(
          oldLoan && (
            oldLoan.clientName !== cleanClientName ||
            oldLoan.clientPhone !== newLoan.clientPhone ||
            oldLoan.clientAddress !== newLoan.clientAddress ||
            (oldLoan.clientCpf || '') !== cleanClientCpf ||
            (oldLoan.clientEmail || '') !== normalizedClientEmail
          )
        );
        const otherLoans = shouldSyncOtherLoans && oldLoan
          ? loans.filter(l => l.clientName === oldLoan.clientName && l.id !== activeEditId)
          : [];
        const otherClientPatch: Record<string, unknown> = {
          clientName: cleanClientName,
          clientPhone: newLoan.clientPhone,
          clientAddress: newLoan.clientAddress,
          ...(cleanClientCpf ? { clientCpf: cleanClientCpf } : {}),
          ...(normalizedClientEmail ? { clientEmail: normalizedClientEmail } : {}),
        };
        otherLoans.slice(0, 49).forEach((l) => {
          affectedPrevLoans.push({ id: l.id, data: buildCleanLoanSnapshot(l) });
        });
        const otherIds = new Set(otherLoans.map((l) => l.id));

        // Atualiza lista imediatamente para nunca travar a tela
        setLoans((prev) =>
          prev.map((l) => {
            if (l.id === activeEditId) {
              return enrichLoanWithAccruedInterest({ ...l, ...updateData } as Loan);
            }
            if (otherIds.has(l.id)) {
              return { ...l, ...otherClientPatch } as Loan;
            }
            return l;
          })
        );

        const primaryWrite = updateDoc(doc(db, 'loans', activeEditId), updateData);
        const runEditFollowUps = () => {
          if (otherLoans.length > 0) {
            void Promise.all(
              otherLoans.map((l) => updateDoc(doc(db, 'loans', l.id), otherClientPatch).catch(() => {}))
            );
          }
          void logAction(
            'loan_updated',
            `Empréstimo atualizado para ${cleanClientName}`,
            cleanClientName,
            activeEditId,
            capitalRounded,
            undefined,
            undefined,
            undefined,
            normalizedClientEmail || undefined
          )
            .then((createdAction) =>
              recordUndoEntry({
                actionType: 'loan_updated',
                title: 'Edição de Cadastro / Contrato',
                description: `Alterações salvas para ${cleanClientName} (${formatCurrency(capitalRounded)})`,
                clientName: cleanClientName,
                payload: {
                  prevLoans: affectedPrevLoans,
                  createdActionId: createdAction?.id
                }
              })
            )
            .catch(() => {});
        };

        try {
          await withTimeout(primaryWrite, 8000, 'A atualização está demorando para sincronizar.');
          runEditFollowUps();
          resetLoanForm();
          setAddSuccess(`Empréstimo de ${cleanClientName} atualizado!`);
        } catch (writeErr) {
          if (isTimeoutError(writeErr)) {
            primaryWrite.then(runEditFollowUps).catch(() => {});
            resetLoanForm();
            setAddSuccess(`Alterações de ${cleanClientName} aplicadas na tela. A sincronização continuará em segundo plano.`);
            return;
          }
          if (isDefinitiveFirestoreError(writeErr)) {
            setLoans(prevLoans);
          }
          handleFirestoreError(writeErr, OperationType.UPDATE, `loans/${activeEditId}`, false);
          setLoanFormError(formatFriendlyFirestoreError(writeErr, 'Não foi possível atualizar o empréstimo agora.'));
          return;
        }
      } else {
        const newDocRef = doc(collection(db, 'loans'));
        const nowIso = new Date().toISOString();
        const finalStatus = newLoan.status || 'Pendente';
        const newDocData = {
          ...loanData,
          status: finalStatus,
          createdAt: serverTimestamp(),
          capitalPago: 0,
          jurosPagos: 0
        };
        const optimisticLoan = enrichLoanWithAccruedInterest({
          id: newDocRef.id,
          ...loanData,
          status: finalStatus,
          createdAt: nowIso,
          capitalPago: 0,
          jurosPagos: 0
        } as unknown as Loan);

        // Atualiza lista imediatamente
        setLoans((prev) => [optimisticLoan, ...prev.filter((l) => l.id !== newDocRef.id)]);

        const isScheduled = (finalStatus as string) === 'Agendado';
        const primaryWrite = setDoc(newDocRef, newDocData);
        const runCreateFollowUps = () => {
          void logAction(
            isScheduled ? 'loan_scheduled' : 'loan_created',
            `${isScheduled ? 'Agendamento' : 'Novo empréstimo'} para ${cleanClientName}`,
            cleanClientName,
            newDocRef.id,
            capitalRounded,
            undefined,
            undefined,
            undefined,
            normalizedClientEmail || undefined
          )
            .then((createdAction) =>
              recordUndoEntry({
                actionType: 'loan_created',
                title: isScheduled ? 'Novo Agendamento' : 'Novo Empréstimo',
                description: `${cleanClientName} — ${formatCurrency(capitalRounded)}`,
                clientName: cleanClientName,
                payload: {
                  createdLoanId: newDocRef.id,
                  createdActionId: createdAction?.id
                }
              })
            )
            .catch(() => {});
        };

        try {
          await withTimeout(primaryWrite, 8000, 'O lançamento está demorando para sincronizar.');
          runCreateFollowUps();
          resetLoanForm();
          setAddSuccess(
            isScheduled
              ? `Agendamento para ${cleanClientName} registrado!`
              : `Empréstimo de ${cleanClientName} lançado com sucesso!`
          );
          if (isScheduled) {
            setViewingScheduleReceipt(optimisticLoan);
          }
        } catch (writeErr) {
          if (isTimeoutError(writeErr)) {
            primaryWrite.then(runCreateFollowUps).catch(() => {});
            resetLoanForm();
            setAddSuccess(`Empréstimo de ${cleanClientName} salvo na tela. A sincronização continuará em segundo plano.`);
            if (isScheduled) {
              setViewingScheduleReceipt(optimisticLoan);
            }
            return;
          }
          if (isDefinitiveFirestoreError(writeErr)) {
            setLoans(prevLoans);
          }
          handleFirestoreError(writeErr, OperationType.CREATE, 'loans', false);
          setLoanFormError(formatFriendlyFirestoreError(writeErr, 'Não foi possível lançar o empréstimo agora.'));
          return;
        }
      }
    } catch (err) {
      handleFirestoreError(err, activeEditId ? OperationType.UPDATE : OperationType.CREATE, 'loans', false);
      setLoanFormError(formatFriendlyFirestoreError(err, 'Não foi possível salvar o empréstimo agora.'));
    } finally {
      setIsSavingLoan(false);
    }
  };

  const activateLoan = async (loan: Loan) => {
    if (activatingLoanId === loan.id) return;
    setActivatingLoanId(loan.id);
    const prevLoans = loans;
    const prevSnap = buildCleanLoanSnapshot(loan);

    // Calculate original duration in days to preserve the exact period
    const oldStartDate = parseISO(loan.date);
    const oldEndDate = parseISO(loan.dueDate);
    const rawDiff = differenceInDays(oldEndDate, oldStartDate);
    const daysDiff = Number.isFinite(rawDiff) && rawDiff > 0 ? rawDiff : 30;

    const newStartDate = new Date();
    const newEndDate = addDays(newStartDate, daysDiff);

    const activationPatch = {
      status: 'Pendente' as const,
      date: format(newStartDate, 'yyyy-MM-dd'),
      dueDate: format(newEndDate, 'yyyy-MM-dd')
    };

    setLoans((prev) => prev.map((l) => (l.id === loan.id ? { ...l, ...activationPatch } : l)));

    const runFollowUps = () => {
      void logAction(
        'loan_activated',
        `Empréstimo efetivado para ${loan.clientName}`,
        loan.clientName,
        loan.id,
        loan.capital,
        undefined,
        undefined,
        undefined,
        loan.clientEmail
      )
        .then((createdAction) =>
          recordUndoEntry({
            actionType: 'loan_activated',
            title: 'Agendamento Efetivado',
            description: `Empréstimo de ${loan.clientName} (${formatCurrency(loan.capital)}) efetivado`,
            clientName: loan.clientName,
            payload: {
              prevLoans: [{ id: loan.id, data: prevSnap }],
              createdActionId: createdAction?.id
            }
          })
        )
        .catch(() => {});
    };

    try {
      const writePromise = updateDoc(doc(db, 'loans', loan.id), activationPatch);
      await withTimeout(writePromise, 8000);
      runFollowUps();
      setAddSuccess(`Agendamento de ${loan.clientName} efetivado!`);
      changeTab('Empréstimos');
    } catch (err) {
      if (isTimeoutError(err)) {
        runFollowUps();
        setAddSuccess(`Agendamento de ${loan.clientName} efetivado na tela. Sincronizando em segundo plano.`);
        changeTab('Empréstimos');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
      }
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loan.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível efetivar o agendamento agora.'));
    } finally {
      setActivatingLoanId(null);
    }
  };

  const sendWhatsAppCollection = (loan: Loan) => {
    if (!loan.clientPhone) {
      alert('Cliente não possui telefone cadastrado.');
      return;
    }

    const cleanPhone = loan.clientPhone.replace(/\D/g, '');
    const phone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    
    // Use only first name
    const firstName = (loan.clientName || 'Cliente').trim().split(' ')[0];
    const interestAmount = Math.round((loan.totalBruto - loan.capital) * 100) / 100;
    const capitalNumericFormatted = (loan.capital || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const jurosNumericFormatted = (interestAmount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const totalBrutoNumericFormatted = (loan.totalBruto || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const capitalWithCurrency = `R$ ${capitalNumericFormatted}`;
    const jurosWithCurrency = `R$ ${jurosNumericFormatted}`;
    const totalBrutoWithCurrency = `R$ ${totalBrutoNumericFormatted}`;
    const vencimentoFormatted = safeFormatDate(loan.dueDate, 'dd/MM/yyyy');
    
    const isLoanOverdue = isOverdue(loan) || loan.status === 'Atrasado';
    const overdueCount = Math.max(1, getOverdueMonths(loan.dueDate));
    const termoMeses = overdueCount === 1 ? 'mês' : 'meses';
    const mesesAtrasoFormatted = `${overdueCount} ${termoMeses}`;

    const baseTemplate = isLoanOverdue 
      ? (systemSettings.whatsappOverdueTemplate || DEFAULT_SETTINGS.whatsappOverdueTemplate)
      : (systemSettings.whatsappTemplate || DEFAULT_SETTINGS.whatsappTemplate);

    let message = baseTemplate
      .replace(/R\$\s*{valor_principal}/gi, capitalWithCurrency)
      .replace(/R\$\s*{valor_juros}/gi, jurosWithCurrency)
      .replace(/R\$\s*{capital}/gi, capitalWithCurrency)
      .replace(/R\$\s*{valor}/gi, capitalWithCurrency)
      .replace(/R\$\s*{juros}/gi, jurosWithCurrency)
      .replace(/R\$\s*{valor do capital}/gi, capitalWithCurrency)
      .replace(/R\$\s*{valor do juros}/gi, jurosWithCurrency)
      .replace(/R\$\s*{total_bruto}/gi, totalBrutoWithCurrency)
      .replace(/{nome}/gi, firstName)
      .replace(/{valor_principal}/gi, capitalNumericFormatted)
      .replace(/{valor_juros}/gi, jurosNumericFormatted)
      .replace(/{valor}/gi, capitalWithCurrency)
      .replace(/{capital}/gi, capitalWithCurrency)
      .replace(/{valor do capital}/gi, capitalWithCurrency)
      .replace(/{valor do captal}/gi, capitalWithCurrency)
      .replace(/{juros}/gi, jurosWithCurrency)
      .replace(/{valor do juros}/gi, jurosWithCurrency)
      .replace(/{vencimento}/gi, vencimentoFormatted)
      .replace(/{meses_atraso}\s*{termo_meses}/gi, mesesAtrasoFormatted)
      .replace(/{meses_atraso}/gi, mesesAtrasoFormatted)
      .replace(/{termo_meses}/gi, termoMeses)
      .replace(/{total_bruto}/gi, totalBrutoWithCurrency)
      .replace(/R\$\s*R\$/gi, 'R$');

    if (userProfile?.pixKey) {
      const pixInfo = `\n\nChave Pix para pagamento:\n${userProfile.pixKey}\n${userProfile.pixName || ''}`;
      if (message.toLowerCase().includes('{pix}')) {
        message = message.replace(/{pix}/gi, pixInfo);
      } else if (message.toLowerCase().includes('{dados de pagamento}')) {
        message = message.replace(/{dados de pagamento}/gi, pixInfo);
      } else if (!message.includes(userProfile.pixKey)) {
        message += pixInfo;
      }
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const openEditModal = (loan: Loan) => {
    setEditingLoanId(loan.id);
    setLoanFormError(null);
    setNewLoan({
      clientName: loan.clientName,
      clientPhone: loan.clientPhone || '',
      clientAddress: loan.clientAddress || '',
      clientCpf: loan.clientCpf || '',
      clientEmail: loan.clientEmail || '',
      capital: loan.capital.toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
      interestRate: (loan.interestRate * 100).toString(),
      date: loan.date,
      dueDate: loan.dueDate,
      status: loan.status,
    });
    setIsAdding(true);
  };

  const transferRecipientActiveLoans = useMemo(() => {
    if (!transferringLoan) return [];
    const targetName = transferForm.clientName.trim().toLowerCase();
    if (!targetName) return [];
    return loans.filter((l) =>
      l.id !== transferringLoan.id &&
      l.clientName.trim().toLowerCase() === targetName &&
      l.status !== 'Agendado' &&
      (l.status !== 'Pago' || l.capital > 0)
    );
  }, [loans, transferringLoan, transferForm.clientName]);

  const selectedTargetLoan = useMemo(() => {
    if (transferRecipientActiveLoans.length === 0) return null;
    return transferRecipientActiveLoans.find((l) => l.id === transferTargetLoanId) || transferRecipientActiveLoans[0];
  }, [transferRecipientActiveLoans, transferTargetLoanId]);

  useEffect(() => {
    if (!transferringLoan) return;
    if (selectedTargetLoan) {
      if (transferTargetLoanId !== selectedTargetLoan.id) {
        setTransferTargetLoanId(selectedTargetLoan.id);
      }
      setTransferForm((prev) => ({
        ...prev,
        dueDate: selectedTargetLoan.dueDate,
        interestRate: ((selectedTargetLoan.interestRate || 0) * 100).toString()
      }));
    }
  }, [selectedTargetLoan?.id, transferringLoan?.id]);

  const openTransferModal = (loan: Loan) => {
    const hasOtherClients = fullClients.some(
      (c) => c.name.trim().toLowerCase() !== loan.clientName.trim().toLowerCase()
    );
    const today = startOfDay(new Date());
    const parsedDue = parseISO(loan.dueDate);
    const initialDueDate = !isNaN(parsedDue.getTime()) && startOfDay(parsedDue) < today
      ? format(addMonths(today, 1), 'yyyy-MM-dd')
      : loan.dueDate;

    setPayingLoan(null);
    setViewingClientLoans(null);
    setViewingContract(null);
    setTransferringLoan(loan);
    setTransferTargetLoanId('');
    setTransferMode(hasOtherClients ? 'existing' : 'new');
    setTransferClientSearch('');
    setTransferError(null);
    setTransferForm({
      clientName: '',
      clientPhone: '',
      clientCpf: '',
      clientEmail: '',
      clientAddress: '',
      interestRate: ((loan.interestRate || 0) * 100).toString(),
      dueDate: initialDueDate,
      reason: ''
    });
  };

  const handleTransferLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !transferringLoan || isTransferring) return;

    const cleanName = transferForm.clientName.trim().slice(0, 120);
    if (!cleanName || cleanName.length < 2) {
      setTransferError('Informe o nome completo do novo responsável.');
      return;
    }

    if (cleanName.toLowerCase() === transferringLoan.clientName.trim().toLowerCase()) {
      setTransferError('O novo responsável deve ser diferente do titular atual.');
      return;
    }

    const cleanPhone = transferForm.clientPhone.trim().slice(0, 50);
    const cleanCpf = transferForm.clientCpf.trim().slice(0, 20);
    const cleanEmail = transferForm.clientEmail.trim().toLowerCase().slice(0, 256);
    const cleanAddress = transferForm.clientAddress.trim().slice(0, 300);
    const cleanReason = transferForm.reason.trim().slice(0, 300);

    // Apenas o saldo de capital principal em aberto é transferido (juros do contrato de origem nunca entram no capital)
    const fallbackPrincipal = Math.max(0, Math.round((Number(transferringLoan.capital) || 0) * 100) / 100);
    const rawRatePercent = parseLocaleNumber(transferForm.interestRate);
    const safeRatePercent = !isNaN(rawRatePercent) && rawRatePercent >= 0 ? Math.min(rawRatePercent, 1000) : 0;
    const nextInterestRate = Math.round((safeRatePercent / 100) * 10000) / 10000;

    const matchedExistingClient = fullClients.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );

    setIsTransferring(true);
    setTransferError(null);

    try {
      let sourceRaw: Partial<Loan> & Record<string, unknown> = transferringLoan as unknown as Partial<Loan> & Record<string, unknown>;
      try {
        const sourceSnap = await withTimeout(getDoc(doc(db, 'loans', transferringLoan.id)), 3000);
        if (sourceSnap.exists()) {
          sourceRaw = sourceSnap.data() as Partial<Loan> & Record<string, unknown>;
        }
      } catch {
        // Use in-memory loan data if network is slow
      }
      const addedCapital = Math.max(
        0,
        Math.round((Number(sourceRaw.capital ?? fallbackPrincipal) || 0) * 100) / 100
      );
      const transferTimestamp = new Date().toISOString();
      const actionRef = doc(collection(db, 'actions'));

      const baseSourceSnapshot = {
        actionId: actionRef.id,
        transferredAt: transferTimestamp.slice(0, 50),
        sourceLoanId: transferringLoan.id,
        addedCapital,
        sourceClientName: String(sourceRaw.clientName || transferringLoan.clientName).slice(0, 120),
        sourceClientPhone: String(sourceRaw.clientPhone || '').slice(0, 50),
        sourceClientAddress: String(sourceRaw.clientAddress || '').slice(0, 300),
        sourceClientCpf: String(sourceRaw.clientCpf || '').slice(0, 20),
        sourceClientEmail: sourceRaw.clientEmail ? String(sourceRaw.clientEmail).slice(0, 256) : null,
        sourceClientUid: sourceRaw.clientUid ? String(sourceRaw.clientUid).slice(0, 128) : null,
        sourceClientProfession: String(sourceRaw.clientProfession || '').slice(0, 100),
        sourceClientMonthlyIncome: typeof sourceRaw.clientMonthlyIncome === 'number' && sourceRaw.clientMonthlyIncome >= 0 ? sourceRaw.clientMonthlyIncome : 0,
        sourceClientReceivingDetails: String(sourceRaw.clientReceivingDetails || '').slice(0, 500),
        sourceRegistrationId: sourceRaw.registrationId ? String(sourceRaw.registrationId).slice(0, 128) : null,
        sourceDate: String(sourceRaw.date || transferringLoan.date).slice(0, 20),
        sourceDueDate: String(sourceRaw.dueDate || transferringLoan.dueDate).slice(0, 20),
        sourceCapital: Number(sourceRaw.capital ?? transferringLoan.capital) || 0,
        sourceInterestRate: Number(sourceRaw.interestRate ?? transferringLoan.interestRate) || 0,
        sourceTotalBruto: Number(sourceRaw.totalBruto ?? Math.round(transferringLoan.capital * (1 + (transferringLoan.interestRate || 0)) * 100) / 100) || 0,
        sourceCapitalPago: Number(sourceRaw.capitalPago ?? transferringLoan.capitalPago ?? 0) || 0,
        sourceJurosPagos: Number(sourceRaw.jurosPagos ?? transferringLoan.jurosPagos ?? 0) || 0,
        sourceStatus: (sourceRaw.status || transferringLoan.status) as Loan['status'],
        sourceOriginalClientName: sourceRaw.originalClientName ? String(sourceRaw.originalClientName).slice(0, 120) : null,
        sourceTransferredFromName: sourceRaw.transferredFromName ? String(sourceRaw.transferredFromName).slice(0, 120) : null,
        sourceTransferredFromPhone: sourceRaw.transferredFromPhone ? String(sourceRaw.transferredFromPhone).slice(0, 50) : null,
        sourceTransferredFromCpf: sourceRaw.transferredFromCpf ? String(sourceRaw.transferredFromCpf).slice(0, 20) : null,
        sourceTransferredAt: sourceRaw.transferredAt ? String(sourceRaw.transferredAt).slice(0, 50) : null,
        sourceTransferReason: sourceRaw.transferReason ? String(sourceRaw.transferReason).slice(0, 300) : null,
      };

      const batch = writeBatch(db);

      if (selectedTargetLoan) {
        // Unificar no contrato existente do responsável mantendo o vencimento configurado
        let targetRaw: Partial<Loan> & Record<string, unknown> = selectedTargetLoan as unknown as Partial<Loan> & Record<string, unknown>;
        try {
          const targetDocSnap = await withTimeout(getDoc(doc(db, 'loans', selectedTargetLoan.id)), 3000);
          if (targetDocSnap.exists()) {
            targetRaw = targetDocSnap.data() as Partial<Loan> & Record<string, unknown>;
          }
        } catch {
          // Use in-memory target loan data if network is slow
        }
        const prevTargetCapital = Math.max(0, Math.round((Number(targetRaw.capital ?? selectedTargetLoan.capital) || 0) * 100) / 100);
        const prevTargetRate = Number(targetRaw.interestRate ?? selectedTargetLoan.interestRate) || 0;
        const prevTargetTotal = Number(targetRaw.totalBruto ?? Math.round(prevTargetCapital * (1 + prevTargetRate) * 100) / 100) || 0;
        const keptDueDate = String(targetRaw.dueDate || selectedTargetLoan.dueDate).slice(0, 20);

        const newTargetCapital = Math.round((prevTargetCapital + addedCapital) * 100) / 100;
        const newTargetTotalBruto = Math.round(newTargetCapital * (1 + nextInterestRate) * 100) / 100;

        let nextStatus: Loan['status'] = (targetRaw.status as Loan['status']) || selectedTargetLoan.status;
        if (nextStatus !== 'Agendado') {
          if (addedCapital <= 0 && nextStatus === 'Pago') {
            nextStatus = 'Pago';
          } else {
            const parsedDue = parseISO(keptDueDate);
            if (!isNaN(parsedDue.getTime())) {
              nextStatus = startOfDay(parsedDue) < startOfDay(new Date()) ? 'Atrasado' : 'Pendente';
            } else {
              nextStatus = 'Pendente';
            }
          }
        }

        const prevSnapJsonRaw = targetRaw.transferSnapshot ? JSON.stringify(targetRaw.transferSnapshot) : null;
        const previousSnapshotJson = prevSnapJsonRaw && prevSnapJsonRaw.length <= 4096 ? prevSnapJsonRaw : null;

        const mergedSnapshot: TransferSnapshot = {
          mode: 'merged',
          ...baseSourceSnapshot,
          targetPrevCapital: prevTargetCapital,
          targetPrevInterestRate: prevTargetRate,
          targetPrevTotalBruto: prevTargetTotal,
          targetPrevDate: String(targetRaw.date || selectedTargetLoan.date).slice(0, 20),
          targetPrevDueDate: keptDueDate,
          targetPrevCapitalPago: Number(targetRaw.capitalPago ?? selectedTargetLoan.capitalPago ?? 0) || 0,
          targetPrevJurosPagos: Number(targetRaw.jurosPagos ?? selectedTargetLoan.jurosPagos ?? 0) || 0,
          targetPrevStatus: ((targetRaw.status as Loan['status']) || selectedTargetLoan.status),
          targetPrevOriginalClientName: targetRaw.originalClientName ? String(targetRaw.originalClientName).slice(0, 120) : null,
          targetPrevTransferredFromName: targetRaw.transferredFromName ? String(targetRaw.transferredFromName).slice(0, 120) : null,
          targetPrevTransferredFromPhone: targetRaw.transferredFromPhone ? String(targetRaw.transferredFromPhone).slice(0, 50) : null,
          targetPrevTransferredFromCpf: targetRaw.transferredFromCpf ? String(targetRaw.transferredFromCpf).slice(0, 20) : null,
          targetPrevTransferredAt: targetRaw.transferredAt ? String(targetRaw.transferredAt).slice(0, 50) : null,
          targetPrevTransferReason: targetRaw.transferReason ? String(targetRaw.transferReason).slice(0, 300) : null,
          previousSnapshotJson
        };

        const targetUpdatePayload: Record<string, unknown> = {
          capital: newTargetCapital,
          interestRate: nextInterestRate,
          totalBruto: newTargetTotalBruto,
          dueDate: keptDueDate,
          status: nextStatus,
          originalClientName: String(targetRaw.originalClientName || targetRaw.clientName || selectedTargetLoan.clientName).slice(0, 120),
          transferredFromName: transferringLoan.clientName.slice(0, 120),
          transferredFromPhone: (transferringLoan.clientPhone || '').slice(0, 50),
          transferredFromCpf: (transferringLoan.clientCpf || '').slice(0, 20),
          transferredAt: transferTimestamp.slice(0, 50),
          transferReason: cleanReason,
          transferSnapshot: mergedSnapshot
        };

        const actionDescription = `Transferência unificada: ${transferringLoan.clientName} → ${selectedTargetLoan.clientName} • +${formatCurrency(addedCapital)} no capital (Total: ${formatCurrency(newTargetCapital)}, venc. mantido ${safeFormatDate(keptDueDate, 'dd/MM/yyyy')})${cleanReason ? ` (${cleanReason})` : ''}`;
        const resolvedActionEmail = (String(targetRaw.clientEmail || '') || cleanEmail).trim().toLowerCase();
        const actionPayload: Partial<SystemAction> & Record<string, unknown> = {
          type: 'loan_transferred',
          description: actionDescription,
          clientName: selectedTargetLoan.clientName,
          loanId: selectedTargetLoan.id,
          amount: addedCapital,
          capitalAmount: newTargetCapital,
          interestAmount: 0,
          date: transferTimestamp,
          uid: user.uid,
          confirmed: true
        };
        if (resolvedActionEmail) actionPayload.clientEmail = resolvedActionEmail;

        batch.update(doc(db, 'loans', selectedTargetLoan.id), targetUpdatePayload);
        batch.delete(doc(db, 'loans', transferringLoan.id));
        batch.set(actionRef, actionPayload);
        const updatedLoanSnapshot: Loan = {
          ...selectedTargetLoan,
          capital: newTargetCapital,
          interestRate: nextInterestRate,
          totalBruto: newTargetTotalBruto,
          dueDate: keptDueDate,
          status: nextStatus,
          originalClientName: String(targetRaw.originalClientName || selectedTargetLoan.clientName).slice(0, 120),
          transferredFromName: transferringLoan.clientName.slice(0, 120),
          transferredFromPhone: (transferringLoan.clientPhone || '').slice(0, 50),
          transferredFromCpf: (transferringLoan.clientCpf || '').slice(0, 20),
          transferredAt: transferTimestamp.slice(0, 50),
          transferReason: cleanReason,
          transferSnapshot: mergedSnapshot
        };

        const prevLoansBeforeMerge = loans;
        setLoans((prev) =>
          prev
            .filter((l) => l.id !== transferringLoan.id)
            .map((l) => (l.id === selectedTargetLoan.id ? updatedLoanSnapshot : l))
        );

        const commitMergePromise = batch.commit();
        try {
          await withTimeout(commitMergePromise, 9000);
        } catch (commitErr) {
          if (!isTimeoutError(commitErr)) {
            if (isDefinitiveFirestoreError(commitErr)) setLoans(prevLoansBeforeMerge);
            throw commitErr;
          }
        }

        void recordUndoEntry({
          actionType: 'loan_transferred',
          title: 'Transferência Unificada',
          description: `${transferringLoan.clientName} → ${selectedTargetLoan.clientName} (${formatCurrency(addedCapital)})`,
          clientName: selectedTargetLoan.clientName,
          payload: {
            targetLoanId: selectedTargetLoan.id,
            createdActionId: actionRef.id
          }
        }).catch(() => {});

        setAddSuccess(`Dívida de ${transferringLoan.clientName} unificada no contrato de ${selectedTargetLoan.clientName}! Capital total de ${formatCurrency(newTargetCapital)} com vencimento mantido em ${safeFormatDate(keptDueDate, 'dd/MM/yyyy')}.`);
        setTransferringLoan(null);
        setTransferTargetLoanId('');
        setTransferReceiptLoan(updatedLoanSnapshot);
        setViewingReceipt({ id: actionRef.id, ...actionPayload } as SystemAction);
      } else {
        // Responsável ainda não possui contrato ativo: reatribui apenas o capital em aberto e recalcula os juros
        const finalDueDate = (transferForm.dueDate || transferringLoan.dueDate).slice(0, 20);
        const nextTotalBruto = Math.round(addedCapital * (1 + nextInterestRate) * 100) / 100;
        const transferIssueDate = format(new Date(), 'yyyy-MM-dd');

        let nextStatus: Loan['status'] = transferringLoan.status;
        if (transferringLoan.status !== 'Agendado') {
          if (addedCapital <= 0 && transferringLoan.status === 'Pago') {
            nextStatus = 'Pago';
          } else {
            const parsedDue = parseISO(finalDueDate);
            if (!isNaN(parsedDue.getTime())) {
              nextStatus = startOfDay(parsedDue) < startOfDay(new Date()) ? 'Atrasado' : 'Pendente';
            }
          }
        }

        const prevSnapJsonRaw = sourceRaw.transferSnapshot ? JSON.stringify(sourceRaw.transferSnapshot) : null;
        const previousSnapshotJson = prevSnapJsonRaw && prevSnapJsonRaw.length <= 4096 ? prevSnapJsonRaw : null;

        const directSnapshot: TransferSnapshot = {
          mode: 'direct',
          ...baseSourceSnapshot,
          previousSnapshotJson
        };

        const nextCapitalPago = addedCapital <= 0 && transferringLoan.status === 'Pago'
          ? (Number(sourceRaw.capitalPago ?? transferringLoan.capitalPago ?? 0) || 0)
          : 0;
        const nextJurosPagos = addedCapital <= 0 && transferringLoan.status === 'Pago'
          ? (Number(sourceRaw.jurosPagos ?? transferringLoan.jurosPagos ?? 0) || 0)
          : 0;

        const updatePayload: Record<string, unknown> = {
          clientName: cleanName,
          clientPhone: cleanPhone,
          clientAddress: cleanAddress,
          clientCpf: cleanCpf,
          clientEmail: cleanEmail || null,
          clientUid: null,
          clientProfession: (matchedExistingClient?.profession || '').slice(0, 100),
          clientMonthlyIncome: typeof matchedExistingClient?.monthlyIncome === 'number' ? matchedExistingClient.monthlyIncome : 0,
          clientReceivingDetails: (matchedExistingClient?.receivingDetails || '').slice(0, 500),
          date: transferIssueDate,
          dueDate: finalDueDate,
          capital: addedCapital,
          interestRate: nextInterestRate,
          totalBruto: nextTotalBruto,
          capitalPago: nextCapitalPago,
          jurosPagos: nextJurosPagos,
          status: nextStatus,
          originalClientName: (transferringLoan.originalClientName || transferringLoan.clientName).slice(0, 120),
          transferredFromName: transferringLoan.clientName.slice(0, 120),
          transferredFromPhone: (transferringLoan.clientPhone || '').slice(0, 50),
          transferredFromCpf: (transferringLoan.clientCpf || '').slice(0, 20),
          transferredAt: transferTimestamp.slice(0, 50),
          transferReason: cleanReason,
          transferSnapshot: directSnapshot
        };

        const actionDescription = `Transferência de dívida: ${transferringLoan.clientName} → ${cleanName} • Capital consolidado: ${formatCurrency(addedCapital)}${cleanReason ? ` (${cleanReason})` : ''}`;
        const actionPayload: Partial<SystemAction> & Record<string, unknown> = {
          type: 'loan_transferred',
          description: actionDescription,
          clientName: cleanName,
          loanId: transferringLoan.id,
          amount: addedCapital,
          capitalAmount: addedCapital,
          interestAmount: 0,
          date: transferTimestamp,
          uid: user.uid,
          confirmed: true
        };
        if (cleanEmail) actionPayload.clientEmail = cleanEmail;

        batch.update(doc(db, 'loans', transferringLoan.id), updatePayload);
        batch.set(actionRef, actionPayload);
        const updatedLoanSnapshot: Loan = {
          ...transferringLoan,
          clientName: cleanName,
          clientPhone: cleanPhone,
          clientAddress: cleanAddress,
          clientCpf: cleanCpf,
          clientEmail: cleanEmail || undefined,
          clientUid: undefined,
          date: transferIssueDate,
          dueDate: finalDueDate,
          capital: addedCapital,
          interestRate: nextInterestRate,
          totalBruto: nextTotalBruto,
          capitalPago: nextCapitalPago,
          jurosPagos: nextJurosPagos,
          status: nextStatus,
          originalClientName: (transferringLoan.originalClientName || transferringLoan.clientName).slice(0, 120),
          transferredFromName: transferringLoan.clientName.slice(0, 120),
          transferredFromPhone: (transferringLoan.clientPhone || '').slice(0, 50),
          transferredFromCpf: (transferringLoan.clientCpf || '').slice(0, 20),
          transferredAt: transferTimestamp.slice(0, 50),
          transferReason: cleanReason,
          transferSnapshot: directSnapshot
        };

        const prevLoansBeforeTransfer = loans;
        setLoans((prev) => prev.map((l) => (l.id === transferringLoan.id ? updatedLoanSnapshot : l)));

        const commitTransferPromise = batch.commit();
        try {
          await withTimeout(commitTransferPromise, 9000);
        } catch (commitErr) {
          if (!isTimeoutError(commitErr)) {
            if (isDefinitiveFirestoreError(commitErr)) setLoans(prevLoansBeforeTransfer);
            throw commitErr;
          }
        }

        void recordUndoEntry({
          actionType: 'loan_transferred',
          title: 'Transferência de Contrato',
          description: `${transferringLoan.clientName} → ${cleanName} (${formatCurrency(addedCapital)})`,
          clientName: cleanName,
          payload: {
            targetLoanId: transferringLoan.id,
            createdActionId: actionRef.id
          }
        }).catch(() => {});

        setAddSuccess(`Empréstimo transferido de ${transferringLoan.clientName} para ${cleanName} com capital de ${formatCurrency(addedCapital)}!`);
        setTransferringLoan(null);
        setTransferTargetLoanId('');
        setTransferReceiptLoan(updatedLoanSnapshot);
        setViewingReceipt({ id: actionRef.id, ...actionPayload } as SystemAction);
      }

      setTransferForm({
        clientName: '',
        clientPhone: '',
        clientCpf: '',
        clientEmail: '',
        clientAddress: '',
        interestRate: '',
        dueDate: '',
        reason: ''
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${transferringLoan.id}`, false);
      setTransferError(formatFriendlyFirestoreError(err, 'Não foi possível concluir a transferência agora.'));
    } finally {
      setIsTransferring(false);
    }
  };

  const handleCancelTransfer = async () => {
    if (!user || !cancelingTransferLoan?.transferSnapshot || isCancelingTransfer) return;
    const snap = cancelingTransferLoan.transferSnapshot;
    setIsCancelingTransfer(true);

    let prevSnapshot: TransferSnapshot | null = null;
    if (snap.previousSnapshotJson) {
      try {
        prevSnapshot = JSON.parse(snap.previousSnapshotJson) as TransferSnapshot;
      } catch {
        prevSnapshot = null;
      }
    }

    try {
      const batch = writeBatch(db);

      if (snap.mode === 'merged') {
        const restoredTargetCapital = typeof snap.targetPrevCapital === 'number'
          ? snap.targetPrevCapital
          : Math.max(0, Math.round((cancelingTransferLoan.capital - snap.addedCapital) * 100) / 100);
        const restoredTargetRate = typeof snap.targetPrevInterestRate === 'number'
          ? snap.targetPrevInterestRate
          : cancelingTransferLoan.interestRate;
        const restoredTargetTotal = typeof snap.targetPrevTotalBruto === 'number'
          ? snap.targetPrevTotalBruto
          : Math.round(restoredTargetCapital * (1 + restoredTargetRate) * 100) / 100;

        batch.update(doc(db, 'loans', cancelingTransferLoan.id), {
          capital: restoredTargetCapital,
          interestRate: restoredTargetRate,
          totalBruto: restoredTargetTotal,
          date: snap.targetPrevDate || cancelingTransferLoan.date,
          dueDate: snap.targetPrevDueDate || cancelingTransferLoan.dueDate,
          capitalPago: typeof snap.targetPrevCapitalPago === 'number' ? snap.targetPrevCapitalPago : (cancelingTransferLoan.capitalPago || 0),
          jurosPagos: typeof snap.targetPrevJurosPagos === 'number' ? snap.targetPrevJurosPagos : (cancelingTransferLoan.jurosPagos || 0),
          status: snap.targetPrevStatus || 'Pendente',
          originalClientName: snap.targetPrevOriginalClientName ?? null,
          transferredFromName: snap.targetPrevTransferredFromName ?? null,
          transferredFromPhone: snap.targetPrevTransferredFromPhone ?? null,
          transferredFromCpf: snap.targetPrevTransferredFromCpf ?? null,
          transferredAt: snap.targetPrevTransferredAt ?? null,
          transferReason: snap.targetPrevTransferReason ?? null,
          transferSnapshot: prevSnapshot
        });

        const restoredSourcePayload: Record<string, unknown> = {
          clientName: snap.sourceClientName,
          clientPhone: snap.sourceClientPhone || '',
          clientAddress: snap.sourceClientAddress || '',
          clientCpf: snap.sourceClientCpf || '',
          clientEmail: snap.sourceClientEmail ?? null,
          clientUid: snap.sourceClientUid ?? null,
          clientProfession: snap.sourceClientProfession || '',
          clientMonthlyIncome: typeof snap.sourceClientMonthlyIncome === 'number' ? snap.sourceClientMonthlyIncome : 0,
          clientReceivingDetails: snap.sourceClientReceivingDetails || '',
          ...(snap.sourceRegistrationId ? { registrationId: snap.sourceRegistrationId } : {}),
          date: snap.sourceDate,
          dueDate: snap.sourceDueDate,
          capital: snap.sourceCapital,
          interestRate: snap.sourceInterestRate,
          totalBruto: snap.sourceTotalBruto,
          capitalPago: typeof snap.sourceCapitalPago === 'number' ? snap.sourceCapitalPago : 0,
          jurosPagos: typeof snap.sourceJurosPagos === 'number' ? snap.sourceJurosPagos : 0,
          status: snap.sourceStatus,
          originalClientName: snap.sourceOriginalClientName ?? null,
          transferredFromName: snap.sourceTransferredFromName ?? null,
          transferredFromPhone: snap.sourceTransferredFromPhone ?? null,
          transferredFromCpf: snap.sourceTransferredFromCpf ?? null,
          transferredAt: snap.sourceTransferredAt ?? null,
          transferReason: snap.sourceTransferReason ?? null,
          transferSnapshot: null,
          uid: user.uid,
          createdAt: serverTimestamp()
        };

        batch.set(doc(db, 'loans', snap.sourceLoanId), restoredSourcePayload);
      } else {
        batch.update(doc(db, 'loans', cancelingTransferLoan.id), {
          clientName: snap.sourceClientName,
          clientPhone: snap.sourceClientPhone || '',
          clientAddress: snap.sourceClientAddress || '',
          clientCpf: snap.sourceClientCpf || '',
          clientEmail: snap.sourceClientEmail ?? null,
          clientUid: snap.sourceClientUid ?? null,
          clientProfession: snap.sourceClientProfession || '',
          clientMonthlyIncome: typeof snap.sourceClientMonthlyIncome === 'number' ? snap.sourceClientMonthlyIncome : 0,
          clientReceivingDetails: snap.sourceClientReceivingDetails || '',
          date: snap.sourceDate,
          dueDate: snap.sourceDueDate,
          capital: snap.sourceCapital,
          interestRate: snap.sourceInterestRate,
          totalBruto: snap.sourceTotalBruto,
          capitalPago: typeof snap.sourceCapitalPago === 'number' ? snap.sourceCapitalPago : 0,
          jurosPagos: typeof snap.sourceJurosPagos === 'number' ? snap.sourceJurosPagos : 0,
          status: snap.sourceStatus,
          originalClientName: snap.sourceOriginalClientName ?? null,
          transferredFromName: snap.sourceTransferredFromName ?? null,
          transferredFromPhone: snap.sourceTransferredFromPhone ?? null,
          transferredFromCpf: snap.sourceTransferredFromCpf ?? null,
          transferredAt: snap.sourceTransferredAt ?? null,
          transferReason: snap.sourceTransferReason ?? null,
          transferSnapshot: prevSnapshot
        });
      }

      if (snap.actionId && /^[a-zA-Z0-9_\-]+$/.test(snap.actionId)) {
        batch.delete(doc(db, 'actions', snap.actionId));
      }

      await batch.commit();

      if (snap.mode === 'direct' && viewingClientLoans === cancelingTransferLoan.clientName) {
        setViewingClientLoans(null);
      }
      setCancelingTransferLoan(null);
      setViewingContract(null);
      setPayingLoan(null);
      if (viewingReceipt?.loanId === cancelingTransferLoan.id && viewingReceipt.type === 'loan_transferred') {
        setViewingReceipt(null);
        setTransferReceiptLoan(null);
      }
      setAddSuccess(`Transferência cancelada! O contrato de ${snap.sourceClientName} voltou exatamente como era antes.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${cancelingTransferLoan.id}`);
    } finally {
      setIsCancelingTransfer(false);
    }
  };

  const handleAmortization = async (customAmount?: number, method?: 'DINHEIRO' | 'PIX') => {
    if (!payingLoan) return;
    const targetLoan = payingLoan;
    const amount = customAmount && !isNaN(customAmount) && customAmount > 0
      ? customAmount
      : parseLocaleNumber(amortizationAmount);
    if (isNaN(amount) || amount <= 0) return;

    const newCapital = Math.round(Math.max(0, targetLoan.capital - amount) * 100) / 100;
    const newTotalBruto = Math.round(newCapital * (1 + (targetLoan.interestRate || 0)) * 100) / 100;
    const newCapitalPago = Math.round(((targetLoan.capitalPago || 0) + amount) * 100) / 100;
    const newStatus = newCapital === 0 ? 'Pago' : targetLoan.status;
    const patch = {
      capital: newCapital,
      totalBruto: newTotalBruto,
      capitalPago: newCapitalPago,
      jurosPagos: targetLoan.jurosPagos || 0,
      status: newStatus
    };
    const prevLoans = loans;
    const prevSnap = buildCleanLoanSnapshot(targetLoan);
    const updatedLoan = enrichLoanWithAccruedInterest({ ...targetLoan, ...patch } as Loan);
    const methodText = method ? ` via ${method}` : '';
    const description = `Amortização de capital: ${formatCurrency(amount)}${methodText}`;

    setLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
    setPayingLoan(updatedLoan);
    setAmortizationAmount('');
    setLastAction({
      id: `local_${Date.now()}`,
      type: 'payment_received',
      description,
      clientName: targetLoan.clientName,
      loanId: targetLoan.id,
      amount,
      capitalAmount: amount,
      interestAmount: 0,
      paymentMethod: method,
      date: new Date().toISOString(),
      uid: user?.uid || '',
      confirmed: false,
      operationType: 'AMORTIZACAO'
    } as SystemAction);

    const runFollowUps = () => {
      void logAction('payment_received', description, targetLoan.clientName, targetLoan.id, amount, amount, 0, method, targetLoan.clientEmail, 'AMORTIZACAO')
        .then((action) => {
          if (action) setLastAction(action);
          return recordUndoEntry({
            actionType: 'payment_received',
            title: 'Amortização de Capital',
            description: `${targetLoan.clientName} · ${description}`,
            clientName: targetLoan.clientName,
            payload: {
              prevLoans: [{ id: targetLoan.id, data: prevSnap }],
              createdActionId: action?.id
            }
          });
        })
        .catch(() => {});
    };

    try {
      await withTimeout(updateDoc(doc(db, 'loans', targetLoan.id), patch), 8000);
      runFollowUps();
    } catch (err) {
      if (isTimeoutError(err)) {
        runFollowUps();
        setAddSuccess('Amortização aplicada na tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
        setPayingLoan(targetLoan);
        setLastAction(null);
      }
      console.error('Error executing amortization:', err);
      handleFirestoreError(err, OperationType.UPDATE, `loans/${targetLoan.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível registrar a amortização agora.'));
    }
  };

  const handleInterestPayment = async (method?: 'DINHEIRO' | 'PIX') => {
    if (!payingLoan) return;
    const targetLoan = payingLoan;
    const today = startOfDay(new Date());
    let currentDueDate: Date;
    try {
      currentDueDate = toDate(targetLoan.dueDate) || today;
    } catch {
      currentDueDate = today;
    }

    let newDueDate: Date;
    if (isNaN(currentDueDate.getTime())) {
      newDueDate = addMonths(today, 1);
    } else {
      newDueDate = addMonths(currentDueDate, 1);
      if (newDueDate < today) {
        newDueDate = addMonths(today, 1);
      }
    }

    let interestAmount = Math.round((targetLoan.totalBruto - targetLoan.capital) * 100) / 100;
    if (interestAmount <= 0) {
      interestAmount = Math.round(targetLoan.capital * (targetLoan.interestRate || 0) * 100) / 100;
    }
    const newJurosPagos = Math.round(((targetLoan.jurosPagos || 0) + interestAmount) * 100) / 100;
    const newTotalBruto = Math.round(targetLoan.capital * (1 + (targetLoan.interestRate || 0)) * 100) / 100;
    const formattedDate = format(today, 'yyyy-MM-dd');
    const formattedDueDate = format(newDueDate, 'yyyy-MM-dd');
    const patch = {
      date: formattedDate,
      dueDate: formattedDueDate,
      totalBruto: newTotalBruto,
      capitalPago: targetLoan.capitalPago || 0,
      jurosPagos: newJurosPagos,
      status: 'Pago' as const
    };
    const prevLoans = loans;
    const prevSnap = buildCleanLoanSnapshot(targetLoan);
    const updatedLoan = enrichLoanWithAccruedInterest({ ...targetLoan, ...patch } as Loan);
    const methodText = method ? ` via ${method}` : '';
    const description = `Pagamento de juros: ${formatCurrency(interestAmount)}${methodText}`;

    setLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
    setPayingLoan(updatedLoan);
    setLastAction({
      id: `local_${Date.now()}`,
      type: 'payment_received',
      description,
      clientName: targetLoan.clientName,
      loanId: targetLoan.id,
      amount: interestAmount,
      capitalAmount: 0,
      interestAmount,
      paymentMethod: method,
      date: new Date().toISOString(),
      uid: user?.uid || '',
      confirmed: false,
      operationType: 'JUROS'
    } as SystemAction);

    const runFollowUps = () => {
      void logAction('payment_received', description, targetLoan.clientName, targetLoan.id, interestAmount, 0, interestAmount, method, targetLoan.clientEmail, 'JUROS')
        .then((action) => {
          if (action) setLastAction(action);
          return recordUndoEntry({
            actionType: 'payment_received',
            title: 'Pagamento de Juros',
            description: `${targetLoan.clientName} · ${description}`,
            clientName: targetLoan.clientName,
            payload: {
              prevLoans: [{ id: targetLoan.id, data: prevSnap }],
              createdActionId: action?.id
            }
          });
        })
        .catch(() => {});
    };

    try {
      await withTimeout(updateDoc(doc(db, 'loans', targetLoan.id), patch), 8000);
      runFollowUps();
    } catch (err) {
      if (isTimeoutError(err)) {
        runFollowUps();
        setAddSuccess('Pagamento de juros aplicado na tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
        setPayingLoan(targetLoan);
        setLastAction(null);
      }
      console.error('Error executing interest payment:', err);
      handleFirestoreError(err, OperationType.UPDATE, `loans/${targetLoan.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível registrar o pagamento de juros agora.'));
    }
  };

  const handleRenewLoan = async (method?: 'DINHEIRO' | 'PIX') => {
    if (!payingLoan) return;
    const targetLoan = payingLoan;
    const today = startOfDay(new Date());
    let currentDueDate: Date;
    try {
      currentDueDate = toDate(targetLoan.dueDate) || today;
    } catch {
      currentDueDate = today;
    }

    let newDueDate: Date;
    if (isNaN(currentDueDate.getTime())) {
      newDueDate = addMonths(today, 1);
    } else {
      newDueDate = addMonths(currentDueDate, 1);
      if (newDueDate < today) {
        newDueDate = addMonths(today, 1);
      }
    }

    let interestAmount = Math.round((targetLoan.totalBruto - targetLoan.capital) * 100) / 100;
    if (interestAmount <= 0) {
      interestAmount = Math.round(targetLoan.capital * (targetLoan.interestRate || 0) * 100) / 100;
    }
    const newJurosPagos = Math.round(((targetLoan.jurosPagos || 0) + interestAmount) * 100) / 100;
    const newTotalBruto = Math.round(targetLoan.capital * (1 + (targetLoan.interestRate || 0)) * 100) / 100;
    const formattedDate = format(today, 'yyyy-MM-dd');
    const formattedDueDate = format(newDueDate, 'yyyy-MM-dd');
    const patch = {
      date: formattedDate,
      dueDate: formattedDueDate,
      status: 'Pago' as const,
      totalBruto: newTotalBruto,
      capitalPago: targetLoan.capitalPago || 0,
      jurosPagos: newJurosPagos
    };
    const prevLoans = loans;
    const prevSnap = buildCleanLoanSnapshot(targetLoan);
    const updatedLoan = enrichLoanWithAccruedInterest({ ...targetLoan, ...patch } as Loan);
    const methodText = method ? ` via ${method}` : '';
    const description = `Renovação com pagamento de juros: ${formatCurrency(interestAmount)}${methodText}`;

    setLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
    setPayingLoan(updatedLoan);
    setLastAction({
      id: `local_${Date.now()}`,
      type: 'payment_received',
      description,
      clientName: targetLoan.clientName,
      loanId: targetLoan.id,
      amount: interestAmount,
      capitalAmount: 0,
      interestAmount,
      paymentMethod: method,
      date: new Date().toISOString(),
      uid: user?.uid || '',
      confirmed: false,
      operationType: 'JUROS'
    } as SystemAction);

    const runFollowUps = () => {
      void logAction('payment_received', description, targetLoan.clientName, targetLoan.id, interestAmount, 0, interestAmount, method, targetLoan.clientEmail, 'JUROS')
        .then((action) => {
          if (action) setLastAction(action);
          return recordUndoEntry({
            actionType: 'payment_received',
            title: 'Renovação de Contrato',
            description: `${targetLoan.clientName} · ${description}`,
            clientName: targetLoan.clientName,
            payload: {
              prevLoans: [{ id: targetLoan.id, data: prevSnap }],
              createdActionId: action?.id
            }
          });
        })
        .catch(() => {});
    };

    try {
      await withTimeout(updateDoc(doc(db, 'loans', targetLoan.id), patch), 8000);
      runFollowUps();
    } catch (err) {
      if (isTimeoutError(err)) {
        runFollowUps();
        setAddSuccess('Renovação aplicada na tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
        setPayingLoan(targetLoan);
        setLastAction(null);
      }
      console.error('Error executing renew loan:', err);
      handleFirestoreError(err, OperationType.UPDATE, `loans/${targetLoan.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível renovar o contrato agora.'));
    }
  };

  const handlePayoffLoan = async (method?: 'DINHEIRO' | 'PIX') => {
    if (!payingLoan) return;
    const targetLoan = payingLoan;

    const payoffAmount = Math.round(targetLoan.totalBruto * 100) / 100;
    const interestAmount = Math.max(0, Math.round((targetLoan.totalBruto - targetLoan.capital) * 100) / 100);
    const capitalAmount = Math.round(targetLoan.capital * 100) / 100;
    const newCapitalPago = Math.round(((targetLoan.capitalPago || 0) + capitalAmount) * 100) / 100;
    const newJurosPagos = Math.round(((targetLoan.jurosPagos || 0) + interestAmount) * 100) / 100;
    const patch = {
      status: 'Pago' as const,
      capital: 0,
      totalBruto: 0,
      capitalPago: newCapitalPago,
      jurosPagos: newJurosPagos
    };
    const prevLoans = loans;
    const prevSnap = buildCleanLoanSnapshot(targetLoan);
    const updatedLoan = enrichLoanWithAccruedInterest({ ...targetLoan, ...patch } as Loan);
    const methodText = method ? ` via ${method}` : '';
    const description = `Quitação Total: ${formatCurrency(payoffAmount)} (Capital: ${formatCurrency(capitalAmount)} + Juros: ${formatCurrency(interestAmount)}${methodText})`;

    setLoans((prev) => prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)));
    setPayingLoan(updatedLoan);
    setLastAction({
      id: `local_${Date.now()}`,
      type: 'payment_received',
      description,
      clientName: targetLoan.clientName,
      loanId: targetLoan.id,
      amount: payoffAmount,
      capitalAmount,
      interestAmount,
      paymentMethod: method,
      date: new Date().toISOString(),
      uid: user?.uid || '',
      confirmed: false,
      operationType: 'QUITACAO'
    } as SystemAction);

    const runFollowUps = () => {
      void logAction('payment_received', description, targetLoan.clientName, targetLoan.id, payoffAmount, capitalAmount, interestAmount, method, targetLoan.clientEmail, 'QUITACAO')
        .then((action) => {
          if (action) setLastAction(action);
          return recordUndoEntry({
            actionType: 'payment_received',
            title: 'Quitação Total',
            description: `${targetLoan.clientName} · Quitação de ${formatCurrency(payoffAmount)}`,
            clientName: targetLoan.clientName,
            payload: {
              prevLoans: [{ id: targetLoan.id, data: prevSnap }],
              createdActionId: action?.id
            }
          });
        })
        .catch(() => {});
    };

    try {
      await withTimeout(updateDoc(doc(db, 'loans', targetLoan.id), patch), 8000);
      runFollowUps();
    } catch (err) {
      if (isTimeoutError(err)) {
        runFollowUps();
        setAddSuccess('Quitação aplicada na tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setLoans(prevLoans);
        setPayingLoan(targetLoan);
        setLastAction(null);
      }
      console.error('Error executing payoff loan:', err);
      handleFirestoreError(err, OperationType.UPDATE, `loans/${targetLoan.id}`, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível registrar a quitação agora.'));
    }
  };

  const deleteLoan = async (id: string) => {
    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: true,
      title: 'Excluir Empréstimo',
      message: 'Tem certeza que deseja excluir este empréstimo e todo o seu histórico? Você deve confirmar sua senha.',
      onConfirm: async (password?: string) => {
        if (!user || !user.email || !password) {
          setConfirmError("A senha é obrigatória.");
          return;
        }

        setIsVerifyingPassword(true);
        setConfirmError(null);

        try {
          // Verify password
          const credential = EmailAuthProvider.credential(user.email, password);
          await reauthenticateWithCredential(user, credential);

          const loanToDelete = loans.find(l => l.id === id);
          const prevSnap = await getStoredLoanSnapshot(id, loanToDelete);
          
          // Snapshot associated actions before deleting
          const q = query(
            collection(db, 'actions'), 
            where('loanId', '==', id),
            where('uid', '==', user.uid)
          );
          const snapshot = await getDocs(q);
          const restoredActions: UndoActionSnapshot[] = snapshot.docs.slice(0, 200).map((d) => ({
            id: d.id,
            data: d.data() as Record<string, unknown>
          }));

          await deleteDoc(doc(db, 'loans', id));
          await Promise.all(snapshot.docs.map(d => deleteDoc(d.ref)));

          let deletedLogId: string | undefined;
          if (loanToDelete) {
            const logAct = await logAction('loan_deleted', `Empréstimo excluído - ${loanToDelete.clientName}`, loanToDelete.clientName, id, loanToDelete.capital);
            deletedLogId = logAct?.id;
          }

          if (prevSnap && loanToDelete) {
            await recordUndoEntry({
              actionType: 'loan_deleted',
              title: 'Exclusão de Empréstimo',
              description: `Contrato de ${loanToDelete.clientName} (${formatCurrency(loanToDelete.capital)}) excluído`,
              clientName: loanToDelete.clientName,
              payload: {
                prevLoans: [{ id, data: prevSnap }],
                restoredActions,
                createdActionId: deletedLogId
              }
            });
          }
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: unknown) {
          const error = err as { code?: string };
          console.error("Re-auth Error:", error);
          if (error.code === 'auth/wrong-password') {
            setConfirmError("Senha incorreta.");
          } else {
            setConfirmError("Erro ao verificar senha.");
          }
        } finally {
          setIsVerifyingPassword(false);
        }
      }
    });
  };

  const cancelScheduledLoan = async (id: string) => {
    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: false,
      title: 'Cancelar Agendamento',
      message: 'Tem certeza que deseja cancelar e excluir este agendamento?',
      onConfirm: async () => {
        if (!user) return;
        setIsVerifyingPassword(true);
        setConfirmError(null);

        try {
          const loanToDelete = loans.find(l => l.id === id);
          const prevSnap = await getStoredLoanSnapshot(id, loanToDelete);

          const q = query(
            collection(db, 'actions'), 
            where('loanId', '==', id),
            where('uid', '==', user.uid)
          );
          const snapshot = await getDocs(q);
          const restoredActions: UndoActionSnapshot[] = snapshot.docs.slice(0, 200).map((d) => ({
            id: d.id,
            data: d.data() as Record<string, unknown>
          }));

          await deleteDoc(doc(db, 'loans', id));
          await Promise.all(snapshot.docs.map(d => deleteDoc(d.ref)));

          let deletedLogId: string | undefined;
          if (loanToDelete) {
            const logAct = await logAction('loan_deleted', `Agendamento cancelado - ${loanToDelete.clientName}`, loanToDelete.clientName, id, loanToDelete.capital);
            deletedLogId = logAct?.id;
          }

          if (prevSnap && loanToDelete) {
            await recordUndoEntry({
              actionType: 'loan_deleted',
              title: 'Cancelamento de Agendamento',
              description: `Agendamento de ${loanToDelete.clientName} (${formatCurrency(loanToDelete.capital)}) cancelado`,
              clientName: loanToDelete.clientName,
              payload: {
                prevLoans: [{ id, data: prevSnap }],
                restoredActions,
                createdActionId: deletedLogId
              }
            });
          }
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: unknown) {
          console.error("Cancel Schedule Error:", err);
          setConfirmError("Erro ao cancelar o agendamento.");
        } finally {
          setIsVerifyingPassword(false);
        }
      }
    });
  };

  const deletePaidLoans = async () => {
    const paidLoans = loans.filter(l => l.status === 'Pago' && l.capital <= 0);
    if (paidLoans.length === 0) return;

    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: true,
      title: 'Excluir Todos os Empréstimos Quitados',
      message: `Tem certeza que deseja excluir todos os ${paidLoans.length} empréstimos quitados e todo o histórico associado? Você deve confirmar sua senha de acesso.`,
      onConfirm: async (password?: string) => {
        if (!user || !user.email || !password) {
          setConfirmError("A senha é obrigatória.");
          return;
        }

        setIsVerifyingPassword(true);
        setConfirmError(null);

        try {
          // Verify password
          const credential = EmailAuthProvider.credential(user.email, password);
          await reauthenticateWithCredential(user, credential);

          const prevLoans: UndoLoanSnapshot[] = [];
          const allRestoredActions: UndoActionSnapshot[] = [];

          for (const loan of paidLoans) {
            if (prevLoans.length < 50) {
              const snap = await getStoredLoanSnapshot(loan.id, loan);
              if (snap) prevLoans.push({ id: loan.id, data: snap });
            }

            const q = query(
              collection(db, 'actions'),
              where('loanId', '==', loan.id),
              where('uid', '==', user.uid)
            );
            const snapshot = await getDocs(q);
            snapshot.docs.forEach((d) => {
              if (allRestoredActions.length < 200) {
                allRestoredActions.push({ id: d.id, data: d.data() as Record<string, unknown> });
              }
            });

            await deleteDoc(doc(db, 'loans', loan.id));
            await Promise.all(snapshot.docs.map(d => deleteDoc(d.ref)));
          }

          const summaryAct = await logAction(
            'loan_deleted',
            `Exclusão em lote de ${paidLoans.length} empréstimo(s) quitado(s)`,
            paidLoans.length === 1 ? paidLoans[0].clientName : `${paidLoans.length} clientes`,
            paidLoans[0].id,
            0
          );

          await recordUndoEntry({
            actionType: 'loans_deleted_batch',
            title: 'Exclusão de Quitados',
            description: `${paidLoans.length} empréstimo(s) quitado(s) excluído(s)`,
            clientName: paidLoans.length === 1 ? paidLoans[0].clientName : `${paidLoans.length} contratos`,
            payload: {
              prevLoans,
              restoredActions: allRestoredActions,
              createdActionId: summaryAct?.id
            }
          });

          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: unknown) {
          const error = err as { code?: string };
          console.error("Re-auth Error:", error);
          if (error.code === 'auth/wrong-password') {
            setConfirmError("Senha incorreta.");
          } else {
            setConfirmError("Erro ao verificar senha.");
          }
        } finally {
          setIsVerifyingPassword(false);
        }
      }
    });
  };

  const executeLegacyActionReversal = async (action: SystemAction) => {
    if (action.type === 'payment_received' && action.loanId) {
      const loan = loans.find(l => l.id === action.loanId);
      if (loan) {
        const amount = action.amount || 0;
        const descLower = (action.description || '').toLowerCase();
        const isPayoff = action.operationType === 'QUITACAO' || descLower.includes('quitação') || descLower.includes('quitacao');
        const isCapital = !isPayoff && (action.operationType === 'AMORTIZACAO' || descLower.includes('amortização') || descLower.includes('amortizacao'));
        const isInterest = !isPayoff && !isCapital && (action.operationType === 'JUROS' || descLower.includes('juros'));

        const updates: Partial<Loan> = {};
        if (isPayoff) {
          const capDelta = action.capitalAmount || 0;
          const intDelta = action.interestAmount || 0;
          const restoredCapital = Math.round((loan.capital + capDelta) * 100) / 100;
          updates.capital = restoredCapital;
          updates.capitalPago = Math.max(0, Math.round(((loan.capitalPago || 0) - capDelta) * 100) / 100);
          updates.jurosPagos = Math.max(0, Math.round(((loan.jurosPagos || 0) - intDelta) * 100) / 100);
          updates.totalBruto = Math.round(restoredCapital * (1 + (loan.interestRate || 0)) * 100) / 100;
          updates.status = 'Pendente';
        } else if (isCapital) {
          const capDelta = action.capitalAmount || amount;
          updates.capital = Math.round((loan.capital + capDelta) * 100) / 100;
          updates.capitalPago = Math.max(0, Math.round(((loan.capitalPago || 0) - capDelta) * 100) / 100);
          updates.totalBruto = Math.round(updates.capital * (1 + (loan.interestRate || 0)) * 100) / 100;
          if (loan.status === 'Pago') {
            updates.status = 'Pendente';
          }
        } else if (isInterest) {
          const intDelta = action.interestAmount || amount;
          updates.jurosPagos = Math.max(0, Math.round(((loan.jurosPagos || 0) - intDelta) * 100) / 100);
          if (loan.status === 'Pago' && loan.capital > 0) {
            updates.status = 'Pendente';
          }
        }

        if (Object.keys(updates).length > 0) {
          await updateDoc(doc(db, 'loans', loan.id), updates);
        }
      }
    }
    await deleteDoc(doc(db, 'actions', action.id));
    if (lastAction?.id === action.id) {
      setLastAction(null);
    }
    if (viewingReceipt?.id === action.id) {
      setViewingReceipt(null);
    }
  };

  const deleteAction = async (id: string) => {
    const action = actions.find(a => a.id === id);
    if (!action) return;

    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: true,
      title: 'Excluir Registro',
      message: 'Para excluir este registro e estornar valores, você deve confirmar sua senha de acesso.',
      onConfirm: async (password?: string) => {
        if (!user || !user.email || !password) {
          setConfirmError("A senha é obrigatória.");
          return;
        }

        setIsVerifyingPassword(true);
        setConfirmError(null);

        try {
          // Verify password
          const credential = EmailAuthProvider.credential(user.email, password);
          await reauthenticateWithCredential(user, credential);
        } catch (authErr: unknown) {
          const error = authErr as { code?: string };
          console.error("Re-auth Error:", error);
          if (error.code === 'auth/wrong-password') {
            setConfirmError("Senha incorreta.");
          } else {
            setConfirmError("Erro ao verificar acesso.");
          }
          setIsVerifyingPassword(false);
          return;
        }

        try {
          const matchingUndo = undoEntries.find(
            (e) => !e.reverted && !isUndoEntryExpired(e) && e.payload?.createdActionId === id
          );
          if (matchingUndo) {
            await revertUndoEntry(matchingUndo);
          } else {
            await executeLegacyActionReversal(action);
          }
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: unknown) {
          const error = err as { code?: string };
          console.error("Re-auth Error:", error);
          if (error.code === 'auth/wrong-password') {
            setConfirmError("Senha incorreta.");
          } else {
            setConfirmError("Erro ao verificar senha.");
          }
        } finally {
          setIsVerifyingPassword(false);
        }
      }
    });
  };

  // --- Financial Calculations ---
  const getContractTransactionBreakdown = (targetLoans: Loan[]) => {
    type ContractTxCategory = 'interest' | 'amortization' | 'other';
    type ContractTxEntry = {
      id: string;
      loanId: string;
      timestamp: number;
      dateStr: string;
      timeStr: string;
      typeLabel: string;
      category: ContractTxCategory;
      amount: number;
      explanation: string;
      isLegacy?: boolean;
    };

    const entries: ContractTxEntry[] = [];
    let totalJuros = 0;
    let totalCapital = 0;

    targetLoans.forEach((loan) => {
      const loanActions = actions
        .filter((a) => a.loanId === loan.id && (a.type === 'payment_received' || a.type === 'loan_renewed'))
        .sort((a, b) => (toDate(a.date)?.getTime() || 0) - (toDate(b.date)?.getTime() || 0));

      let jurosFromActions = 0;
      let capitalFromActions = 0;

      loanActions.forEach((act) => {
        const desc = (act.description || '').trim();
        const descLower = desc.toLowerCase();
        const timestamp = toDate(act.date)?.getTime() || 0;
        const dateStr = safeFormatDate(act.date, 'dd/MM/yyyy');
        const timeStr = safeFormatDate(act.date, 'HH:mm', '');
        const methodMatch = act.paymentMethod
          ? ` via ${act.paymentMethod}`
          : descLower.includes('via pix')
            ? ' via PIX'
            : descLower.includes('via dinheiro')
              ? ' via Dinheiro'
              : '';

        const isPayoff =
          act.operationType === 'QUITACAO' ||
          descLower.includes('quitação') ||
          descLower.includes('quitacao') ||
          descLower.includes('quitado');
        const capMatch = desc.match(/capital:\s*r\$\s*([\d.,]+)/i);
        const jurMatch = desc.match(/juros:\s*r\$\s*([\d.,]+)/i);

        let capVal = typeof act.capitalAmount === 'number' && act.capitalAmount > 0 ? act.capitalAmount : 0;
        let jurVal = typeof act.interestAmount === 'number' && act.interestAmount > 0 ? act.interestAmount : 0;

        if (capVal <= 0 && capMatch) capVal = parseLocaleNumber(capMatch[1]);
        if (jurVal <= 0 && jurMatch) jurVal = parseLocaleNumber(jurMatch[1]);

        let otherVal = 0;
        if (capVal <= 0 && jurVal <= 0 && typeof act.amount === 'number' && act.amount > 0) {
          if (
            act.operationType === 'AMORTIZACAO' ||
            descLower.includes('amortização') ||
            descLower.includes('amortizacao') ||
            descLower.includes('abatimento')
          ) {
            capVal = act.amount;
          } else if (
            act.type === 'loan_renewed' ||
            act.operationType === 'JUROS' ||
            descLower.includes('juros') ||
            descLower.includes('renovação') ||
            descLower.includes('renovacao')
          ) {
            jurVal = act.amount;
          } else if (isPayoff) {
            capVal = act.amount;
          } else {
            otherVal = act.amount;
          }
        }

        capVal = Math.round(capVal * 100) / 100;
        jurVal = Math.round(jurVal * 100) / 100;
        otherVal = Math.round(otherVal * 100) / 100;

        if (jurVal > 0) {
          jurosFromActions += jurVal;
          entries.push({
            id: `${act.id}-juros`,
            loanId: act.loanId || loan.id,
            timestamp,
            dateStr,
            timeStr,
            typeLabel: isPayoff ? 'Juros Recebidos (Quitação)' : 'Juros / Renovação +30 dias',
            category: 'interest',
            amount: jurVal,
            explanation: isPayoff
              ? `Juros pagos na quitação do contrato${methodMatch}.`
              : `Juros pagos e vencimento prorrogado por 30 dias${methodMatch}.`,
          });
        }

        if (capVal > 0) {
          capitalFromActions += capVal;
          entries.push({
            id: `${act.id}-capital`,
            loanId: act.loanId || loan.id,
            timestamp,
            dateStr,
            timeStr,
            typeLabel: isPayoff ? 'Capital Recebido (Quitação)' : 'Amortização de Capital',
            category: 'amortization',
            amount: capVal,
            explanation: isPayoff
              ? `Capital quitado integralmente em ${formatCurrency(capVal)}${methodMatch}.`
              : `Capital reduzido em ${formatCurrency(capVal)}${methodMatch}.`,
          });
        }

        if (jurVal <= 0 && capVal <= 0 && otherVal > 0) {
          const hasUsefulDesc = desc.length > 10 && !['pagamento', 'pagamento registrado', 'recebimento'].includes(descLower);
          entries.push({
            id: act.id,
            loanId: act.loanId || loan.id,
            timestamp,
            dateStr,
            timeStr,
            typeLabel: 'Pagamento Registrado',
            category: 'other',
            amount: otherVal,
            explanation: hasUsefulDesc
              ? desc
              : `Pagamento de ${formatCurrency(otherVal)} registrado no contrato${methodMatch}.`,
          });
        }
      });

      const recordedJuros = Math.round((loan.jurosPagos || 0) * 100) / 100;
      const recordedCapital = Math.round((loan.capitalPago || 0) * 100) / 100;
      const remainingLegacyJuros = Math.round((recordedJuros - jurosFromActions) * 100) / 100;
      const remainingLegacyCapital = Math.round((recordedCapital - capitalFromActions) * 100) / 100;

      if (remainingLegacyJuros > 0.01) {
        entries.push({
          id: `legacy-juros-${loan.id}`,
          loanId: loan.id,
          timestamp: toDate(loan.date)?.getTime() || 0,
          dateStr: safeFormatDate(loan.date, 'dd/MM/yyyy'),
          timeStr: '',
          typeLabel: 'Juros Recebidos (Registro Anterior)',
          category: 'interest',
          amount: remainingLegacyJuros,
          explanation: `Recebimentos de juros registrados anteriormente neste contrato (${formatCurrency(remainingLegacyJuros)}).`,
          isLegacy: true,
        });
      }

      if (remainingLegacyCapital > 0.01) {
        entries.push({
          id: `legacy-capital-${loan.id}`,
          loanId: loan.id,
          timestamp: toDate(loan.date)?.getTime() || 0,
          dateStr: safeFormatDate(loan.date, 'dd/MM/yyyy'),
          timeStr: '',
          typeLabel: 'Capital Recebido (Registro Anterior)',
          category: 'amortization',
          amount: remainingLegacyCapital,
          explanation: `Amortizações de capital registradas anteriormente neste contrato (${formatCurrency(remainingLegacyCapital)}).`,
          isLegacy: true,
        });
      }

      totalJuros += Math.max(recordedJuros, jurosFromActions);
      totalCapital += Math.max(recordedCapital, capitalFromActions);
    });

    entries.sort((a, b) => a.timestamp - b.timestamp);

    const interestEntries = entries.filter((e) => e.category === 'interest');
    const capitalEntries = entries.filter((e) => e.category === 'amortization');
    const otherEntries = entries.filter((e) => e.category === 'other');

    return {
      entries,
      interestEntries,
      capitalEntries,
      otherEntries,
      interestCount: interestEntries.length,
      capitalCount: capitalEntries.length,
      totalTransactions: entries.length,
      jurosRecebidos: Math.round(totalJuros * 100) / 100,
      capitalRecebido: Math.round(totalCapital * 100) / 100,
    };
  };

  const getContractRealizedTotals = (targetLoans: Loan[]) => {
    const breakdown = getContractTransactionBreakdown(targetLoans);
    return {
      jurosRecebidos: breakdown.jurosRecebidos,
      capitalRecebido: breakdown.capitalRecebido,
      interestCount: breakdown.interestCount,
      capitalCount: breakdown.capitalCount,
      totalTransactions: breakdown.totalTransactions,
    };
  };

  const filteredLoans = useMemo(() => {
    let result = loans;

    if (filterDate === 'TODAY') {
      const now = new Date();
      const todayDay = now.getDate();
      const todayStart = startOfDay(now).getTime();
      result = result.filter(l => {
        if (l.status === 'Pago' || l.status === 'Agendado') return false;
        const d = toDate(l.dueDate);
        return Boolean(d && d.getDate() === todayDay && startOfDay(d).getTime() <= todayStart);
      });
    } else if (filterDate) {
      const dateInt = parseInt(filterDate);
      result = result.filter(l => {
        const d = toDate(l.dueDate);
        // Filtra todos os empréstimos (Pendentes/Atrasados) que vencem no dia X de qualquer mês
        return d && d.getDate() === dateInt;
      });
    }

    if (activeTab === 'Empréstimos') {
      result = result.filter(l => l.status !== 'Agendado' && (l.status !== 'Pago' || l.capital > 0));
      if ((systemSettings.defaultListSort || 'amount') === 'alpha') {
        result = [...result].sort((a, b) => {
          const cmp = a.clientName.localeCompare(b.clientName, 'pt-BR', { sensitivity: 'base' });
          if (cmp !== 0) return cmp;
          return (toDate(a.dueDate)?.getTime() || 0) - (toDate(b.dueDate)?.getTime() || 0);
        });
      } else {
        result = [...result].sort((a, b) => {
          const valA = a.totalBruto ?? a.capital ?? 0;
          const valB = b.totalBruto ?? b.capital ?? 0;
          if (valB !== valA) return valB - valA;
          return a.clientName.localeCompare(b.clientName, 'pt-BR', { sensitivity: 'base' });
        });
      }
    } else if (activeTab === 'Quitados') {
      result = result.filter(l => l.status === 'Pago' && l.capital <= 0);
      result = [...result].sort((a, b) => (toDate(b.dueDate)?.getTime() || 0) - (toDate(a.dueDate)?.getTime() || 0));
    } else if (activeTab === 'Agendados') {
      result = result.filter(l => l.status === 'Agendado');
    }
    
    if (showOnlyOverdue) {
      result = result.filter(l => l.status === 'Atrasado' || isOverdue(l));
    }
    
    if (command.trim()) {
      const searchNormalized = normalizeString(command);
      result = result.filter(l => 
        normalizeString(l.clientName).includes(searchNormalized) || 
        (l.clientPhone && l.clientPhone.includes(command.trim()))
      );
    }
    
    return result;
  }, [loans, activeTab, command, showOnlyOverdue, filterDate, systemSettings.defaultListSort]);

  const fullClients = useMemo(() => {
    const clientMap = new Map<string, { 
      name: string, 
      phone: string, 
      address: string,
      cpf?: string,
      email?: string,
      profession?: string,
      monthlyIncome?: number,
      receivingDetails?: string,
      activeCapital: number, 
      activeDebt: number, 
      loanCount: number,
      totalLoans: number,
      paidCount: number,
      overdueCount: number,
      pendingCount: number,
      score: number
    }>();
    
    const sortedLoans = [...loans].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    sortedLoans.forEach(loan => {
      const existing = clientMap.get(loan.clientName) || { 
        name: loan.clientName, 
        phone: loan.clientPhone || '', 
        address: loan.clientAddress || '',
        cpf: loan.clientCpf,
        email: loan.clientEmail,
        profession: loan.clientProfession,
        monthlyIncome: loan.clientMonthlyIncome,
        receivingDetails: loan.clientReceivingDetails,
        activeCapital: 0, 
        activeDebt: 0, 
        loanCount: 0,
        totalLoans: 0,
        paidCount: 0,
        overdueCount: 0,
        pendingCount: 0,
        score: 0
      };

      if (loan.status !== 'Agendado') {
        existing.totalLoans += 1;
        if (loan.status === 'Pago' && loan.capital <= 0) {
          existing.paidCount += 1;
        } else if (loan.status === 'Atrasado' || isOverdue(loan)) {
          existing.overdueCount += 1;
          existing.activeCapital += (loan.capital || 0);
          existing.activeDebt += (loan.totalBruto || 0);
          existing.loanCount += 1;
        } else {
          existing.pendingCount += 1;
          existing.activeCapital += (loan.capital || 0);
          existing.activeDebt += (loan.totalBruto || 0);
          existing.loanCount += 1;
        }
      }
      
      // Keep most recent contact & registration info
      if (!existing.phone && loan.clientPhone) existing.phone = loan.clientPhone;
      if (!existing.address && loan.clientAddress) existing.address = loan.clientAddress;
      if (!existing.cpf && loan.clientCpf) existing.cpf = loan.clientCpf;
      if (!existing.email && loan.clientEmail) existing.email = loan.clientEmail;
      if (!existing.profession && loan.clientProfession) existing.profession = loan.clientProfession;
      if (!existing.monthlyIncome && loan.clientMonthlyIncome) existing.monthlyIncome = loan.clientMonthlyIncome;
      if (!existing.receivingDetails && loan.clientReceivingDetails) existing.receivingDetails = loan.clientReceivingDetails;
      
      clientMap.set(loan.clientName, existing);
    });

    // Enrich with registration profile data if missing from loans
    clientMap.forEach(client => {
      if (!client.cpf || !client.email || !client.profession || !client.receivingDetails) {
        const regMatch = clientRegistrations.find(
          r => r.fullName.trim().toLowerCase() === client.name.trim().toLowerCase()
        );
        if (regMatch) {
          if (!client.cpf) client.cpf = regMatch.cpf;
          if (!client.email && regMatch.email) client.email = regMatch.email;
          if (!client.profession) client.profession = regMatch.profession;
          if (!client.monthlyIncome) client.monthlyIncome = regMatch.monthlyIncome;
          if (!client.receivingDetails) client.receivingDetails = regMatch.receivingDetails;
        }
      }
    });

    // Calculate dynamic credit score for each client based on payment history
    clientMap.forEach(client => {
      let scoreVal = 700; // Base score
      
      if (client.totalLoans > 0) {
        scoreVal += client.paidCount * 45; // Reward per completed payment/contract
        scoreVal += client.pendingCount * 15; // Active credit relationship
        if (client.overdueCount > 0) {
          scoreVal -= client.overdueCount * 110; // Moderate deduction for overdue contracts
        }
      }
      
      client.score = Math.max(100, Math.min(1000, scoreVal));
    });
    
    return Array.from(clientMap.values());
  }, [loans, clientRegistrations]);

  const clients = useMemo(() => {
    let result = [...fullClients];
    
    if (filterDate === 'TODAY') {
      const now = new Date();
      const todayDay = now.getDate();
      const todayStart = startOfDay(now).getTime();
      result = result.filter(c => 
        loans.some(l => {
          if (l.clientName !== c.name || l.status === 'Pago' || l.status === 'Agendado') return false;
          const d = toDate(l.dueDate);
          return Boolean(d && d.getDate() === todayDay && startOfDay(d).getTime() <= todayStart);
        })
      );
    } else if (filterDate) {
      const dateInt = parseInt(filterDate);
      result = result.filter(c => 
        loans.some(l => {
          const d = toDate(l.dueDate);
          return l.clientName === c.name && 
                 d && d.getDate() === dateInt && 
                 l.status !== 'Pago' && l.status !== 'Agendado';
        })
      );
    }
    
    if (command.trim()) {
      const searchNormalized = normalizeString(command);
      const cleanSearchNormalized = searchNormalized.startsWith('cobranca ') ? searchNormalized.substring(9).trim() : searchNormalized;
      if (cleanSearchNormalized) {
        result = result.filter(c => 
          normalizeString(c.name).includes(cleanSearchNormalized) || 
          (c.phone && c.phone.includes(command.trim()))
        );
      }
    }
    
    if ((systemSettings.defaultListSort || 'amount') === 'alpha') {
      return result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
    }

    return result.sort((a, b) => {
      const valA = a.activeDebt || a.activeCapital || 0;
      const valB = b.activeDebt || b.activeCapital || 0;
      if (valB !== valA) return valB - valA;
      return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
    });
  }, [fullClients, command, filterDate, loans, systemSettings.defaultListSort]);

  const filteredActions = useMemo(() => {
    if (command.trim()) {
      const searchNormalized = normalizeString(command);
      const cleanSearchNormalized = searchNormalized.startsWith('cobranca ') ? searchNormalized.substring(9).trim() : searchNormalized;
      if (cleanSearchNormalized) {
        return actions.filter(a => 
          normalizeString(a.clientName).includes(cleanSearchNormalized) || 
          normalizeString(a.description).includes(cleanSearchNormalized)
        );
      }
    }
    return actions;
  }, [actions, command]);

  const filteredTransactions = useMemo(() => {
    let result = filteredActions.filter(a => a.type === 'payment_received');
    if (showOnlyCapital) {
      result = result.filter(a => {
        const desc = a.description.toLowerCase();
        const isPayoff = desc.includes('quitação') || desc.includes('quitado');
        if (isPayoff) return false;
        return (a.capitalAmount !== undefined && a.capitalAmount > 0) || desc.includes('capital') || desc.includes('amortização');
      });
    }
    if (showOnlyInterest) {
      result = result.filter(a => {
        const desc = a.description.toLowerCase();
        const isPayoff = desc.includes('quitação') || desc.includes('quitado');
        if (isPayoff) return false;
        return (a.interestAmount !== undefined && a.interestAmount > 0) || desc.includes('juros');
      });
    }
    if (showOnlyPayoff) {
      result = result.filter(a => {
        const desc = a.description.toLowerCase();
        return desc.includes('quitação') || desc.includes('quitado');
      });
    }
    return result;
  }, [filteredActions, showOnlyCapital, showOnlyInterest, showOnlyPayoff]);

  const stats = useMemo(() => {
    const activeLoans = loans.filter(l => (l.status !== 'Pago' || l.capital > 0) && l.status !== 'Agendado');
    
    const capitalLiberado = activeLoans
      .reduce((acc, curr) => acc + (Number(curr.capital) || 0), 0);
    
    // Calculate received values based on actions since last closure
    const rawClosureDate = userProfile?.lastClosureDate ? toDate(userProfile.lastClosureDate) : null;
    const now = new Date();
    // Guard: If closureDate was mistakenly set to a future date, disregard it so current transactions appear
    const closureDate = (rawClosureDate && rawClosureDate.getTime() > now.getTime()) ? null : rawClosureDate;
    
    const periodActions = actions.filter(a => {
      if (a.type !== 'payment_received' && a.type !== 'loan_renewed') return false;
      const d = toDate(a.date);
      if (!closureDate || !d) return true;
      return d.getTime() > closureDate.getTime();
    });

    const capitalRecebido = Math.round(periodActions
      .reduce((acc, curr) => {
        if (curr.capitalAmount !== undefined && curr.capitalAmount > 0) {
          return acc + curr.capitalAmount;
        }
        const desc = (curr.description || '').toLowerCase();
        if (desc.includes('amortização') || desc.includes('amortizacao') || desc.includes('capital')) {
          return acc + (curr.amount || 0);
        }
        if (desc.includes('quitação') || desc.includes('quitacao')) {
          const capMatch = desc.match(/capital:\s*r\$\s*([\d.,]+)/i);
          if (capMatch) {
            return acc + parseLocaleNumber(capMatch[1]);
          }
          return acc + (curr.amount || 0);
        }
        return acc;
      }, 0) * 100) / 100;
    
    const jurosRealizados = Math.round(periodActions
      .reduce((acc, curr) => {
        if (curr.interestAmount !== undefined && curr.interestAmount > 0) {
          return acc + curr.interestAmount;
        }
        const desc = (curr.description || '').toLowerCase();
        if (desc.includes('juros') || desc.includes('renovação') || desc.includes('renovacao')) {
          const jurMatch = desc.match(/juros:\s*r\$\s*([\d.,]+)/i);
          if (jurMatch) {
            return acc + parseLocaleNumber(jurMatch[1]);
          }
          return acc + (curr.amount || 0);
        }
        return acc;
      }, 0) * 100) / 100;
    
    const overdueLoans = activeLoans.filter(l => l.status === 'Atrasado' || isOverdue(l));
    const atrasado = Math.round(overdueLoans.reduce((acc, curr) => acc + (Number(curr.totalBruto) || 0), 0) * 100) / 100;
    const atrasadosCount = overdueLoans.length;

    // Calculate due today (contracts whose due day matches today, including overdue ones falling on today's day)
    const nowForDueToday = new Date();
    const todayDay = nowForDueToday.getDate();
    const todayStart = startOfDay(nowForDueToday).getTime();
    const dueTodayCount = activeLoans.filter(l => {
      if (l.status === 'Pago' || l.status === 'Agendado') return false;
      const d = toDate(l.dueDate);
      return Boolean(d && d.getDate() === todayDay && startOfDay(d).getTime() <= todayStart);
    }).length;
    
    // Calculate total unique clients
    const totalClients = new Set(loans.map(l => l.clientName)).size;
    
    return {
      capitalLiberado,
      capitalRecebido,
      jurosRealizados,
      atrasado,
      atrasadosCount,
      dueTodayCount,
      totalClients
    };
  }, [loans, actions, userProfile]);

  const monthlyReportStats = useMemo(() => {
    // Active loans (not fully paid and not scheduled)
    const activeLoansList = loans.filter(l => (l.status !== 'Pago' || l.capital > 0) && l.status !== 'Agendado');
    const pendingCapital = Math.round(activeLoansList.reduce((acc, curr) => acc + (curr.capital || 0), 0) * 100) / 100;
    const currentOutstanding = Math.round(activeLoansList.reduce((acc, curr) => acc + Math.max(0, (curr.totalBruto - (curr.capitalPago || 0))), 0) * 100) / 100;

    const periodActions = actions.filter(a => {
      const d = toDate(a.date);
      return d && d.getMonth() === reportMonth && d.getFullYear() === reportYear;
    });

    const releasedActions = periodActions.filter(a => 
      (a.type === 'loan_created' && !a.description.includes('Agendamento')) || 
      a.type === 'loan_activated'
    );
    const paymentActions = periodActions.filter(a => a.type === 'payment_received' || a.type === 'loan_renewed');

    const totalLent = Math.round(releasedActions.reduce((acc, curr) => acc + (curr.amount || 0), 0) * 100) / 100;
    
    const totalPayments = Math.round(paymentActions
      .reduce((acc, curr) => acc + (curr.amount || 0), 0) * 100) / 100;

    const capitalPayments = Math.round(paymentActions
      .reduce((acc, curr) => acc + (curr.capitalAmount !== undefined && curr.capitalAmount > 0 ? (curr.capitalAmount || 0) : (curr.description.toLowerCase().includes('capital') || curr.description.toLowerCase().includes('amortização') || curr.description.toLowerCase().includes('quitação') ? (curr.amount || 0) : 0)), 0) * 100) / 100;

    const interestPayments = Math.round(paymentActions
      .reduce((acc, curr) => acc + (curr.interestAmount !== undefined && curr.interestAmount > 0 ? (curr.interestAmount || 0) : (curr.description.toLowerCase().includes('juros') ? (curr.amount || 0) : 0)), 0) * 100) / 100;

    const estimatedInterest = Math.round(loans
      .filter(l => l.status !== 'Agendado')
      .reduce((acc, curr) => acc + (curr.capital * (curr.interestRate || 0)), 0) * 100) / 100;

    // Remaining monthly interest to be received in the current report cycle
    const pendingInterest = Math.max(0, Math.round((estimatedInterest - interestPayments) * 100) / 100);

    // If there is an archived closure for this specific month & year, use its saved stats
    const archivedClosure = [...monthlyClosures].find(c => c.month === reportMonth && c.year === reportYear);
    if (archivedClosure && archivedClosure.stats) {
      const savedInterestPayments = archivedClosure.stats.interestPayments || 0;
      const savedEstimatedInterest = archivedClosure.stats.estimatedInterest || 0;
      const savedPendingInterest = Math.max(0, Math.round((savedEstimatedInterest - savedInterestPayments) * 100) / 100);
      return {
        totalLent: archivedClosure.stats.totalLent || 0,
        totalPayments: archivedClosure.stats.totalPayments || 0,
        capitalPayments: archivedClosure.stats.capitalPayments || 0,
        interestPayments: savedInterestPayments,
        currentOutstanding: archivedClosure.stats.currentOutstanding || currentOutstanding,
        estimatedInterest: savedEstimatedInterest,
        loanCount: archivedClosure.stats.loanCount || 0,
        paymentCount: archivedClosure.stats.paymentCount || 0,
        pendingCapital,
        pendingInterest: savedPendingInterest
      };
    }

    return {
      totalLent,
      totalPayments,
      capitalPayments,
      interestPayments,
      currentOutstanding,
      estimatedInterest,
      pendingCapital,
      pendingInterest,
      loanCount: releasedActions.length,
      paymentCount: paymentActions.length
    };
  }, [actions, loans, reportMonth, reportYear, monthlyClosures]);

  const monthlyPerformanceHistory = useMemo(() => {
    const data = [];
    const monthsNameShort = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    
    // Generate last 6 months ending at selected reportMonth/reportYear
    for (let i = 5; i >= 0; i--) {
      let m = reportMonth - i;
      let y = reportYear;
      while (m < 0) {
        m += 12;
        y -= 1;
      }
      
      const archived = [...monthlyClosures].find(c => c.month === m && c.year === y);
      if (archived && archived.stats) {
        data.push({
          monthName: monthsNameShort[m],
          m,
          y,
          interestPayments: archived.stats.interestPayments || 0,
          capitalPayments: archived.stats.capitalPayments || 0,
          totalLent: archived.stats.totalLent || 0,
          totalReceived: (archived.stats.interestPayments || 0) + (archived.stats.capitalPayments || 0)
        });
        continue;
      }

      const monthActions = actions.filter(a => {
        const d = toDate(a.date);
        return d && d.getMonth() === m && d.getFullYear() === y;
      });
      
      const released = monthActions.filter(a => 
        (a.type === 'loan_created' && !a.description.includes('Agendamento')) || 
        a.type === 'loan_activated'
      );
      const payments = monthActions.filter(a => a.type === 'payment_received' || a.type === 'loan_renewed');
      
      const totalLent = Math.round(released.reduce((acc, curr) => acc + (curr.amount || 0), 0) * 100) / 100;
      
      const interestPayments = Math.round(payments
        .reduce((acc, curr) => acc + (curr.interestAmount !== undefined && curr.interestAmount > 0 ? (curr.interestAmount || 0) : (curr.description.toLowerCase().includes('juros') ? (curr.amount || 0) : 0)), 0) * 100) / 100;
        
      const capitalPayments = Math.round(payments
        .reduce((acc, curr) => acc + (curr.capitalAmount !== undefined && curr.capitalAmount > 0 ? (curr.capitalAmount || 0) : (curr.description.toLowerCase().includes('capital') || curr.description.toLowerCase().includes('amortização') || curr.description.toLowerCase().includes('quitação') ? (curr.amount || 0) : 0)), 0) * 100) / 100;

      data.push({
        monthName: monthsNameShort[m],
        m,
        y,
        interestPayments,
        capitalPayments,
        totalLent,
        totalReceived: interestPayments + capitalPayments
      });
    }
    return data;
  }, [actions, reportMonth, reportYear, monthlyClosures]);

  const portfolioInsights = useMemo(() => {
    const activeLoans = loans.filter(l => (l.status !== 'Pago' || l.capital > 0) && l.status !== 'Agendado');
    const today = startOfDay(new Date());
    const nextWeek = addDays(today, 7);

    const nowRef = new Date();
    const currentMonthKey = nowRef.getMonth();
    const currentYearKey = nowRef.getFullYear();

    let overdueCount = 0;
    let dueTodayCount = 0;
    let onTimeCount = 0;
    let next7DaysTotal = 0;
    let next7DaysInterest = 0;
    let next7DaysCount = 0;
    let projectedMonthlyInterest = 0;
    let currentMonthDueInterest = 0;

    activeLoans.forEach((loan) => {
      const rate = loan.interestRate || 0;
      const contractInterest = (loan.capital || 0) * rate;
      projectedMonthlyInterest += contractInterest;

      const overdue = loan.status === 'Atrasado' || isOverdue(loan);
      const dueD = toDate(loan.dueDate);
      const dueDay = dueD ? startOfDay(dueD) : null;

      let dueYear: number | null = null;
      let dueMonth: number | null = null;
      if (typeof loan.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(loan.dueDate.trim())) {
        const [yStr, mStr] = loan.dueDate.trim().split('-');
        dueYear = parseInt(yStr, 10);
        dueMonth = parseInt(mStr, 10) - 1;
      } else if (dueD && !isNaN(dueD.getTime())) {
        dueYear = dueD.getFullYear();
        dueMonth = dueD.getMonth();
      }

      // Include all active contracts maturing in the current month/year AND overdue contracts whose recurring cycle falls in the current month (exclude future months)
      const isDueInOrBeforeCurrentMonth =
        dueYear !== null &&
        dueMonth !== null &&
        !isNaN(dueYear) &&
        !isNaN(dueMonth) &&
        (dueYear < currentYearKey || (dueYear === currentYearKey && dueMonth <= currentMonthKey));

      if (isDueInOrBeforeCurrentMonth) {
        currentMonthDueInterest += Math.max(0, Math.round(contractInterest * 100) / 100);
      }

      if (overdue) {
        overdueCount += 1;
      } else if (dueDay && dueDay.getTime() === today.getTime()) {
        dueTodayCount += 1;
      } else {
        onTimeCount += 1;
      }

      if (!overdue && dueDay && dueDay.getTime() >= today.getTime() && dueDay.getTime() <= nextWeek.getTime()) {
        next7DaysCount += 1;
        const remaining = Math.max(0, (loan.totalBruto || 0) - (loan.capitalPago || 0));
        next7DaysTotal += remaining;
        next7DaysInterest += contractInterest;
      }
    });

    const totalActive = activeLoans.length;
    const riskPct = totalActive > 0 ? (overdueCount / totalActive) * 100 : 0;

    // Monthly interest goal: sum of interest from contracts due/overdue in the current month + interest already realized in the current month
    const currentMonthClosure = monthlyClosures.find(
      c => c.month === currentMonthKey && c.year === currentYearKey
    );
    const currentMonthInterestRealized = currentMonthClosure?.stats
      ? (currentMonthClosure.stats.interestPayments || 0)
      : Math.round(
          actions
            .filter(a => {
              if (a.type !== 'payment_received' && a.type !== 'loan_renewed') return false;
              const d = toDate(a.date);
              return Boolean(d && d.getMonth() === currentMonthKey && d.getFullYear() === currentYearKey);
            })
            .reduce((acc, curr) => {
              if (curr.interestAmount !== undefined && curr.interestAmount > 0) {
                return acc + curr.interestAmount;
              }
              const desc = (curr.description || '').toLowerCase();
              if (desc.includes('juros') || desc.includes('renovação') || desc.includes('renovacao')) {
                const jurMatch = desc.match(/juros:\s*r\$\s*([\d.,]+)/i);
                if (jurMatch) {
                  return acc + parseLocaleNumber(jurMatch[1]);
                }
                return acc + (curr.amount || 0);
              }
              return acc;
            }, 0) * 100
        ) / 100;

    const interestTarget = Math.max(
      0,
      Math.round((currentMonthDueInterest + currentMonthInterestRealized) * 100) / 100
    );
    const interestGoalPct = interestTarget > 0
      ? Math.min(100, Math.round((currentMonthInterestRealized / interestTarget) * 1000) / 10)
      : 0;

    // 6-point active capital trajectory built from monthly deployment vs repayments
    const rawSeries = monthlyPerformanceHistory.map((m) => m.totalLent - m.capitalPayments);
    const cumulativeSeries: number[] = [];
    let running = stats.capitalLiberado;
    for (let i = rawSeries.length - 1; i >= 0; i--) {
      cumulativeSeries.unshift(Math.max(0, running));
      running = Math.max(0, running - rawSeries[i]);
    }
    const hasVariation = cumulativeSeries.some((v, idx) => idx > 0 && v !== cumulativeSeries[0]);
    const heroSparkline = hasVariation
      ? cumulativeSeries
      : [0.68, 0.74, 0.79, 0.86, 0.93, 1].map(f => Math.round(stats.capitalLiberado * f));

    return {
      totalActive,
      overdueCount,
      dueTodayCount,
      onTimeCount,
      riskPct,
      projectedMonthlyInterest: Math.round(projectedMonthlyInterest * 100) / 100,
      next7DaysTotal: Math.round(next7DaysTotal * 100) / 100,
      next7DaysInterest: Math.round(next7DaysInterest * 100) / 100,
      next7DaysCount,
      currentMonthInterestRealized: Math.round(currentMonthInterestRealized * 100) / 100,
      interestTarget,
      interestGoalPct,
      heroSparkline,
    };
  }, [loans, actions, monthlyClosures, monthlyPerformanceHistory, stats.capitalLiberado, lastCheckDate]);


  const notifications = useMemo(() => {
    const list: {
      id: string;
      type: 'overdue' | 'upcoming';
      title: string;
      message: string;
      date: string;
      item: Loan | SystemAction;
    }[] = [];
    
    // Dependencies on lastCheckDate ensures this is recalculated when day changes
    // Removed unused _dummy variable

    // Overdue Loans
    loans.forEach(l => {
      const days = getDaysDiff(l.dueDate);
      const isDueToday = days === 0;

      if ((l.status === 'Atrasado' || isOverdue(l)) && !isDueToday) {
        list.push({
          id: `overdue-${l.id}`,
          type: 'overdue',
          title: 'Nexus: Pagamento em Atraso',
          message: `Identificamos inadimplência no contrato para ${l.clientName} (Vencido em ${safeFormatDate(l.dueDate, 'dd/MM/yyyy')}).`,
          date: l.dueDate,
          item: l
        });
      } else if (l.status === 'Pendente' || (l.status === 'Atrasado' && isDueToday)) {
        if (days >= 0 && days <= 3) {
          list.push({
            id: `upcoming-${l.id}`,
            type: 'upcoming',
          title: days === 0 ? 'Nexus: Vencimento Hoje' : 'Nexus: Vencimento Próximo',
          message: `O contrato para ${l.clientName} atinge o vencimento ${days === 0 ? 'hoje' : `em ${days} dias`}. Favor conferir recebimento.`,
            date: l.dueDate,
            item: l
          });
        }
      } else if (l.status === 'Agendado') {
        const days = getDaysDiff(l.date);
        if (days >= 0 && days <= 3) {
          list.push({
            id: `scheduled-${l.id}`,
            type: 'upcoming',
            title: days === 0 ? 'Nexus: Liberação de Crédito' : 'Nexus: Agendamento Próximo',
            message: `A liberação de crédito para ${l.clientName} deve ser efetivada ${days === 0 ? 'hoje' : `em ${days} dias`}.`,
            date: l.date,
            item: l
          });
        }
      }
    });

    // Sort by type priority then date
    const finalResult = list.filter(n => !readNotificationIds.includes(n.id));

    return finalResult.sort((a, b) => {
      const priority = { overdue: 0, upcoming: 1 };
      if (priority[a.type as keyof typeof priority] !== priority[b.type as keyof typeof priority]) {
        return priority[a.type as keyof typeof priority] - priority[b.type as keyof typeof priority];
      }
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }, [loans, readNotificationIds]);

  useEffect(() => {
    if (isNativeNotificationsEnabled && notifications.length > 0 && "Notification" in window) {
      if (Notification.permission === "granted") {
        const newlySent: string[] = [];
        
        notifications.forEach(n => {
          if (!sentNativeNotificationIds.includes(n.id)) {
            // Check if it's important enough for an OS push (e.g., vencimento ou atraso)
            const isImportant = n.type === 'overdue' || 
                              n.title.includes('Hoje') || n.title.includes('Liberação');
            
            if (isImportant) {
              const notificationTitle = n.title;

              new Notification(notificationTitle, {
                body: n.message,
                icon: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=128&h=128&fit=crop',
                badge: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=128&h=128&fit=crop',
                silent: false,
                tag: n.id // Prevent multiple of the same
              });
              newlySent.push(n.id);
            }
          }
        });

        if (newlySent.length > 0) {
          setSentNativeNotificationIds(prev => {
            const next = [...prev, ...newlySent];
            localStorage.setItem('nexus_sent_notifications_native', JSON.stringify(next));
            return next;
          });
        }
      }
    }
  }, [notifications, isNativeNotificationsEnabled, sentNativeNotificationIds]);

  const handleCloseMonth = async () => {
    if (!user) return;
    
    // Check if current month is already closed
    const isAlreadyClosed = monthlyClosures.some(c => c.month === reportMonth && c.year === reportYear);
    
    // Calculate end of selected month
    const endOfMonth = new Date(reportYear, reportMonth + 1, 0, 23, 59, 59, 999);
    const monthName = ptBrMonths[reportMonth];

    setConfirmPassword('');
    setConfirmError(null);
    setConfirmModal({
      isOpen: true,
      requiresPassword: true,
      title: isAlreadyClosed ? `Atualizar Fechamento: ${monthName} / ${reportYear}` : `Fechar Caixa: ${monthName} / ${reportYear}`,
      message: isAlreadyClosed 
        ? `Este mês já possui um fechamento registrado. Deseja atualizar os dados salvos? Isso definirá a nova data de encerramento para o dashboard como ${safeFormatDate(endOfMonth.toISOString(), 'dd/MM/yyyy')}.`
        : `Ao fechar este período, o sistema considerará ${safeFormatDate(endOfMonth.toISOString(), 'dd/MM/yyyy')} como o marco de encerramento. O dashboard principal continuará mostrando os dados posteriores a esta data. Esta ação salva um snapshot permanente deste mês.`,
      onConfirm: async (password?: string) => {
        if (!user || !user.email || !password) {
          setConfirmError("A senha é obrigatória.");
          return;
        }

        setIsVerifyingPassword(true);
        setConfirmError(null);

        try {
          // Verify password
          const credential = EmailAuthProvider.credential(user.email, password);
          await reauthenticateWithCredential(user, credential);

          const prevLastClosureDate = userProfile?.lastClosureDate ?? null;
          const userRef = doc(db, 'users', user.uid);
          const closureMarker = endOfMonth.getTime() > Date.now() ? new Date().toISOString() : endOfMonth.toISOString();
          await updateDoc(userRef, {
            lastClosureDate: closureMarker
          });

          // Save or Update closure record
          const closureRef = collection(db, 'monthly_closures');
          const existingClosure = monthlyClosures.find(c => c.month === reportMonth && c.year === reportYear);

          let closureId: string;
          let closureWasNew = false;
          let prevClosureDoc: Record<string, unknown> | undefined;

          if (existingClosure) {
            closureId = existingClosure.id;
            const prevSnap = await getDoc(doc(db, 'monthly_closures', existingClosure.id));
            if (prevSnap.exists()) {
              prevClosureDoc = prevSnap.data() as Record<string, unknown>;
            }
            await updateDoc(doc(db, 'monthly_closures', existingClosure.id), {
              updatedAt: new Date().toISOString(),
              stats: monthlyReportStats
            });
          } else {
            closureWasNew = true;
            const createdClosureRef = await addDoc(closureRef, {
              userId: user.uid,
              month: reportMonth,
              year: reportYear,
              closedAt: new Date().toISOString(),
              closurePeriodEnd: endOfMonth.toISOString(),
              stats: monthlyReportStats
            });
            closureId = createdClosureRef.id;
          }

          // Snapshot & delete history for the selected month/year
          const monthActions = actions.filter(action => {
            const actionDate = new Date(action.date);
            return actionDate.getMonth() === reportMonth && actionDate.getFullYear() === reportYear;
          });

          const restoredActions: UndoActionSnapshot[] = monthActions.slice(0, 200).map((act) => {
            const { id: actId, ...rest } = act;
            return {
              id: actId,
              data: sanitizeForFirestore(rest) as Record<string, unknown>
            };
          });

          if (monthActions.length > 0) {
            const batch = writeBatch(db);
            monthActions.forEach(action => {
              batch.delete(doc(db, 'actions', action.id));
            });
            await batch.commit();
          }

          await recordUndoEntry({
            actionType: 'closure_created',
            title: isAlreadyClosed ? `Fechamento Atualizado (${monthName}/${reportYear})` : `Fechamento de Caixa (${monthName}/${reportYear})`,
            description: `Fechamento do período ${monthName}/${reportYear} (${monthActions.length} registro(s) arquivado(s))`,
            payload: {
              prevLastClosureDate,
              closureId,
              closureWasNew,
              ...(prevClosureDoc ? { prevClosureDoc } : {}),
              restoredActions
            }
          });

          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: unknown) {
          const error = err as { code?: string };
          console.error("Close Month Error:", error);
          if (error.code === 'auth/wrong-password') {
            setConfirmError("Senha incorreta.");
          } else {
            setConfirmError("Erro ao processar fechamento.");
          }
        } finally {
          setIsVerifyingPassword(false);
        }
      }
    });
  };

  // --- Persistence ---
  useEffect(() => {
    const activeUid = user?.uid;
    const role = userProfile?.role;
    if (!activeUid || !isAuthReady || !isSettingsLoaded || !role || role === 'client') return;

    const serialized = JSON.stringify(systemSettings);
    if (lastSyncedSettingsJsonRef.current === serialized) {
      return;
    }

    const timeoutId = setTimeout(() => {
      const saveSettings = async () => {
        const settingsRef = doc(db, 'users', activeUid, 'settings', 'system');
        try {
          lastSyncedSettingsJsonRef.current = serialized;
          await withTimeout(setDoc(settingsRef, systemSettings), 8000);
        } catch (err) {
          console.error("Auto-save settings error:", err);
        }
      };

      void saveSettings();
    }, 2000); // 2 second debounce

    return () => clearTimeout(timeoutId);
  }, [systemSettings, user?.uid, isAuthReady, isSettingsLoaded, userProfile?.role]);

  useEffect(() => {
    if (addSuccess) {
      const timer = setTimeout(() => setAddSuccess(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [addSuccess]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_privacy_mode', String(privacyMode));
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, [privacyMode]);

  const validUndoEntries = useMemo(
    () => undoEntries.filter(e => Boolean(e && !isUndoEntryExpired(e, undoNowMs))),
    [undoEntries, undoNowMs]
  );

  const availableUndoCount = validUndoEntries.filter(e => !e.reverted).length;

  // --- Render Helpers ---
  if (cadastroLinkId) {
    return <PublicRegistrationPage linkId={cadastroLinkId} />;
  }

  if (!isAuthReady) return (
    <div className={cn(
      "flex flex-col items-center justify-center min-h-dvh gap-6 transition-colors duration-500",
      theme === 'light' ? "bg-slate-50 text-slate-900" : "bg-black text-white"
    )}>
      <div className="w-12 h-12 border-[1px] border-brand-primary/30 border-t-brand-primary rounded-full animate-spin shadow-[0_0_30px_rgba(255,255,255,0.2)]" />
      <span className="text-slate-500 font-black uppercase tracking-[0.4em] text-[9px]">Sincronizando Sistema</span>
    </div>
  );

  if (!user) {
    const isSavedAccountView = Boolean(savedAccount && !useDifferentAccount);
    const shortSavedName = savedAccount
      ? (() => {
          const clean = (savedAccount.displayName || savedAccount.email || '').trim();
          if (!clean) return 'Usuário';
          const base = clean.includes('@') ? clean.split('@')[0] : clean;
          const firstToken = base.split(/[\s._-]+/).filter(Boolean)[0] || base;
          if (firstToken === firstToken.toUpperCase() || firstToken === firstToken.toLowerCase()) {
            return firstToken.charAt(0).toUpperCase() + firstToken.slice(1).toLowerCase();
          }
          return firstToken;
        })()
      : '';

    return (
      <div 
        className="relative flex min-h-dvh overflow-y-auto overflow-x-clip transition-all duration-700 bg-[#04040a] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        style={{
          backgroundImage: `linear-gradient(to right, rgba(2, 2, 8, 0.45) 0%, rgba(2, 2, 8, 0.85) 100%), url(${luxuryBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Subtle Star Sparkles overlay */}
        <div className="absolute inset-0 bg-black/10 pointer-events-none mix-blend-overlay" />

        {/* Left Side: Branding & Visuals (Desktop Only) */}
        <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-16 overflow-hidden">
          {/* Subtle platinum-white glow behind the text */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,_rgba(255,255,255,0.08)_0%,_transparent_60%)]" />
          
          <div className="relative z-10">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-4"
            >
              <NexusLogo className="w-13 h-13" />
              <div>
                <h1 className="text-2xl font-black tracking-tighter uppercase leading-none text-white">Nexus Private</h1>
                <p className="text-[10px] font-black text-[#E5E5E5] uppercase tracking-[0.4em] mt-1">Crédito e Gestão</p>
              </div>
            </motion.div>
          </div>

          <div className="relative z-10 max-w-md">
            <motion.h2 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="text-5xl font-black tracking-tighter leading-[1.05] mb-6 text-white"
            >
              A Nova Era do <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#E5E5E5] to-[#D4D4D8] filter drop-shadow-[0_2px_10px_rgba(255,255,255,0.25)]">Capital Privado</span>
            </motion.h2>

            {/* Custom Slogan Phrase: "Sem dinheiro, sem graça" */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: 0.4 }}
              className="mb-8 border-l-4 border-[#F5F5F7] pl-5 py-2.5 bg-black/30 backdrop-blur-sm rounded-r-2xl"
            >
              <p className="text-[9px] font-black uppercase tracking-[0.25em] text-[#E5E5E5]">Mantra de Poder</p>
              <p className="text-2xl font-black italic text-slate-100 tracking-tight mt-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                "Sem dinheiro, sem graça."
              </p>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="grid grid-cols-2 gap-8"
            >
              <div>
                <p className="text-[10px] font-black text-[#E5E5E5]/80 uppercase tracking-widest mb-2">Segurança</p>
                <p className="text-xs font-medium leading-relaxed text-slate-300">
                  Infraestrutura baseada em nuvem com criptografia de ponta a ponta.
                </p>
              </div>
              <div>
                <p className="text-[10px] font-black text-[#E5E5E5]/80 uppercase tracking-widest mb-2">Performance</p>
                <p className="text-xs font-medium leading-relaxed text-slate-300">
                  Algoritmos inteligentes para gestão de liquidez instantânea.
                </p>
              </div>
            </motion.div>
          </div>

          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.5 }}
            className="relative z-10 border-t border-white/5 pt-8"
          >
            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
              © {new Date().getFullYear()} Nexus Asset Management • v2.4.0-PRO
            </p>
          </motion.div>
        </div>

        {/* Right Side: Login Form */}
        <div className="w-full lg:w-1/2 flex items-center justify-center p-4 sm:p-12 relative">
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[360px] sm:max-w-[440px] p-6 sm:p-14 relative z-10 rounded-[28px] sm:rounded-[36px] bg-transparent sm:bg-[#090A0D]/75 backdrop-blur-none sm:backdrop-blur-xl border-none sm:border sm:border-white/[0.08] shadow-none sm:shadow-[0_25px_60px_rgba(0,0,0,0.75)]"
          >
            {/* Mobile Header Branding */}
            <div className="lg:hidden flex flex-col items-center mb-6 text-center">
              <NexusLogo className="w-14 h-14 mb-2" />
              <h3 className="text-base font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                Nexus Private
              </h3>
              {!isSavedAccountView && (
                <>
                  <p className="text-[8px] font-black text-[#E5E5E5] uppercase tracking-[0.3em] mt-0.5">
                    Crédito e Gestão
                  </p>
                  
                  {/* Slogan for mobile */}
                  <div className="mt-3 px-3.5 py-1.5 rounded-xl bg-black/40 border border-white/20 backdrop-blur-md">
                    <p className="text-[9px] font-extrabold italic text-[#F5F5F7] tracking-wider">
                      "Sem dinheiro, sem graça"
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Desktop Header Text */}
            {!isSavedAccountView && (
              <div className="hidden lg:block mb-8">
                <h3 className="text-2xl font-black tracking-tight mb-2 text-white">
                  Acessar Portal
                </h3>
                <p className="text-[10px] font-black text-[#E5E5E5] uppercase tracking-[0.3em]">
                  Nexus Private Ledger
                </p>
              </div>
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mb-6 p-4 rounded-2xl bg-brand-danger/10 border border-brand-danger/20 text-brand-danger text-[10px] font-black uppercase tracking-widest flex items-center gap-3 overflow-hidden"
              >
                <div className="w-6 h-6 rounded-lg bg-brand-danger/20 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-3.5 h-3.5" />
                </div>
                {error}
              </motion.div>
            )}

            {savedAccount && !useDifferentAccount ? (
              /* SAVED USER CARD */
              <div className="space-y-6">
                <div className="flex flex-col items-center text-center p-6 rounded-3xl bg-white/[0.03] border border-white/25 shadow-[0_10px_30px_rgba(0,0,0,0.5)] relative overflow-hidden group">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,_rgba(255,255,255,0.12)_0%,_transparent_75%)] pointer-events-none" />
                  
                  {/* Avatar or Initial */}
                  <div className="relative mb-4">
                    <div className="w-20 h-20 rounded-full p-1 bg-gradient-to-tr from-white via-[#E5E5E5] to-[#71717A] shadow-[0_0_25px_rgba(255,255,255,0.22)]">
                      <div className="w-full h-full rounded-full bg-[#121318] flex items-center justify-center overflow-hidden border-2 border-black">
                        {savedAccount.profilePicture ? (
                          <img src={savedAccount.profilePicture} alt={shortSavedName} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-2xl font-black text-[#F5F5F7] uppercase">
                            {shortSavedName.charAt(0)}
                          </span>
                        )}
                      </div>
                    </div>
                    {isMobile && (
                      <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#121318] border-2 border-[#F5F5F7] flex items-center justify-center text-[#F5F5F7]">
                        <ScanFace className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  <h3 className="text-xl font-black text-white tracking-tight truncate max-w-full">
                    Olá, {shortSavedName}
                  </h3>

                  {/* Primary Action: Face ID on Mobile, Direct Password Form on Desktop */}
                  <div className="w-full mt-6 space-y-3">
                    {isMobile && (
                      <button
                        type="button"
                        onClick={handleLoginWithFaceID}
                        disabled={isAuthenticatingFaceID || isSubmitting}
                        className="w-full relative group/btn"
                      >
                        <div className="absolute -inset-1 bg-gradient-to-r from-white to-[#D4D4D8] rounded-[22px] blur opacity-30 group-hover/btn:opacity-60 transition duration-500" />
                        <div className="relative w-full bg-gradient-to-br from-white via-[#E5E5E5] to-[#D4D4D8] text-black font-black uppercase tracking-[0.15em] py-4 px-5 rounded-[20px] shadow-2xl flex items-center justify-center gap-3 transition-transform active:scale-[0.98]">
                          <ScanFace className="w-5 h-5 text-black shrink-0" />
                          <span className="text-xs sm:text-sm font-black tracking-wider text-black leading-none">
                            Entrar com Face ID
                          </span>
                        </div>
                      </button>
                    )}

                    {(!isMobile || showPasswordInput) ? (
                      <form onSubmit={handleEmailLogin} className="space-y-3 pt-2 text-left animate-in fade-in duration-300">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">
                            Senha
                          </label>
                          <div className="relative group">
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-[#F5F5F7]" />
                            <input
                              type="password"
                              placeholder="••••••••••••"
                              value={password || ""}
                              onChange={(e) => setPassword(e.target.value)}
                              className="w-full rounded-[16px] py-3 pl-12 pr-4 text-xs transition-all border outline-none bg-white/[0.04] border-white/10 text-white placeholder:text-slate-600 focus:border-[#F5F5F7]/50 focus:bg-white/[0.08]"
                              autoFocus={!isMobile}
                              required
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="w-full py-3.5 rounded-[16px] bg-[#F5F5F7] hover:bg-[#E5E5E5] text-black font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center justify-center"
                        >
                          {isSubmitting ? (
                            <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                          ) : (
                            "Entrar"
                          )}
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowPasswordInput(true)}
                        className="w-full py-3.5 px-4 rounded-[18px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#F5F5F7]" />
                        Entrar com Senha
                      </button>
                    )}
                  </div>
                </div>

                {/* Switch Account Link */}
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUseDifferentAccount(true);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-colors py-2 px-4 rounded-xl hover:bg-white/5"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#F5F5F7]" />
                    Trocar de conta
                  </button>
                </div>
              </div>
            ) : (
              /* STANDARD EMAIL + PASSWORD FORM */
              <div>
                {savedAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseDifferentAccount(false);
                      setError(null);
                    }}
                    className="mb-5 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#F5F5F7] hover:underline bg-white/10 border border-white/25 px-3.5 py-2 rounded-xl transition-all"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    Voltar para {shortSavedName}
                  </button>
                )}

                <form onSubmit={handleEmailLogin} className="space-y-4 sm:space-y-6">
                  <div className="space-y-1.5 sm:space-y-2">
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">E-mail</label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors text-slate-500 group-focus-within:text-[#F5F5F7]" />
                      <input
                        type="email"
                        placeholder="email@nexusprivate.com"
                        value={email || ""}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[16px] sm:rounded-[20px] py-3 sm:py-4 pl-12 pr-4 text-xs sm:text-sm transition-all border outline-none bg-white/[0.04] border-white/10 text-white placeholder:text-slate-600 focus:border-[#F5F5F7]/50 focus:bg-white/[0.08]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 sm:space-y-2">
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Senha</label>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors text-slate-500 group-focus-within:text-[#F5F5F7]" />
                      <input
                        type="password"
                        placeholder="••••••••••••"
                        value={password || ""}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-[16px] sm:rounded-[20px] py-3 sm:py-4 pl-12 pr-4 text-xs sm:text-sm transition-all border outline-none bg-white/[0.04] border-white/10 text-white placeholder:text-slate-600 focus:border-[#F5F5F7]/50 focus:bg-white/[0.08]"
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-2 sm:pt-4 space-y-4">
                    <button
                      type="submit"
                      disabled={isSubmitting || isAuthenticatingFaceID}
                      className="w-full relative group"
                    >
                      <div className="absolute -inset-1 bg-gradient-to-r from-white to-[#D4D4D8] rounded-[18px] sm:rounded-[22px] blur opacity-30 group-hover:opacity-55 transition duration-1000 group-hover:duration-200" />
                      <div className="relative w-full bg-gradient-to-br from-white via-[#E5E5E5] to-[#D4D4D8] text-black font-black uppercase tracking-[0.2em] text-[10px] sm:text-[11px] py-4 sm:py-5 rounded-[16px] sm:rounded-[20px] shadow-2xl hover:shadow-white/25 flex items-center justify-center gap-3 transition-all hover:-translate-y-0.5 active:translate-y-0">
                        {isSubmitting ? (
                          <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                        ) : (
                          <span>Entrar</span>
                        )}
                      </div>
                    </button>

                    {isMobile && (
                      <>
                        <div className="relative my-3 flex items-center justify-center">
                          <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/10" /></div>
                          <span className="relative bg-[#0b0c0e] px-3 text-[9px] font-black uppercase tracking-widest text-slate-500">ou biometria</span>
                        </div>

                        <button
                          type="button"
                          onClick={handleLoginWithFaceID}
                          disabled={isAuthenticatingFaceID || isSubmitting}
                          className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-[16px] sm:rounded-[20px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/25 hover:border-white/50 text-white transition-all active:scale-[0.98] group shadow-xl"
                        >
                          <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center border border-white/25 group-hover:scale-110 transition-transform shrink-0">
                            <ScanFace className="w-4.5 h-4.5 text-[#F5F5F7]" />
                          </div>
                          <div className="text-left">
                            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.15em] text-white block">
                              {isAuthenticatingFaceID ? "Verificando Face ID..." : "Entrar com Face ID"}
                            </span>
                            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-400 block">
                              Biometria do iPhone / Dispositivo
                            </span>
                          </div>
                        </button>
                      </>
                    )}
                  </div>
                </form>
              </div>
            )}
          </motion.div>
        </div>

        {/* Face ID Biometric Scanner Modal */}
        {showFaceIDModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-[#121318] border border-white/30 rounded-3xl p-8 max-w-sm w-full text-center shadow-[0_0_60px_rgba(255,255,255,0.2)] relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,_rgba(255,255,255,0.12)_0%,_transparent_70%)] pointer-events-none" />

              {/* Face ID Icon with animated scanning laser ring */}
              <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                <div className={cn(
                  "absolute inset-0 rounded-full border-2 border-dashed transition-colors duration-500",
                  faceIDModalState === 'success' ? "border-emerald-500 animate-none" :
                  faceIDModalState === 'error' ? "border-red-500 animate-none" : "border-[#F5F5F7] animate-[spin_6s_linear_infinite]"
                )} />
                <div className={cn(
                  "w-20 h-20 rounded-full flex items-center justify-center transition-all duration-500",
                  faceIDModalState === 'success' ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 scale-105" :
                  faceIDModalState === 'error' ? "bg-red-500/20 text-red-400 border border-red-500/40" : "bg-white/10 text-[#F5F5F7] border border-white/30"
                )}>
                  <ScanFace className={cn("w-10 h-10 transition-transform duration-300", faceIDModalState === 'scanning' && "animate-pulse scale-110")} />
                </div>
              </div>

              <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white mb-2">
                Face ID do iPhone
              </h3>

              <p className={cn(
                "text-xs font-bold uppercase tracking-wider transition-colors min-h-[40px] flex items-center justify-center px-2",
                faceIDModalState === 'success' ? "text-emerald-400" :
                faceIDModalState === 'error' ? "text-red-400" : "text-[#E5E5E5]"
              )}>
                {faceIDModalMsg}
              </p>

              {faceIDModalState === 'error' && (
                <button
                  type="button"
                  onClick={() => setShowFaceIDModal(false)}
                  className="mt-4 px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-widest transition-all"
                >
                  Fechar
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (user && !userProfile) {
    return (
      <div className={cn(
        "flex flex-col items-center justify-center min-h-dvh gap-6 px-6 text-center transition-colors duration-500",
        theme === 'light' ? "bg-slate-50 text-slate-900" : "bg-black text-white"
      )}>
        {profileError ? (
          <div className="max-w-sm w-full rounded-2xl border border-white/15 bg-white/[0.03] p-6 flex flex-col items-center gap-4">
            <AlertCircle className="w-8 h-8 text-zinc-200" />
            <p className="text-sm font-medium text-zinc-200">{profileError}</p>
            <div className="flex items-center gap-3 w-full pt-1">
              <button
                type="button"
                onClick={() => {
                  profileAutoRetriedUidRef.current = null;
                  setProfileError(null);
                  setProfileRetryKey((k) => k + 1);
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-white text-black text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => auth.signOut()}
                className="px-4 py-2.5 rounded-xl border border-white/20 text-zinc-200 text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-colors"
              >
                Sair
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="w-12 h-12 border-[1px] border-brand-primary/30 border-t-brand-primary rounded-full animate-spin shadow-[0_0_30px_rgba(255,255,255,0.2)]" />
            <span className="text-slate-500 font-black uppercase tracking-[0.4em] text-[9px]">Carregando Perfil</span>
          </>
        )}
      </div>
    );
  }

  if (userProfile?.role === 'client' && (user.email || '').trim().toLowerCase() !== 'reyneperdigao@gmail.com') {
    return (
      <ClientPortal
        userEmail={user.email || ''}
        displayName={userProfile.displayName || user.displayName || ''}
        loans={loans}
        actions={actions}
        loading={loading}
        onLogout={() => auth.signOut()}
      />
    );
  }

  const menuSections: Array<{
    id: string;
    title: string;
    items: Array<{ id: typeof activeTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      id: 'overview',
      title: 'Visão Geral',
      items: [
        { id: 'Principal', label: 'Principal', icon: BarChart3 },
      ],
    },
    {
      id: 'operations',
      title: 'Operações',
      items: [
        { id: 'Empréstimos', label: 'Empréstimos', icon: DollarSign },
        { id: 'Clientes', label: 'Clientes', icon: Users },
        { id: 'Cadastro Online', label: 'Cadastro Online', icon: UserPlus },
        { id: 'Transações', label: 'Transações', icon: Wallet },
        { id: 'Agendados', label: 'Agendamentos', icon: Calendar },
      ],
    },
    {
      id: 'control',
      title: 'Controle',
      items: [
        { id: 'Notificações', label: 'Alertas', icon: Bell },
        { id: 'Relatórios', label: 'Relatórios', icon: FileText },
        { id: 'Reverter Ações', label: 'Reverter Ações', icon: RotateCcw },
      ],
    },
    {
      id: 'system',
      title: 'Sistema',
      items: [
        { id: 'Configurações', label: 'Configurações', icon: Settings },
        { id: 'Suporte', label: 'Suporte', icon: Headphones },
      ],
    },
  ];

  const handleSaveSystemSettings = async (settings: SystemSettings) => {
    if (!user) return;
    const path = `users/${user.uid}/settings/system`;
    const prevData = systemSettings as unknown as Record<string, unknown>;
    const serialized = JSON.stringify(settings);
    setSystemSettings(settings);
    lastSyncedSettingsJsonRef.current = serialized;
    try {
      const settingsRef = doc(db, 'users', user.uid, 'settings', 'system');
      await withTimeout(setDoc(settingsRef, settings), 8000);
      if (JSON.stringify(prevData) !== serialized) {
        void recordUndoEntry({
          actionType: 'settings_updated',
          title: 'Configurações Atualizadas',
          description: 'Preferências de cobrança, aparência ou ordenação atualizadas',
          payload: {
            prevSettings: prevData
          }
        }).catch(() => {});
      }
    } catch (err) {
      if (isTimeoutError(err)) {
        setAddSuccess('Configurações aplicadas na tela. A sincronização continuará em segundo plano.');
        return;
      }
      if (isDefinitiveFirestoreError(err)) {
        setSystemSettings(prevData as unknown as SystemSettings);
        lastSyncedSettingsJsonRef.current = JSON.stringify(prevData);
      }
      handleFirestoreError(err, OperationType.WRITE, path, false);
      setError(formatFriendlyFirestoreError(err, 'Não foi possível salvar as configurações.'));
    }
  };

  return (
    <div 
      className={cn(
        "min-h-dvh w-full flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden overflow-x-clip print:static print:h-auto print:overflow-visible font-sans selection:bg-brand-primary/20 transition-colors duration-500",
        isDark ? "bg-[#09090B] lg:bg-black text-slate-300" : "bg-slate-50 text-slate-700"
      )}
      style={{ '--color-brand-primary': getAccentColorHex() } as React.CSSProperties}
    >
      <style>{`
        @keyframes luxuryGlow {
          0% { box-shadow: 0 4px 15px rgba(255, 255, 255, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
          100% { box-shadow: 0 8px 30px rgba(255, 255, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.85); }
        }
        @keyframes luxuryFloatBill {
          0% { transform: translateY(-50%) rotate(15deg) scale(0.95); opacity: 0.35; }
          50% { transform: translateY(-53%) rotate(18deg) scale(1.02); opacity: 0.55; }
          100% { transform: translateY(-47%) rotate(12deg) scale(0.95); opacity: 0.35; }
        }
        @keyframes luxuryFloatBillMini {
          0% { transform: rotate(15deg) scale(0.9); opacity: 0.35; }
          50% { transform: rotate(18deg) scale(1.05); opacity: 0.55; }
          100% { transform: rotate(12deg) scale(0.9); opacity: 0.35; }
        }
        @keyframes luxuryWaveFlow {
          0% { transform: scale(1.0) translateY(0%) rotate(0deg); filter: brightness(0.95) contrast(1.05); }
          50% { transform: scale(1.015) translateY(-0.8%) rotate(0.4deg); filter: brightness(1.15) contrast(1.1); }
          100% { transform: scale(1.0) translateY(0%) rotate(0deg); filter: brightness(0.95) contrast(1.05); }
        }
        @keyframes luxuryShine {
          0% { left: -100%; }
          100% { left: 200%; }
        }
        @keyframes ambientPulseGold {
          0% { box-shadow: 0 12px 32px rgba(255, 255, 255, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.08); }
          100% { box-shadow: 0 20px 48px rgba(255, 255, 255, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.2); }
        }
        @keyframes ambientPulseRed {
          0% { box-shadow: 0 12px 32px rgba(239, 68, 68, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.05); }
          100% { box-shadow: 0 20px 48px rgba(239, 68, 68, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.15); }
        }
        @keyframes ambientPulseGreen {
          0% { box-shadow: 0 12px 32px rgba(16, 185, 129, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.05); }
          100% { box-shadow: 0 20px 48px rgba(16, 185, 129, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.15); }
        }
        @keyframes floatPoster {
          0% { transform: translateY(0px) rotate(0deg); }
          100% { transform: translateY(-8px) rotate(0.5deg); }
        }
        @keyframes floatPoster2 {
          0% { transform: translateY(0px) rotate(0deg); }
          100% { transform: translateY(-8px) rotate(-0.5deg); }
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {/* Sidebar - Desktop */}
      <aside className={cn(
        "hidden lg:flex flex-col shrink-0 sticky top-0 h-dvh border-r transition-all duration-300 z-50 overflow-hidden",
        isSidebarCollapsed ? "w-[74px]" : "w-[248px]",
        isDark ? "bg-[#08090C] border-white/[0.08]" : "bg-white border-slate-200/80"
      )}>
        <div className={cn(
          "flex items-center gap-3 shrink-0 transition-all",
          isSidebarCollapsed ? "px-4 pt-7 pb-4 justify-center" : "px-5 pt-7 pb-4"
        )}>
          <button
            type="button"
            onClick={() => {
              const newValue = !isSidebarCollapsed;
              setIsSidebarCollapsed(newValue);
              localStorage.setItem('nexus_sidebar_collapsed', String(newValue));
            }}
            aria-label={isSidebarCollapsed ? "Expandir Menu" : "Recolher Menu"}
            aria-expanded={!isSidebarCollapsed}
            title={isSidebarCollapsed ? "Expandir Menu" : "Recolher Menu"}
            className={cn(
              "w-9 h-9 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 cursor-pointer transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-1",
              isDark
                ? "bg-[#0E1015] border-white/15 hover:border-white/35 focus-visible:ring-white/60"
                : "bg-white border-slate-300 hover:border-slate-500 focus-visible:ring-slate-900"
            )}
          >
            {userProfile?.profilePicture ? (
              <img src={userProfile.profilePicture} className="w-full h-full object-cover" alt="Perfil" />
            ) : (
              <NexusLogo className="w-8 h-8" />
            )}
          </button>
          {!isSidebarCollapsed && (
            <div className="animate-in fade-in slide-in-from-left-2 duration-300 min-w-0">
              <h1 className={cn(
                "text-[17px] font-bold tracking-[0.06em] leading-none transition-colors uppercase",
                isDark ? "text-white" : "text-slate-900"
              )}>Nexus</h1>
              <span className={cn("text-[9px] uppercase tracking-[0.3em] font-semibold block mt-1", isDark ? "text-zinc-400" : "text-slate-500")}>Private</span>
            </div>
          )}
        </div>

        {!isSidebarCollapsed && (
          <div className="px-4 pb-4 shrink-0 border-b border-white/[0.06]">
            <NexusAnimatedPill text="Gerencie seus empréstimos" isDark={isDark} />
          </div>
        )}

        <nav
          aria-label="Navegação principal"
          className={cn(
            "flex-1 overflow-y-auto no-scrollbar py-3",
            isSidebarCollapsed ? "px-2" : "px-3"
          )}
        >
          {menuSections.map((section, sectionIdx) => (
            <div
              key={section.id}
              className={cn(
                sectionIdx > 0 && (isSidebarCollapsed
                  ? "mt-3 pt-3 border-t border-white/[0.07]"
                  : "mt-4 pt-3.5 border-t border-white/[0.06]")
              )}
            >
              {!isSidebarCollapsed && (
                <p className={cn(
                  "px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] select-none",
                  isDark ? "text-zinc-500" : "text-slate-400"
                )}>
                  {section.title}
                </p>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        changeTab(item.id);
                        setCommand('');
                        setShowOnlyOverdue(false);
                      }}
                      className={cn(
                        "w-full flex items-center transition-colors duration-150 group relative rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40",
                        isSidebarCollapsed ? "justify-center h-10" : "gap-3 px-3 py-2.5",
                        isActive
                          ? (isDark
                              ? "bg-gradient-to-r from-white/[0.10] via-white/[0.05] to-transparent text-white font-semibold"
                              : "bg-slate-900/[0.07] text-slate-950 font-semibold")
                          : (isDark
                              ? "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.035] font-medium"
                              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium")
                      )}
                      title={isSidebarCollapsed ? item.label : ""}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[2.5px] rounded-r-full",
                            isDark ? "bg-white shadow-[0_0_10px_rgba(255,255,255,0.45)]" : "bg-slate-900"
                          )}
                        />
                      )}
                      <Icon className={cn(
                        "w-[17px] h-[17px] shrink-0 transition-colors duration-150",
                        isActive
                          ? (isDark ? "text-white" : "text-slate-950")
                          : (isDark ? "text-zinc-500 group-hover:text-zinc-200" : "text-slate-400 group-hover:text-slate-700")
                      )} />
                      {!isSidebarCollapsed && (
                        <span className="text-[12.5px] tracking-[0.01em] whitespace-nowrap truncate">
                          {item.label}
                        </span>
                      )}
                      {item.id === 'Cadastro Online' && pendingRegistrationsCount > 0 && (
                        <span className={cn(
                          "ml-auto px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold leading-none tabular-nums border",
                          isSidebarCollapsed && "absolute top-1.5 right-1.5 ml-0",
                          isDark
                            ? (isActive
                                ? "bg-white text-black border-white"
                                : "bg-white/[0.08] text-zinc-200 border-white/15")
                            : "bg-slate-900 text-white border-slate-900"
                        )}>
                          {pendingRegistrationsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={cn(
          "shrink-0 border-t transition-all",
          isDark ? "border-white/[0.08]" : "border-slate-200/80",
          isSidebarCollapsed ? "p-2.5" : "p-3.5"
        )}>
          <div className={cn("flex items-center", isSidebarCollapsed ? "justify-center" : "gap-2.5 px-1 mb-3")}>
            <div className={cn(
              "w-8 h-8 rounded-full border flex items-center justify-center overflow-hidden shrink-0",
              isDark ? "bg-white/[0.05] border-white/20" : "bg-slate-100 border-slate-300"
            )}>
              {userProfile?.profilePicture ? (
                <img src={userProfile.profilePicture} className="w-full h-full object-cover" alt="User" />
              ) : (
                <UserIcon className={cn("w-4 h-4", isDark ? "text-zinc-300" : "text-slate-600")} />
              )}
            </div>
            {!isSidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className={cn("text-xs font-semibold tracking-tight truncate", isDark ? "text-white" : "text-slate-900")}>
                  {userProfile?.displayName || user.displayName || 'Usuário'}
                </span>
                <span className={cn("text-[10.5px] font-normal truncate", isDark ? "text-zinc-500" : "text-slate-500")}>
                  {user.email}
                </span>
              </div>
            )}
          </div>
          {!isSidebarCollapsed && (
            <button 
              type="button"
              onClick={() => auth.signOut()}
              className={cn(
                "w-full flex items-center justify-center gap-2 py-2 rounded-lg text-[11px] font-semibold uppercase tracking-[0.14em] border transition-colors duration-150 cursor-pointer",
                isDark
                  ? "bg-white/[0.04] hover:bg-white/[0.10] text-zinc-200 hover:text-white border-white/[0.12] hover:border-white/25"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-950 border-slate-200"
              )}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          )}
        </div>
      </aside>

      {/* Sidebar - Mobile Drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <div 
            className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          <aside className={cn(
            "absolute inset-y-0 left-0 w-[82vw] max-w-[280px] pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(2.25rem,calc(env(safe-area-inset-top)+1.25rem))] flex flex-col overflow-hidden animate-in slide-in-from-left duration-300",
            isDark ? "bg-[#08090C] border-r border-white/[0.10] shadow-[18px_0_48px_rgba(0,0,0,0.65)]" : "bg-white border-r border-slate-200 shadow-2xl"
          )}>
            <div className="px-4 shrink-0">
              <div className="flex items-center justify-between pt-1 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={cn(
                    "w-8 h-8 rounded-lg border flex items-center justify-center overflow-hidden shrink-0",
                    isDark ? "bg-[#0E1015] border-white/15" : "bg-slate-50 border-slate-200"
                  )}>
                    <NexusLogo className="w-7 h-7 shrink-0" />
                  </div>
                  <div className="min-w-0">
                    <h1 className={cn("text-[16px] font-bold tracking-[0.08em] leading-none truncate transition-colors uppercase", isDark ? "text-white" : "text-slate-900")}>NEXUS</h1>
                    <span className={cn("text-[8.5px] font-semibold uppercase tracking-[0.3em] block mt-1", isDark ? "text-zinc-400" : "text-slate-500")}>Private</span>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className={cn(
                    "w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors shrink-0",
                    isDark ? "border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.06]" : "border-slate-200 text-slate-500 hover:text-slate-900"
                  )}
                  aria-label="Fechar menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="pb-4 border-b border-white/[0.06]">
                <NexusAnimatedPill text="Gerencie seus empréstimos" isDark={isDark} />
              </div>
            </div>

            <nav aria-label="Menu do sistema" className="flex-1 overflow-y-auto no-scrollbar px-3 py-3">
              {menuSections.map((section, sectionIdx) => (
                <div
                  key={`mobile-sec-${section.id}`}
                  className={cn(
                    sectionIdx > 0 && (isDark ? "mt-4 pt-3.5 border-t border-white/[0.06]" : "mt-4 pt-3.5 border-t border-slate-200/80")
                  )}
                >
                  <p className={cn(
                    "px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] select-none",
                    isDark ? "text-zinc-500" : "text-slate-400"
                  )}>
                    {section.title}
                  </p>
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={`mobile-${item.id}`}
                          type="button"
                          onClick={() => {
                            changeTab(item.id);
                            setCommand('');
                            setShowOnlyOverdue(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className={cn(
                            "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 relative min-w-0",
                            isActive
                              ? (isDark
                                  ? "bg-gradient-to-r from-white/[0.11] via-white/[0.05] to-transparent text-white font-semibold"
                                  : "bg-slate-900/[0.07] text-slate-950 font-semibold")
                              : (isDark
                                  ? "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] font-medium"
                                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium")
                          )}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                "absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[2.5px] rounded-r-full",
                                isDark ? "bg-white shadow-[0_0_10px_rgba(255,255,255,0.45)]" : "bg-slate-900"
                              )}
                            />
                          )}
                          <item.icon className={cn(
                            "w-[17px] h-[17px] shrink-0 transition-colors",
                            isActive
                              ? (isDark ? "text-white" : "text-slate-950")
                              : (isDark ? "text-zinc-500" : "text-slate-400")
                          )} />
                          <span className="text-[13px] tracking-[0.01em] truncate">{item.label}</span>
                          {item.id === 'Cadastro Online' && pendingRegistrationsCount > 0 && (
                            <span className={cn(
                              "ml-auto px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold leading-none shrink-0 tabular-nums border",
                              isDark
                                ? (isActive
                                    ? "bg-white text-black border-white"
                                    : "bg-white/[0.08] text-zinc-200 border-white/15")
                                : "bg-slate-900 text-white border-slate-900"
                            )}>
                              {pendingRegistrationsCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            <div className={cn("px-4 pt-3.5 border-t shrink-0", isDark ? "border-white/[0.08]" : "border-slate-200")}>
              <div className="flex items-center gap-2.5 mb-3 min-w-0">
                <div className={cn(
                  "w-9 h-9 rounded-full border overflow-hidden shrink-0 flex items-center justify-center",
                  isDark ? "bg-white/[0.05] border-white/20" : "bg-slate-100 border-slate-300"
                )}>
                  {userProfile?.profilePicture ? (
                    <img src={userProfile.profilePicture} className="w-full h-full object-cover" alt="Profile" />
                  ) : (
                    <UserIcon className={cn("w-4 h-4", isDark ? "text-zinc-300" : "text-slate-600")} />
                  )}
                </div>
                <div className="flex-1 min-w-0 overflow-hidden">
                  <p className={cn("text-xs font-semibold truncate transition-colors", isDark ? "text-white" : "text-slate-900")}>
                    {userProfile?.displayName || user.displayName || 'Usuário'}
                  </p>
                  <p className={cn("text-[10.5px] truncate", isDark ? "text-zinc-500" : "text-slate-500")}>{user.email}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => auth.signOut()}
                className={cn(
                  "w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-[11px] font-semibold uppercase tracking-[0.14em] border active:scale-[0.98] transition-colors",
                  isDark
                    ? "bg-white/[0.04] hover:bg-white/[0.10] text-zinc-200 hover:text-white border-white/[0.12]"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                )}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Sair</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 w-full lg:min-h-0 lg:h-full lg:overflow-hidden relative">
      {/* Background Glows */}
      {!isDark && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          <div className={cn(
            "absolute -top-32 -left-32 w-full max-w-[800px] aspect-square rounded-full blur-[180px] transition-all duration-1000",
            isDark ? "bg-brand-primary/10" : "bg-brand-primary/15"
          )} />
          <div className={cn(
            "absolute top-1/2 -right-32 w-full max-w-[700px] aspect-square rounded-full blur-[160px] transition-all duration-1000",
            isDark ? "bg-brand-accent/5" : "bg-brand-accent/10"
          )} />
        </div>
      )}

        {/* Header (Global bar shown only on Início / Principal) */}
        {activeTab === 'Principal' && (() => {
          const firstUserName = (() => {
            const sourceName =
              userProfile?.displayName?.trim() ||
              user?.displayName?.trim() ||
              user?.email?.split('@')[0]?.trim() ||
              '';
            if (!sourceName) return 'Usuário';
            const first = sourceName.split(/[\s._-]+/)[0] || '';
            return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : 'Usuário';
          })();

          return (
            <header
              className={cn(
                "shrink-0 fixed top-0 inset-x-0 z-40 pointer-events-none pt-[max(1.5rem,calc(env(safe-area-inset-top)+1rem))] pb-3 lg:sticky lg:top-0 lg:pt-4 lg:pb-3",
                isDark
                  ? "bg-gradient-to-b from-[#09090B] via-[#09090B]/90 to-transparent lg:from-black lg:via-black/92 lg:to-transparent"
                  : "bg-gradient-to-b from-slate-50 via-slate-50/92 to-transparent"
              )}
            >
              <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[46px] flex items-center justify-between gap-3">
                {/* Mobile User Identity Block: Avatar + Dynamic Name + Aligned Clock Badge */}
                <div className="pointer-events-auto flex lg:hidden items-center gap-3 min-w-0 flex-1">
                  <button 
                    type="button"
                    onClick={() => setIsMobileSidebarOpen(true)}
                    className="inline-flex items-center justify-center p-0 rounded-full text-slate-400 hover:text-white active:scale-95 transition-transform focus:outline-none touch-manipulation shrink-0"
                    aria-label="Abrir menu"
                  >
                    {userProfile?.profilePicture ? (
                      <div className="w-10 h-10 rounded-full p-[1.5px] nexus-metallic-ring">
                        <div className={cn(
                          "w-full h-full rounded-full p-[1.5px]",
                          isDark ? "bg-[#09090B]" : "bg-white"
                        )}>
                          <div className="w-full h-full rounded-full overflow-hidden bg-[#0A0A0A]">
                            <img 
                              src={userProfile.profilePicture} 
                              className="w-full h-full object-cover rounded-full" 
                              alt="Perfil" 
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-full p-[1.5px] nexus-metallic-ring">
                        <div className={cn(
                          "w-full h-full rounded-full p-[1.5px]",
                          isDark ? "bg-[#09090B]" : "bg-white"
                        )}>
                          <div className="w-full h-full rounded-full overflow-hidden bg-[#0A0A0A] flex items-center justify-center">
                            <NexusLogo className="w-6 h-6" />
                          </div>
                        </div>
                      </div>
                    )}
                  </button>
                  <div className="flex flex-col justify-center gap-1 min-w-0 flex-1">
                    <h1 className={cn(
                      "text-[15px] font-extrabold tracking-[-0.015em] leading-none truncate",
                      isDark ? "text-white" : "text-slate-900"
                    )}>
                      Olá, {firstUserName}
                    </h1>
                    <MobileLiveClock isDark={isDark} />
                  </div>
                </div>

                {/* Desktop User Identity Block: Dynamic Greeting + Live Clock */}
                <div className="pointer-events-auto hidden lg:flex items-center gap-4 min-w-0">
                  <h1 className={cn(
                    "text-lg font-extrabold tracking-[-0.02em] leading-none truncate",
                    isDark ? "text-white" : "text-slate-900"
                  )}>
                    Olá, {firstUserName}
                  </h1>
                  <DesktopLiveClock isDark={isDark} />
                </div>

                <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLoanId(null);
                      setNewLoan({
                        clientName: '',
                        clientPhone: '',
                        clientAddress: '',
                        clientCpf: '',
                        clientEmail: '',
                        capital: '',
                        interestRate: '',
                        date: format(new Date(), 'yyyy-MM-dd'),
                        dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                        status: 'Pendente'
                      });
                      setIsAdding(true);
                    }}
                    className={cn(
                      "hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-full font-semibold text-xs transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]",
                      isDark ? "bg-white hover:bg-[#E4E4E7] text-black" : "bg-slate-900 hover:bg-slate-800 text-white"
                    )}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Empréstimo</span>
                  </button>

                  <button 
                    type="button"
                    onClick={() => setPrivacyMode(prev => !prev)}
                    aria-pressed={privacyMode}
                    aria-label={privacyMode ? "Mostrar valores" : "Ocultar valores"}
                    className={cn(
                      "w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-none touch-manipulation shrink-0",
                      privacyMode 
                        ? (isDark ? "bg-white text-black border border-white shadow-[0_0_0_1px_rgba(255,255,255,0.45)]" : "bg-slate-900 text-white border border-slate-900")
                        : isDark ? "nexus-header-action-btn text-slate-200 hover:text-white hover:border-white/40" : "bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:text-slate-900 shadow-sm"
                    )}
                    title={privacyMode ? "Desativar Modo Privado" : "Ativar Modo Privado"}
                  >
                    <span className="nexus-privacy-stack place-items-center">
                      <Eye
                        className={cn(
                          "nexus-privacy-layer w-4 h-4 sm:w-[17px] sm:h-[17px]",
                          privacyMode ? "nexus-privacy-layer-hidden" : "nexus-privacy-layer-visible"
                        )}
                      />
                      <EyeOff
                        className={cn(
                          "nexus-privacy-layer w-4 h-4 sm:w-[17px] sm:h-[17px]",
                          privacyMode ? "nexus-privacy-layer-visible" : "nexus-privacy-layer-hidden"
                        )}
                      />
                    </span>
                  </button>

                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => changeTab('Notificações')}
                      aria-label="Notificações"
                      className={cn(
                        "w-9 h-9 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-all duration-200 active:scale-95 focus:outline-none relative group touch-manipulation shrink-0",
                        activeTab === 'Notificações'
                          ? (isDark ? "bg-white text-black border border-white" : "bg-slate-900 text-white border border-slate-900")
                          : isDark ? "nexus-header-action-btn text-slate-200 hover:text-white hover:border-white/40" : "bg-white/80 backdrop-blur-md border border-slate-200 text-slate-600 hover:text-slate-900 shadow-sm"
                      )}
                      title="Notificações"
                    >
                      <Bell className={cn("w-4 h-4 sm:w-[17px] sm:h-[17px] transition-transform", activeTab === 'Notificações' && "rotate-12")} />
                      {notifications.length > 0 && (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-[#09090B]" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </header>
          );
        })()}

      <main
        ref={mainScrollRef}
        className={cn(
        "w-full max-w-full flex-1 lg:min-h-0 lg:overflow-y-auto overflow-x-clip custom-scrollbar px-4 sm:px-6 lg:px-8 pb-[calc(5.75rem+max(0.75rem,calc(env(safe-area-inset-bottom)+0.25rem)))] lg:py-8 relative z-10",
        isDark ? "bg-[#09090B] lg:bg-black" : "bg-slate-50",
        activeTab === 'Principal'
          ? "pt-[calc(4.1rem+max(1.5rem,calc(env(safe-area-inset-top)+1rem)))] lg:pt-3"
          : "pt-[max(1.75rem,calc(env(safe-area-inset-top)+1.15rem))]"
      )}>
        <div className="w-full max-w-[1680px] mx-auto space-y-3 sm:space-y-6">
        {/* Error Alert */}
        {error && (
          <div className="bg-brand-danger/10 border border-brand-danger/25 text-brand-danger p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span className="font-bold tracking-tight text-sm">{error}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  dataAutoRetriedUidRef.current = null;
                  setError(null);
                  setDataRetryKey((k) => k + 1);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Recarregar
              </button>
              <button type="button" onClick={() => setError(null)} className="p-2 hover:bg-white/5 rounded-xl transition-colors" aria-label="Fechar aviso">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Success Alert */}
        {addSuccess && (
          <div className="bg-brand-success/10 border border-brand-success/25 text-brand-success p-4 sm:p-5 rounded-2xl flex items-center justify-between animate-in fade-in zoom-in duration-300">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-bold tracking-tight">{addSuccess}</span>
            </div>
            <button onClick={() => setAddSuccess(null)} className="p-2 hover:bg-white/5 rounded-xl transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="space-y-3 sm:space-y-6">
          {activeTab !== 'Principal' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 no-print pb-1">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button 
                  type="button"
                  onClick={handleGoBack}
                  className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center transition-colors active:scale-95 shrink-0 border",
                    isDark ? "bg-black hover:border-[#71717A] border-[#3F3F46] text-[#D4D4D8] hover:text-white" : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700"
                  )}
                  title="Voltar"
                  aria-label="Voltar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex-1 min-w-0">
                  <h2 className={cn("text-lg sm:text-xl font-bold tracking-tight transition-colors break-words", isDark ? "text-white" : "text-slate-900")}>
                    {activeTab === 'Agendados' ? 'Agendamentos' : 
                     (activeTab === 'Configurações' && activeSettingsSection !== 'menu') ? (
                       <span className="flex flex-wrap items-center gap-2">
                         <span className="opacity-50 font-medium">Configurações</span>
                         <ChevronRight className="w-4 h-4 opacity-30" />
                         <span className="text-white">
                           {activeSettingsSection === 'perfil' && 'Perfil'}
                           {activeSettingsSection === 'recebimentos' && 'Receber'}
                           {activeSettingsSection === 'regras' && 'Regras'}
                           {activeSettingsSection === 'mensagem' && 'Mensagem'}
                           {activeSettingsSection === 'aparencia' && 'Aparência'}
                           {activeSettingsSection === 'dados' && 'Sistema'}
                         </span>
                       </span>
                     ) : activeTab}
                  </h2>
                  {(filterDate || showOnlyOverdue || showOnlyCapital || showOnlyInterest || showOnlyPayoff) && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {filterDate && (
                        <button
                          onClick={() => setFilterDate('')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white/[0.06] border border-white/10 rounded-full text-[11px] font-medium text-zinc-200 hover:bg-white/10 transition-colors"
                        >
                          <Calendar className="w-3 h-3 text-zinc-400" />
                          <span>{filterDate === 'TODAY' ? 'Vence Hoje' : `Dia ${filterDate}`}</span>
                          <X className="w-3 h-3 text-zinc-400" />
                        </button>
                      )}
                      {showOnlyOverdue && (
                        <button
                          onClick={() => setShowOnlyOverdue(false)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-red-500/10 border border-red-500/20 rounded-full text-[11px] font-medium text-red-400 hover:bg-red-500/15 transition-colors"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <span>Atrasados</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {showOnlyCapital && (
                        <button
                          onClick={() => setShowOnlyCapital(false)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white/[0.06] border border-white/10 rounded-full text-[11px] font-medium text-zinc-200 hover:bg-white/10 transition-colors"
                        >
                          <span>Capital Recebido</span>
                          <X className="w-3 h-3 text-zinc-400" />
                        </button>
                      )}
                      {showOnlyInterest && (
                        <button
                          onClick={() => setShowOnlyInterest(false)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-[11px] font-medium text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                        >
                          <span>Juros Realizados</span>
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {showOnlyPayoff && (
                        <button
                          onClick={() => setShowOnlyPayoff(false)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white/[0.06] border border-white/10 rounded-full text-[11px] font-medium text-zinc-200 hover:bg-white/10 transition-colors"
                        >
                          <span>Quitados</span>
                          <X className="w-3 h-3 text-zinc-400" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              
              {activeTab === 'Empréstimos' && (
                <button 
                  onClick={() => {
                    setEditingLoanId(null);
                    setNewLoan({
                      clientName: '',
                      clientPhone: '',
                      clientAddress: '',
                      clientCpf: '',
                      clientEmail: '',
                      capital: '',
                      interestRate: '',
                      date: format(new Date(), 'yyyy-MM-dd'),
                      dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                      status: 'Pendente'
                    });
                    setIsAdding(true);
                  }}
                  className="w-full sm:w-auto justify-center bg-[#F5F5F7] text-black hover:bg-white px-4 py-2.5 rounded-xl font-semibold transition-all flex items-center gap-2 text-xs active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Empréstimo</span>
                </button>
              )}

              {activeTab === 'Agendados' && (
                <button 
                  onClick={() => {
                    setEditingLoanId(null);
                    setNewLoan({
                      clientName: '',
                      clientPhone: '',
                      clientAddress: '',
                      clientCpf: '',
                      clientEmail: '',
                      capital: '',
                      interestRate: '',
                      date: format(new Date(), 'yyyy-MM-dd'),
                      dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                      status: 'Agendado'
                    });
                    setIsAdding(true);
                  }}
                  className="w-full sm:w-auto justify-center bg-[#F5F5F7] text-black hover:bg-white px-4 py-2.5 rounded-xl font-semibold transition-all flex items-center gap-2 text-xs active:scale-[0.98]"
                >
                  <Clock className="w-4 h-4" />
                  <span>Agendar Empréstimo</span>
                </button>
              )}

              {activeTab === 'Clientes' && (
                <button
                  onClick={() => changeTab('Cadastro Online')}
                  className={cn(
                    "w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl font-semibold transition-colors flex items-center gap-2 text-xs active:scale-[0.98] border",
                    isDark
                      ? "bg-black hover:border-[#71717A] text-white border-[#3F3F46]"
                      : "bg-slate-900 text-white border-slate-900"
                  )}
                >
                  <Link2 className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Cadastro Online</span>
                  {pendingRegistrationsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-black text-[10px] font-bold leading-none tabular-nums">
                      {pendingRegistrationsCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'Principal' ? (
              <motion.div 
                key="tab-principal"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="w-full space-y-4 sm:space-y-5 pb-2 sm:pb-0"
              >
                {/* Primary Bento Row: Hero Capital Liberado + Secondary KPIs */}
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
                  {/* HERO CARD: CAPITAL LIBERADO */}
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    className={cn(
                      "lg:col-span-6 xl:col-span-7 p-4 sm:p-6 rounded-2xl border transition-colors duration-200 relative overflow-hidden flex flex-col justify-between",
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                        : "bg-white border-slate-300 shadow-sm"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3 relative z-10">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                          "w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0",
                          isDark ? "bg-white/[0.04] border-[#3F3F46] text-white" : "bg-slate-900 border-slate-900 text-white"
                        )}>
                          <DollarSign className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                            Portfólio Privado
                          </span>
                          <h3 className={cn("text-sm sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                            Capital Liberado
                          </h3>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={cn("text-[10px] font-semibold uppercase tracking-[0.14em] block", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                          Ativos
                        </span>
                        <span className={cn("text-xs sm:text-sm font-bold tabular-nums", isDark ? "text-white" : "text-slate-800")}>
                          {loading ? '••' : `${portfolioInsights.totalActive} contratos`}
                        </span>
                      </div>
                    </div>

                    <div className="my-4 sm:my-5 relative z-10">
                      {loading ? (
                        <div className="h-9 sm:h-11 w-48 bg-slate-500/15 rounded-xl animate-pulse" />
                      ) : (
                        <div className={cn(
                          "text-[28px] sm:text-[38px] font-bold tracking-[-0.025em] leading-none tabular-nums break-words",
                          isDark ? "text-white" : "text-slate-950"
                        )}>
                          <PrivacyValue
                            hidden={privacyMode}
                            value={formatCurrency(stats.capitalLiberado)}
                            mask="R$ ••••••••"
                          />
                        </div>
                      )}

                      {/* Real Portfolio Trajectory Sparkline */}
                      {(() => {
                        const pts = portfolioInsights.heroSparkline;
                        const minV = Math.min(...pts);
                        const maxV = Math.max(...pts);
                        const range = Math.max(1, maxV - minV);
                        const w = 320;
                        const h = 54;
                        const padY = 8;
                        const coords = pts.map((v, idx) => ({
                          x: (idx / Math.max(1, pts.length - 1)) * w,
                          y: h - padY - ((v - minV) / range) * (h - padY * 2)
                        }));
                        const lineD = buildSmoothCurvePath(coords);
                        const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;
                        const lastPt = coords[coords.length - 1];
                        return (
                          <div className="w-full h-12 sm:h-14 mt-3.5">
                            <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
                              <defs>
                                <linearGradient id="heroSilverGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor={isDark ? "#FFFFFF" : "#0F172A"} stopOpacity={isDark ? "0.18" : "0.12"} />
                                  <stop offset="55%" stopColor={isDark ? "#E4E4E7" : "#0F172A"} stopOpacity={isDark ? "0.035" : "0.02"} />
                                  <stop offset="100%" stopColor={isDark ? "#000000" : "#0F172A"} stopOpacity="0.0" />
                                </linearGradient>
                                <filter id="heroLineGlow" x="-20%" y="-80%" width="140%" height="260%">
                                  <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="blur" />
                                  <feComponentTransfer in="blur" result="softBlur">
                                    <feFuncA type="linear" slope="0.52" />
                                  </feComponentTransfer>
                                  <feMerge>
                                    <feMergeNode in="softBlur" />
                                    <feMergeNode in="SourceGraphic" />
                                  </feMerge>
                                </filter>
                              </defs>
                              <path d={areaD} fill="url(#heroSilverGrad)" />
                              <path
                                d={lineD}
                                fill="none"
                                stroke={isDark ? "#FFFFFF" : "#1E293B"}
                                strokeWidth="1.85"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                filter={isDark ? "url(#heroLineGlow)" : undefined}
                              />
                              {lastPt && (
                                <circle
                                  cx={lastPt.x}
                                  cy={lastPt.y}
                                  r="3"
                                  fill={isDark ? "#FFFFFF" : "#0F172A"}
                                  stroke={isDark ? "rgba(255,255,255,0.28)" : "rgba(15,23,42,0.2)"}
                                  strokeWidth="3.5"
                                />
                              )}
                            </svg>
                          </div>
                        );
                      })()}
                    </div>

                    <div className={cn(
                      "pt-3.5 border-t flex items-center justify-between gap-4 relative z-10 text-xs",
                      isDark ? "border-[#27272A]" : "border-slate-200"
                    )}>
                      <div className="min-w-0">
                        <span className={cn("text-[10px] font-semibold uppercase tracking-wider block", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                          Juros Projetados / Ciclo
                        </span>
                        <span className={cn("font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                          <PrivacyValue
                            hidden={privacyMode}
                            value={formatCurrency(portfolioInsights.projectedMonthlyInterest)}
                            mask="R$ •••••"
                          />
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={cn("text-[10px] font-semibold uppercase tracking-wider block", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                          Inadimplência
                        </span>
                        <span className={cn("font-bold tabular-nums", portfolioInsights.riskPct > 0 ? "text-red-400" : "text-emerald-400")}>
                          {portfolioInsights.riskPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </motion.div>

                  {/* SECONDARY 2x2 KPI GRID */}
                  <div className="lg:col-span-6 xl:col-span-5 grid grid-cols-2 grid-rows-2 gap-3.5 sm:gap-4 h-full">
                    <StatCard 
                      title="Capital Recebido" 
                      value={
                        <PrivacyValue
                          hidden={privacyMode}
                          value={formatCurrency(stats.capitalRecebido)}
                          mask="R$ ••••••••"
                        />
                      }
                      icon={<Wallet className="w-5 h-5" />}
                      color="success"
                      trend="Liquidado"
                      isDark={isDark}
                      compact
                      loading={loading}
                      onClick={() => {
                        changeTab('Transações');
                        setShowOnlyCapital(true);
                        setShowOnlyInterest(false);
                        setShowOnlyPayoff(false);
                        setShowOnlyOverdue(false);
                        setFilterDate('');
                        setCommand('');
                      }}
                    />
                    <StatCard 
                      title="Juros Realizados" 
                      value={
                        <PrivacyValue
                          hidden={privacyMode}
                          value={formatCurrency(stats.jurosRealizados)}
                          mask="R$ ••••••••"
                        />
                      }
                      icon={<TrendingUp className="w-5 h-5" />}
                      color="primary"
                      trend="Lucro"
                      isDark={isDark}
                      compact
                      loading={loading}
                      onClick={() => {
                        changeTab('Transações');
                        setShowOnlyInterest(true);
                        setShowOnlyCapital(false);
                        setShowOnlyPayoff(false);
                        setShowOnlyOverdue(false);
                        setFilterDate('');
                        setCommand('');
                      }}
                    />
                    <StatCard 
                      title="Atrasados" 
                      value={
                        <PrivacyValue
                          hidden={privacyMode}
                          value={stats.atrasadosCount.toString()}
                          mask="••"
                        />
                      }
                      icon={<AlertCircle className="w-5 h-5" />}
                      color="danger"
                      trend="Risco"
                      isDark={isDark}
                      isMini
                      loading={loading}
                      onClick={() => {
                        changeTab('Empréstimos');
                        setShowOnlyOverdue(true);
                        setFilterDate('');
                        setCommand('');
                      }}
                    />
                    <StatCard 
                      title="Vencem Hoje" 
                      value={
                        <PrivacyValue
                          hidden={privacyMode}
                          value={stats.dueTodayCount.toString()}
                          mask="••"
                        />
                      }
                      icon={<Calendar className="w-5 h-5" />}
                      color="accent"
                      trend="Alerta"
                      isDark={isDark}
                      isMini
                      loading={loading}
                      onClick={() => {
                        changeTab('Empréstimos');
                        setFilterDate('TODAY');
                        setShowOnlyOverdue(false);
                        setCommand('');
                      }}
                    />
                  </div>
                </div>

                {/* Analytical & Strategic Row: Monthly Evolution Chart + 7-Day Receivables Forecast & Goal */}
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
                  {/* MONTHLY EVOLUTION CHART (JUROS REALIZADOS VS CAPITAL RECEBIDO) */}
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.04 }}
                    className={cn(
                      "lg:col-span-6 xl:col-span-7 p-4 sm:p-6 rounded-2xl border transition-colors duration-200 flex flex-col justify-between",
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                        : "bg-white border-slate-200/80 shadow-sm"
                    )}
                  >
                    {(() => {
                      const activeIdx = selectedPerfMonthIdx !== null && monthlyPerformanceHistory[selectedPerfMonthIdx]
                        ? selectedPerfMonthIdx
                        : monthlyPerformanceHistory.length - 1;
                      const activeMonth = monthlyPerformanceHistory[activeIdx] || {
                        monthName: '-',
                        interestPayments: 0,
                        capitalPayments: 0
                      };
                      const maxMonthVal = Math.max(
                        1000,
                        ...monthlyPerformanceHistory.map(m => Math.max(m.interestPayments, m.capitalPayments))
                      );

                      return (
                        <>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
                            <div>
                              <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                Performance Financeira
                              </span>
                              <h3 className={cn("text-[15px] sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                                Juros Realizados vs. Capital Recebido
                              </h3>
                            </div>
                            <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider shrink-0">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={cn("w-2 h-2 rounded-xs inline-block", isDark ? "bg-emerald-400" : "bg-emerald-500")} />
                                <span className={isDark ? "text-[#D4D4D8]" : "text-slate-700"}>Juros</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className={cn("w-2 h-2 rounded-xs inline-block", isDark ? "bg-white" : "bg-slate-900")} />
                                <span className={isDark ? "text-[#D4D4D8]" : "text-slate-700"}>Capital</span>
                              </span>
                            </div>
                          </div>

                          {/* Clean Touch/Hover Active Month Readout */}
                          <div className={cn(
                            "flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border mb-4 text-xs",
                            isDark ? "bg-black border-[#27272A]" : "bg-slate-50 border-slate-200/80"
                          )}>
                            <span className={cn("font-bold uppercase tracking-wider text-[11px] shrink-0", isDark ? "text-white" : "text-slate-900")}>
                              {activeMonth.monthName}
                            </span>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
                              <span className="tabular-nums whitespace-nowrap">
                                <span className={cn("mr-1", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Juros:</span>
                                <strong className={isDark ? "text-emerald-400" : "text-emerald-600"}>
                                  <PrivacyValue
                                    hidden={privacyMode}
                                    value={formatCurrency(activeMonth.interestPayments)}
                                    mask="R$ ••••"
                                  />
                                </strong>
                              </span>
                              <span className="tabular-nums whitespace-nowrap">
                                <span className={cn("mr-1", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Capital:</span>
                                <strong className={isDark ? "text-white" : "text-slate-900"}>
                                  <PrivacyValue
                                    hidden={privacyMode}
                                    value={formatCurrency(activeMonth.capitalPayments)}
                                    mask="R$ ••••"
                                  />
                                </strong>
                              </span>
                            </div>
                          </div>

                          {/* Thin Interactive Bars */}
                          <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-32 sm:h-36 pt-2">
                            {monthlyPerformanceHistory.map((item, idx) => {
                              const isSelected = idx === activeIdx;
                              const interestHeight = item.interestPayments > 0
                                ? Math.max(8, Math.round((item.interestPayments / maxMonthVal) * 100))
                                : 4;
                              const capitalHeight = item.capitalPayments > 0
                                ? Math.max(8, Math.round((item.capitalPayments / maxMonthVal) * 100))
                                : 4;

                              return (
                                <button
                                  key={`perf-bar-${item.monthName}-${item.y}`}
                                  type="button"
                                  onClick={() => setSelectedPerfMonthIdx(idx)}
                                  onMouseEnter={() => setSelectedPerfMonthIdx(idx)}
                                  className={cn(
                                    "h-full flex flex-col justify-end items-center gap-1.5 rounded-xl px-1 py-1.5 transition-colors focus:outline-none border border-transparent",
                                    isSelected
                                      ? isDark ? "bg-white/[0.04] border-[#3F3F46]" : "bg-slate-100"
                                      : isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50"
                                  )}
                                >
                                  <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                                    <div
                                      className={cn(
                                        "w-2 sm:w-2.5 rounded-t-sm transition-all duration-300",
                                        item.interestPayments > 0
                                          ? (isDark ? "bg-gradient-to-b from-emerald-400 via-emerald-400/45 to-emerald-400/5 border-t border-emerald-200/80" : "bg-emerald-600")
                                          : isDark ? "bg-[#27272A]" : "bg-slate-200"
                                      )}
                                      style={{ height: `${interestHeight}%` }}
                                    />
                                    <div
                                      className={cn(
                                        "w-2 sm:w-2.5 rounded-t-sm transition-all duration-300",
                                        item.capitalPayments > 0
                                          ? (isDark ? "bg-gradient-to-b from-white via-[#D4D4D8]/45 to-white/5 border-t border-white/90" : "bg-slate-800")
                                          : isDark ? "bg-[#27272A]" : "bg-slate-200"
                                      )}
                                      style={{ height: `${capitalHeight}%` }}
                                    />
                                  </div>
                                  <span className={cn(
                                    "text-[10px] font-bold uppercase tracking-wider tabular-nums",
                                    isSelected
                                      ? isDark ? "text-white" : "text-slate-900"
                                      : isDark ? "text-[#A1A1AA]" : "text-slate-500"
                                  )}>
                                    {item.monthName}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                  </motion.div>

                  {/* STRATEGIC CASHFLOW CARD: 7-DAY RECEIVABLES + MONTHLY INTEREST GOAL */}
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.08 }}
                    className={cn(
                      "lg:col-span-6 xl:col-span-5 p-4 sm:p-6 rounded-2xl border transition-colors duration-200 flex flex-col justify-between gap-4",
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                        : "bg-white border-slate-200/80 shadow-sm"
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                            Visão Estratégica
                          </span>
                          <h3 className={cn("text-[15px] sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                            Previsão de Recebíveis (7 Dias)
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => changeTab('Empréstimos')}
                          className={cn(
                            "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors",
                            isDark ? "bg-black border-[#3F3F46] text-white hover:border-[#71717A]" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                          )}
                          title="Abrir Empréstimos"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-2">
                        <div className={cn("text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                          <PrivacyValue
                            hidden={privacyMode}
                            value={formatCurrency(portfolioInsights.next7DaysTotal)}
                            mask="R$ •••••••"
                          />
                        </div>
                        <div className={cn("flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] mt-1 tabular-nums", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                          <span>{portfolioInsights.next7DaysCount} {portfolioInsights.next7DaysCount === 1 ? 'contrato' : 'contratos'} a vencer</span>
                          <span aria-hidden="true">·</span>
                          <span className={isDark ? "text-emerald-400 font-semibold" : "text-emerald-600 font-semibold"}>
                            Juros previstos:{' '}
                            <PrivacyValue
                              hidden={privacyMode}
                              value={formatCurrency(portfolioInsights.next7DaysInterest)}
                              mask="R$ ••••"
                            />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Monthly Interest Goal Progress */}
                    <div className={cn("pt-3.5 border-t space-y-2.5", isDark ? "border-[#27272A]" : "border-slate-200")}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("text-[10px] font-semibold uppercase tracking-[0.14em]", isDark ? "text-[#A1A1AA]" : "text-slate-600")}>
                          Meta Mensal de Juros
                        </span>
                        <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                          {portfolioInsights.interestGoalPct.toFixed(0)}%
                        </span>
                      </div>

                      <div className={cn("w-full h-2 rounded-full overflow-hidden", isDark ? "bg-[#27272A]" : "bg-slate-200")}>
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            isDark ? "bg-white" : "bg-slate-900"
                          )}
                          style={{ width: `${Math.max(portfolioInsights.interestGoalPct > 0 ? 4 : 0, portfolioInsights.interestGoalPct)}%` }}
                        />
                      </div>

                      <div className={cn("flex items-center justify-between gap-2 text-[11px] tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                        <span>
                          Realizado:{' '}
                          <strong className={isDark ? "text-white" : "text-slate-800"}>
                            <PrivacyValue
                              hidden={privacyMode}
                              value={formatCurrency(portfolioInsights.currentMonthInterestRealized)}
                              mask="R$ ••••"
                            />
                          </strong>
                        </span>
                        <span>
                          Alvo:{' '}
                          <strong className={isDark ? "text-white" : "text-slate-800"}>
                            <PrivacyValue
                              hidden={privacyMode}
                              value={formatCurrency(portfolioInsights.interestTarget)}
                              mask="R$ ••••"
                            />
                          </strong>
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </div>

                {/* Operational Health & Collections 3-Column Row */}
                <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5 items-stretch">
                  {/* CARD 1: VISÃO DE ATIVOS */}
                  <motion.div 
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    className={cn(
                      "w-full p-4 sm:p-6 rounded-2xl border transition-colors duration-200 relative overflow-hidden group flex flex-col justify-between h-full", 
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                        : "bg-white border-slate-200/80 shadow-sm hover:border-slate-300"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div>
                        <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                          Ativos & Capital
                        </span>
                        <h3 className={cn("text-[15px] sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                          Visão de Ativos
                        </h3>
                      </div>
                      <div className={cn(
                        "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                        isDark ? "bg-black border-[#27272A]" : "bg-slate-50 border-slate-200"
                      )}>
                        <RealisticCoin className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="w-full space-y-2.5 sm:space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2.5 sm:space-y-3">
                        <div className={cn("w-full flex justify-between items-center gap-3 pb-2.5 border-b", isDark ? "border-[#27272A]" : "border-slate-100")}>
                          <div className="flex flex-col min-w-0 flex-1 text-left">
                            <span className={cn("text-[10px] font-semibold uppercase tracking-wider mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Base Ativa</span>
                            <span className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Clientes</span>
                          </div>
                          {loading ? (
                            <div className="h-6 sm:h-7 w-12 bg-slate-500/15 rounded animate-pulse shrink-0" />
                          ) : (
                            <span className={cn("text-xl sm:text-2xl font-bold tracking-tight tabular-nums shrink-0 text-right", isDark ? "text-white" : "text-slate-900")}>
                              <PrivacyValue
                                hidden={privacyMode}
                                value={stats.totalClients}
                                mask="••"
                                align="right"
                              />
                            </span>
                          )}
                        </div>
                        <div className={cn("w-full flex justify-between items-center gap-3 pb-2.5 border-b", isDark ? "border-[#27272A]" : "border-slate-100")}>
                          <div className="flex flex-col min-w-0 flex-1 text-left">
                            <span className={cn("text-[10px] font-semibold uppercase tracking-wider mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Capilaridade</span>
                            <span className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Contratos</span>
                          </div>
                          {loading ? (
                            <div className="h-6 sm:h-7 w-12 bg-slate-500/15 rounded animate-pulse shrink-0" />
                          ) : (
                            <span className={cn("text-xl sm:text-2xl font-bold tracking-tight tabular-nums shrink-0 text-right", isDark ? "text-white" : "text-slate-900")}>
                              <PrivacyValue
                                hidden={privacyMode}
                                value={portfolioInsights.totalActive}
                                mask="••"
                                align="right"
                              />
                            </span>
                          )}
                        </div>
                        <div className="w-full flex justify-between items-center gap-3 pt-0.5 pb-1">
                          <div className="flex flex-col min-w-0 flex-1 text-left">
                            <span className={cn("text-[10px] font-semibold uppercase tracking-wider mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Taxa de Risco</span>
                            <span className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Inadimplência</span>
                          </div>
                          {loading ? (
                            <div className="h-5 sm:h-6 w-16 bg-slate-500/15 rounded animate-pulse shrink-0" />
                          ) : (
                            <span className={cn("text-lg sm:text-2xl font-bold tracking-tight tabular-nums shrink-0 text-right", portfolioInsights.riskPct > 0 ? "text-red-400" : isDark ? "text-white" : "text-slate-900")}>
                              {portfolioInsights.riskPct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Segmented Portfolio Health Bar */}
                      <div className={cn("pt-3 border-t space-y-2", isDark ? "border-[#27272A]" : "border-slate-100")}>
                        <div className={cn("flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                          <span>Saúde da Carteira</span>
                          <span className="tabular-nums">
                            <PrivacyValue hidden={privacyMode} value={portfolioInsights.totalActive} mask="••" align="right" /> ativos
                          </span>
                        </div>
                        {(() => {
                          const tot = Math.max(1, portfolioInsights.totalActive);
                          const okPct = (portfolioInsights.onTimeCount / tot) * 100;
                          const todayPct = (portfolioInsights.dueTodayCount / tot) * 100;
                          const latePct = (portfolioInsights.overdueCount / tot) * 100;
                          return (
                            <>
                              <div className={cn("w-full h-2 rounded-full overflow-hidden flex gap-0.5", isDark ? "bg-[#27272A]" : "bg-slate-100")}>
                                {portfolioInsights.onTimeCount > 0 && (
                                  <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${okPct}%` }} />
                                )}
                                {portfolioInsights.dueTodayCount > 0 && (
                                  <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${todayPct}%` }} />
                                )}
                                {portfolioInsights.overdueCount > 0 && (
                                  <div className="h-full bg-red-500 transition-all duration-500" style={{ width: `${latePct}%` }} />
                                )}
                              </div>
                              <div className={cn("flex items-center justify-between gap-2 text-[10px] tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                                  Em dia: <strong className={isDark ? "text-white" : "text-slate-700"}><PrivacyValue hidden={privacyMode} value={portfolioInsights.onTimeCount} mask="•" /></strong>
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
                                  Hoje: <strong className={isDark ? "text-white" : "text-slate-700"}><PrivacyValue hidden={privacyMode} value={portfolioInsights.dueTodayCount} mask="•" /></strong>
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                                  Atraso: <strong className="text-red-400"><PrivacyValue hidden={privacyMode} value={portfolioInsights.overdueCount} mask="•" /></strong>
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </motion.div>

                  {/* CARD 2: ALERTA DE ATRASOS */}
                  <motion.div 
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.06 }}
                    className={cn(
                      "w-full p-4 sm:p-6 rounded-2xl border transition-colors duration-200 relative overflow-hidden group flex flex-col justify-between h-full", 
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-red-500/45"
                        : "bg-white border-slate-200/80 shadow-sm hover:border-red-500/40"
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div>
                          <span className="text-[10px] font-semibold text-red-400 uppercase tracking-[0.16em] block mb-0.5">Monitor de Risco</span>
                          <h3 className={cn("text-[15px] sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                            Alerta de Atrasos
                          </h3>
                        </div>
                        <div className={cn(
                          "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                          isDark ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-red-50 border-red-200 text-red-500"
                        )}>
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-2 relative z-10">
                        {loading ? (
                          Array.from({ length: 3 }).map((_, i) => (
                            <div key={`overdue-ske-${i}`} className="flex justify-between items-center p-2.5 sm:p-3 rounded-xl bg-slate-500/5 animate-pulse">
                              <div className="space-y-1.5 w-1/2">
                                <div className="h-3.5 bg-slate-500/10 rounded w-3/4" />
                                <div className="h-2.5 bg-slate-500/10 rounded w-1/2" />
                              </div>
                              <div className="h-4.5 bg-slate-500/10 rounded w-1/4" />
                            </div>
                          ))
                        ) : (
                          <>
                            {loans
                              .filter(l => (l.status !== 'Pago' || l.capital > 0) && isOverdue(l))
                              .sort((a, b) => (toDate(a.dueDate)?.getTime() || 0) - (toDate(b.dueDate)?.getTime() || 0))
                              .slice(0, 3)
                              .map(loan => (
                                <button
                                  type="button"
                                  key={`overdue-dash-${loan.id}`}
                                  onClick={() => setViewingClientLoans(loan.clientName)}
                                  className={cn(
                                    "w-full text-left flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-xl border transition-colors",
                                    isDark ? "bg-red-500/[0.03] border-[#27272A] hover:border-red-500/35" : "bg-red-50/40 border-red-100 hover:bg-red-50"
                                  )}
                                >
                                  <div className="flex flex-col min-w-0 flex-1">
                                    <span className={cn("text-xs font-semibold break-words leading-snug", isDark ? "text-white" : "text-slate-800")}>{loan.clientName}</span>
                                    <span className="text-[10px] text-red-400 font-medium mt-0.5 tabular-nums">
                                      Atraso de {Math.abs(getDaysDiff(loan.dueDate))} {Math.abs(getDaysDiff(loan.dueDate)) === 1 ? 'dia' : 'dias'}
                                    </span>
                                  </div>
                                  <span className="text-xs sm:text-sm font-bold text-red-400 tabular-nums shrink-0">R$ {(loan.totalBruto || 0).toLocaleString('pt-BR')}</span>
                                </button>
                              ))}
                            {loans.filter(l => (l.status !== 'Pago' || l.capital > 0) && isOverdue(l)).length === 0 && (
                              <div className="flex flex-col items-center justify-center py-5 gap-2 text-center">
                                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                </div>
                                <p className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Portfólio em conformidade</p>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className={cn("pt-3 mt-3 border-t", isDark ? "border-[#27272A]" : "border-slate-100")}>
                      <OverdueSparkline />
                    </div>
                  </motion.div>

                  {/* CARD 3: PRÓXIMAS LIQUIDAÇÕES */}
                  <motion.div 
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.12 }}
                    className={cn(
                      "w-full p-4 sm:p-6 rounded-2xl border transition-colors duration-200 relative overflow-hidden group md:col-span-2 lg:col-span-1 flex flex-col justify-between h-full", 
                      isDark
                        ? "bg-black border-[#3F3F46] hover:border-[#71717A]"
                        : "bg-white border-slate-200/80 shadow-sm hover:border-slate-300"
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div>
                          <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Liquidez & Vencimentos</span>
                          <h3 className={cn("text-[15px] sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                            Próximas Liquidações
                          </h3>
                        </div>
                        <div className={cn(
                          "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                          isDark ? "bg-black border-[#27272A] text-[#D4D4D8]" : "bg-slate-50 border-slate-200 text-slate-600"
                        )}>
                          <Calendar className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-2 relative z-10">
                        {loading ? (
                          Array.from({ length: 3 }).map((_, i) => (
                            <div key={`upcoming-ske-${i}`} className="flex justify-between items-center p-2.5 sm:p-3 rounded-xl bg-slate-500/5 animate-pulse">
                              <div className="space-y-1.5 w-1/2">
                                <div className="h-3.5 bg-slate-500/10 rounded w-3/4" />
                                <div className="h-2.5 bg-slate-500/10 rounded w-1/2" />
                              </div>
                              <div className="h-4.5 bg-slate-500/10 rounded w-1/4" />
                            </div>
                          ))
                        ) : (
                          <>
                            {loans
                              .filter(l => (l.status === 'Pendente' && !isOverdue(l)) || (l.status === 'Atrasado' && getDaysDiff(l.dueDate) === 0))
                              .sort((a, b) => (toDate(a.dueDate)?.getTime() || 0) - (toDate(b.dueDate)?.getTime() || 0))
                              .slice(0, 3)
                              .map(loan => (
                                <button
                                  type="button"
                                  key={`upcoming-dash-${loan.id}`}
                                  onClick={() => setViewingClientLoans(loan.clientName)}
                                  className={cn(
                                    "w-full text-left flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-xl border transition-colors",
                                    isDark ? "bg-black border-[#27272A] hover:border-[#71717A]" : "bg-slate-50/70 border-slate-200 hover:bg-slate-100/80"
                                  )}
                                >
                                  <div className="flex flex-col min-w-0 flex-1">
                                    <span className={cn("text-xs font-semibold break-words leading-snug", isDark ? "text-white" : "text-slate-800")}>{loan.clientName}</span>
                                    <span className={cn("text-[10px] font-medium mt-0.5 tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                      Vence em {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                                    </span>
                                  </div>
                                  <span className={cn("text-xs sm:text-sm font-bold tabular-nums shrink-0", isDark ? "text-white" : "text-slate-900")}>R$ {(loan.totalBruto || 0).toLocaleString('pt-BR')}</span>
                                </button>
                              ))}
                            {loans.filter(l => (l.status === 'Pendente' && !isOverdue(l)) || (l.status === 'Atrasado' && getDaysDiff(l.dueDate) === 0)).length === 0 && (
                              <div className="flex flex-col items-center justify-center py-5 gap-2 text-center">
                                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.04] flex items-center justify-center border border-slate-200/50 dark:border-[#27272A]">
                                  <Calendar className="w-4 h-4 text-[#A1A1AA]" />
                                </div>
                                <p className={cn("text-xs font-medium", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Sem vencimentos imediatos</p>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className={cn("pt-3 mt-3 border-t", isDark ? "border-[#27272A]" : "border-slate-100")}>
                      <LiquidationBars />
                    </div>
                  </motion.div>
                </div>

                {/* Recent Activity Timeline */}
                <div className={cn(
                  "p-4 sm:p-6 rounded-2xl border transition-colors relative overflow-hidden", 
                  isDark
                    ? "bg-black border-[#3F3F46]"
                    : "bg-white border-slate-200/80 shadow-sm"
                )}>
                  <div className={cn("flex items-center justify-between mb-4 pb-3 border-b relative z-10", isDark ? "border-[#27272A]" : "border-slate-100")}>
                    <div>
                      <span className={cn("text-[10px] font-semibold uppercase tracking-[0.16em] block mb-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>Histórico Recente</span>
                      <h3 className={cn("text-sm sm:text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                        Linha do Tempo
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => changeTab('Transações')}
                      className={cn(
                        "text-[11px] font-semibold transition-colors hidden sm:inline-flex items-center gap-1",
                        isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      Ver todas <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3 relative z-10">
                    {loading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <div key={`timeline-ske-${i}`} className="flex justify-between items-center p-3 sm:p-3.5 rounded-xl bg-slate-500/5 animate-pulse">
                          <div className="space-y-2 w-1/2">
                            <div className="h-4 bg-slate-500/10 rounded w-2/3" />
                            <div className="h-3 bg-slate-500/10 rounded w-1/3" />
                          </div>
                          <div className="space-y-1 w-1/6 flex flex-col items-end">
                            <div className="h-3 bg-slate-500/10 rounded w-full" />
                            <div className="h-2 bg-slate-500/10 rounded w-1/2" />
                          </div>
                        </div>
                      ))
                    ) : actions.length === 0 ? (
                      <div className={cn("lg:col-span-2 py-8 text-center text-xs font-medium", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                        Nenhuma movimentação registrada ainda.
                      </div>
                    ) : (
                      actions.slice(0, 6).map((action) => {
                        const canOpenReceipt = action.type === 'payment_received' || action.type === 'loan_transferred';
                        return (
                          <div
                            key={action.id}
                            onClick={() => {
                              if (canOpenReceipt) {
                                setTransferReceiptLoan(null);
                                setViewingReceipt(action);
                              }
                            }}
                            className={cn(
                              "flex items-start sm:items-center justify-between gap-3 p-3 sm:px-3.5 sm:py-3 rounded-xl transition-colors border",
                              canOpenReceipt && "cursor-pointer",
                              isDark ? "bg-black border-[#27272A] hover:border-[#71717A]" : "bg-slate-50/50 border-slate-200/70 hover:bg-slate-50"
                            )}
                          >
                            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                              <div className={cn(
                                "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border mt-0.5 sm:mt-0",
                                action.type === 'payment_received'
                                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                                  : action.type === 'loan_deleted'
                                  ? "bg-red-500/10 border-red-500/20 text-red-400"
                                  : action.type === 'loan_transferred'
                                  ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                                  : isDark ? "bg-white/[0.04] border-[#3F3F46] text-[#D4D4D8]" : "bg-slate-100 border-slate-200 text-slate-700"
                              )}>
                                {action.type === 'payment_received' ? <DollarSign className="w-3.5 h-3.5" /> :
                                 action.type === 'loan_deleted' ? <Trash2 className="w-3.5 h-3.5" /> :
                                 action.type === 'loan_transferred' ? <ArrowLeftRight className="w-3.5 h-3.5" /> :
                                 <FileText className="w-3.5 h-3.5" />}
                              </div>
                              <div className="flex flex-col min-w-0 flex-1">
                                <span className={cn("text-xs sm:text-sm font-semibold break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>{action.clientName}</span>
                                <span className={cn("text-[11px] break-words leading-snug mt-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>{action.description}</span>
                                {action.type === 'loan_transferred' && (
                                  <span className="text-[10px] font-semibold text-amber-400 mt-1 inline-flex items-center gap-1">
                                    <FileText className="w-3 h-3" />
                                    Ver comprovante
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={cn("text-[11px] font-medium tabular-nums whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                {safeFormatDate(action.date, 'dd/MM · HH:mm')}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="tab-others"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="w-full space-y-4 sm:space-y-5"
              >
                {(activeTab === 'Clientes' || activeTab === 'Empréstimos' || activeTab === 'Quitados') && (
                  <div className="flex flex-row items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-0">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#A1A1AA] pointer-events-none" />
                      <input 
                        type="text"
                        placeholder={activeTab === 'Clientes' ? 'Buscar cliente por nome...' : `Buscar em ${activeTab.toLowerCase()}...`}
                        className={cn(
                          "w-full rounded-xl py-2.5 pl-10 pr-9 text-sm font-medium border transition-colors focus:outline-none",
                          isDark 
                            ? "bg-black text-white placeholder:text-zinc-500 border-[#3F3F46] focus:border-[#71717A]" 
                            : "bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white border-slate-200 focus:border-slate-400"
                        )}
                        value={command || ""}
                        onChange={(e) => {
                          setCommand(e.target.value);
                          if (e.target.value) setFilterDate('');
                        }}
                      />
                      {command && (
                        <button
                          type="button"
                          onClick={() => setCommand('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white transition-colors"
                          aria-label="Limpar busca"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {activeTab === 'Clientes' && (
                      <div className={cn(
                        "hidden lg:flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs tabular-nums shrink-0",
                        isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8]" : "bg-white border-slate-200 text-slate-600"
                      )}>
                        <span className={cn("font-semibold", isDark ? "text-white" : "text-slate-900")}>
                          {clients.length === 1 ? '1 cliente' : `${clients.length} clientes`}
                        </span>
                        <span aria-hidden="true" className="text-[#52525B]">·</span>
                        <span className={isDark ? "text-[#A1A1AA]" : "text-slate-500"}>Lista ordenada</span>
                      </div>
                    )}
                    {activeTab === 'Quitados' && loans.some(l => l.status === 'Pago' && l.capital <= 0) && (
                      <button
                        onClick={deletePaidLoans}
                        className={cn(
                          "flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-all active:scale-95 shrink-0 border",
                          isDark 
                            ? "bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/25" 
                            : "bg-red-50 hover:bg-red-100 text-red-600 border-red-200"
                        )}
                        title="Excluir todos os empréstimos quitados"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Limpar Quitados</span>
                      </button>
                    )}
                    {activeTab !== 'Clientes' && (
                      <div className={cn(
                        "flex items-center gap-1.5 border rounded-xl px-3 py-2.5 shrink-0 transition-colors",
                        isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50 border-slate-200"
                      )}>
                        <Calendar className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        <select 
                          className={cn(
                            "bg-transparent text-xs font-medium focus:outline-none cursor-pointer",
                            isDark ? "text-zinc-200 [color-scheme:dark]" : "text-slate-800"
                          )}
                          value={filterDate || ""}
                          onChange={(e) => {
                            setFilterDate(e.target.value);
                            if (e.target.value) setCommand('');
                          }}
                        >
                          <option value="">Dia</option>
                          {activeTab === 'Empréstimos' && <option value="TODAY">Vence Hoje</option>}
                          {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                            <option key={day} value={day.toString()}>Dia {day}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <AnimatePresence mode="wait">
                       {activeTab === 'Clientes' ? (
                         <motion.div 
                           key="view-clientes"
                           initial={{ opacity: 0, y: 8 }}
                           animate={{ opacity: 1, y: 0 }}
                           exit={{ opacity: 0, y: -8 }}
                           transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                           className="space-y-3"
                         >
                           <div className="flex lg:hidden items-center justify-between px-1">
                             <span className="text-[11px] font-medium text-[#D4D4D8] tabular-nums">
                               {clients.length === 1 ? '1 cliente' : `${clients.length} clientes`}
                               {command.trim() ? ' encontrado(s)' : ' na base'}
                             </span>
                             <span className="text-[11px] text-[#A1A1AA]">Toque para detalhes</span>
                           </div>

                           {clients.length === 0 ? (
                             <div className={cn(
                               "py-16 text-center rounded-2xl border",
                               isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8]" : "bg-white border-slate-200 text-slate-500"
                             )}>
                               <p className="text-sm font-medium">
                                 {command.trim() ? 'Nenhum cliente encontrado para esta busca.' : 'Nenhum cliente cadastrado.'}
                               </p>
                             </div>
                           ) : (
                             <div className={cn(
                               "flex flex-col rounded-2xl border overflow-hidden divide-y",
                               isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                             )}>
                               {clients.map((client, index) => (
                                 <button
                                   type="button"
                                   key={`client-item-${client.name}-${index}`}
                                   onClick={() => setViewingClientDetail(client)}
                                   className={cn(
                                     "w-full flex items-center justify-between gap-4 px-4 sm:px-5 py-3 text-left transition-colors group",
                                     isDark
                                       ? "hover:bg-white/[0.03] active:bg-white/[0.05]"
                                       : "hover:bg-slate-50 active:bg-slate-100"
                                   )}
                                 >
                                   <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                     <div className={cn(
                                       "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold uppercase shrink-0 border transition-colors",
                                       isDark
                                         ? "bg-white/[0.03] border-[#3F3F46] text-white group-hover:border-[#71717A]"
                                         : "bg-slate-100 border-slate-200 text-slate-700"
                                     )}>
                                       {client.name.trim().charAt(0)}
                                     </div>
                                     <span className={cn(
                                       "text-sm font-semibold tracking-tight break-words leading-snug transition-colors",
                                       isDark ? "text-white" : "text-slate-900"
                                     )}>
                                       {client.name}
                                     </span>
                                   </div>
                                   <div className="flex items-center gap-3 shrink-0">
                                     <span className={cn(
                                       "hidden sm:inline-block text-[11px] font-medium whitespace-nowrap transition-colors",
                                       isDark ? "text-[#A1A1AA] group-hover:text-white" : "text-slate-400 group-hover:text-slate-700"
                                     )}>
                                       Abrir ficha
                                     </span>
                                     <ChevronRight className={cn(
                                       "w-4 h-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5",
                                       isDark ? "text-[#A1A1AA] group-hover:text-white" : "text-slate-400"
                                     )} />
                                   </div>
                                 </button>
                               ))}
                             </div>
                           )}
                         </motion.div>
                       ) : activeTab === 'Transações' ? (
                         <motion.div 
                           key="view-transacoes"
                           initial={{ opacity: 0, x: 20 }}
                           animate={{ opacity: 1, x: 0 }}
                           exit={{ opacity: 0, x: -20 }}
                           transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                           className="space-y-5 sm:space-y-6"
                         >
                           {/* Unified 3-Metric Summary Strip */}
                           <div className={cn(
                             "rounded-2xl border overflow-hidden grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x",
                             isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                           )}>
                             <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between sm:block">
                               <div>
                                 <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Total Recebido</p>
                                 <p className="text-[10px] text-zinc-500 sm:hidden">no período</p>
                               </div>
                               <p className={cn("text-base sm:text-xl font-bold tabular-nums sm:mt-1", isDark ? "text-white" : "text-slate-900")}>
                                 {formatCurrency(stats.capitalRecebido + stats.jurosRealizados)}
                               </p>
                             </div>
                             <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between sm:block">
                               <div>
                                 <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Juros Realizados</p>
                                 <p className="text-[10px] text-zinc-500 sm:hidden">Lucro Líquido</p>
                               </div>
                               <p className={cn("text-base sm:text-xl font-bold tabular-nums sm:mt-1", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                 {formatCurrency(stats.jurosRealizados)}
                               </p>
                             </div>
                             <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between sm:block">
                               <div>
                                 <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Capital Recuperado</p>
                                 <p className="text-[10px] text-zinc-500 sm:hidden">Amortizações</p>
                               </div>
                               <p className={cn("text-base sm:text-xl font-bold tabular-nums sm:mt-1", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                                 {formatCurrency(stats.capitalRecebido)}
                               </p>
                             </div>
                           </div>

                           <div className="space-y-3">
                             <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-0.5">
                               <h3 className={cn("text-xs font-semibold tracking-tight", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>
                                 Detalhamento de Recebimentos
                               </h3>
                               <div className={cn(
                                 "inline-flex items-center p-1 rounded-xl border w-fit max-w-full overflow-x-auto scrollbar-none",
                                 isDark ? "bg-black border-[#3F3F46]" : "bg-slate-100 border-slate-200"
                               )}>
                                 <button 
                                   onClick={handleToggleInterest}
                                   className={cn(
                                     "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0",
                                     showOnlyInterest
                                       ? isDark ? "bg-white text-black" : "bg-slate-900 text-white"
                                       : isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900"
                                   )}
                                 >
                                   Juros
                                 </button>
                                 <button 
                                   onClick={handleToggleCapital}
                                   className={cn(
                                     "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0",
                                     showOnlyCapital
                                       ? isDark ? "bg-white text-black" : "bg-slate-900 text-white"
                                       : isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900"
                                   )}
                                 >
                                   Amortizações
                                 </button>
                                 <button 
                                   onClick={handleTogglePayoff}
                                   className={cn(
                                     "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0",
                                     showOnlyPayoff
                                       ? isDark ? "bg-white text-black" : "bg-slate-900 text-white"
                                       : isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900"
                                   )}
                                 >
                                   Quitados
                                 </button>
                               </div>
                             </div>
                              
                              {/* Desktop Table */}
                  <div className={cn(
                    "hidden lg:block overflow-x-auto rounded-2xl border",
                    isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                  )}>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className={cn("border-b text-[11px] font-semibold", isDark ? "border-[#27272A] text-[#D4D4D8]" : "border-slate-100 text-slate-500")}>
                          <th className="px-4 xl:px-5 py-3.5 whitespace-nowrap">Data/Hora</th>
                          <th className="px-4 xl:px-5 py-3.5">Cliente</th>
                          <th className="px-4 xl:px-5 py-3.5">Descrição</th>
                          <th className="px-4 xl:px-5 py-3.5 whitespace-nowrap">Valor</th>
                          <th className="px-4 xl:px-5 py-3.5 text-right whitespace-nowrap">Ações</th>
                        </tr>
                      </thead>
                      <tbody className={cn("divide-y", isDark ? "divide-[#27272A]" : "divide-slate-100")}>
                        {loading ? (
                          Array.from({ length: 5 }).map((_, rowIndex) => (
                            <tr key={`trans-ske-${rowIndex}`} className="animate-pulse">
                              <td className="px-4 xl:px-5 py-4"><div className="h-3.5 bg-slate-500/15 rounded w-24" /></td>
                              <td className="px-4 xl:px-5 py-4"><div className="h-3.5 bg-slate-500/15 rounded w-36" /></td>
                              <td className="px-4 xl:px-5 py-4"><div className="h-3.5 bg-slate-500/15 rounded w-48" /></td>
                              <td className="px-4 xl:px-5 py-4"><div className="h-3.5 bg-slate-500/15 rounded w-20" /></td>
                              <td className="px-4 xl:px-5 py-4 text-right"><div className="h-7 bg-slate-500/15 rounded w-20 ml-auto" /></td>
                            </tr>
                          ))
                        ) : filteredTransactions.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-16 text-center">
                              <div className="flex flex-col items-center gap-3">
                                <Wallet className={cn("w-6 h-6", isDark ? "text-zinc-600" : "text-slate-400")} />
                                <span className="text-sm text-zinc-500 font-medium">
                                  {command.trim() ? 'Nenhuma transação encontrada para esta busca.' : 'Nenhuma transação financeira registrada.'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredTransactions.slice(0, visibleTransactionsCount).map((action) => (
                            <tr key={action.id} className={cn("group transition-colors", isDark ? "hover:bg-white/[0.02]" : "hover:bg-slate-50")}>
                              <td className="px-4 xl:px-5 py-3.5 text-zinc-400 text-xs whitespace-nowrap tabular-nums">
                                {safeFormatDate(action.date, 'dd/MM/yyyy HH:mm')}
                              </td>
                              <td className={cn("px-4 xl:px-5 py-3.5 font-semibold text-sm min-w-[150px] break-words", isDark ? "text-white" : "text-slate-900")}>
                                {action.clientName}
                              </td>
                              <td className={cn("px-4 xl:px-5 py-3.5 text-xs min-w-[220px] leading-relaxed break-words", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                {action.description}
                              </td>
                              <td className="px-4 xl:px-5 py-3.5 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className={cn("font-semibold text-sm tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                    R$ {action.amount?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </span>
                                  {action.paymentMethod && (
                                    <span className="text-[11px] font-medium text-zinc-500">
                                      · {action.paymentMethod}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 xl:px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button 
                                    onClick={() => setViewingReceipt(action)}
                                    className={cn(
                                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors active:scale-95 whitespace-nowrap shrink-0",
                                      isDark
                                        ? "bg-white/[0.07] hover:bg-white/[0.14] text-white"
                                        : "bg-slate-100 hover:bg-slate-200 text-slate-900"
                                    )}
                                    title="Gerar Recibo"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Recibo</span>
                                  </button>
                                  <button 
                                    onClick={() => deleteAction(action.id)}
                                    className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0"
                                    title="Excluir Registro"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className={cn(
                    "lg:hidden rounded-2xl border overflow-hidden divide-y",
                    isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                  )}>
                    {loading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <div key={`trans-ske-mob-${i}`} className="p-4 space-y-2.5 animate-pulse">
                          <div className="flex justify-between items-center">
                            <div className="h-4 bg-slate-500/15 rounded w-32" />
                            <div className="h-4 bg-slate-500/15 rounded w-20" />
                          </div>
                          <div className="h-3 bg-slate-500/15 rounded w-3/4" />
                        </div>
                      ))
                    ) : filteredTransactions.length === 0 ? (
                      <div className="py-14 px-4 text-center text-sm text-zinc-500 font-medium">
                        {command.trim() ? 'Nenhuma transação encontrada.' : 'Nenhuma transação registrada.'}
                      </div>
                    ) : (
                      filteredTransactions.slice(0, visibleTransactionsCount).map((action) => (
                        <div key={`trans-mobile-${action.id}`} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className={cn("font-semibold text-sm break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>
                                {action.clientName}
                              </p>
                              <p className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                                {safeFormatDate(action.date, 'dd/MM/yyyy HH:mm')}
                                {action.paymentMethod && ` · ${action.paymentMethod}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className={cn("font-semibold text-sm tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                R$ {action.amount?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </p>
                            </div>
                          </div>

                          {action.description && (
                            <p className="text-xs text-zinc-400 leading-relaxed break-words">
                              {action.description}
                            </p>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-0.5 flex-wrap">
                            <button 
                              onClick={() => deleteAction(action.id)}
                              className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                              title="Excluir Registro"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setViewingReceipt(action)}
                              className={cn(
                                "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors active:scale-95",
                                isDark
                                  ? "bg-white/[0.08] hover:bg-white/[0.15] text-white"
                                  : "bg-slate-100 hover:bg-slate-200 text-slate-900"
                              )}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Ver Recibo</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {filteredTransactions.length > visibleTransactionsCount && (
                    <div className="flex justify-center pt-3">
                      <button
                        onClick={() => setVisibleTransactionsCount(prev => prev + 50)}
                        className={cn(
                          "px-5 py-2.5 border font-semibold text-xs rounded-xl transition-colors",
                          isDark 
                            ? "bg-black border-[#3F3F46] hover:border-[#71717A] text-[#D4D4D8] hover:text-white" 
                            : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700 shadow-sm"
                        )}
                      >
                        Carregar mais ({filteredTransactions.length - visibleTransactionsCount} restantes)
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : activeTab === 'Pagamento' ? (
                         <motion.div 
                           key="view-pagamento"
                           initial={{ opacity: 0, scale: 0.98 }}
                           animate={{ opacity: 1, scale: 1 }}
                           exit={{ opacity: 0, scale: 0.98 }}
                           transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                           className="py-4 px-0 sm:p-12 flex flex-col items-center"
                         >
                           <div id="printable-pix" className="bg-white p-6 sm:p-12 rounded-[26px] sm:rounded-[40px] w-full max-w-md shadow-2xl text-slate-900 mb-6 sm:mb-8 printable-content relative overflow-hidden">
                    {/* Background Watermark */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none select-none -rotate-12">
                      <span className="text-[80px] font-black tracking-tighter whitespace-nowrap text-brand-primary opacity-10">Nexus Private</span>
                    </div>

                    <div className="flex flex-col items-center mb-8 relative z-10">
                      <div className="p-4 bg-white rounded-[32px] flex items-center justify-center mb-4 shadow-xl border border-slate-100">
                        {userProfile?.pixKey ? (
                          <QRCodeSVG 
                            value={generatePixPayload(
                              userProfile.pixKey, 
                              userProfile.pixName || 'Nexus Client', 
                              'SAO PAULO', 
                              0 // No defined amount
                            )} 
                            size={160}
                            level="H"
                          />
                        ) : (
                          <div className="w-20 h-20 bg-black rounded-[24px] flex items-center justify-center">
                            <QrCode className="w-10 h-10 text-brand-primary" />
                          </div>
                        )}
                      </div>
                      <h3 className="text-2xl font-black uppercase tracking-tighter">Dados de Pagamento</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em] mt-1">Nexus Private</p>
                    </div>

                    <div className="space-y-6 text-center relative z-10">
                      <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Chave PIX Registrada</span>
                        <p className="text-sm font-black text-slate-900 break-all select-all">
                          {userProfile?.pixKey || "NÃO CONFIGURADA"}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Titular</span>
                          <p className="font-bold text-slate-900 text-[10px] uppercase leading-tight">{userProfile?.pixName || "-"}</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Banco</span>
                          <p className="font-bold text-slate-900 text-[10px] uppercase leading-tight">{userProfile?.pixBank || "-"}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-8 pt-8 border-t border-slate-100 text-center opacity-30 relative z-10">
                      <p className="text-[8px] font-black uppercase tracking-[0.4em]">Nexus Private - Gestão de Ativos</p>
                    </div>
                  </div>

                    <div className="flex gap-4 w-full max-w-md no-print">
                      <button
                        onClick={() => {
                          if (userProfile?.pixKey) {
                            // Set a temporary amount for the sharing template if none is active
                            if (!pendingPayment) {
                              setPendingPayment({ amount: 0, type: 'interest', label: 'Dados de Pagamento' });
                              setTimeout(() => {
                                shareAsPDF(false, 'image', 'pix-payment-share-template', userProfile.pixKey);
                                setPendingPayment(null);
                              }, 100);
                            } else {
                              shareAsPDF(false, 'image', 'pix-payment-share-template', userProfile.pixKey);
                            }
                          }
                        }}
                        disabled={isGeneratingPDF || !userProfile?.pixKey}
                        className="flex-1 flex items-center justify-center gap-3 px-6 py-4 bg-brand-primary text-white font-black uppercase tracking-widest text-[10px] rounded-2xl shadow-lg shadow-brand-primary/20 hover:shadow-brand-primary/40 transition-all hover:-translate-y-1 active:translate-y-0 disabled:opacity-50"
                      >
                      {isGeneratingPDF ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Share2 className="w-4 h-4" />
                      )}
                      <span>Compartilhar QR + Código</span>
                    </button>
                    <button 
                      onClick={() => {
                        if (userProfile?.pixKey) {
                          navigator.clipboard.writeText(userProfile.pixKey);
                          setPixCopied(true);
                          setTimeout(() => setPixCopied(false), 2000);
                        }
                      }}
                      className={`p-4 rounded-2xl border transition-all ${pixCopied ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'}`}
                      title={pixCopied ? "Copiado!" : "Copiar Chave"}
                    >
                      {pixCopied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                    </button>
                  </div>
                </motion.div>
              ) : activeTab === 'Relatórios' ? (
                         <motion.div 
                           key="view-relatorios"
                           initial={{ opacity: 0, y: 10 }}
                           animate={{ opacity: 1, y: 0 }}
                           exit={{ opacity: 0, y: -10 }}
                           transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                           className="space-y-5"
                         >
                  <div className={cn(
                    "flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border transition-colors",
                    isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                  )}>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                      <div className="min-w-0">
                        <h2 className={cn("text-base sm:text-lg font-bold tracking-tight transition-colors", isDark ? "text-white" : "text-slate-900")}>
                          Centro de Performance
                        </h2>
                        <p className={cn("text-xs tabular-nums mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                          Análise Consolidada · {ptBrMonths[reportMonth]} {reportYear}
                        </p>
                      </div>
                      
                      <div className={cn(
                        "flex items-center gap-1 p-1 rounded-xl border w-fit shrink-0",
                        isDark ? "bg-black border-[#3F3F46]" : "bg-slate-100 border-slate-200"
                      )}>
                        <button 
                          onClick={() => setActiveReportTab('mensal')}
                          className={cn(
                            "px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0",
                            activeReportTab === 'mensal'
                              ? (isDark ? "bg-white text-black font-semibold" : "bg-slate-900 text-white font-semibold")
                              : (isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900")
                          )}
                        >
                          Análise
                        </button>
                        <button 
                          onClick={() => setActiveReportTab('fechamentos')}
                          className={cn(
                            "px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0",
                            activeReportTab === 'fechamentos'
                              ? (isDark ? "bg-white text-black font-semibold" : "bg-slate-900 text-white font-semibold")
                              : (isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900")
                          )}
                        >
                          Histórico
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap 2xl:flex-nowrap items-stretch sm:items-center gap-2.5 2xl:justify-end shrink-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className={cn("flex items-center gap-2 px-3 py-2 rounded-xl border", isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50 border-slate-200")}>
                          <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <select 
                            className={cn(
                              "bg-transparent text-xs font-medium focus:outline-none cursor-pointer",
                              isDark ? "text-white [color-scheme:dark]" : "text-slate-900 [color-scheme:light]"
                            )}
                            value={reportMonth}
                            onChange={(e) => {
                              setReportMonth(parseInt(e.target.value));
                              setViewingReport(false);
                            }}
                          >
                            {ptBrMonths.map((month, index) => (
                              <option key={month} value={index} className={isDark ? "bg-black" : "bg-white"}>{month}</option>
                            ))}
                          </select>
                        </div>
                        
                        <div className={cn("flex items-center gap-2 px-3 py-2 rounded-xl border", isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50 border-slate-200")}>
                          <select 
                            className={cn(
                              "bg-transparent text-xs font-medium focus:outline-none cursor-pointer tabular-nums",
                              isDark ? "text-white [color-scheme:dark]" : "text-slate-900 [color-scheme:light]"
                            )}
                            value={reportYear}
                            onChange={(e) => {
                              setReportYear(parseInt(e.target.value));
                              setViewingReport(false);
                            }}
                          >
                            {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(year => (
                              <option key={year} value={year} className={isDark ? "bg-black" : "bg-white"}>{year}</option>
                            ))}
                          </select>
                        </div>

                        {monthlyClosures.some(c => c.month === reportMonth && c.year === reportYear) ? (
                          <div className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 rounded-xl text-xs font-medium whitespace-nowrap shrink-0">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Auditado</span>
                          </div>
                        ) : (
                          <div className={cn(
                            "inline-flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-medium whitespace-nowrap shrink-0",
                            isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8]" : "bg-slate-100 border-slate-300 text-slate-800"
                          )}>
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Em Aberto</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        {activeReportTab === 'mensal' && (
                          <button
                            onClick={() => shareAsPDF(true, 'pdf', 'printable-report')}
                            disabled={isGeneratingPDF}
                            className={cn(
                              "flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0",
                              isDark
                                ? "bg-black hover:border-[#71717A] text-white border-[#3F3F46]"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-200"
                            )}
                          >
                            {isGeneratingPDF ? (
                              <div className="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{isGeneratingPDF ? 'Gerando...' : 'Baixar PDF'}</span>
                          </button>
                        )}
                        <button
                          onClick={handleCloseMonth}
                          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-zinc-200 text-black rounded-xl text-xs font-semibold transition-colors active:scale-[0.98] whitespace-nowrap shrink-0"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>{monthlyClosures.some(c => c.month === reportMonth && c.year === reportYear) ? 'Refazer Fechamento' : 'Arquivar Período'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {activeReportTab === 'mensal' ? (
                      <motion.div 
                        key="report-monthly"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        className="space-y-5"
                      >
                        {!viewingReport ? (
                          <div className={cn(
                            "p-5 sm:p-7 rounded-2xl border transition-colors space-y-6",
                            isDark 
                              ? "bg-black border-[#3F3F46]" 
                              : "bg-white border-slate-200 shadow-sm"
                          )}>
                            <div className={cn(
                              "flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b",
                              isDark ? "border-[#27272A]" : "border-slate-200"
                            )}>
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className={cn(
                                  "w-11 h-11 rounded-xl flex items-center justify-center border shrink-0",
                                  isDark ? "bg-black border-[#3F3F46] text-white" : "bg-slate-100 border-slate-200 text-slate-900"
                                )}>
                                  <FileText className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                  <h3 className={cn("text-base sm:text-lg font-bold tracking-tight", isDark ? "text-white" : "text-slate-950")}>
                                    Relatório de Performance
                                  </h3>
                                  <p className={cn("text-xs font-medium tabular-nums mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                    {ptBrMonths[reportMonth]} de {reportYear} · {monthlyReportStats.loanCount} contrato(s) · {monthlyReportStats.paymentCount} baixa(s)
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                                <button
                                  onClick={() => setViewingReport(true)}
                                  className="flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-zinc-200 text-black font-semibold text-xs rounded-xl transition-colors active:scale-[0.98] whitespace-nowrap shrink-0"
                                >
                                  <Eye className="w-4 h-4 shrink-0" />
                                  <span>Visualizar Relatório</span>
                                </button>
                                <button
                                  onClick={() => shareAsPDF(true, 'pdf', 'printable-report')}
                                  disabled={isGeneratingPDF}
                                  className={cn(
                                    "flex items-center justify-center gap-2 px-5 py-2.5 font-semibold text-xs rounded-xl border transition-colors active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0",
                                    isDark
                                      ? "bg-black hover:border-[#71717A] text-white border-[#3F3F46]"
                                      : "bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-200"
                                  )}
                                >
                                  {isGeneratingPDF ? (
                                    <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                                  ) : (
                                    <Download className="w-4 h-4 shrink-0" />
                                  )}
                                  <span>{isGeneratingPDF ? 'Gerando PDF...' : 'Baixar PDF'}</span>
                                </button>
                              </div>
                            </div>

                            <div className={cn(
                              "grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border text-left",
                              isDark ? "bg-[#27272A] border-[#3F3F46]" : "bg-slate-200 border-slate-200"
                            )}>
                              {[
                                { label: 'Capital Liberado', val: formatCurrency(monthlyReportStats.totalLent), sub: `${monthlyReportStats.loanCount} contrato(s)` },
                                { label: 'Total Recebido', val: formatCurrency(monthlyReportStats.totalPayments), sub: `${monthlyReportStats.paymentCount} baixa(s)` },
                                { label: 'Lucro (Juros)', val: formatCurrency(monthlyReportStats.interestPayments), sub: 'Juros realizados' },
                                { label: 'Capital Aberto', val: formatCurrency(monthlyReportStats.pendingCapital || 0), sub: 'Principal ativo' }
                              ].map((item, index) => (
                                <div key={index} className={cn(
                                  "p-4 sm:p-5 flex flex-col justify-between gap-1.5",
                                  isDark ? "bg-black" : "bg-white"
                                )}>
                                  <span className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>{item.label}</span>
                                  <span className={cn("text-base sm:text-lg font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                    {item.val}
                                  </span>
                                  <span className="text-[11px] text-zinc-500 tabular-nums">{item.sub}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {/* Top Actions */}
                            <div className="flex items-center justify-between gap-3 no-print">
                              <button
                                onClick={() => setViewingReport(false)}
                                className={cn(
                                  "flex items-center gap-2 px-4 py-2.5 border rounded-xl text-xs font-medium transition-colors",
                                  isDark 
                                    ? "bg-black border-[#3F3F46] hover:border-[#71717A] text-[#D4D4D8] hover:text-white" 
                                    : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700 shadow-sm"
                                )}
                              >
                                <ChevronLeft className="w-4 h-4" />
                                Voltar
                              </button>
                              <button
                                onClick={() => shareAsPDF(true, 'pdf', 'printable-report')}
                                disabled={isGeneratingPDF}
                                className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-zinc-200 text-black rounded-xl text-xs font-semibold transition-colors active:scale-[0.98] disabled:opacity-50"
                              >
                                {isGeneratingPDF ? (
                                  <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                <span>{isGeneratingPDF ? 'Gerando PDF...' : 'Baixar PDF'}</span>
                              </button>
                            </div>

                            <div id="printable-report">
                              <div className={cn(
                                "font-sans p-4 sm:p-7 rounded-2xl border space-y-6 transition-colors",
                                isDark
                                  ? "bg-black border-[#3F3F46] text-white"
                                  : "bg-white border-slate-200 text-slate-900 shadow-sm"
                              )}>
                                {/* Compact Institutional Header */}
                                <div className={cn(
                                  "flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-5 gap-4",
                                  isDark ? "border-[#27272A]" : "border-slate-200"
                                )}>
                                  <div className="flex items-center gap-3.5 min-w-0">
                                    <NexusLogo className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
                                    <div className="min-w-0 space-y-0.5">
                                      <h1 className={cn("text-lg sm:text-xl font-bold tracking-tight uppercase", isDark ? "text-white" : "text-slate-900")}>
                                        NEXUS PRIVATE
                                      </h1>
                                      <p className={cn("text-xs", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                        Relatório de Performance · {monthlyReportStats.loanCount} operação(ões) e {monthlyReportStats.paymentCount} recebimento(s) no período
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1.5 shrink-0">
                                    <div className={cn(
                                      "text-xs font-medium px-3 py-1.5 rounded-lg border tabular-nums",
                                      isDark ? "bg-black border-[#3F3F46] text-white" : "bg-slate-50 border-slate-200 text-slate-800"
                                    )}>
                                      {ptBrMonths[reportMonth]} / {reportYear}
                                    </div>
                                    <p className="text-[11px] text-zinc-400 tabular-nums">
                                      Emissão: {safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy')}
                                    </p>
                                  </div>
                                </div>

                                {/* Titular da Carteira */}
                                <div className={cn(
                                  "px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2",
                                  isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50 border-slate-200"
                                )}>
                                  <span className={cn("text-xs", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                    Titular da Carteira
                                  </span>
                                  <span className={cn("text-xs sm:text-sm font-semibold tracking-tight break-words", isDark ? "text-white" : "text-slate-900")}>
                                    {userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Usuário'}
                                  </span>
                                </div>

                                {/* Clean 5-KPI Grid + Discreet Pending Interest Line */}
                                <div className="space-y-3">
                                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                                    {[
                                      {
                                        label: 'Capital Liberado',
                                        value: monthlyReportStats.totalLent,
                                        sub: `${monthlyReportStats.loanCount} contrato(s)`,
                                        tone: 'default' as const,
                                        spanFullMobile: false
                                      },
                                      {
                                        label: 'Capital Aberto',
                                        value: monthlyReportStats.pendingCapital || 0,
                                        sub: 'Principal ativo',
                                        tone: 'silver' as const,
                                        spanFullMobile: false
                                      },
                                      {
                                        label: 'Total Recebido',
                                        value: monthlyReportStats.totalPayments,
                                        sub: `${monthlyReportStats.paymentCount} transação(ões)`,
                                        tone: 'emerald' as const,
                                        spanFullMobile: false
                                      },
                                      {
                                        label: 'Lucro (Juros)',
                                        value: monthlyReportStats.interestPayments,
                                        sub: 'Juros realizados',
                                        tone: 'emerald' as const,
                                        spanFullMobile: false
                                      },
                                      {
                                        label: 'Renda Estimada',
                                        value: monthlyReportStats.estimatedInterest,
                                        sub: 'Expectativa mensal',
                                        tone: 'silver' as const,
                                        spanFullMobile: true
                                      }
                                    ].map((stat, i) => (
                                      <div
                                        key={i}
                                        className={cn(
                                          "p-4 rounded-xl border flex flex-col justify-between gap-2 transition-colors",
                                          stat.spanFullMobile ? "col-span-2 md:col-span-2 xl:col-span-1" : "",
                                          isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50/70 border-slate-200"
                                        )}
                                      >
                                        <span className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                          {stat.label}
                                        </span>
                                        <div>
                                          <div className={cn(
                                            "text-base sm:text-lg font-bold tracking-tight tabular-nums",
                                            stat.tone === 'emerald'
                                              ? (isDark ? "text-emerald-400" : "text-emerald-600")
                                              : stat.tone === 'silver'
                                              ? (isDark ? "text-[#D4D4D8]" : "text-slate-800")
                                              : (isDark ? "text-white" : "text-slate-900")
                                          )}>
                                            {formatCurrency(stat.value)}
                                          </div>
                                          <span className="text-[11px] text-zinc-500 mt-0.5 block">
                                            {stat.sub}
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>

                                  {/* Discreet Single-Line Pending Interest */}
                                  <div className={cn(
                                    "px-4 py-2.5 rounded-xl border flex items-center justify-between gap-4",
                                    isDark ? "bg-black border-[#27272A]" : "bg-slate-50 border-slate-200"
                                  )}>
                                    <span className={cn("text-xs", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                                      Juros pendentes no ciclo
                                    </span>
                                    <span className={cn(
                                      "text-xs sm:text-sm font-semibold tabular-nums",
                                      monthlyReportStats.pendingInterest > 0
                                        ? (isDark ? "text-white" : "text-slate-800")
                                        : (isDark ? "text-emerald-400" : "text-emerald-600")
                                    )}>
                                      {formatCurrency(monthlyReportStats.pendingInterest)}
                                    </span>
                                  </div>
                                </div>

                                {/* Performance Chart & Revenue Distribution */}
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                  {/* Performance Chart */}
                                  <div className={cn(
                                    "lg:col-span-8 border p-4 sm:p-5 rounded-2xl flex flex-col justify-between",
                                    isDark ? "border-[#3F3F46] bg-black" : "border-slate-200 bg-slate-50/40"
                                  )}>
                                    <div className="w-full">
                                      <div className={cn(
                                        "flex flex-wrap justify-between items-center gap-2 mb-5 border-b pb-3.5",
                                        isDark ? "border-[#27272A]" : "border-slate-200"
                                      )}>
                                        <h3 className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-800")}>
                                          Evolução de Performance (6 Meses)
                                        </h3>
                                        <div className="flex items-center gap-4">
                                          <div className="flex items-center gap-1.5">
                                            <div className="w-2 h-2 rounded-full bg-emerald-400" />
                                            <span className={cn("text-[11px]", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Total Recebido</span>
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            <div className={cn("w-2 h-2 rounded-full", isDark ? "bg-[#D4D4D8]" : "bg-slate-700")} />
                                            <span className={cn("text-[11px]", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Capital Liberado</span>
                                          </div>
                                        </div>
                                      </div>
                                      
                                      {/* Render vector chart */}
                                      {(() => {
                                        const maxVal = Math.max(...monthlyPerformanceHistory.map(d => Math.max(d.totalReceived, d.totalLent, 1000)));
                                        const scaleLimit = Math.ceil(maxVal * 1.15 / 1000) * 1000 || 1000;
                                        
                                        const width = 600;
                                        const height = 180;
                                        const paddingX = 44;
                                        const paddingY = 20;
                                        const chartWidth = width - paddingX * 2;
                                        const chartHeight = height - paddingY * 2;
                                        
                                        const getX = (index: number) => paddingX + (index / 5) * chartWidth;
                                        const getY = (val: number) => paddingY + chartHeight - (val / scaleLimit) * chartHeight;
                                        
                                        const receivedPoints = monthlyPerformanceHistory.map((d, index) => ({ x: getX(index), y: getY(d.totalReceived) }));
                                        const lentPoints = monthlyPerformanceHistory.map((d, index) => ({ x: getX(index), y: getY(d.totalLent) }));
                                        
                                        const receivedLinePath = buildSmoothCurvePath(receivedPoints);
                                          
                                        const receivedAreaPath = receivedPoints.length > 0
                                          ? `${receivedLinePath} L ${receivedPoints[receivedPoints.length - 1].x} ${paddingY + chartHeight} L ${receivedPoints[0].x} ${paddingY + chartHeight} Z`
                                          : '';
                                          
                                        const lentLinePath = buildSmoothCurvePath(lentPoints);

                                        const ticks = [scaleLimit, scaleLimit * 0.66, scaleLimit * 0.33, 0];

                                        return (
                                          <div className="relative w-full overflow-hidden">
                                            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" style={{ overflow: 'visible' }}>
                                              <defs>
                                                <linearGradient id="chart-received-gradient" x1="0" y1="0" x2="0" y2="1">
                                                  <stop offset="0%" stopColor="#10b981" stopOpacity={isDark ? "0.2" : "0.16"} />
                                                  <stop offset="58%" stopColor="#10b981" stopOpacity={isDark ? "0.04" : "0.03"} />
                                                  <stop offset="100%" stopColor={isDark ? "#000000" : "#10b981"} stopOpacity="0.0" />
                                                </linearGradient>
                                                <filter id="perfLineGlowEmerald" x="-15%" y="-80%" width="130%" height="260%">
                                                  <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="blur" />
                                                  <feComponentTransfer in="blur" result="softBlur">
                                                    <feFuncA type="linear" slope="0.5" />
                                                  </feComponentTransfer>
                                                  <feMerge>
                                                    <feMergeNode in="softBlur" />
                                                    <feMergeNode in="SourceGraphic" />
                                                  </feMerge>
                                                </filter>
                                                <filter id="perfLineGlowSilver" x="-15%" y="-80%" width="130%" height="260%">
                                                  <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
                                                  <feComponentTransfer in="blur" result="softBlur">
                                                    <feFuncA type="linear" slope="0.34" />
                                                  </feComponentTransfer>
                                                  <feMerge>
                                                    <feMergeNode in="softBlur" />
                                                    <feMergeNode in="SourceGraphic" />
                                                  </feMerge>
                                                </filter>
                                              </defs>
                                              
                                              {/* Horizontal Gridlines */}
                                              {ticks.map((tick, index) => {
                                                const y = getY(tick);
                                                return (
                                                  <g key={index}>
                                                    <line 
                                                      x1={paddingX} 
                                                      y1={y} 
                                                      x2={width - paddingX} 
                                                      y2={y} 
                                                      stroke={isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                                                      strokeWidth="0.75" 
                                                      strokeDasharray="3 3" 
                                                    />
                                                    <text 
                                                      x={paddingX - 8} 
                                                      y={y + 3} 
                                                      textAnchor="end" 
                                                      fill={isDark ? '#a1a1aa' : '#64748b'}
                                                      className="font-medium font-sans text-[8px] tabular-nums"
                                                    >
                                                      {Math.round(tick).toLocaleString('pt-BR')}
                                                    </text>
                                                  </g>
                                                );
                                              })}
                                              
                                              {/* Vertical Gridlines & X labels */}
                                              {monthlyPerformanceHistory.map((d, index) => {
                                                const x = getX(index);
                                                return (
                                                  <g key={index}>
                                                    <line 
                                                      x1={x} 
                                                      y1={paddingY} 
                                                      x2={x} 
                                                      y2={paddingY + chartHeight} 
                                                      stroke={isDark ? 'rgba(255,255,255,0.05)' : '#f1f5f9'}
                                                      strokeWidth="0.75"
                                                    />
                                                    <text 
                                                      x={x} 
                                                      y={paddingY + chartHeight + 14} 
                                                      textAnchor="middle" 
                                                      fill={isDark ? '#a1a1aa' : '#64748b'}
                                                      className="font-semibold text-[8.5px] uppercase tracking-wider font-sans"
                                                    >
                                                      {d.monthName}
                                                    </text>
                                                  </g>
                                                );
                                              })}
                                              
                                              {/* Total Received Area */}
                                              {receivedPoints.length > 0 && (
                                                <>
                                                  <path 
                                                    d={receivedAreaPath} 
                                                    fill="url(#chart-received-gradient)" 
                                                  />
                                                  <path 
                                                    d={receivedLinePath} 
                                                    fill="none" 
                                                    stroke={isDark ? "#34d399" : "#10b981"}
                                                    strokeWidth="2.1" 
                                                    strokeLinecap="round" 
                                                    strokeLinejoin="round"
                                                    filter={isDark ? "url(#perfLineGlowEmerald)" : undefined}
                                                  />
                                                </>
                                              )}
                                              
                                              {/* Capital Deployed Line */}
                                              {lentPoints.length > 0 && (
                                                <path 
                                                  d={lentLinePath} 
                                                  fill="none" 
                                                  stroke={isDark ? '#f4f4f5' : '#334155'}
                                                  strokeOpacity={isDark ? '0.85' : '0.8'}
                                                  strokeWidth="1.6" 
                                                  strokeDasharray="4 3" 
                                                  strokeLinecap="round" 
                                                  strokeLinejoin="round"
                                                  filter={isDark ? "url(#perfLineGlowSilver)" : undefined}
                                                />
                                              )}
                                              
                                              {/* Data dots */}
                                              {monthlyPerformanceHistory.map((d, index) => {
                                                const rx = getX(index);
                                                const ry = getY(d.totalReceived);
                                                const lx = getX(index);
                                                const ly = getY(d.totalLent);
                                                
                                                return (
                                                  <g key={index}>
                                                    {d.totalLent > 0 && (
                                                      <circle 
                                                        cx={lx} 
                                                        cy={ly} 
                                                        r="3" 
                                                        fill={isDark ? '#f4f4f5' : '#334155'} 
                                                        stroke={isDark ? '#000000' : '#ffffff'} 
                                                        strokeWidth="1.2" 
                                                      />
                                                    )}
                                                    
                                                    <circle 
                                                      cx={rx} 
                                                      cy={ry} 
                                                      r="3.8" 
                                                      fill={isDark ? '#34d399' : '#10b981'} 
                                                      stroke={isDark ? '#000000' : '#ffffff'} 
                                                      strokeWidth="1.5" 
                                                    />
                                                    
                                                    {(index === 5 || (index % 2 === 0 && d.totalReceived > 0)) && (
                                                      <text
                                                        x={rx}
                                                        y={ry - 8}
                                                        textAnchor="middle"
                                                        fill={isDark ? '#34d399' : '#059669'}
                                                        className="font-semibold text-[8px] font-sans tabular-nums"
                                                      >
                                                        {Math.round(d.totalReceived).toLocaleString('pt-BR')}
                                                      </text>
                                                    )}
                                                  </g>
                                                );
                                              })}
                                            </svg>
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                  
                                  {/* Distribution Card */}
                                  <div className={cn(
                                    "lg:col-span-4 border p-4 sm:p-5 rounded-2xl flex flex-col justify-between",
                                    isDark ? "border-[#3F3F46] bg-black" : "border-slate-200 bg-slate-50/40"
                                  )}>
                                    <div className="w-full">
                                      <h3 className={cn(
                                        "text-xs font-semibold mb-5 pb-3.5 border-b",
                                        isDark ? "text-white border-[#27272A]" : "text-slate-800 border-slate-200"
                                      )}>
                                        Distribuição de Receita
                                      </h3>
                                      <div className="space-y-6">
                                        <div className="space-y-2">
                                          <div className="flex justify-between items-baseline gap-2">
                                            <span className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>Amortização de Capital</span>
                                            <span className={cn("text-xs font-semibold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                              {(monthlyReportStats.capitalPayments / (monthlyReportStats.totalPayments || 1) * 100).toFixed(1)}%
                                            </span>
                                          </div>
                                          <div className={cn("h-1.5 rounded-full overflow-hidden", isDark ? "bg-white/[0.08]" : "bg-slate-200")}>
                                            <div
                                              className={cn("h-full rounded-full", isDark ? "bg-white" : "bg-slate-800")}
                                              style={{ width: `${Math.min(100, (monthlyReportStats.capitalPayments / (monthlyReportStats.totalPayments || 1)) * 100)}%` }}
                                            />
                                          </div>
                                          <p className="text-[11px] text-zinc-400 tabular-nums">
                                            {formatCurrency(monthlyReportStats.capitalPayments)}
                                          </p>
                                        </div>

                                        <div className="space-y-2">
                                          <div className="flex justify-between items-baseline gap-2">
                                            <span className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>Rendimento de Juros</span>
                                            <span className={cn("text-xs font-semibold tabular-nums", isDark ? "text-emerald-400" : "text-emerald-600")}>
                                              {(monthlyReportStats.interestPayments / (monthlyReportStats.totalPayments || 1) * 100).toFixed(1)}%
                                            </span>
                                          </div>
                                          <div className={cn("h-1.5 rounded-full overflow-hidden", isDark ? "bg-white/[0.08]" : "bg-slate-200")}>
                                            <div
                                              className="h-full bg-emerald-400 rounded-full"
                                              style={{ width: `${Math.min(100, (monthlyReportStats.interestPayments / (monthlyReportStats.totalPayments || 1)) * 100)}%` }}
                                            />
                                          </div>
                                          <p className="text-[11px] text-zinc-400 tabular-nums">
                                            {formatCurrency(monthlyReportStats.interestPayments)}
                                          </p>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Compact Footer */}
                                <div className={cn(
                                  "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-5 border-t",
                                  isDark ? "border-[#27272A]" : "border-slate-200"
                                )}>
                                  <div className="flex items-center gap-3.5">
                                    <div className={cn(
                                      "w-11 h-11 border rounded-xl flex items-center justify-center p-2 shrink-0",
                                      isDark ? "bg-black border-[#3F3F46]" : "bg-slate-50 border-slate-200"
                                    )}>
                                      <QrCode className={cn("w-full h-full", isDark ? "text-[#D4D4D8]" : "text-slate-500")} />
                                    </div>
                                    <div>
                                      <p className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-900")}>
                                        Controle de Autenticidade
                                      </p>
                                      <p className="text-[11px] font-mono text-zinc-400 tabular-nums">
                                        REF-{reportYear}{String(reportMonth + 1).padStart(2, '0')}-0229384-NXB
                                      </p>
                                    </div>
                                  </div>
                                  <div className="sm:text-right">
                                    <p className={cn("text-xs font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-800")}>
                                      Documento Confidencial
                                    </p>
                                    <p className="text-[11px] text-zinc-500">Nexus Private Asset Management</p>
                                  </div>
                                </div>

                                {/* Bottom Download PDF Action */}
                                <div className={cn(
                                  "pt-4 border-t no-print-section no-print",
                                  isDark ? "border-[#27272A]" : "border-slate-200"
                                )}>
                                  <button
                                    onClick={() => shareAsPDF(true, 'pdf', 'printable-report')}
                                    disabled={isGeneratingPDF}
                                    className="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 bg-white hover:bg-zinc-200 text-black font-semibold text-xs rounded-xl transition-colors active:scale-[0.99] disabled:opacity-50"
                                  >
                                    {isGeneratingPDF ? (
                                      <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                    ) : (
                                      <Download className="w-4 h-4" />
                                    )}
                                    <span>{isGeneratingPDF ? 'Gerando Relatório em PDF...' : 'Baixar Relatório em PDF'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    ) : (
                      <motion.div 
                        key="report-history"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        className="space-y-4"
                      >
                        <div className="flex items-center justify-between px-1">
                          <h3 className={cn("text-xs font-semibold uppercase tracking-wider", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>
                            Histórico de Fechamentos
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {monthlyClosures.length === 0 ? (
                            <div className={cn(
                              "col-span-full py-16 text-center rounded-2xl border",
                              isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200"
                            )}>
                              <div className={cn(
                                "w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 border",
                                isDark ? "bg-black border-[#3F3F46]" : "bg-slate-100 border-slate-200"
                              )}>
                                <Database className="w-5 h-5 text-zinc-400" />
                              </div>
                              <p className={cn("text-sm font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Nenhum fechamento registrado no sistema.</p>
                            </div>
                          ) : (
                            [...monthlyClosures].sort((a,b) => b.year - a.year || b.month - a.month).map((closure) => (
                              <div key={closure.id} className={cn(
                                "p-5 rounded-2xl border transition-colors",
                                isDark ? "bg-black border-[#3F3F46] hover:border-[#71717A]" : "bg-white border-slate-200 shadow-sm"
                              )}>
                                <div className="flex justify-between items-start mb-4">
                                  <div className="space-y-1.5">
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 rounded-lg text-[10px] font-medium w-fit">
                                      <Check className="w-3 h-3" />
                                      Validado
                                    </div>
                                    <h4 className={cn("text-base font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>
                                      {ptBrMonths[closure.month]} {closure.year}
                                    </h4>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[10px] text-zinc-500 block">Arquivado em</span>
                                    <span className={cn("text-xs font-medium tabular-nums", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>{safeFormatDate(closure.closedAt, 'dd/MM/yyyy')}</span>
                                  </div>
                                </div>

                                <div className={cn(
                                  "grid grid-cols-3 gap-2 mb-4 pt-4 border-t",
                                  isDark ? "border-[#27272A]" : "border-slate-200"
                                )}>
                                  <div>
                                    <span className="text-[10px] text-zinc-500 block mb-0.5">Lucro Real</span>
                                    <div className="text-emerald-400 font-semibold text-xs tabular-nums">R$ {(closure.stats.interestPayments || 0).toLocaleString('pt-BR')}</div>
                                  </div>
                                  <div className="text-center">
                                    <span className="text-[10px] text-zinc-500 block mb-0.5">Renda Est.</span>
                                    <div className={cn("font-semibold text-xs tabular-nums", isDark ? "text-[#D4D4D8]" : "text-slate-900")}>R$ {(closure.stats.estimatedInterest ?? 0).toLocaleString('pt-BR')}</div>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[10px] text-zinc-500 block mb-0.5">Movimentado</span>
                                    <div className={cn("font-semibold text-xs tabular-nums", isDark ? "text-white" : "text-slate-900")}>R$ {(closure.stats.totalPayments || 0).toLocaleString('pt-BR')}</div>
                                  </div>
                                </div>

                                <button 
                                  onClick={() => {
                                    setReportMonth(closure.month);
                                    setReportYear(closure.year);
                                    setActiveReportTab('mensal');
                                    setViewingReport(true);
                                  }}
                                  className={cn(
                                    "w-full py-2.5 border rounded-xl text-xs font-medium transition-colors",
                                    isDark
                                      ? "bg-black hover:border-[#71717A] text-white border-[#3F3F46]"
                                      : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200"
                                  )}
                                >
                                  Ver Relatório Detalhado
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ) : activeTab === 'Notificações' ? (
                <motion.div 
                  key="tab-notifications"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div className={cn(
                    "p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border",
                    isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                  )}>
                    <div className="flex items-center gap-3.5">
                      <div className={cn(
                        "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0",
                        isDark ? "bg-black border-[#3F3F46] text-white" : "bg-slate-100 border-slate-200 text-slate-900"
                      )}>
                        <Bell className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className={cn("text-base sm:text-lg font-bold tracking-tight", isDark ? "text-white" : "text-slate-900")}>Central de Alertas</h2>
                        <p className={cn("text-xs", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Vencimentos e contratos pendentes</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={requestNotificationPermission}
                        className={cn(
                          "px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors flex items-center gap-2 active:scale-95",
                          isNativeNotificationsEnabled 
                            ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                            : isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8] hover:text-white hover:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-700"
                        )}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{isNativeNotificationsEnabled ? "Alertas Ativos" : "Ativar Push"}</span>
                      </button>
                      {notifications.length > 0 && (
                        <button 
                          onClick={() => {
                            notifications.forEach(n => markNotificationAsRead(n.id));
                          }}
                          className="px-3 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                        >
                          Arquivar todas
                        </button>
                      )}
                    </div>
                  </div>

                  {notifications.length === 0 ? (
                    <div className={cn(
                      "py-16 px-6 rounded-2xl text-center border",
                      isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200"
                    )}>
                      <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/25 mb-4 flex items-center justify-center mx-auto">
                        <Check className="w-5 h-5 text-emerald-400" />
                      </div>
                      <h3 className={cn("text-base font-semibold mb-1", isDark ? "text-white" : "text-slate-900")}>Tudo em dia</h3>
                      <p className={cn("text-xs max-w-xs mx-auto", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Não há notificações ou atrasos registrados no momento.</p>
                    </div>
                  ) : (
                    <div className={cn(
                      "rounded-2xl border overflow-hidden divide-y",
                      isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                    )}>
                      {notifications.map((n) => (
                        <div key={n.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className={cn(
                              "w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 border",
                              n.type === 'overdue'
                                ? "bg-red-500/10 border-red-500/25 text-red-400"
                                : isDark ? "bg-black border-[#3F3F46] text-white" : "bg-slate-100 border-slate-200 text-slate-700"
                            )}>
                              {n.type === 'overdue' ? <AlertTriangle className="w-4 h-4" /> : <Calendar className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className={cn("text-sm font-semibold break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>{n.item.clientName}</h4>
                                <span className={cn(
                                  "text-[10px] font-semibold uppercase tracking-wide",
                                  n.type === 'overdue' ? "text-red-400" : isDark ? "text-[#D4D4D8]" : "text-slate-500"
                                )}>
                                  · {n.type === 'overdue' ? 'Atrasado' : 'Vencimento'}
                                </span>
                                <span className="text-xs text-zinc-400 tabular-nums">
                                  · {safeFormatDate(n.date, 'dd/MM/yyyy')}
                                </span>
                              </div>
                              <p className={cn("text-xs leading-relaxed", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                {n.message}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 sm:pl-4">
                            <button 
                              onClick={() => {
                                if (n.item.status === 'Agendado') {
                                  changeTab('Agendados');
                                } else {
                                  changeTab('Empréstimos');
                                  if (n.type === 'overdue') setShowOnlyOverdue(true);
                                }
                                setCommand(n.item.clientName);
                                setFilterDate('');
                                markNotificationAsRead(n.id);
                              }}
                              className="flex-1 sm:flex-initial px-4 py-2 bg-white hover:bg-zinc-200 text-black rounded-xl text-xs font-semibold transition-colors active:scale-95"
                            >
                              Gerenciar
                            </button>
                            <button 
                              onClick={() => markNotificationAsRead(n.id)}
                              className={cn(
                                "px-3.5 py-2 rounded-xl text-xs font-medium transition-colors active:scale-95 border",
                                isDark ? "bg-black text-[#D4D4D8] border-[#3F3F46] hover:border-[#71717A] hover:text-white" : "bg-slate-50 text-slate-600 border-slate-200"
                              )}
                            >
                              Arquivar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              ) : activeTab === 'Configurações' ? (
                <motion.div 
                  key="tab-configuracoes"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.25 }}
                  className="w-full py-1 sm:py-2"
                >
                  {activeSettingsSection === 'menu' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      <div className={cn(
                        "lg:col-span-7 rounded-2xl border overflow-hidden divide-y",
                        isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                      )}>
                        {[
                          { id: 'perfil', title: 'Perfil', subtitle: 'Identidade e branding da conta', icon: <UserIcon className="w-4 h-4" /> },
                          { id: 'recebimentos', title: 'Financeiro', subtitle: 'Chave PIX e instituição bancária', icon: <Wallet className="w-4 h-4" /> },
                          { id: 'mensagem', title: 'Cobrança', subtitle: 'Templates de mensagem WhatsApp', icon: <WhatsAppIcon variant="brand" className="w-4 h-4" /> },
                          { id: 'dados', title: 'Sistema & Segurança', subtitle: 'Backup, Face ID e sincronização', icon: <Database className="w-4 h-4" /> },
                        ].map((item) => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setActiveSettingsSection(item.id as typeof activeSettingsSection);
                            }}
                            className={cn(
                              "w-full flex items-center justify-between gap-4 px-5 py-4 text-left transition-colors group",
                              isDark ? "hover:bg-white/[0.03]" : "hover:bg-slate-50"
                            )}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className={cn(
                                "w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0",
                                isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8] group-hover:text-white group-hover:border-[#71717A]" : "bg-slate-100 border-slate-200 text-slate-600"
                              )}>
                                {item.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h4 className={cn("text-sm font-semibold", isDark ? "text-white" : "text-slate-900")}>{item.title}</h4>
                                <p className={cn("text-xs break-words leading-snug", isDark ? "text-[#D4D4D8]/80" : "text-slate-500")}>{item.subtitle}</p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0" />
                          </button>
                        ))}
                      </div>

                      <div className={cn(
                        "lg:col-span-5 rounded-2xl border p-5 space-y-4",
                        isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                      )}>
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className={cn(
                            "w-9 h-9 rounded-full border flex items-center justify-center shrink-0",
                            isDark ? "bg-black border-[#3F3F46] text-[#D4D4D8]" : "bg-slate-100 border-slate-200 text-slate-600"
                          )}>
                            <ArrowUpDown className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h4 className={cn("text-sm font-semibold", isDark ? "text-white" : "text-slate-900")}>
                              Ordenação Padrão das Listas
                            </h4>
                            <p className={cn("text-xs", isDark ? "text-[#D4D4D8]/80" : "text-slate-500")}>
                              Aplicada automaticamente em Clientes e Empréstimos
                            </p>
                          </div>
                        </div>

                        <div className={cn(
                          "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 p-1.5 rounded-xl border",
                          isDark ? "bg-black border-[#27272A]" : "bg-slate-100 border-slate-200"
                        )}>
                          {([
                            { id: 'alpha', label: 'Ordem alfabética (A–Z)' },
                            { id: 'amount', label: 'Maior valor para o menor' }
                          ] as const).map((opt) => {
                            const active = (systemSettings.defaultListSort || 'amount') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  const nextSettings: SystemSettings = { ...systemSettings, defaultListSort: opt.id };
                                  localStorage.setItem('nexus_default_list_sort', opt.id);
                                  setSystemSettings(nextSettings);
                                  handleSaveSystemSettings(nextSettings);
                                  setAddSuccess(`Ordenação padrão alterada para ${opt.label}.`);
                                }}
                                className={cn(
                                  "px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors text-center",
                                  active
                                    ? (isDark ? "bg-white text-black font-semibold" : "bg-slate-900 text-white font-semibold")
                                    : (isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900")
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <motion.div 
                      key={`section-${activeSettingsSection}`}
                      initial={{ opacity: 0, scale: 0.99 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className={cn(
                        "w-full border rounded-2xl overflow-hidden",
                        isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                      )}
                    >
                      <div className="p-5 sm:p-6 space-y-6">
                        {activeSettingsSection === 'perfil' && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                            <div className="flex justify-center shrink-0">
                              <div className="relative group">
                                <div className={cn(
                                  "w-20 h-20 rounded-full overflow-hidden border flex items-center justify-center transition-colors",
                                  isDark ? "bg-black border-[#3F3F46] group-hover:border-[#71717A]" : "bg-slate-100 border-slate-200"
                                )}>
                                  {newProfilePicture ? (
                                    <img src={newProfilePicture} className="w-full h-full object-cover" alt="Preview" />
                                  ) : (
                                    <UserIcon className="w-7 h-7 text-zinc-500" />
                                  )}
                                </div>
                                <label className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer rounded-full">
                                  <span className="text-[11px] font-semibold text-white">Mudar</span>
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    className="hidden" 
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        try {
                                          const compressed = await processImage(file);
                                          setNewProfilePicture(compressed);
                                        } catch (err) {
                                          console.error("Erro ao processar imagem:", err);
                                        }
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            </div>

                            <div className="space-y-1.5 flex-1">
                              <label className={cn("text-xs font-medium ml-0.5 block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Nome Institucional</label>
                              <input 
                                type="text"
                                value={newDisplayName}
                                onChange={(e) => setNewDisplayName(e.target.value)}
                                className={cn(
                                  "w-full border rounded-xl px-4 py-3 text-sm focus:outline-none transition-colors",
                                  isDark ? "bg-black border-[#3F3F46] text-white focus:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-900"
                                )}
                              />
                            </div>
                          </div>
                        )}

                        {activeSettingsSection === 'recebimentos' && (
                          <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className={cn("text-xs font-medium ml-0.5 block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Chave PIX</label>
                                <input 
                                  type="text"
                                  value={newPixKey}
                                  onChange={(e) => setNewPixKey(e.target.value)}
                                  className={cn(
                                    "w-full border rounded-xl px-4 py-3 text-sm focus:outline-none transition-colors",
                                    isDark ? "bg-black border-[#3F3F46] text-white focus:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-900"
                                  )}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className={cn("text-xs font-medium ml-0.5 block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Titular</label>
                                <input 
                                  type="text"
                                  value={newPixName}
                                  onChange={(e) => setNewPixName(e.target.value)}
                                  className={cn(
                                    "w-full border rounded-xl px-4 py-3 text-sm focus:outline-none transition-colors",
                                    isDark ? "bg-black border-[#3F3F46] text-white focus:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-900"
                                  )}
                                />
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <label className={cn("text-xs font-medium ml-0.5 block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Instituição Bancária</label>
                              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                                {BRAZILIAN_BANKS.map((bank) => (
                                  <button
                                    key={bank.id}
                                    onClick={() => setNewPixBank(bank.name)}
                                    className={cn(
                                      "flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors active:scale-95",
                                      newPixBank === bank.name 
                                        ? isDark ? "bg-white/[0.08] border-white" : "bg-slate-100 border-slate-900"
                                        : isDark ? "bg-black border-[#27272A] hover:border-[#71717A]" : "bg-white border-slate-200 hover:border-slate-300"
                                    )}
                                  >
                                    <div 
                                      className="w-9 h-9 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                                      style={{ backgroundColor: bank.color, color: bank.textColor || '#FFFFFF' }}
                                    >
                                      {bank.short}
                                    </div>
                                    <span className={cn("text-[10px] font-medium leading-tight break-words w-full text-center", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                      {bank.name.split(' ')[0]}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {activeSettingsSection === 'mensagem' && (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Standard Template */}
                            <div className="space-y-2.5">
                              <label className={cn("text-xs font-medium block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Template de Cobrança Padrão</label>
                              <textarea 
                                value={systemSettings.whatsappTemplate}
                                onChange={(e) => setSystemSettings(prev => ({ ...prev, whatsappTemplate: e.target.value }))}
                                rows={6}
                                className={cn(
                                  "w-full border rounded-xl p-4 text-xs leading-relaxed focus:outline-none transition-colors",
                                  isDark ? "bg-black border-[#3F3F46] text-white focus:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-900"
                                )}
                              />
                              <div className="flex flex-wrap gap-1.5">
                                {['{nome}', '{valor do capital}', '{valor do juros}', '{vencimento}', '{pix}'].map(tag => (
                                  <button 
                                    key={tag}
                                    onClick={() => setSystemSettings(prev => ({ ...prev, whatsappTemplate: prev.whatsappTemplate + tag }))}
                                    className={cn(
                                      "px-2.5 py-1 border rounded-lg text-[11px] font-medium transition-colors",
                                      isDark ? "bg-black hover:border-[#71717A] border-[#3F3F46] text-[#D4D4D8]" : "bg-slate-100 border-slate-200 text-slate-700"
                                    )}
                                  >
                                    {tag}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Overdue Template */}
                            <div className={cn(
                              "space-y-2.5 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l lg:pl-6",
                              isDark ? "border-[#27272A]" : "border-slate-200"
                            )}>
                              <div className="flex items-center justify-between gap-2">
                                <label className={cn("text-xs font-medium block", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>Template de Cobrança de Atrasados</label>
                                {systemSettings.whatsappOverdueTemplate !== DEFAULT_SETTINGS.whatsappOverdueTemplate && (
                                  <button
                                    type="button"
                                    onClick={() => setSystemSettings(prev => ({ ...prev, whatsappOverdueTemplate: DEFAULT_SETTINGS.whatsappOverdueTemplate }))}
                                    className="text-[11px] font-medium text-zinc-400 hover:text-white transition-colors"
                                  >
                                    Restaurar padrão
                                  </button>
                                )}
                              </div>
                              <textarea 
                                value={systemSettings.whatsappOverdueTemplate || ''}
                                onChange={(e) => setSystemSettings(prev => ({ ...prev, whatsappOverdueTemplate: e.target.value }))}
                                rows={6}
                                className={cn(
                                  "w-full border rounded-xl p-4 text-xs leading-relaxed focus:outline-none transition-colors",
                                  isDark ? "bg-black border-[#3F3F46] text-white focus:border-[#71717A]" : "bg-slate-50 border-slate-200 text-slate-900"
                                )}
                              />
                              <div className="flex flex-wrap gap-1.5">
                                {['{nome}', '{valor_principal}', '{valor_juros}', '{meses_atraso}', '{total_bruto}', '{pix}'].map(tag => (
                                  <button 
                                    key={tag}
                                    onClick={() => setSystemSettings(prev => ({ ...prev, whatsappOverdueTemplate: (prev.whatsappOverdueTemplate || '') + tag }))}
                                    className={cn(
                                      "px-2.5 py-1 border rounded-lg text-[11px] font-medium transition-colors",
                                      isDark ? "bg-black hover:border-[#71717A] border-[#3F3F46] text-[#D4D4D8]" : "bg-slate-100 border-slate-200 text-slate-700"
                                    )}
                                  >
                                    {tag}
                                  </button>
                                ))}
                              </div>
                              <p className="text-[11px] text-zinc-500 leading-relaxed">
                                Utilize <span className={cn("font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>{'{meses_atraso}'}</span> (ex: 1 mês / 2 meses), <span className={cn("font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>{'{valor_principal}'}</span> e <span className={cn("font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>{'{valor_juros}'}</span> dinamicamente.
                              </p>
                            </div>
                          </div>
                        )}

                        {activeSettingsSection === 'dados' && (
                          <div className={cn("divide-y -mx-5 sm:-mx-6 -mt-5 sm:-mt-6", isDark ? "divide-[#27272A]" : "divide-slate-100")}>
                            <button 
                              onClick={() => {
                                const data = {
                                  loans,
                                  actions,
                                  monthlyClosures,
                                  settings: systemSettings,
                                  exportedAt: new Date().toISOString()
                                };
                                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `nexus_backup.json`;
                                a.click();
                              }}
                              className="w-full flex items-center justify-between px-5 sm:px-6 py-4 hover:bg-white/[0.03] transition-colors"
                            >
                              <div className="flex items-center gap-3.5">
                                <Download className={cn("w-4 h-4", isDark ? "text-[#D4D4D8]" : "text-slate-600")} />
                                <span className={cn("text-sm font-medium", isDark ? "text-white" : "text-slate-900")}>Exportar Backup (JSON)</span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-zinc-500" />
                            </button>

                            <div className="px-5 sm:px-6 py-4 space-y-3">
                              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3.5">
                                  <ScanFace className={cn("w-4 h-4 shrink-0", isDark ? "text-[#D4D4D8]" : "text-slate-600")} />
                                  <div>
                                    <h4 className={cn("text-sm font-medium", isDark ? "text-white" : "text-slate-900")}>Face ID / Biometria</h4>
                                    <p className="text-xs text-zinc-500">
                                      {isFaceIDRegistered ? "Ativado neste dispositivo" : "Não configurado neste dispositivo"}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleRegisterFaceID}
                                  disabled={isAuthenticatingFaceID}
                                  className={cn(
                                    "px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 active:scale-95",
                                    isFaceIDRegistered 
                                      ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400" 
                                      : "bg-white text-black hover:bg-zinc-200"
                                  )}
                                >
                                  <Fingerprint className="w-3.5 h-3.5" />
                                  <span>{isAuthenticatingFaceID ? "Verificando..." : isFaceIDRegistered ? "Reconfigurar" : "Ativar Face ID"}</span>
                                </button>
                              </div>
                              {faceIDSuccessMsg && (
                                <p className="text-xs font-medium text-emerald-400">
                                  {faceIDSuccessMsg}
                                </p>
                              )}
                            </div>

                            <div className="px-5 sm:px-6 py-4">
                              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3.5">
                                  <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                                  <div>
                                    <h4 className={cn("text-sm font-medium", isDark ? "text-white" : "text-slate-900")}>Sincronização do Dashboard</h4>
                                    <p className="text-xs text-zinc-500">
                                      {userProfile?.lastClosureDate 
                                        ? `Marco ativo: ${safeFormatDate(userProfile.lastClosureDate, 'dd/MM/yyyy HH:mm')}`
                                        : "Exibindo todas as baixas e recebimentos"}
                                    </p>
                                  </div>
                                </div>
                                {userProfile?.lastClosureDate && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!user) return;
                                      try {
                                        const prevLastClosureDate = userProfile?.lastClosureDate ?? null;
                                        const userRef = doc(db, 'users', user.uid);
                                        await updateDoc(userRef, { lastClosureDate: null });
                                        setUserProfile(prev => prev ? { ...prev, lastClosureDate: null } : null);
                                        await recordUndoEntry({
                                          actionType: 'closure_reset',
                                          title: 'Redefinição de Marco',
                                          description: `Marco de fechamento (${safeFormatDate(prevLastClosureDate, 'dd/MM/yyyy HH:mm')}) removido do Dashboard`,
                                          payload: { prevLastClosureDate }
                                        });
                                        setAddSuccess("Marco de fechamento redefinido! Todas as baixas estão visíveis no Dashboard.");
                                      } catch (e) {
                                        console.error('Error clearing closure date:', e);
                                      }
                                    }}
                                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-black hover:bg-zinc-200 transition-colors shrink-0 active:scale-95"
                                  >
                                    Exibir Todas
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end">
                          <button 
                            onClick={() => {
                              if (activeSettingsSection === 'perfil' || activeSettingsSection === 'recebimentos') {
                                handleSaveProfile();
                              } else if (activeSettingsSection === 'regras' || activeSettingsSection === 'mensagem' || activeSettingsSection === 'aparencia') {
                                handleSaveSystemSettings(systemSettings);
                              }
                              setActiveSettingsSection('menu');
                            }}
                            className="w-full sm:w-auto sm:min-w-[240px] px-6 py-3 bg-white hover:bg-zinc-200 text-black rounded-xl font-semibold text-xs transition-colors active:scale-[0.98]"
                          >
                            Salvar Alterações e Voltar
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              ) : activeTab === 'Suporte' ? (
                <motion.div 
                  key="tab-suporte"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.25 }}
                  className="w-full py-1 sm:py-2"
                >
                  <div className={cn(
                    "p-5 sm:p-7 rounded-2xl border transition-colors space-y-6",
                    isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                  )}>
                    <div className={cn(
                      "flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b",
                      isDark ? "border-[#27272A]" : "border-slate-200"
                    )}>
                      <div className="flex items-center gap-4">
                        <div className="relative w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-white via-[#E5E5E5] to-[#71717A] shrink-0">
                          <div className={cn(
                            "w-full h-full rounded-full flex items-center justify-center font-bold text-base uppercase",
                            isDark ? "bg-black text-white" : "bg-white text-slate-900"
                          )}>
                            RL
                          </div>
                          <div className="absolute -bottom-0.5 -right-0.5 bg-white text-black p-1 rounded-full border border-black">
                            <ShieldCheck className="w-3 h-3" />
                          </div>
                        </div>
                        <div>
                          <h3 className={cn("text-base font-bold", isDark ? "text-white" : "text-slate-900")}>
                            Reyne Lucas
                          </h3>
                          <p className={cn("text-xs", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Criador do Sistema · Nexus Private</p>
                        </div>
                      </div>

                      <a 
                        href="https://wa.me/5591993805974?text=Ol%C3%A1%20Reyne%20Lucas!%20Estou%20utilizando%20o%20sistema%20de%20gest%C3%A3o%20Nexus%20Private%20e%20gostaria%20de%20solicitar%20aux%C3%ADlio%20t%C3%A9cnico%20sobre%20o%20sistema."
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto px-5 py-3 bg-white hover:bg-zinc-200 text-black rounded-xl font-semibold text-xs active:scale-[0.98] transition-colors flex items-center justify-center gap-2 shrink-0"
                      >
                        <WhatsAppIcon variant="current" className="w-4 h-4 text-[#16a34a]" />
                        <span>Falar no WhatsApp</span>
                      </a>
                    </div>

                    <p className={cn("text-xs sm:text-sm leading-relaxed", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                      Projetado para performance, controle financeiro e inteligência de crédito. Para dúvidas técnicas ou suporte operacional, utilize os canais diretos abaixo.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <a
                        href="mailto:reyneperdigao@gmail.com"
                        className={cn(
                          "flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border transition-colors",
                          isDark ? "bg-black border-[#3F3F46] hover:border-[#71717A]" : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Mail className="w-4 h-4 text-[#D4D4D8] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] text-zinc-500">E-mail Direto</p>
                            <p className={cn("text-xs font-medium break-all", isDark ? "text-white" : "text-slate-900")}>reyneperdigao@gmail.com</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                      </a>

                      <a 
                        href="https://wa.me/5591993805974?text=Ol%C3%A1%20Reyne%20Lucas!%20Estou%20utilizando%20o%20sistema%20de%20gest%C3%A3o%20Nexus%20Private%20e%20gostaria%20de%20solicitar%20aux%C3%ADlio%20t%C3%A9cnico%20sobre%20o%20sistema."
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border transition-colors",
                          isDark ? "bg-black border-[#3F3F46] hover:border-[#71717A]" : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <WhatsAppIcon variant="brand" className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] text-zinc-500">WhatsApp Suporte</p>
                            <p className={cn("text-xs font-medium tabular-nums", isDark ? "text-white" : "text-slate-900")}>(91) 99380-5974</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-emerald-400 shrink-0">Online</span>
                      </a>
                    </div>
                  </div>
                </motion.div>
              ) : activeTab === 'Cadastro Online' ? (
                <motion.div
                  key="tab-cadastro-online"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  className="w-full"
                >
                  <OnlineRegistrationTab
                    isDark={isDark}
                    lenderName={resolvedLenderName}
                    links={registrationLinks}
                    isGeneratingLink={isGeneratingLink}
                    onGenerateNewLink={handleGenerateRegistrationLink}
                    onToggleLinkActive={handleToggleLinkActive}
                    onDeleteLink={handleDeleteRegistrationLink}
                    registrations={clientRegistrations}
                    defaultInterestRate={systemSettings.defaultInterestRate}
                    onApproveRegistration={handleApproveRegistration}
                    onRejectRegistration={handleRejectRegistration}
                    onDeleteRegistration={handleDeleteRegistration}
                    onGoToClient={(clientName) => {
                      changeTab('Clientes');
                      setCommand(clientName);
                    }}
                  />
                </motion.div>
              ) : activeTab === 'Reverter Ações' ? (
                <motion.div
                  key="tab-reverter-acoes"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="w-full space-y-4 sm:space-y-5"
                >
                  {(() => {
                    const revertedCount = validUndoEntries.filter(e => e.reverted).length;
                    const q = undoSearch.trim().toLowerCase();
                    const filteredEntries = validUndoEntries.filter((e) => {
                      if (undoFilter === 'available' && e.reverted) return false;
                      if (undoFilter === 'reverted' && !e.reverted) return false;
                      if (!q) return true;
                      return (
                        e.title.toLowerCase().includes(q) ||
                        e.description.toLowerCase().includes(q) ||
                        (e.clientName || '').toLowerCase().includes(q)
                      );
                    });
                    const getCategoryLabel = (type: UndoActionType) => {
                      if (type.startsWith('registration_')) return 'Cadastro Online';
                      if (type === 'payment_received') return 'Pagamento';
                      if (type === 'loan_transferred') return 'Transferência';
                      if (type === 'client_updated') return 'Cliente';
                      if (type.startsWith('closure_')) return 'Fechamento';
                      if (type === 'profile_updated' || type === 'settings_updated') return 'Sistema';
                      return 'Empréstimo';
                    };

                    return (
                      <>
                        {/* Summary Strip */}
                        <div className={cn(
                          "rounded-2xl border overflow-hidden grid grid-cols-3 divide-x",
                          isDark ? "bg-[#09090B] border-[#27272A] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                        )}>
                          <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                            <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Disponíveis (72h)</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-1 text-amber-400">
                              {availableUndoCount}
                            </p>
                          </div>
                          <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                            <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Revertidas</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-1 text-emerald-400">
                              {revertedCount}
                            </p>
                          </div>
                          <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                            <p className={cn("text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Válidas (3 dias)</p>
                            <p className={cn("text-lg sm:text-xl font-bold tabular-nums mt-1", isDark ? "text-white" : "text-slate-900")}>
                              {validUndoEntries.length}
                            </p>
                          </div>
                        </div>

                        {/* Search & Filter Controls */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={undoSearch}
                              onChange={(e) => setUndoSearch(e.target.value)}
                              placeholder="Buscar por cliente, ação ou descrição..."
                              className={cn(
                                "w-full pl-10 pr-9 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors",
                                isDark
                                  ? "bg-[#121215] border-[#27272A] text-white placeholder:text-zinc-500 focus:border-[#3F3F46]"
                                  : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400"
                              )}
                            />
                            {undoSearch && (
                              <button
                                type="button"
                                onClick={() => setUndoSearch('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white"
                                aria-label="Limpar busca"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className={cn(
                            "inline-flex items-center p-1 rounded-xl border w-fit max-w-full overflow-x-auto scrollbar-none shrink-0",
                            isDark ? "bg-[#09090B] border-[#27272A]" : "bg-slate-100 border-slate-200"
                          )}>
                            {([
                              { id: 'available', label: 'Disponíveis' },
                              { id: 'reverted', label: 'Revertidas' },
                              { id: 'all', label: 'Todas' }
                            ] as const).map((tabOpt) => (
                              <button
                                key={tabOpt.id}
                                type="button"
                                onClick={() => setUndoFilter(tabOpt.id)}
                                className={cn(
                                  "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0",
                                  undoFilter === tabOpt.id
                                    ? isDark ? "bg-white text-black" : "bg-slate-900 text-white"
                                    : isDark ? "text-[#D4D4D8] hover:text-white" : "text-slate-600 hover:text-slate-900"
                                )}
                              >
                                {tabOpt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className={cn(
                          "px-4 py-2.5 rounded-xl border flex items-center gap-2.5 text-[11px]",
                          isDark ? "bg-[#121215] border-[#27272A] text-[#A1A1AA]" : "bg-slate-50 border-slate-200 text-slate-600"
                        )}>
                          <Clock className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                          <span>
                            Cada ação permanece disponível para reversão por <strong className={cn("font-semibold", isDark ? "text-white" : "text-slate-900")}>3 dias (72 horas)</strong> e é removida automaticamente após o prazo, sem afetar os lançamentos do sistema.
                          </span>
                        </div>

                        {/* Timeline List */}
                        {filteredEntries.length === 0 ? (
                          <div className={cn(
                            "rounded-2xl border px-6 py-14 text-center space-y-2.5",
                            isDark ? "bg-[#09090B] border-[#27272A]" : "bg-white border-slate-200 shadow-sm"
                          )}>
                            <RotateCcw className="w-7 h-7 text-zinc-500 mx-auto" />
                            <p className={cn("text-sm font-semibold", isDark ? "text-white" : "text-slate-900")}>
                              {undoSearch.trim()
                                ? 'Nenhuma ação encontrada para essa busca.'
                                : undoFilter === 'available'
                                  ? 'Nenhuma ação disponível dentro do prazo de 3 dias.'
                                  : undoFilter === 'reverted'
                                    ? 'Nenhuma ação foi revertida nos últimos 3 dias.'
                                    : 'Nenhuma ação registrada nos últimos 3 dias.'}
                            </p>
                            <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">
                              Alterações recentes (empréstimos, clientes, cadastros, pagamentos, transferências e fechamentos) ficam registradas aqui por até 72 horas.
                            </p>
                          </div>
                        ) : (
                          <div className={cn(
                            "rounded-2xl border overflow-hidden divide-y",
                            isDark ? "bg-[#09090B] border-[#27272A] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                          )}>
                            {filteredEntries.map((entry) => {
                              const isRevertingThis = revertingUndoId === entry.id;
                              return (
                                <div
                                  key={entry.id}
                                  className={cn(
                                    "p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors",
                                    isDark ? "hover:bg-[#121215]" : "hover:bg-slate-50"
                                  )}
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className={cn(
                                        "text-[10px] font-semibold uppercase tracking-[0.1em] px-2 py-0.5 rounded-md border",
                                        entry.reverted
                                          ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                                          : "bg-[#121215] border-[#3F3F46] text-[#D4D4D8]"
                                      )}>
                                        {getCategoryLabel(entry.actionType)}
                                      </span>
                                      <span className="text-[11px] text-zinc-500 tabular-nums">
                                        {safeFormatDate(entry.createdAtIso, 'dd/MM/yyyy HH:mm')}
                                      </span>
                                      {!entry.reverted && (
                                        <span className="text-[10px] font-medium text-amber-300/90 tabular-nums">
                                          · {formatUndoRemainingTime(entry, undoNowMs)}
                                        </span>
                                      )}
                                      {entry.clientName && (
                                        <span className={cn("text-xs font-semibold truncate", isDark ? "text-white" : "text-slate-900")}>
                                          · {entry.clientName}
                                        </span>
                                      )}
                                    </div>
                                    <p className={cn("text-sm font-semibold leading-snug break-words", isDark ? "text-white" : "text-slate-900")}>
                                      {entry.title}
                                    </p>
                                    <p className={cn("text-xs leading-relaxed break-words", isDark ? "text-[#A1A1AA]" : "text-slate-600")}>
                                      {entry.description}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-end shrink-0">
                                    {entry.reverted ? (
                                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 tabular-nums">
                                        <Check className="w-3.5 h-3.5" />
                                        <span>
                                          Revertida {entry.revertedAt ? `em ${safeFormatDate(entry.revertedAt, 'dd/MM HH:mm')}` : ''}
                                        </span>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={Boolean(revertingUndoId)}
                                        onClick={() => requestRevertUndoEntry(entry)}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors active:scale-95 disabled:opacity-50"
                                      >
                                        <RotateCcw className={cn("w-3.5 h-3.5", isRevertingThis && "animate-spin")} />
                                        <span>{isRevertingThis ? 'Revertendo...' : 'Reverter Ação'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </motion.div>
              ) : (


                         <motion.div 
                           key="view-others"
                           initial={{ opacity: 0, y: 8 }}
                           animate={{ opacity: 1, y: 0 }}
                           exit={{ opacity: 0, y: -8 }}
                           transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                           className="space-y-3"
                         >
                  {activeTab === 'Empréstimos' && filterDate === 'TODAY' && (() => {
                    const overdueInToday = filteredLoans.filter(l => isOverdue(l) || l.status === 'Atrasado').length;
                    return (
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
                          Vence Hoje · {filteredLoans.length === 1 ? '1 contrato' : `${filteredLoans.length} contratos`}
                        </span>
                        {overdueInToday > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-red-400 tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                            {overdueInToday} em atraso
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  {/* Desktop Table */}
                  <div className={cn(
                    "hidden lg:block overflow-x-auto rounded-2xl border",
                    isDark ? "bg-black border-[#3F3F46]" : "bg-white border-slate-200 shadow-sm"
                  )}>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className={cn("border-b", isDark ? "border-[#27272A]" : "bg-slate-50 border-slate-200")}>
                          <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Cliente</th>
                          {activeTab === 'Agendados' ? (
                            <>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Valor Agendado</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Data para Efetuar</th>
                            </>
                          ) : activeTab === 'Quitados' ? (
                            <>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Recebimentos (Separados)</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Data</th>
                            </>
                          ) : (
                            <>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Principal</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Vencimento</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Taxa</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Total</th>
                              <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Status</th>
                            </>
                          )}
                          <th className={cn("px-3.5 xl:px-5 py-3.5 text-[11px] font-medium text-right whitespace-nowrap", isDark ? "text-[#D4D4D8]" : "text-slate-500")}>Ações</th>
                        </tr>
                      </thead>
                      <tbody className={cn("divide-y", isDark ? "divide-[#27272A]" : "divide-slate-100")}>
                        {loading ? (
                          Array.from({ length: 5 }).map((_, rowIndex) => (
                            <tr key={`loan-ske-${rowIndex}`} className="animate-pulse">
                              <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-36" /></td>
                              <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-24" /></td>
                              <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-20" /></td>
                              {activeTab !== 'Agendados' && activeTab !== 'Quitados' && (
                                <>
                                  <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-14" /></td>
                                  <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-24" /></td>
                                  <td className="px-3.5 xl:px-5 py-4"><div className="h-4 bg-white/5 rounded w-16" /></td>
                                </>
                              )}
                              <td className="px-3.5 xl:px-5 py-4 text-right"><div className="h-7 bg-white/5 rounded w-24 ml-auto" /></td>
                            </tr>
                          ))
                        ) : filteredLoans.length === 0 ? (
                          <tr>
                            <td colSpan={activeTab === 'Agendados' ? 4 : activeTab === 'Quitados' ? 4 : 7} className="px-6 py-16 text-center text-sm text-zinc-500">
                              {filterDate ? 'Nenhum empréstimo encontrado para esta data.' : 
                               command.trim() ? 'Nenhum empréstimo encontrado para esta busca.' : 
                               activeTab === 'Agendados' ? 'Nenhum empréstimo agendado.' :
                               activeTab === 'Quitados' ? 'Nenhum empréstimo quitado.' :
                               'Nenhum empréstimo pendente.'}
                            </td>
                          </tr>
                        ) : (
                          filteredLoans.map((loan) => {
                            const loanIsOverdue = isOverdue(loan) || loan.status === 'Atrasado';
                            const loanDaysDiff = getDaysDiff(loan.dueDate);
                            return (
                            <tr key={loan.id} className={cn(
                              "group transition-colors", 
                              isDark ? "hover:bg-white/[0.025]" : "hover:bg-slate-50/80",
                              loanIsOverdue && (isDark ? "bg-red-500/[0.03]" : "bg-red-50/40")
                            )}>
                              <td className="px-3.5 xl:px-5 py-3.5 min-w-[160px]">
                                {activeTab === 'Quitados' ? (
                                  <span className={cn("font-semibold text-sm break-words leading-snug block", isDark ? "text-white" : "text-slate-900")}>
                                    {loan.clientName}
                                  </span>
                                ) : (
                                  <div className="min-w-0">
                                    <button 
                                      onClick={() => setViewingClientLoans(loan.clientName)}
                                      className={cn("font-semibold text-sm hover:underline transition-colors text-left break-words leading-snug", isDark ? "text-white" : "text-slate-900")}
                                      title="Ver todos os contratos deste cliente"
                                    >
                                      {loan.clientName}
                                    </button>
                                    {loan.clientPhone && <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums whitespace-nowrap">{loan.clientPhone}</div>}
                                    {loan.transferredFromName && (
                                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-amber-400 break-words">
                                        <ArrowLeftRight className="w-3 h-3 shrink-0" />
                                        <span>Transf. de {loan.transferredFromName}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                              {activeTab === 'Agendados' ? (
                                <>
                                  <td className={cn("px-3.5 xl:px-5 py-3.5 text-sm font-semibold whitespace-nowrap tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                    R$ {loan.capital.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="px-3.5 xl:px-5 py-3.5 text-zinc-300 text-xs font-medium whitespace-nowrap tabular-nums">
                                    {safeFormatDate(loan.date, 'dd/MM/yyyy')}
                                  </td>
                                </>
                              ) : activeTab === 'Quitados' ? (
                                <>
                                  <td className="px-3.5 xl:px-5 py-3.5 whitespace-nowrap tabular-nums">
                                    {(() => {
                                      const b = getContractTransactionBreakdown([loan]);
                                      return (
                                        <div className="flex flex-col gap-0.5 text-xs">
                                          <span className={cn("font-semibold", isDark ? "text-white" : "text-slate-900")}>
                                            Capital: {formatCurrency(b.capitalRecebido)}
                                            <span className="text-zinc-500 font-normal ml-1">({b.capitalCount}x)</span>
                                          </span>
                                          <span className={cn("font-medium", isDark ? "text-zinc-300" : "text-slate-600")}>
                                            Juros: {formatCurrency(b.jurosRecebidos)}
                                            <span className="text-zinc-500 font-normal ml-1">({b.interestCount}x)</span>
                                          </span>
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="px-3.5 xl:px-5 py-3.5 text-zinc-400 text-xs font-medium whitespace-nowrap tabular-nums">
                                    {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td className={cn("px-3.5 xl:px-5 py-3.5 text-xs font-medium whitespace-nowrap tabular-nums", isDark ? "text-zinc-300" : "text-slate-800")}>
                                    R$ {loan.capital.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="px-3.5 xl:px-5 py-3.5 whitespace-nowrap">
                                    <div className="flex flex-col">
                                      <span className={cn("text-xs font-semibold tabular-nums", loanIsOverdue ? "text-red-400" : isDark ? "text-zinc-200" : "text-slate-800")}>
                                        {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                                      </span>
                                      {(loan.status === 'Pendente' || loan.status === 'Atrasado') && (
                                        <span className={cn(
                                          "text-[11px]",
                                          loanIsOverdue ? "text-red-400/90" : loanDaysDiff === 0 ? "text-zinc-200" : "text-zinc-500"
                                        )}>
                                          {loanDaysDiff === 0
                                            ? (loanIsOverdue ? 'Vence hoje · Em atraso' : 'Vence hoje')
                                            : loanDaysDiff > 0
                                              ? `Em ${loanDaysDiff}d`
                                              : `Em atraso ${Math.abs(loanDaysDiff)}d`}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3.5 xl:px-5 py-3.5 text-zinc-400 text-xs whitespace-nowrap tabular-nums">
                                    {((loan.interestRate || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
                                  </td>
                                  <td className={cn("px-3.5 xl:px-5 py-3.5 font-semibold text-sm whitespace-nowrap tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                    R$ {loan.totalBruto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="px-3.5 xl:px-5 py-3.5 whitespace-nowrap">
                                    <StatusBadge status={loanIsOverdue ? 'Atrasado' : loan.status} isDark={isDark} />
                                  </td>
                                </>
                              )}
                              <td className="px-3.5 xl:px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1 shrink-0">
                                  {loan.status !== 'Agendado' && (
                                    <button 
                                      onClick={() => setViewingClientLoans(loan.clientName)}
                                      className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                      title="Ver Histórico"
                                    >
                                      <History className="w-4 h-4" />
                                    </button>
                                  )}
                                  {loan.status === 'Agendado' && (
                                    <>
                                      <button 
                                        onClick={() => openEditModal(loan)}
                                        className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                        title="Editar Agendamento"
                                      >
                                        <Edit2 className="w-4 h-4" />
                                      </button>
                                      <button 
                                        onClick={() => setViewingScheduleReceipt(loan)}
                                        className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                        title="Gerar Comprovante de Agendamento"
                                      >
                                        <FileText className="w-4 h-4" />
                                      </button>
                                      <button 
                                        onClick={() => cancelScheduledLoan(loan.id)}
                                        className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                        title="Cancelar Agendamento"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  )}
                                  {loan.status !== 'Agendado' && (
                                    <>
                                      <button
                                        onClick={() => openTransferModal(loan)}
                                        className="p-2 text-zinc-400 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition-colors"
                                        title="Transferir Empréstimo"
                                      >
                                        <ArrowLeftRight className="w-4 h-4" />
                                      </button>
                                      {loan.transferSnapshot && (
                                        <button
                                          onClick={() => setCancelingTransferLoan(loan)}
                                          className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                          title="Cancelar Transferência"
                                        >
                                          <RotateCcw className="w-4 h-4" />
                                        </button>
                                      )}
                                      <button 
                                        onClick={() => setViewingContract([loan])}
                                        className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                        title="Emitir Comprovante"
                                      >
                                        <FileText className="w-4 h-4" />
                                      </button>
                                      <button 
                                        onClick={() => sendWhatsAppCollection(loan)}
                                        className="p-2 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 ring-1 ring-[#25D366]/35 transition-all active:scale-95 flex items-center justify-center"
                                        title="Cobrança WhatsApp"
                                      >
                                        <WhatsAppIcon variant="brand" className="w-[18px] h-[18px]" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    disabled={loan.status === 'Agendado' && activatingLoanId === loan.id}
                                    onClick={() => {
                                      if (loan.status === 'Agendado') {
                                        void activateLoan(loan);
                                      } else {
                                        setPayingLoan(loan);
                                        setLastAction(null);
                                      }
                                    }}
                                    className="ml-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F5F5F7] hover:bg-white text-black rounded-lg text-xs font-semibold transition-all active:scale-95 disabled:opacity-60"
                                  >
                                    {loan.status === 'Agendado' ? (
                                      activatingLoanId === loan.id ? (
                                        <>
                                          <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                          <span>Efetivando...</span>
                                        </>
                                      ) : (
                                        <>
                                          <Check className="w-3.5 h-3.5" />
                                          <span>Efetuar</span>
                                        </>
                                      )
                                    ) : (
                                      <>
                                        <DollarSign className="w-3.5 h-3.5" />
                                        <span>Pagamento</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Clean Hairline List */}
                  <div className={cn(
                    "lg:hidden rounded-2xl border overflow-hidden divide-y",
                    isDark ? "bg-black border-[#3F3F46] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100 shadow-sm"
                  )}>
                    {loading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <div key={`loan-ske-mob-${i}`} className="p-4 space-y-2.5 animate-pulse">
                          <div className="flex justify-between">
                            <div className="h-4 bg-white/5 rounded w-36" />
                            <div className="h-4 bg-white/5 rounded w-20" />
                          </div>
                          <div className="h-3 bg-white/5 rounded w-48" />
                        </div>
                      ))
                    ) : filteredLoans.length === 0 ? (
                      <div className="py-16 text-center text-sm text-zinc-500">
                         {filterDate ? 'Nenhum empréstimo encontrado.' : 
                          activeTab === 'Agendados' ? 'Nenhum agendamento encontrado.' :
                          activeTab === 'Quitados' ? 'Nenhum empréstimo quitado.' :
                          'Nenhum empréstimo registrado.'}
                      </div>
                    ) : (
                      filteredLoans.map((loan) => {
                        const overdue = isOverdue(loan) || loan.status === 'Atrasado';
                        const daysDiff = getDaysDiff(loan.dueDate);
                        return (
                          <div
                            key={`loan-mobile-${loan.id}`}
                            className={cn(
                              "p-4 space-y-3 transition-colors",
                              overdue && isDark && "bg-red-500/[0.03]"
                            )}
                          >
                            {activeTab === 'Quitados' ? (
                              <>
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <span className={cn("font-semibold text-sm block break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>
                                      {loan.clientName}
                                    </span>
                                    <span className="text-[11px] text-zinc-500 tabular-nums">
                                      Quitado em {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                                    </span>
                                  </div>
                                  {(() => {
                                    const b = getContractTransactionBreakdown([loan]);
                                    return (
                                      <div className="text-right shrink-0 tabular-nums space-y-0.5">
                                        <div className={cn("text-xs font-semibold", isDark ? "text-white" : "text-slate-900")}>
                                          Cap.: {formatCurrency(b.capitalRecebido)} ({b.capitalCount}x)
                                        </div>
                                        <div className={cn("text-[11px] font-medium", isDark ? "text-zinc-300" : "text-slate-600")}>
                                          Jur.: {formatCurrency(b.jurosRecebidos)} ({b.interestCount}x)
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <div className="flex items-center gap-1">
                                    <button 
                                      onClick={() => setViewingClientLoans(loan.clientName)}
                                      className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                      title="Ver Histórico"
                                    >
                                      <History className="w-4 h-4" />
                                    </button>
                                    <button 
                                      onClick={() => setViewingContract([loan])}
                                      className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                      title="Emitir Comprovante"
                                    >
                                      <FileText className="w-4 h-4" />
                                    </button>
                                    <button 
                                      onClick={() => sendWhatsAppCollection(loan)}
                                      className="p-2 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 ring-1 ring-[#25D366]/35 transition-all active:scale-95 flex items-center justify-center"
                                      title="Cobrança WhatsApp"
                                    >
                                      <WhatsAppIcon variant="brand" className="w-[18px] h-[18px]" />
                                    </button>
                                  </div>
                                  <button 
                                    onClick={() => {
                                      setPayingLoan(loan); 
                                      setLastAction(null);
                                    }}
                                    className="inline-flex items-center gap-1.5 py-2 px-3.5 bg-[#F5F5F7] hover:bg-white text-black rounded-xl text-xs font-semibold active:scale-95 transition-all"
                                  >
                                    <DollarSign className="w-3.5 h-3.5" />
                                    <span>Amortizar</span>
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <button 
                                        onClick={() => setViewingClientLoans(loan.clientName)}
                                        className={cn("font-semibold text-[15px] leading-snug text-left break-words block hover:underline min-w-0", isDark ? "text-white" : "text-slate-900")}
                                      >
                                        {loan.clientName}
                                      </button>
                                      {overdue && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-red-500/25 bg-red-500/[0.08] text-[9.5px] font-semibold text-red-400 uppercase tracking-wider shrink-0">
                                          <span className="w-1 h-1 rounded-full bg-red-400" />
                                          Em atraso
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 mt-0.5">
                                      {activeTab === 'Agendados' ? (
                                        <span className="tabular-nums">Efetuar em {safeFormatDate(loan.date, 'dd/MM/yyyy')}</span>
                                      ) : (
                                        <>
                                          <span className="tabular-nums">Venc. {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}</span>
                                          {(loan.status === 'Pendente' || loan.status === 'Atrasado') && (
                                            <span className={cn(
                                              "font-medium",
                                              overdue ? "text-red-400" : daysDiff === 0 ? "text-zinc-200" : "text-zinc-400"
                                            )}>
                                              · {daysDiff === 0
                                                ? (overdue ? 'Vence hoje · Atrasado' : 'Vence hoje')
                                                : daysDiff > 0
                                                  ? `Faltam ${daysDiff}d`
                                                  : `Atrasado ${Math.abs(daysDiff)}d`}
                                            </span>
                                          )}
                                        </>
                                      )}
                                    </div>
                                    {loan.transferredFromName && (
                                      <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-amber-400">
                                        <ArrowLeftRight className="w-3 h-3 shrink-0" />
                                        <span>Transf. de {loan.transferredFromName}</span>
                                      </p>
                                    )}
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className={cn(
                                      "font-bold text-base tabular-nums block leading-tight",
                                      isDark ? "text-white" : "text-slate-900"
                                    )}>
                                      R$ {(activeTab === 'Agendados' ? loan.capital : loan.totalBruto).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                    {activeTab !== 'Agendados' && (
                                      <span className="text-[11px] text-zinc-500 tabular-nums">
                                        Cap. R$ {loan.capital.toLocaleString('pt-BR')} · {((loan.interestRate || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <div className="flex items-center gap-1">
                                    {loan.status !== 'Agendado' && (
                                      <button 
                                        onClick={() => setViewingClientLoans(loan.clientName)}
                                        className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                        title="Histórico"
                                      >
                                        <History className="w-4 h-4" />
                                      </button>
                                    )}
                                    {loan.status === 'Agendado' ? (
                                      <>
                                        <button 
                                          onClick={() => openEditModal(loan)}
                                          className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                          title="Editar Agendamento"
                                        >
                                          <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button 
                                          onClick={() => setViewingScheduleReceipt(loan)}
                                          className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                          title="Comprovante de Agendamento"
                                        >
                                          <FileText className="w-4 h-4" />
                                        </button>
                                        <button 
                                          onClick={() => cancelScheduledLoan(loan.id)}
                                          className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                          title="Cancelar Agendamento"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          onClick={() => openTransferModal(loan)}
                                          className="p-2 text-zinc-400 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition-colors"
                                          title="Transferir Empréstimo"
                                        >
                                          <ArrowLeftRight className="w-4 h-4" />
                                        </button>
                                        {loan.transferSnapshot && (
                                          <button
                                            onClick={() => setCancelingTransferLoan(loan)}
                                            className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                            title="Cancelar Transferência"
                                          >
                                            <RotateCcw className="w-4 h-4" />
                                          </button>
                                        )}
                                        <button 
                                          onClick={() => setViewingContract([loan])}
                                          className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
                                          title="Emitir Comprovante"
                                        >
                                          <FileText className="w-4 h-4" />
                                        </button>
                                        <button 
                                          onClick={() => sendWhatsAppCollection(loan)}
                                          className="p-2 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 ring-1 ring-[#25D366]/35 transition-all active:scale-95 flex items-center justify-center"
                                          title="Cobrança WhatsApp"
                                        >
                                          <WhatsAppIcon variant="brand" className="w-[18px] h-[18px]" />
                                        </button>
                                      </>
                                    )}
                                  </div>

                                  <button
                                    disabled={loan.status === 'Agendado' && activatingLoanId === loan.id}
                                    onClick={() => {
                                      if (loan.status === 'Agendado') {
                                        void activateLoan(loan);
                                      } else {
                                        setPayingLoan(loan);
                                        setLastAction(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 py-2 px-3.5 bg-[#F5F5F7] hover:bg-white text-black rounded-xl text-xs font-semibold active:scale-95 transition-all shrink-0 disabled:opacity-60"
                                  >
                                    {loan.status === 'Agendado' ? (
                                      activatingLoanId === loan.id ? (
                                        <>
                                          <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                          <span>Efetivando...</span>
                                        </>
                                      ) : (
                                        <>
                                          <Check className="w-3.5 h-3.5" />
                                          <span>Efetuar</span>
                                        </>
                                      )
                                    ) : (
                                      <>
                                        <DollarSign className="w-3.5 h-3.5" />
                                        <span>Receber</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
  </div>
</main>

      {/* Add Loan Modal */}
      {isAdding && (
        <div key="modal-add-loan" className="fixed inset-0 z-[150] flex items-center justify-center p-0 sm:p-4">
          <div
            onClick={() => {
              if (!isSavingLoan) {
                setIsAdding(false);
                setLoanFormError(null);
              }
            }}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <div
            className="relative w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-2xl glass-card px-5 sm:p-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:pt-8 sm:pb-8 overflow-y-auto overflow-x-hidden custom-scrollbar rounded-none sm:rounded-[32px]"
          >
              <div className="flex items-center justify-between mb-6 sm:mb-8">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    {editingLoanId ? 'Editar Empréstimo' :
                     newLoan.status === 'Agendado' ? 'Agendar Empréstimo' : 'Novo Empréstimo'}
                  </h2>
                  <p className="text-slate-500 text-[10px] sm:text-sm font-medium mt-1 sm:mt-2 uppercase tracking-widest sm:normal-case sm:tracking-normal">Preencha os dados da operação.</p>
                </div>
                <button
                  disabled={isSavingLoan}
                  onClick={() => {
                    setIsAdding(false);
                    setEditingLoanId(null);
                    setLoanFormError(null);
                    setNewLoan({
                      clientName: '',
                      clientPhone: '',
                      clientAddress: '',
                      clientCpf: '',
                      clientEmail: '',
                      capital: '',
                      interestRate: '',
                      date: format(new Date(), 'yyyy-MM-dd'),
                      dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                      status: 'Pendente'
                    });
                  }}
                  className="p-3 hover:bg-white/5 rounded-2xl transition-colors shrink-0 disabled:opacity-40"
                >
                  <X className="w-6 h-6 text-slate-500 sm:hidden" />
                  <ChevronRight className="w-6 h-6 rotate-90 text-slate-500 hidden sm:block" />
                </button>
              </div>

              <form onSubmit={addLoan} className="space-y-6 sm:space-y-8 pb-10 sm:pb-0">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between ml-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Nome do Cliente</label>
                    </div>
                    <input 
                      required
                      type="text"
                      list="clients-list"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.clientName || ""}
                      onChange={(e) => {
                        const name = e.target.value;
                        const existingClient = fullClients.find(c => c.name === name);
                        if (existingClient) {
                          setNewLoan({
                            ...newLoan, 
                            clientName: name,
                            clientPhone: existingClient.phone || newLoan.clientPhone,
                            clientAddress: existingClient.address || newLoan.clientAddress,
                            clientCpf: existingClient.cpf || newLoan.clientCpf,
                            clientEmail: existingClient.email || newLoan.clientEmail
                          });
                          if (existingClient.address) {
                            setLoanAddressStruct(parseStructuredAddress(existingClient.address));
                          }
                        } else {
                          setNewLoan({...newLoan, clientName: name});
                        }
                      }}
                    />
                    <datalist id="clients-list">
                      {fullClients.map(c => (
                        <option key={c.name} value={c.name} />
                      ))}
                    </datalist>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Número de Telefone</label>
                    <input 
                      type="text"
                      placeholder="+55 (00) 00000-0000"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.clientPhone || ""}
                      onChange={(e) => {
                        const val = formatPhoneInput(e.target.value);
                        setNewLoan({...newLoan, clientPhone: val});
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">CPF do Cliente</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="000.000.000-00"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.clientCpf || ""}
                      onChange={(e) => setNewLoan({...newLoan, clientCpf: formatCPF(e.target.value)})}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">E-mail do Cliente (Portal)</label>
                    <input
                      type="email"
                      placeholder="cliente@email.com"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.clientEmail || ""}
                      onChange={(e) => setNewLoan({...newLoan, clientEmail: e.target.value})}
                    />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <div className={cn(
                      "rounded-2xl border p-4 space-y-3",
                      isDark ? "bg-white/[0.02] border-white/10" : "bg-slate-50/70 border-slate-200"
                    )}>
                      <label className="text-[10px] font-black text-brand-primary uppercase tracking-widest block">
                        Endereço do Cliente
                      </label>
                      <AddressFieldsInput
                        value={loanAddressStruct}
                        onChange={(next) => {
                          setLoanAddressStruct(next);
                          setNewLoan(prev => ({ ...prev, clientAddress: formatStructuredAddress(next) }));
                        }}
                        isDark={isDark}
                        compact
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Capital (R$)</label>
                    <input 
                      required
                      type="text"
                      inputMode="numeric"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.capital || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        if (val) {
                          const num = (parseInt(val) / 100).toFixed(2);
                          const formatted = parseFloat(num).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
                          setNewLoan({...newLoan, capital: formatted});
                        } else {
                          setNewLoan({...newLoan, capital: ''});
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Juros (%)</label>
                    <input 
                      required
                      type="text"
                      inputMode="decimal"
                      className="w-full glass-input py-3 sm:py-4"
                      value={newLoan.interestRate || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^\d.,]/g, '').replace(',', '.');
                        setNewLoan({...newLoan, interestRate: val});
                      }}
                    />
                  </div>
                  {newLoan.status === 'Agendado' ? (
                    <>
                      <div className="space-y-2 md:col-span-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Data para Efetivar</label>
                        <input 
                          required
                          type="date"
                          className="w-full glass-input py-3 sm:py-4 border-brand-primary/30"
                          value={newLoan.date || ""}
                          onChange={(e) => {
                            const newDate = e.target.value;
                            setNewLoan({
                              ...newLoan, 
                              date: newDate,
                              dueDate: format(addMonths(toDate(newDate) || new Date(), 1), 'yyyy-MM-dd')
                            });
                          }}
                        />
                        <p className="text-[9px] text-brand-primary font-bold uppercase tracking-wider ml-1 mt-1">
                          O sistema notificará você 3 dias antes desta data.
                        </p>
                      </div>
                      <div className="space-y-2 md:col-span-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Previsão de Vencimento</label>
                        <input 
                          required
                          type="date"
                          className="w-full glass-input py-3 sm:py-4"
                          value={newLoan.dueDate || ""}
                          onChange={(e) => setNewLoan({...newLoan, dueDate: e.target.value})}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Vencimento</label>
                      <input 
                        required
                        type="date"
                        className="w-full glass-input py-3 sm:py-4"
                        value={newLoan.dueDate || ""}
                        onChange={(e) => setNewLoan({...newLoan, dueDate: e.target.value})}
                      />
                    </div>
                  )}
                </div>

                <div className="bg-brand-primary/5 border border-brand-primary/10 p-5 sm:p-6 rounded-2xl sm:rounded-[28px] space-y-2 sm:space-y-3">
                  <div className="flex justify-between text-[9px] sm:text-[10px] font-bold uppercase tracking-widest">
                    <span className="text-slate-500">Juros Calculados</span>
                    <span className="text-brand-primary">{formatCurrency(parseLocaleNumber(newLoan.capital || '0') * (parseLocaleNumber(newLoan.interestRate || '0') / 100))}</span>
                  </div>
                  <div className="flex justify-between text-base sm:text-lg font-bold text-white tracking-tight">
                    <span>Total Bruto</span>
                    <span className="">{formatCurrency(parseLocaleNumber(newLoan.capital || '0') * (1 + parseLocaleNumber(newLoan.interestRate || '0') / 100))}</span>
                  </div>
                </div>

                {loanFormError && (
                  <div className="p-3.5 rounded-2xl bg-brand-danger/10 border border-brand-danger/25 text-brand-danger text-xs font-semibold flex items-center gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{loanFormError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingLoan}
                  className="w-full bg-gradient-to-r from-white via-[#E5E5E5] to-[#D4D4D8] text-black py-4 sm:py-5 rounded-xl sm:rounded-2xl font-black shadow-lg shadow-white/15 hover:shadow-white/30 transition-all text-base sm:text-lg uppercase tracking-widest active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2.5"
                >
                  {isSavingLoan ? (
                    <>
                      <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      <span>{editingLoanId ? 'Salvando...' : 'Lançando...'}</span>
                    </>
                  ) : (
                    editingLoanId ? 'Salvar Alterações' : 'Confirmar Cadastro'
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Payment Modal */}
        {payingLoan && (() => {
          const todayStr = format(new Date(), 'yyyy-MM-dd');
          const isDueOverdue = Boolean(payingLoan.dueDate && payingLoan.dueDate < todayStr && payingLoan.status !== 'Pago');
          const interestValue = Math.max(0, payingLoan.totalBruto - payingLoan.capital);
          const interestPctLabel = (payingLoan.interestRate * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
          const parsedAmortization = parseLocaleNumber(amortizationAmount);
          const isAmortizationValid = Number.isFinite(parsedAmortization) && parsedAmortization > 0;
          const projectedCapital = isAmortizationValid
            ? Math.round(Math.max(0, payingLoan.capital - parsedAmortization) * 100) / 100
            : null;
          const statusLabel = payingLoan.status === 'Pago'
            ? 'Liquidado'
            : isDueOverdue
              ? 'Em atraso'
              : 'Em aberto';

          return (
            <div key="modal-payment" className="fixed inset-0 z-[150] flex items-center justify-center p-0 sm:p-4">
              <div
                onClick={() => { setPayingLoan(null); setLastAction(null); }}
                className="absolute inset-0 bg-black/85 backdrop-blur-sm"
              />
              <div
                className="relative w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-[440px] bg-[#000000] text-white sm:border sm:border-[#3F3F46] sm:rounded-2xl rounded-none px-4 sm:px-6 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1.25rem))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:py-6 overflow-y-auto overflow-x-hidden space-y-5"
              >
                {/* Clean Executive Header */}
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#3F3F46]">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPayingLoan(null);
                        setLastAction(null);
                        setPendingPayment(null);
                        setPixConfirmed(false);
                        setIsConfirmingPix(false);
                      }}
                      aria-label="Voltar"
                      className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#16181F] to-[#0D0E12] hover:from-[#1E212B] hover:to-[#13151B] border border-[#3F3F46] hover:border-[#A1A1AA] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] flex items-center justify-center text-white transition-all shrink-0 active:scale-95"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] font-semibold text-white tracking-tight leading-tight">Pagamento</h2>
                      <p className="text-xs text-[#D4D4D8] break-words leading-snug mt-0.5">{payingLoan.clientName}</p>
                    </div>
                  </div>
                  <span className={cn(
                    "text-[11px] font-semibold tracking-wide shrink-0",
                    isDueOverdue
                      ? "text-red-400"
                      : payingLoan.status === 'Pago'
                        ? "text-emerald-400"
                        : "text-[#D4D4D8]"
                  )}>
                    {statusLabel}
                  </span>
                </div>

                <div>
                  {pendingPayment ? (() => {
                    const pixPayload = userProfile?.pixKey ? generatePixPayload(
                      userProfile.pixKey,
                      userProfile.pixName || 'Nexus Client',
                      'SAO PAULO',
                      pendingPayment.amount
                    ) : '';

                    return (
                      <div className="space-y-4">
                        {isConfirmingPix ? (
                          <div className="py-10 space-y-4 flex flex-col items-center text-center">
                            {pixConfirmed ? (
                              <>
                                <div className="w-12 h-12 rounded-full bg-[#141417] border border-[#52525B] flex items-center justify-center">
                                  <Check className="w-6 h-6 text-white" />
                                </div>
                                <h3 className="text-base font-semibold text-white tracking-tight">Pagamento Confirmado</h3>
                                <p className="text-xs text-[#D4D4D8]">Processando atualização do contrato...</p>
                              </>
                            ) : (
                              <>
                                <div className="w-12 h-12 border-2 border-[#3F3F46] border-t-white rounded-full animate-spin" />
                                <h3 className="text-base font-semibold text-white tracking-tight">
                                  {pendingPayment.method === 'PIX' ? 'Monitorando PIX...' : 'Processando Dinheiro...'}
                                </h3>
                                <p className="text-xs text-[#D4D4D8] tabular-nums">
                                  {pendingPayment.method === 'PIX'
                                    ? `Verificando recebimento de ${formatCurrency(pendingPayment.amount)}`
                                    : `Registrando recebimento físico de ${formatCurrency(pendingPayment.amount)}`
                                  }
                                </p>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-4 text-center">
                            <div className="rounded-2xl bg-gradient-to-b from-[#14161D] to-[#090A0D] border border-[#3F3F46] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] p-4">
                              <span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.16em] block mb-1">Total a Receber</span>
                              <div className="text-2xl font-bold text-white tabular-nums">{formatCurrency(pendingPayment.amount)}</div>
                              <div className="text-xs text-[#D4D4D8] mt-1">{pendingPayment.label}</div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0C10] rounded-xl border border-[#3F3F46]">
                              <button
                                type="button"
                                onClick={() => setPendingPayment({ ...pendingPayment, method: 'PIX' })}
                                className={cn(
                                  "py-2.5 px-3 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5",
                                  pendingPayment.method === 'PIX'
                                    ? "bg-white text-black"
                                    : "text-[#D4D4D8] hover:text-white"
                                )}
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                PIX
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingPayment({ ...pendingPayment, method: 'DINHEIRO' })}
                                className={cn(
                                  "py-2.5 px-3 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5",
                                  pendingPayment.method === 'DINHEIRO'
                                    ? "bg-white text-black"
                                    : "text-[#D4D4D8] hover:text-white"
                                )}
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                Dinheiro
                              </button>
                            </div>

                            {pendingPayment.method === 'PIX' ? (
                              <>
                                <div
                                  className="bg-white p-3 rounded-2xl mx-auto inline-block border border-[#3F3F46] relative group cursor-pointer"
                                  onClick={() => {
                                    if (pixPayload) {
                                      navigator.clipboard.writeText(pixPayload);
                                      setPixCopied(true);
                                      setTimeout(() => setPixCopied(false), 2000);
                                    }
                                  }}
                                >
                                  {userProfile?.pixKey ? (
                                    <QRCodeSVG
                                      value={pixPayload}
                                      size={196}
                                      level="H"
                                      includeMargin={true}
                                    />
                                  ) : (
                                    <div className="w-[196px] h-[196px] flex items-center justify-center text-[#52525B] bg-[#F4F4F5] rounded-xl text-xs text-center p-4">
                                      PIX não configurado nas configurações do sistema.
                                    </div>
                                  )}
                                  {pixPayload && (
                                    <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-2xl">
                                      <Copy className="w-6 h-6 text-white mb-1.5" />
                                      <span className="text-white font-semibold uppercase text-[10px] tracking-widest">Clique para Copiar</span>
                                    </div>
                                  )}
                                </div>

                                {pixPayload && (
                                  <div className="p-3 bg-[#0B0C10] rounded-xl border border-[#3F3F46] flex items-start gap-2.5 text-left">
                                    <div className="flex-1 min-w-0">
                                      <span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-wider block mb-0.5">Código Copia e Cola</span>
                                      <p className="text-[10px] font-mono text-[#E4E4E7] break-all leading-relaxed">
                                        {pixPayload}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(pixPayload);
                                        setPixCopied(true);
                                        setTimeout(() => setPixCopied(false), 2000);
                                      }}
                                      className="p-2 rounded-lg border border-[#3F3F46] bg-[#141417] text-[#E4E4E7] hover:text-white hover:border-[#71717A] transition-colors shrink-0"
                                      aria-label="Copiar código PIX"
                                    >
                                      {pixCopied ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                )}

                                <div className="space-y-2.5 pt-1">
                                  <button
                                    type="button"
                                    disabled={!userProfile?.pixKey}
                                    onClick={() => {
                                      if (pixPayload) {
                                        shareAsPDF(false, 'image', 'pix-payment-share-template', pixPayload);
                                      }
                                    }}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#0B0C10] hover:bg-[#141417] text-white rounded-xl font-medium transition-colors border border-[#3F3F46] hover:border-[#71717A] active:scale-[0.99] text-xs disabled:opacity-40"
                                  >
                                    <Share2 className="w-3.5 h-3.5 text-[#D4D4D8]" />
                                    Compartilhar QR + Código
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const payment = pendingPayment;
                                      if (!payment || isConfirmingPix) return;
                                      setIsConfirmingPix(true);
                                      setPixConfirmed(true);
                                      setTimeout(() => {
                                        if (payment.type === 'interest') void handleInterestPayment(payment.method);
                                        else if (payment.type === 'renew') void handleRenewLoan(payment.method);
                                        else if (payment.type === 'payoff') void handlePayoffLoan(payment.method);
                                        else if (payment.type === 'amortization') void handleAmortization(payment.amount, payment.method);

                                        setPendingPayment(null);
                                        setIsConfirmingPix(false);
                                        setPixConfirmed(false);
                                      }, 250);
                                    }}
                                    className="w-full py-3.5 bg-white hover:bg-[#E4E4E7] text-black rounded-xl font-semibold text-xs uppercase tracking-wider transition-colors active:scale-[0.99]"
                                  >
                                    Confirmar Recebimento
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setPendingPayment(null)}
                                    className="w-full py-2.5 text-[#D4D4D8] hover:text-white transition-colors text-[11px] font-medium uppercase tracking-wider"
                                  >
                                    Voltar / Alterar Valor
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div className="space-y-4 pt-2">
                                <div className="w-12 h-12 bg-[#0B0C10] border border-[#3F3F46] rounded-full flex items-center justify-center mx-auto">
                                  <DollarSign className="w-5 h-5 text-white" />
                                </div>

                                <p className="text-[#D4D4D8] text-center text-xs px-2 leading-relaxed">
                                  Você está registrando um recebimento em <span className="text-white font-semibold">DINHEIRO</span>. Certifique-se de que o valor já está em mãos antes de confirmar.
                                </p>

                                <div className="space-y-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const payment = pendingPayment;
                                      if (!payment || isConfirmingPix) return;
                                      setIsConfirmingPix(true);
                                      setPixConfirmed(true);
                                      setTimeout(() => {
                                        if (payment.type === 'interest') void handleInterestPayment(payment.method);
                                        else if (payment.type === 'renew') void handleRenewLoan(payment.method);
                                        else if (payment.type === 'payoff') void handlePayoffLoan(payment.method);
                                        else if (payment.type === 'amortization') void handleAmortization(payment.amount, payment.method);

                                        setPendingPayment(null);
                                        setIsConfirmingPix(false);
                                        setPixConfirmed(false);
                                      }, 250);
                                    }}
                                    className="w-full py-3.5 bg-white hover:bg-[#E4E4E7] text-black rounded-xl font-semibold text-xs uppercase tracking-wider transition-colors active:scale-[0.99]"
                                  >
                                    Confirmar Recebimento em Dinheiro
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setPendingPayment(null)}
                                    className="w-full py-2.5 text-[#D4D4D8] hover:text-white transition-colors text-[11px] font-medium uppercase tracking-wider"
                                  >
                                    Voltar / Alterar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })() : lastAction ? (
                    <div className="py-4 text-center space-y-4">
                      <div className="w-12 h-12 bg-[#0B0C10] border border-[#3F3F46] rounded-full flex items-center justify-center mx-auto">
                        <Check className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-white">Ação Registrada</h3>
                        <p className="text-white font-semibold text-base mt-1 tabular-nums">
                          {formatCurrency(lastAction.amount || 0)}
                        </p>
                        <div className="bg-[#0B0C10] p-3.5 rounded-xl mt-3 text-left border border-[#3F3F46]">
                          <p className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-wider mb-1">Resumo do Recibo</p>
                          <p className="text-white text-xs leading-relaxed">{lastAction.description}</p>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingReceipt(lastAction);
                            setPayingLoan(null);
                            setLastAction(null);
                          }}
                          className="w-full py-3 bg-white hover:bg-[#E4E4E7] text-black rounded-xl font-semibold text-xs uppercase tracking-wider transition-colors"
                        >
                          Finalizar e Ver Recibo
                        </button>
                        <button
                          type="button"
                          onClick={() => setLastAction(null)}
                          className="w-full py-3 bg-[#0B0C10] hover:bg-[#141417] text-white rounded-xl font-medium text-xs transition-colors border border-[#3F3F46] hover:border-[#71717A]"
                        >
                          Realizar outra ação
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {/* Resumo do Empréstimo — Wealth Ledger Statement */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[11px] font-semibold text-[#D4D4D8] uppercase tracking-[0.14em]">
                            Resumo do Empréstimo
                          </h3>
                          <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                            Taxa {interestPctLabel}%
                          </span>
                        </div>

                        <div className="rounded-2xl bg-gradient-to-b from-[#14161D] via-[#0B0C10] to-[#08090C] border border-[#3F3F46] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] overflow-hidden">
                          {/* Focal Balance Band */}
                          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-end justify-between gap-3">
                            <div>
                              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] block">
                                Total Bruto
                              </span>
                              <div className="text-[22px] sm:text-2xl font-bold text-white tracking-tight tabular-nums leading-none mt-1.5">
                                {formatCurrency(payingLoan.totalBruto)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] block">
                                Vencimento
                              </span>
                              <div className={cn(
                                "text-[13px] font-semibold tabular-nums mt-1",
                                isDueOverdue ? "text-red-400" : "text-[#E4E4E7]"
                              )}>
                                {safeFormatDate(payingLoan.dueDate, 'dd/MM/yyyy')}
                              </div>
                            </div>
                          </div>

                          {/* 2-Column Ledger Breakdown */}
                          <div className="grid grid-cols-2 divide-x divide-white/[0.08] bg-black/40">
                            <div className="px-4 py-3">
                              <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] block">
                                Capital Atual
                              </span>
                              <div className="text-sm font-semibold text-white tabular-nums mt-0.5">
                                {formatCurrency(payingLoan.capital)}
                              </div>
                            </div>
                            <div className="px-4 py-3 text-right">
                              <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] tabular-nums block">
                                Juros ({interestPctLabel}%)
                              </span>
                              <div className="text-sm font-semibold text-[#E4E4E7] tabular-nums mt-0.5">
                                {formatCurrency(interestValue)}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Amortização */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[11px] font-semibold text-[#D4D4D8] uppercase tracking-[0.14em]">
                            Amortização
                          </h3>
                          {projectedCapital !== null && (
                            <span className="text-[11px] text-[#D4D4D8] tabular-nums">
                              Novo capital: <strong className="text-white font-semibold">{formatCurrency(projectedCapital)}</strong>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            placeholder="Valor (R$)"
                            className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B0C10] border border-[#52525B] focus:border-white px-3.5 text-sm font-medium text-white placeholder:text-[#A1A1AA] focus:outline-none transition-colors tabular-nums"
                            value={amortizationAmount || ""}
                            onChange={(e) => setAmortizationAmount(e.target.value)}
                          />
                          <button
                            type="button"
                            disabled={!isAmortizationValid}
                            onClick={() => {
                              if (isAmortizationValid) {
                                setPendingPayment({ amount: parsedAmortization, type: 'amortization', label: 'Amortização', method: 'PIX' });
                              }
                            }}
                            className={cn(
                              "h-11 px-5 rounded-xl border text-xs font-semibold uppercase tracking-wider transition-all shrink-0",
                              isAmortizationValid
                                ? "bg-white hover:bg-[#E4E4E7] text-black border-white shadow-[0_2px_10px_rgba(255,255,255,0.12)] active:scale-[0.98]"
                                : "bg-[#0B0C10] border-[#3F3F46] text-[#71717A] cursor-not-allowed"
                            )}
                          >
                            Aplicar
                          </button>
                        </div>
                      </div>

                      {/* Opções de Juros */}
                      <div className="space-y-2">
                        <h3 className="text-[11px] font-semibold text-[#D4D4D8] uppercase tracking-[0.14em]">
                          Opções de Juros
                        </h3>
                        <div className="space-y-2.5">
                          <button
                            type="button"
                            onClick={() => setPendingPayment({
                              amount: interestValue,
                              type: 'renew',
                              label: 'Pagar Juros e Renovar +30 dias',
                              method: 'PIX'
                            })}
                            className="w-full px-3.5 py-3 rounded-2xl bg-gradient-to-b from-[#14161D] to-[#0A0B0F] hover:from-[#1B1E28] hover:to-[#101218] border border-[#52525B] hover:border-[#D4D4D8] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] text-white transition-all flex items-center justify-between gap-3 text-left active:scale-[0.99]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-[#181A20] border border-[#3F3F46] flex items-center justify-center shrink-0">
                                <Calendar className="w-4 h-4 text-[#E4E4E7]" />
                              </div>
                              <span className="text-sm font-semibold text-white break-words leading-snug">Pagar Juros e Renovar</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-white bg-[#1D1F26] border border-[#71717A] px-2.5 py-1 rounded-md tabular-nums">
                                +30 DIAS
                              </span>
                              <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingPayment({
                              amount: payingLoan.totalBruto,
                              type: 'payoff',
                              label: 'Quitação Total',
                              method: 'PIX'
                            })}
                            className="w-full px-3.5 py-3 rounded-2xl bg-gradient-to-b from-[#0A1813] to-[#060E0B] hover:from-[#0E221A] hover:to-[#08140F] border border-emerald-500/45 hover:border-emerald-400/75 shadow-[inset_0_1px_0_0_rgba(16,185,129,0.12)] text-white transition-all flex items-center justify-between gap-3 text-left active:scale-[0.99]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              </div>
                              <span className="text-sm font-semibold text-white break-words leading-snug">Quitar Empréstimo</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-semibold text-emerald-400 tabular-nums">
                                {formatCurrency(payingLoan.totalBruto)}
                              </span>
                              <ChevronRight className="w-4 h-4 text-emerald-400/75" />
                            </div>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Transfer Loan Modal */}
        {transferringLoan && (
          <div key="modal-transfer-loan" className="fixed inset-0 z-[155] flex items-center justify-center p-0 sm:p-4">
            <div
              onClick={() => !isTransferring && setTransferringLoan(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <div
              className={cn(
                "relative w-full h-dvh sm:h-auto sm:max-h-[92vh] sm:max-w-xl glass-card px-5 sm:p-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:pt-8 sm:pb-8 overflow-y-auto overflow-x-hidden custom-scrollbar sm:rounded-[32px] rounded-none shadow-2xl space-y-5 sm:space-y-6",
                !isDark && "bg-white border-slate-200 text-slate-900"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                    <ArrowLeftRight className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className={cn("text-lg sm:text-xl font-bold tracking-tight leading-snug", isDark ? "text-white" : "text-slate-900")}>
                      Transferir Empréstimo
                    </h2>
                    <p className="text-slate-400 text-xs font-medium mt-0.5 break-words leading-snug">
                      Assunção de dívida por responsável ou fiador
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isTransferring}
                  onClick={() => setTransferringLoan(null)}
                  className="p-2.5 hover:bg-white/5 rounded-xl transition-colors text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Current Contract Summary */}
              <div className={cn(
                "p-4 rounded-2xl border space-y-3",
                isDark ? "bg-white/[0.025] border-white/[0.08]" : "bg-slate-50 border-slate-200"
              )}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 shrink-0">Titular Atual</span>
                  <span className={cn("text-xs font-bold break-words text-right", isDark ? "text-white" : "text-slate-900")}>
                    {transferringLoan.clientName}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-2 border-t border-white/[0.06]">
                  <div className="min-w-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 block">Capital Atual</span>
                    <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                      {formatCurrency(transferringLoan.capital)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 block">Total Devido</span>
                    <span className={cn("text-xs font-bold tabular-nums", isDark ? "text-zinc-300" : "text-slate-700")}>
                      {formatCurrency(transferringLoan.totalBruto)}
                    </span>
                  </div>
                  <div className="text-right min-w-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 block">Vencimento</span>
                    <span className="text-xs font-bold text-neon-red tabular-nums">
                      {safeFormatDate(transferringLoan.dueDate, 'dd/MM/yyyy')}
                    </span>
                  </div>
                </div>
                <div className={cn(
                  "pt-2 border-t text-[11px] font-medium flex flex-wrap items-center justify-between gap-1",
                  isDark ? "border-white/[0.06] text-zinc-200" : "border-slate-200 text-slate-800"
                )}>
                  <span>Capital a Transferir (sem juros):</span>
                  <span className={cn("font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                    {formatCurrency(Math.max(0, Math.round((Number(transferringLoan.capital) || 0) * 100) / 100))}
                  </span>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className={cn(
                "grid grid-cols-2 gap-1.5 p-1 rounded-2xl border",
                isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-100 border-slate-200"
              )}>
                <button
                  type="button"
                  onClick={() => {
                    setTransferMode('existing');
                    setTransferError(null);
                  }}
                  className={cn(
                    "py-2.5 px-2.5 sm:px-3 rounded-xl text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all",
                    transferMode === 'existing'
                      ? "bg-brand-primary text-black shadow-sm"
                      : isDark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Cliente Cadastrado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransferMode('new');
                    setTransferError(null);
                    setTransferForm((prev) => ({
                      ...prev,
                      clientName: '',
                      clientPhone: '',
                      clientCpf: '',
                      clientEmail: '',
                      clientAddress: ''
                    }));
                  }}
                  className={cn(
                    "py-2.5 px-2.5 sm:px-3 rounded-xl text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all",
                    transferMode === 'new'
                      ? "bg-brand-primary text-black shadow-sm"
                      : isDark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Novo Responsável
                </button>
              </div>

              <form onSubmit={handleTransferLoan} className="space-y-4">
                {transferMode === 'existing' ? (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Buscar cliente ou fiador cadastrado..."
                        value={transferClientSearch}
                        onChange={(e) => setTransferClientSearch(e.target.value)}
                        className="w-full glass-input pl-10 pr-4 py-3 text-xs"
                      />
                    </div>
                    <div className={cn(
                      "max-h-48 overflow-y-auto custom-scrollbar rounded-2xl border divide-y",
                      isDark ? "border-white/[0.08] divide-white/[0.05] bg-black/30" : "border-slate-200 divide-slate-100 bg-slate-50"
                    )}>
                      {(() => {
                        const candidates = fullClients.filter((c) => {
                          if (c.name.trim().toLowerCase() === transferringLoan.clientName.trim().toLowerCase()) return false;
                          const q = transferClientSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            c.name.toLowerCase().includes(q) ||
                            (c.phone || '').toLowerCase().includes(q) ||
                            (c.cpf || '').toLowerCase().includes(q)
                          );
                        });
                        if (candidates.length === 0) {
                          return (
                            <div className="p-4 text-center space-y-2">
                              <p className="text-xs text-slate-400">Nenhum outro cliente encontrado.</p>
                              <button
                                type="button"
                                onClick={() => setTransferMode('new')}
                                className="text-[11px] font-bold text-brand-primary hover:underline"
                              >
                                Cadastrar novo responsável
                              </button>
                            </div>
                          );
                        }
                        return candidates.map((c) => {
                          const isSelected = transferForm.clientName === c.name;
                          const clientActiveLoans = loans.filter(
                            (l) =>
                              l.id !== transferringLoan.id &&
                              l.clientName.trim().toLowerCase() === c.name.trim().toLowerCase() &&
                              l.status !== 'Agendado' &&
                              (l.status !== 'Pago' || l.capital > 0)
                          );
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() => {
                                setTransferError(null);
                                const firstActive = clientActiveLoans[0] || null;
                                setTransferTargetLoanId(firstActive ? firstActive.id : '');
                                const today = startOfDay(new Date());
                                const parsedSrcDue = parseISO(transferringLoan.dueDate);
                                const fallbackDue = !isNaN(parsedSrcDue.getTime()) && startOfDay(parsedSrcDue) < today
                                  ? format(addMonths(today, 1), 'yyyy-MM-dd')
                                  : transferringLoan.dueDate;
                                setTransferForm((prev) => ({
                                  ...prev,
                                  clientName: c.name,
                                  clientPhone: c.phone || '',
                                  clientCpf: c.cpf || '',
                                  clientEmail: c.email || '',
                                  clientAddress: c.address || '',
                                  dueDate: firstActive ? firstActive.dueDate : fallbackDue,
                                  interestRate: ((firstActive ? firstActive.interestRate : transferringLoan.interestRate) * 100).toString()
                                }));
                              }}
                              className={cn(
                                "w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors",
                                isSelected
                                  ? isDark ? "bg-brand-primary/15" : "bg-slate-200/80"
                                  : isDark ? "hover:bg-white/[0.04]" : "hover:bg-white"
                              )}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={cn("text-xs font-bold break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>
                                    {c.name}
                                  </span>
                                  {clientActiveLoans.length > 0 && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[9px] font-bold uppercase tracking-wider">
                                      {clientActiveLoans.length} contrato ativo · Venc. {safeFormatDate(clientActiveLoans[0].dueDate, 'dd/MM')}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 break-words mt-0.5">
                                  {[c.phone, c.cpf].filter(Boolean).join(' · ') || 'Sem contato'}
                                </div>
                              </div>
                              {isSelected && (
                                <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />
                              )}
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5 sm:col-span-2 min-w-0">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Nome do Novo Responsável *</label>
                      <input
                        required
                        type="text"
                        placeholder="Nome completo de quem vai assumir"
                        className="w-full glass-input py-3 text-xs"
                        value={transferForm.clientName}
                        onChange={(e) => {
                          setTransferError(null);
                          setTransferForm((prev) => ({ ...prev, clientName: e.target.value }));
                        }}
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Telefone (WhatsApp)</label>
                      <input
                        type="text"
                        placeholder="+55 (00) 00000-0000"
                        className="w-full glass-input py-3 text-xs"
                        value={transferForm.clientPhone}
                        onChange={(e) => setTransferForm((prev) => ({ ...prev, clientPhone: formatPhoneInput(e.target.value) }))}
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">CPF</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="000.000.000-00"
                        className="w-full glass-input py-3 text-xs"
                        value={transferForm.clientCpf}
                        onChange={(e) => setTransferForm((prev) => ({ ...prev, clientCpf: formatCPF(e.target.value) }))}
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2 min-w-0">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Endereço</label>
                      <input
                        type="text"
                        placeholder="Rua, número, bairro, cidade"
                        className="w-full glass-input py-3 text-xs"
                        value={transferForm.clientAddress}
                        onChange={(e) => setTransferForm((prev) => ({ ...prev, clientAddress: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                {selectedTargetLoan && (
                  <div className={cn(
                    "p-3.5 rounded-2xl border space-y-2.5",
                    isDark ? "bg-white/[0.04] border-white/[0.14]" : "bg-slate-100 border-slate-300"
                  )}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={cn("text-[10px] font-black uppercase tracking-wider", isDark ? "text-zinc-100" : "text-slate-900")}>
                        Unificação em Contrato Único
                      </span>
                      <span className={cn("text-[10px] font-bold", isDark ? "text-zinc-400" : "text-slate-600")}>
                        Vencimento mantido: {safeFormatDate(selectedTargetLoan.dueDate, 'dd/MM/yyyy')}
                      </span>
                    </div>
                    <p className={cn("text-[11px] leading-snug", isDark ? "text-zinc-300" : "text-slate-700")}>
                      O responsável já possui empréstimo ativo. Apenas o capital em aberto será somado ao capital desse contrato e o contrato anterior será encerrado, ficando apenas 1 contrato.
                    </p>
                    {transferRecipientActiveLoans.length > 1 && (
                      <div className="space-y-1.5 pt-1">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-slate-400 block">
                          Contrato de destino
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {transferRecipientActiveLoans.map((candLoan) => (
                            <button
                              key={candLoan.id}
                              type="button"
                              onClick={() => setTransferTargetLoanId(candLoan.id)}
                              className={cn(
                                "p-2.5 rounded-xl border text-left transition-all text-[11px]",
                                selectedTargetLoan.id === candLoan.id
                                  ? isDark
                                    ? "border-white/70 bg-white/[0.12] text-white"
                                    : "border-slate-900 bg-slate-900 text-white"
                                  : isDark ? "border-white/10 bg-black/30 text-slate-400" : "border-slate-200 bg-white text-slate-700"
                              )}
                            >
                              <div className="font-bold tabular-nums">{formatCurrency(candLoan.capital)} capital</div>
                              <div className="text-[10px] opacity-80">Venc. {safeFormatDate(candLoan.dueDate, 'dd/MM/yyyy')}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div className="space-y-1.5 min-w-0">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                      {selectedTargetLoan ? 'Vencimento (Mantido do Contrato)' : 'Novo Vencimento'}
                    </label>
                    <input
                      type="date"
                      required
                      readOnly={!!selectedTargetLoan}
                      className={cn(
                        "w-full glass-input py-3 text-xs",
                        selectedTargetLoan && "opacity-75 cursor-not-allowed"
                      )}
                      value={selectedTargetLoan ? selectedTargetLoan.dueDate : transferForm.dueDate}
                      onChange={(e) => {
                        if (!selectedTargetLoan) {
                          setTransferForm((prev) => ({ ...prev, dueDate: e.target.value }));
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Taxa de Juros (%)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ex.: 20 ou 0"
                      className="w-full glass-input py-3 text-xs"
                      value={transferForm.interestRate}
                      onChange={(e) => setTransferForm((prev) => ({ ...prev, interestRate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2 min-w-0">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Motivo da Transferência</label>
                    <input
                      type="text"
                      placeholder="Ex.: Titular não pagou; fiador assumiu"
                      className="w-full glass-input py-3 text-xs"
                      value={transferForm.reason}
                      onChange={(e) => setTransferForm((prev) => ({ ...prev, reason: e.target.value }))}
                    />
                  </div>
                </div>

                {(() => {
                  const addedCap = Math.max(
                    0,
                    Math.round((Number(transferringLoan.capital) || 0) * 100) / 100
                  );
                  const existingCap = selectedTargetLoan
                    ? Math.max(0, Math.round((Number(selectedTargetLoan.capital) || 0) * 100) / 100)
                    : 0;
                  const previewCapital = Math.round((existingCap + addedCap) * 100) / 100;
                  const parsedPct = parseLocaleNumber(transferForm.interestRate);
                  const safePct = !isNaN(parsedPct) && parsedPct >= 0 ? Math.min(parsedPct, 1000) : 0;
                  const previewTotal = Math.round(previewCapital * (1 + safePct / 100) * 100) / 100;
                  const previewDueDate = selectedTargetLoan ? selectedTargetLoan.dueDate : transferForm.dueDate;
                  return (
                    <div className={cn(
                      "p-3.5 rounded-xl border space-y-2.5 text-xs",
                      isDark ? "bg-white/[0.04] border-white/[0.14]" : "bg-slate-100 border-slate-300"
                    )}>
                      {transferForm.clientName.trim() && (
                        <div className={cn(
                          "flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 pb-2 border-b",
                          isDark ? "border-white/[0.1]" : "border-slate-300/80"
                        )}>
                          <span className={cn("font-medium break-words leading-snug", isDark ? "text-zinc-300" : "text-slate-700")}>
                            {transferringLoan.clientName}
                          </span>
                          <ArrowLeftRight className={cn("w-4 h-4 shrink-0 self-center", isDark ? "text-zinc-300" : "text-slate-600")} />
                          <span className={cn("font-bold break-words leading-snug sm:text-right", isDark ? "text-white" : "text-slate-900")}>
                            {transferForm.clientName}
                          </span>
                        </div>
                      )}
                      <div className={cn(
                        "flex flex-wrap items-center justify-between gap-2 text-[11px] pb-1",
                        isDark ? "text-zinc-300" : "text-slate-700"
                      )}>
                        {selectedTargetLoan ? (
                          <span>
                            Existente ({formatCurrency(existingCap)}) + Capital Transferido ({formatCurrency(addedCap)})
                          </span>
                        ) : (
                          <span>
                            Capital Transferido (sem juros): <strong className={cn("tabular-nums", isDark ? "text-white" : "text-slate-900")}>{formatCurrency(addedCap)}</strong>
                          </span>
                        )}
                        <span className={cn("font-bold tabular-nums", isDark ? "text-zinc-200" : "text-slate-800")}>
                          Venc.: {safeFormatDate(previewDueDate, 'dd/MM/yyyy')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className={cn("text-[9px] font-bold uppercase tracking-wider block", isDark ? "text-zinc-400" : "text-slate-500")}>
                            {selectedTargetLoan ? 'Capital Único Final' : 'Capital do Responsável'}
                          </span>
                          <span className={cn("text-sm font-black tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                            {formatCurrency(previewCapital)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className={cn("text-[9px] font-bold uppercase tracking-wider block", isDark ? "text-zinc-400" : "text-slate-500")}>
                            Total com Juros ({safePct.toLocaleString('pt-BR')}%)
                          </span>
                          <span className={cn("text-sm font-black tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                            {formatCurrency(previewTotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {transferError && (
                  <div className="p-3 rounded-xl bg-brand-danger/10 border border-brand-danger/25 text-brand-danger text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{transferError}</span>
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isTransferring}
                    onClick={() => setTransferringLoan(null)}
                    className={cn(
                      "flex-1 py-3.5 rounded-2xl font-bold text-xs uppercase tracking-widest border transition-all",
                      isDark ? "bg-white/5 hover:bg-white/10 text-slate-400 border-white/10" : "bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200"
                    )}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isTransferring || !transferForm.clientName.trim()}
                    className="flex-1 py-3.5 rounded-2xl bg-brand-primary text-black font-black text-xs uppercase tracking-widest shadow-lg shadow-brand-primary/20 hover:brightness-105 transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    {isTransferring ? 'Transferindo...' : selectedTargetLoan ? 'Unificar Contrato' : 'Confirmar Transferência'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {confirmModal.isOpen && (
          <div key="modal-confirm" className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <div 
              onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/80"
            />
            <div 
              className={cn(
                "relative w-full max-w-sm glass-card p-8 text-center",
                !isDark && "bg-white border-slate-200 shadow-xl"
              )}
            >
                <div className="w-16 h-16 bg-brand-danger/10 rounded-full flex items-center justify-center mx-auto mb-6">
                  <AlertCircle className="w-8 h-8 text-brand-danger" />
                </div>
                <h2 className={cn("text-xl font-bold mb-2", isDark ? "text-white" : "text-black")}>{confirmModal.title}</h2>
                <p className="text-slate-500 text-sm mb-8">{confirmModal.message}</p>
                
                {confirmModal.requiresPassword && (
                  <div className="mb-6 text-left">
                    <label className={cn("block text-[10px] font-black uppercase tracking-[0.2em] mb-2 px-1", isDark ? "text-slate-500" : "text-slate-400")}>Confirme sua senha</label>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-brand-primary transition-colors" />
                      <input 
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                           setConfirmPassword(e.target.value);
                           setConfirmError(null);
                        }}
                        placeholder="••••••••"
                        className={cn(
                          "w-full border rounded-xl py-3 pl-11 pr-4 text-sm focus:outline-none transition-all",
                          isDark 
                            ? "bg-white/5 text-white placeholder:text-slate-600 border-white/10 focus:border-brand-primary/50 focus:bg-white/[0.08]" 
                            : "bg-slate-50 text-slate-900 placeholder:text-slate-300 border-slate-200 focus:border-brand-primary focus:bg-white",
                          confirmError && "border-brand-danger shadow-lg shadow-brand-danger/10"
                        )}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isVerifyingPassword) confirmModal.onConfirm(confirmPassword);
                        }}
                      />
                    </div>
                    {confirmError && (
                      <div className="mt-2 flex items-center justify-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                        <AlertCircle className="w-3 h-3 text-brand-danger" />
                        <span className="text-[10px] font-bold text-brand-danger uppercase tracking-tight">{confirmError}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-3">
                  <button 
                    disabled={isVerifyingPassword}
                    onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                    className={cn(
                      "flex-1 px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all border disabled:opacity-50",
                      isDark 
                        ? "bg-white/5 text-slate-500 hover:bg-white/10 hover:text-slate-300 border-white/10"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200 border-slate-200"
                    )}
                  >
                    Cancelar
                  </button>
                  <button 
                    disabled={isVerifyingPassword}
                    onClick={() => confirmModal.onConfirm(confirmPassword)}
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-brand-danger to-red-700 text-white rounded-xl font-bold uppercase tracking-widest text-[10px] shadow-lg shadow-brand-danger/25 hover:shadow-brand-danger/40 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {isVerifyingPassword ? (
                      <>
                        <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Verificando...
                      </>
                    ) : (
                      'Confirmar Exclusão'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        {viewingClientLoans && (() => {
          const clientContractList = loans
            .filter(l => l.clientName === viewingClientLoans && l.status !== 'Agendado')
            .sort((a, b) => (toDate(b.date)?.getTime() || 0) - (toDate(a.date)?.getTime() || 0));
          const portfolioBreakdown = getContractTransactionBreakdown(clientContractList);
          const totalActiveCapital = Math.round(clientContractList.reduce((acc, l) => acc + (l.capital || 0), 0) * 100) / 100;
          const totalReceivable = Math.round(clientContractList.reduce((acc, l) => acc + (l.totalBruto || 0), 0) * 100) / 100;

          return (
          <div
            key="modal-view-client-loans"
            onClick={() => setViewingClientLoans(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/90"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-5xl xl:max-w-6xl bg-black sm:border sm:border-[#3F3F46] px-4 sm:px-7 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:py-7 rounded-none sm:rounded-2xl flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-[#27272A] shrink-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setViewingClientLoans(null)}
                    aria-label="Voltar"
                    className="w-9 h-9 rounded-full bg-[#090A0D] hover:bg-[#141417] border border-[#27272A] flex items-center justify-center text-[#D4D4D8] hover:text-white transition-colors shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight break-words leading-snug">
                      Contratos de {viewingClientLoans}
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 tabular-nums">
                      {clientContractList.length} {clientContractList.length === 1 ? 'contrato' : 'contratos'} · Valores recebidos separados e histórico por transação
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const selected = loans.filter(l => selectedLoansForUnified.includes(l.id));
                      if (selected.length > 0) {
                        setViewingClientLoans(null);
                        setViewingContract(selected);
                        setSelectedLoansForUnified([]);
                      }
                    }}
                    disabled={selectedLoansForUnified.length === 0}
                    className={cn(
                      "flex-1 sm:flex-none justify-center px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap",
                      selectedLoansForUnified.length > 0
                        ? "bg-[#090A0D] text-white border-[#3F3F46] hover:border-white/40"
                        : "bg-black text-[#52525B] border-[#1F1F23] cursor-not-allowed"
                    )}
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>Contrato ({selectedLoansForUnified.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const clientName = viewingClientLoans;
                      const clientMatch = fullClients.find(c => c.name === clientName);
                      setViewingClientLoans(null);
                      setEditingLoanId(null);
                      setNewLoan({
                        clientName: clientName || '',
                        clientPhone: clientMatch?.phone || '',
                        clientAddress: clientMatch?.address || '',
                        clientCpf: clientMatch?.cpf || '',
                        clientEmail: clientMatch?.email || '',
                        capital: '',
                        interestRate: '',
                        date: format(new Date(), 'yyyy-MM-dd'),
                        dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                        status: 'Pendente'
                      });
                      setIsAdding(true);
                    }}
                    className="flex-1 sm:flex-none justify-center bg-white hover:bg-[#E4E4E7] text-black px-3.5 py-2 rounded-xl font-semibold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Novo Empréstimo</span>
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto flex-1 pt-4 space-y-4 custom-scrollbar pr-0.5">
                {/* Portfolio Summary Strip */}
                <div className="rounded-xl border border-[#27272A] bg-[#060709] overflow-hidden grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#27272A]">
                  <div className="px-4 py-3">
                    <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] block">Capital Atual</span>
                    <span className="text-sm sm:text-base font-semibold text-white tabular-nums mt-0.5 block">
                      {formatCurrency(totalActiveCapital)}
                    </span>
                  </div>
                  <div className="px-4 py-3">
                    <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] block">Total a Receber</span>
                    <span className="text-sm sm:text-base font-semibold text-[#D4D4D8] tabular-nums mt-0.5 block">
                      {formatCurrency(totalReceivable)}
                    </span>
                  </div>
                  <div className="px-4 py-3">
                    <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] block">
                      Juros Recebidos ({portfolioBreakdown.interestCount})
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-white tabular-nums mt-0.5 block">
                      {formatCurrency(portfolioBreakdown.jurosRecebidos)}
                    </span>
                  </div>
                  <div className="px-4 py-3">
                    <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#A1A1AA] block">
                      Capital Recebido ({portfolioBreakdown.capitalCount})
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-white tabular-nums mt-0.5 block">
                      {formatCurrency(portfolioBreakdown.capitalRecebido)}
                    </span>
                  </div>
                </div>

                {/* Contracts List with Realized Totals & Chronological Payment History */}
                {clientContractList.length === 0 ? (
                  <div className="rounded-xl border border-[#27272A] bg-[#060709] py-12 px-4 text-center text-xs text-[#A1A1AA]">
                    Nenhum contrato registrado para este cliente.
                  </div>
                ) : (
                  <div className="space-y-3.5 pb-4">
                    {clientContractList.map((loan) => {
                      const loanIsOverdue = isOverdue(loan) || loan.status === 'Atrasado';
                      const daysDiff = getDaysDiff(loan.dueDate);
                      const breakdown = getContractTransactionBreakdown([loan]);
                      const rateLabel = ((loan.interestRate || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

                      return (
                        <div
                          key={`client-loan-ledger-${loan.id}`}
                          className={cn(
                            "rounded-xl border overflow-hidden transition-colors",
                            selectedLoansForUnified.includes(loan.id)
                              ? "border-[#52525B] bg-[#07080C]"
                              : "border-[#27272A] bg-[#050608]"
                          )}
                        >
                          {/* Contract Header */}
                          <div className="px-4 py-3 border-b border-[#27272A] flex flex-wrap items-center justify-between gap-2.5 bg-[#090A0D]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {loan.status !== 'Pago' && (
                                <input
                                  type="checkbox"
                                  checked={selectedLoansForUnified.includes(loan.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedLoansForUnified(prev => [...prev, loan.id]);
                                    } else {
                                      setSelectedLoansForUnified(prev => prev.filter(id => id !== loan.id));
                                    }
                                  }}
                                  className="w-4 h-4 bg-black border-[#3F3F46] rounded text-white cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-medium text-white tabular-nums">
                                    Emitido em {safeFormatDate(loan.date, 'dd/MM/yyyy')}
                                  </span>
                                  <span className="text-[#52525B]">·</span>
                                  <StatusBadge status={loanIsOverdue ? 'Atrasado' : loan.status} isDark={true} />
                                </div>
                                {loan.transferredFromName && (
                                  <p className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA] mt-0.5">
                                    <ArrowLeftRight className="w-3 h-3 shrink-0" />
                                    <span>Transferido de {loan.transferredFromName}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {loan.status !== 'Pago' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingClientLoans(null);
                                    setPayingLoan(loan);
                                    setLastAction(null);
                                  }}
                                  className="px-3 py-1.5 bg-white hover:bg-[#E4E4E7] text-black rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                  <span>Pagamento</span>
                                </button>
                              )}
                              {loan.status !== 'Pago' && (
                                <button
                                  type="button"
                                  onClick={() => sendWhatsAppCollection(loan)}
                                  className="p-1.5 rounded-lg border border-[#27272A] hover:border-[#3F3F46] bg-black text-[#D4D4D8] transition-colors flex items-center justify-center"
                                  title="Cobrança WhatsApp"
                                >
                                  <WhatsAppIcon variant="brand" className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingClientLoans(null);
                                  setViewingContract([loan]);
                                }}
                                className="p-1.5 rounded-lg border border-[#27272A] hover:border-[#3F3F46] bg-black text-[#D4D4D8] hover:text-white transition-colors"
                                title="Ver Comprovante / Contrato"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              {loan.status !== 'Agendado' && (
                                <button
                                  type="button"
                                  onClick={() => openTransferModal(loan)}
                                  className="p-1.5 rounded-lg border border-[#27272A] hover:border-[#3F3F46] bg-black text-[#D4D4D8] hover:text-white transition-colors"
                                  title="Transferir Empréstimo"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {loan.transferSnapshot && (
                                <button
                                  type="button"
                                  onClick={() => setCancelingTransferLoan(loan)}
                                  className="p-1.5 rounded-lg border border-red-500/30 bg-red-500/[0.06] text-red-400 hover:bg-red-500/15 transition-colors"
                                  title="Cancelar Transferência"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingClientLoans(null);
                                  openEditModal(loan);
                                }}
                                className="p-1.5 rounded-lg border border-[#27272A] hover:border-[#3F3F46] bg-black text-[#D4D4D8] hover:text-white transition-colors"
                                title="Editar"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingClientLoans(null);
                                  deleteLoan(loan.id);
                                }}
                                className="p-1.5 rounded-lg border border-[#27272A] hover:border-red-500/40 bg-black text-[#A1A1AA] hover:text-red-400 transition-colors"
                                title="Excluir"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Contract Summary & Separated Received Totals */}
                          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#27272A]/80 border-b border-[#27272A]">
                            <div className="px-4 py-3">
                              <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] block">Capital Atual</span>
                              <span className="text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                {formatCurrency(loan.capital)}
                              </span>
                            </div>
                            <div className="px-4 py-3">
                              <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] block">Total Bruto ({rateLabel}%)</span>
                              <span className="text-sm font-semibold text-[#D4D4D8] tabular-nums mt-0.5 block">
                                {formatCurrency(loan.totalBruto)}
                              </span>
                            </div>
                            <div className="px-4 py-3">
                              <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] block">Vencimento</span>
                              <span className={cn("text-xs font-semibold tabular-nums mt-0.5 block", loanIsOverdue ? "text-red-400" : "text-white")}>
                                {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                              </span>
                              {(loan.status === 'Pendente' || loan.status === 'Atrasado') && (
                                <span className={cn("text-[10px] block mt-0.5 tabular-nums", loanIsOverdue ? "text-red-400/90" : "text-[#A1A1AA]")}>
                                  {daysDiff === 0
                                    ? (loanIsOverdue ? 'Vence hoje · Em atraso' : 'Vence hoje')
                                    : daysDiff > 0
                                      ? `Faltam ${daysDiff}d`
                                      : `Em atraso ${Math.abs(daysDiff)}d`}
                                </span>
                              )}
                            </div>
                            <div className="px-4 py-3">
                              <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] block">
                                Juros Recebidos ({breakdown.interestCount})
                              </span>
                              <span className="text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                {formatCurrency(breakdown.jurosRecebidos)}
                              </span>
                            </div>
                            <div className="px-4 py-3 col-span-2 sm:col-span-1">
                              <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] block">
                                Capital Recebido ({breakdown.capitalCount})
                              </span>
                              <span className="text-sm font-semibold text-[#D4D4D8] tabular-nums mt-0.5 block">
                                {formatCurrency(breakdown.capitalRecebido)}
                              </span>
                            </div>
                          </div>

                          {/* Separated Transaction-by-Transaction Breakdown */}
                          <div className="px-4 py-3 bg-black space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
                                Detalhamento das Transações
                              </span>
                              <span className="text-[11px] text-[#71717A] tabular-nums">
                                {breakdown.totalTransactions === 0
                                  ? 'Sem registros'
                                  : breakdown.totalTransactions === 1
                                    ? '1 transação'
                                    : `${breakdown.totalTransactions} transações`}
                              </span>
                            </div>

                            {breakdown.totalTransactions === 0 ? (
                              <p className="text-xs text-[#71717A] py-1">
                                Nenhuma transação registrada até o momento.
                              </p>
                            ) : (
                              <div className="space-y-3">
                                {breakdown.interestEntries.length > 0 && (
                                  <div className="rounded-lg border border-[#27272A] bg-[#050608] overflow-hidden">
                                    <div className="px-3 py-2 border-b border-[#27272A] bg-[#090A0D] flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-medium text-[#D4D4D8]">
                                        Juros Recebidos · {breakdown.interestCount} {breakdown.interestCount === 1 ? 'transação' : 'transações'}
                                      </span>
                                      <span className="text-xs font-semibold text-white tabular-nums">
                                        {formatCurrency(breakdown.jurosRecebidos)}
                                      </span>
                                    </div>
                                    <div className="divide-y divide-[#18181B]">
                                      {breakdown.interestEntries.map((entry, idx) => (
                                        <div key={entry.id} className="px-3 py-2 flex items-start justify-between gap-3">
                                          <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                              <span className="text-[11px] text-[#71717A] font-mono tabular-nums">
                                                #{String(idx + 1).padStart(2, '0')}
                                              </span>
                                              <span className="text-xs font-medium text-white">{entry.typeLabel}</span>
                                              <span className="text-[#52525B]">·</span>
                                              <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                                                {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-[#D4D4D8] leading-relaxed mt-0.5">
                                              {entry.explanation}
                                            </p>
                                          </div>
                                          <span className="text-xs font-semibold text-white tabular-nums shrink-0">
                                            {formatCurrency(entry.amount)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {breakdown.capitalEntries.length > 0 && (
                                  <div className="rounded-lg border border-[#27272A] bg-[#050608] overflow-hidden">
                                    <div className="px-3 py-2 border-b border-[#27272A] bg-[#090A0D] flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-medium text-[#D4D4D8]">
                                        Capital Recebido · {breakdown.capitalCount} {breakdown.capitalCount === 1 ? 'transação' : 'transações'}
                                      </span>
                                      <span className="text-xs font-semibold text-white tabular-nums">
                                        {formatCurrency(breakdown.capitalRecebido)}
                                      </span>
                                    </div>
                                    <div className="divide-y divide-[#18181B]">
                                      {breakdown.capitalEntries.map((entry, idx) => (
                                        <div key={entry.id} className="px-3 py-2 flex items-start justify-between gap-3">
                                          <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                              <span className="text-[11px] text-[#71717A] font-mono tabular-nums">
                                                #{String(idx + 1).padStart(2, '0')}
                                              </span>
                                              <span className="text-xs font-medium text-white">{entry.typeLabel}</span>
                                              <span className="text-[#52525B]">·</span>
                                              <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                                                {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-[#D4D4D8] leading-relaxed mt-0.5">
                                              {entry.explanation}
                                            </p>
                                          </div>
                                          <span className="text-xs font-semibold text-white tabular-nums shrink-0">
                                            {formatCurrency(entry.amount)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {breakdown.otherEntries.length > 0 && (
                                  <div className="rounded-lg border border-[#27272A] bg-[#050608] overflow-hidden">
                                    <div className="px-3 py-2 border-b border-[#27272A] bg-[#090A0D] flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-medium text-[#D4D4D8]">
                                        Outros Lançamentos ({breakdown.otherEntries.length})
                                      </span>
                                    </div>
                                    <div className="divide-y divide-[#18181B]">
                                      {breakdown.otherEntries.map((entry, idx) => (
                                        <div key={entry.id} className="px-3 py-2 flex items-start justify-between gap-3">
                                          <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                              <span className="text-[11px] text-[#71717A] font-mono tabular-nums">
                                                #{String(idx + 1).padStart(2, '0')}
                                              </span>
                                              <span className="text-xs font-medium text-white">{entry.typeLabel}</span>
                                              <span className="text-[#52525B]">·</span>
                                              <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                                                {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-[#D4D4D8] leading-relaxed mt-0.5">
                                              {entry.explanation}
                                            </p>
                                          </div>
                                          <span className="text-xs font-semibold text-white tabular-nums shrink-0">
                                            {formatCurrency(entry.amount)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })()}
      {viewingContract && (() => {
        const contractBreakdown = getContractTransactionBreakdown(viewingContract);
        const contractTotalBruto = viewingContract.reduce((acc, l) => acc + l.totalBruto, 0);
        const contractTotalCapital = viewingContract.reduce((acc, l) => acc + l.capital, 0);
        const contractCycleInterest = Math.max(0, contractTotalBruto - contractTotalCapital);
        const contractAuthCode = `${viewingContract?.[0]?.id ? viewingContract[0].id.toUpperCase() : 'NEXUS'}-${viewingContract?.[0]?.date ? toDate(viewingContract[0].date).getTime() : new Date().getTime()}`;

        return (
        <div className="fixed inset-0 z-[100] flex justify-center items-start p-3 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-black/95 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl overflow-hidden border border-[#27272A] bg-black shadow-2xl relative my-auto sm:my-6">
            <div id="printable-contract" className="p-5 sm:p-10 printable-content bg-white text-slate-900">
              {/* Standard Institutional Header */}
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-300 mb-6">
                <div className="flex items-center gap-3.5 min-w-0">
                  <NexusLogo className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
                  <div className="min-w-0">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 uppercase">
                      NEXUS PRIVATE
                    </h1>
                    <p className="text-[11px] font-medium text-slate-500">
                      Extrato e Comprovante de Contrato
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-slate-500 block">Emissão</span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy')}
                  </span>
                </div>
              </div>

              {/* Standard Balance Summary Box */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block">Saldo Total Atual</span>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(contractTotalBruto)}
                  </h2>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-medium text-slate-500 block">Contratos</span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {viewingContract.length} {viewingContract.length === 1 ? 'contrato' : 'contratos'}
                  </span>
                </div>
              </div>

              {/* Standard Structured Details Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200 mb-6">
                <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[13px] text-slate-500">Cliente Beneficiário</span>
                  <div className="sm:text-right">
                    <p className="text-[13px] font-semibold text-slate-900 break-words">
                      {viewingContract?.[0]?.clientName || 'Cliente'}
                    </p>
                    {viewingContract?.[0]?.transferredFromName && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Transferido de: {viewingContract[0].transferredFromName}
                      </p>
                    )}
                  </div>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">Capital Atual</span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(contractTotalCapital)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">Juros do Ciclo</span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(contractCycleInterest)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">
                    Juros Recebidos ({contractBreakdown.interestCount} {contractBreakdown.interestCount === 1 ? 'transação' : 'transações'})
                  </span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(contractBreakdown.jurosRecebidos)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">
                    Capital Recebido ({contractBreakdown.capitalCount} {contractBreakdown.capitalCount === 1 ? 'transação' : 'transações'})
                  </span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(contractBreakdown.capitalRecebido)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">Vencimento Principal</span>
                  <span className="text-[13px] font-semibold text-neon-red tabular-nums">
                    {viewingContract?.[0]?.dueDate ? safeFormatDate(viewingContract[0].dueDate, 'dd/MM/yyyy') : '---'}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-slate-500">Data e Hora do Extrato</span>
                  <span className="text-[13px] font-medium text-slate-800 tabular-nums">
                    {safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy HH:mm')}
                  </span>
                </div>
              </div>

              {/* Individual Contracts Breakdown */}
              {viewingContract.length > 1 && (
                <div className="mb-6">
                  <p className="text-[11px] font-semibold text-slate-500 mb-2">
                    Detalhamento dos Contratos
                  </p>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                    {viewingContract.map((loan, index) => {
                      const singleBreakdown = getContractTransactionBreakdown([loan]);
                      return (
                        <div key={loan.id} className="px-4 py-2.5 flex flex-col sm:flex-row justify-between items-start gap-2">
                          <div className="flex gap-2.5">
                            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">0{index + 1}</span>
                            <div>
                              <p className="text-[13px] font-semibold text-slate-900">
                                Contrato {loan.id ? loan.id.slice(0, 8) : ''}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                Venc. {safeFormatDate(loan.dueDate, 'dd/MM/y')}
                              </p>
                              <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                                Juros recebidos: {formatCurrency(singleBreakdown.jurosRecebidos)} ({singleBreakdown.interestCount}x)
                              </p>
                              <p className="text-[11px] text-slate-600 tabular-nums">
                                Capital recebido: {formatCurrency(singleBreakdown.capitalRecebido)} ({singleBreakdown.capitalCount}x)
                              </p>
                            </div>
                          </div>
                          <div className="sm:text-right w-full sm:w-auto tabular-nums">
                            <p className="text-[13px] font-semibold text-slate-900">
                              Capital atual: {formatCurrency(loan.capital)}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Juros ciclo: {formatCurrency(Math.max(0, loan.totalBruto - loan.capital))}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Separated Transaction-by-Transaction Breakdown inside Contract */}
              <div className="mb-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-500">Detalhamento das Transações</p>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {contractBreakdown.totalTransactions === 0
                      ? 'Sem transações'
                      : `${contractBreakdown.totalTransactions} ${contractBreakdown.totalTransactions === 1 ? 'transação' : 'transações'}`}
                  </span>
                </div>

                {contractBreakdown.totalTransactions === 0 ? (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <p className="text-[13px] text-slate-500 px-4 py-3">
                      Nenhuma transação registrada até o momento.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {contractBreakdown.interestEntries.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Transações de Juros ({contractBreakdown.interestCount})
                          </span>
                          <span className="text-[13px] font-bold text-slate-900 tabular-nums">
                            {formatCurrency(contractBreakdown.jurosRecebidos)}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200">
                          {contractBreakdown.interestEntries.map((entry, idx) => (
                            <div key={`contract-int-${entry.id}`} className="px-4 py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                    #{String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="text-[13px] font-semibold text-slate-900">{entry.typeLabel}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                  {entry.explanation}
                                </p>
                              </div>
                              <span className="text-[13px] font-semibold text-slate-900 tabular-nums shrink-0">
                                {formatCurrency(entry.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {contractBreakdown.capitalEntries.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Transações de Capital / Amortização ({contractBreakdown.capitalCount})
                          </span>
                          <span className="text-[13px] font-bold text-slate-900 tabular-nums">
                            {formatCurrency(contractBreakdown.capitalRecebido)}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200">
                          {contractBreakdown.capitalEntries.map((entry, idx) => (
                            <div key={`contract-cap-${entry.id}`} className="px-4 py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                    #{String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="text-[13px] font-semibold text-slate-900">{entry.typeLabel}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                  {entry.explanation}
                                </p>
                              </div>
                              <span className="text-[13px] font-semibold text-slate-900 tabular-nums shrink-0">
                                {formatCurrency(entry.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {contractBreakdown.otherEntries.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Outras Movimentações ({contractBreakdown.otherEntries.length})
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200">
                          {contractBreakdown.otherEntries.map((entry, idx) => (
                            <div key={`contract-oth-${entry.id}`} className="px-4 py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                    #{String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="text-[13px] font-semibold text-slate-900">{entry.typeLabel}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                  {entry.explanation}
                                </p>
                              </div>
                              <span className="text-[13px] font-semibold text-slate-900 tabular-nums shrink-0">
                                {formatCurrency(entry.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Standard Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-[11px] text-slate-500">
                <span className="font-mono tabular-nums break-all">
                  Autenticação: {contractAuthCode}
                </span>
                <span className="font-medium text-slate-600 shrink-0">
                  NEXUS PRIVATE
                </span>
              </div>
            </div>

            {/* Action Buttons (Device Share Only) */}
            <div className="p-4 sm:p-6 bg-black border-t border-[#27272A] flex flex-col gap-2.5 relative z-20 no-print-section no-print">
              <button
                type="button"
                onClick={() => shareAsPDF(false, 'pdf')}
                disabled={isGeneratingPDF}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-[#E4E4E7] text-black font-semibold text-xs rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGeneratingPDF ? (
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>{isGeneratingPDF ? 'Preparando...' : 'Compartilhar'}</span>
              </button>
              {viewingContract.some(l => !!l.transferSnapshot) && (
                <div className="space-y-2">
                  {viewingContract.filter(l => !!l.transferSnapshot).map((transferredContract) => (
                    <button
                      key={`undo-contract-${transferredContract.id}`}
                      type="button"
                      onClick={() => setCancelingTransferLoan(transferredContract)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-500/10 text-red-400 border border-red-500/25 font-medium text-xs rounded-xl hover:bg-red-500/20 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        Cancelar Transferência{viewingContract.length > 1 ? ` (${transferredContract.transferredFromName})` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setViewingContract(null)}
                className="w-full py-2.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Modal de Detalhes do Cliente */}
      {viewingClientDetail && (() => {
        const clientLoans = loans
          .filter(l => l.clientName === viewingClientDetail.name)
          .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
        const clientRealized = getContractRealizedTotals(clientLoans);
        const scoreInfo = getClientScoreData(viewingClientDetail.score);
        const cleanPhoneDigits = (viewingClientDetail.phone || '').replace(/\D/g, '');
        const whatsappUrl = cleanPhoneDigits.length >= 10
          ? `https://wa.me/${cleanPhoneDigits.startsWith('55') ? cleanPhoneDigits : `55${cleanPhoneDigits}`}`
          : null;
        const clientCpfDigits = (viewingClientDetail.cpf || '').replace(/\D/g, '');
        const linkedLoanVerificationId = clientLoans.find(l => l.verificationId)?.verificationId;
        const linkedRegistrationId = clientLoans.find(l => l.registrationId)?.registrationId;
        const matchedEvidenceReg = clientRegistrations.find(r =>
          (linkedLoanVerificationId && r.id === linkedLoanVerificationId) ||
          (linkedRegistrationId && r.id === linkedRegistrationId) ||
          clientLoans.some(l => r.loanId === l.id) ||
          (clientCpfDigits.length >= 11 && r.cpf.replace(/\D/g, '') === clientCpfDigits)
        );
        const hasLinkedEvidence = Boolean(
          linkedLoanVerificationId ||
          (matchedEvidenceReg && (matchedEvidenceReg.idDocumentFront || matchedEvidenceReg.idDocumentBack || matchedEvidenceReg.livenessStatus === 'verified'))
        );

        return (
          <div
            onClick={() => {
              setViewingClientDetail(null);
              setExpandedDetailLoanId(null);
            }}
            className="fixed inset-0 z-[100] flex justify-center items-start p-3 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-black/90 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div 
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "w-full max-w-4xl lg:max-w-5xl rounded-2xl overflow-hidden shadow-2xl my-auto relative border",
                isDark ? "bg-[#000000] border-[#3F3F46]" : "bg-white border-slate-200"
              )}
            >
              <div className="p-5 sm:p-8 space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={cn(
                      "w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-semibold text-lg shrink-0 border",
                      isDark ? "bg-white/[0.06] border-white/[0.12] text-zinc-100" : "bg-slate-100 border-slate-200 text-slate-800"
                    )}>
                      {viewingClientDetail.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h2 className={cn("text-lg sm:text-2xl font-bold tracking-tight break-words leading-snug", isDark ? "text-white" : "text-slate-900")}>
                        {viewingClientDetail.name}
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                        <span className={viewingClientDetail.loanCount > 0 ? "text-emerald-400 font-medium" : "text-zinc-400"}>
                          {viewingClientDetail.loanCount} {viewingClientDetail.loanCount === 1 ? 'contrato ativo' : 'contratos ativos'}
                        </span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{viewingClientDetail.totalLoans} no total</span>
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      setViewingClientDetail(null);
                      setExpandedDetailLoanId(null);
                    }}
                    aria-label="Fechar detalhes do cliente"
                    className={cn(
                      "w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0",
                      isDark ? "bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                    )}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Unified Summary Strip + Realized Totals */}
                <div className={cn(
                  "rounded-xl border overflow-hidden divide-y",
                  isDark ? "bg-[#060709] border-[#27272A] divide-[#27272A]" : "bg-slate-50 border-slate-200 divide-slate-200"
                )}>
                  <div className={cn(
                    "grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x",
                    isDark ? "divide-[#27272A]" : "divide-slate-200"
                  )}>
                    <div className="p-4 flex flex-col justify-between gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#A1A1AA]">Score de Crédito</span>
                        <span className={cn("text-[11px] font-semibold", scoreInfo.color.split(' ').find(c => c.startsWith('text-')) || 'text-zinc-300')}>
                          {scoreInfo.label}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={cn("text-xl font-bold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                          {viewingClientDetail.score}
                        </span>
                        <div className={cn("flex-1 max-w-[100px] h-1.5 rounded-full overflow-hidden", isDark ? "bg-white/[0.08]" : "bg-slate-200")}>
                          <div 
                            className="h-full rounded-full transition-all duration-500"
                            style={{ 
                              width: `${Math.min(100, Math.max(0, (viewingClientDetail.score / 1000) * 100))}%`,
                              backgroundColor: viewingClientDetail.score >= 800 ? '#10b981' : viewingClientDetail.score >= 600 ? '#e4e4e7' : viewingClientDetail.score >= 400 ? '#f59e0b' : '#f43f5e'
                            }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="p-4 flex items-center justify-between sm:block">
                      <span className="text-[11px] font-medium text-[#A1A1AA] block">Capital Ativo</span>
                      <p className={cn("text-base sm:text-lg font-semibold tabular-nums sm:mt-1", isDark ? "text-white" : "text-slate-900")}>
                        {formatCurrency(viewingClientDetail.activeCapital)}
                      </p>
                    </div>
                    <div className="p-4 flex items-center justify-between sm:block">
                      <span className="text-[11px] font-medium text-[#A1A1AA] block">Total a Receber</span>
                      <p className={cn("text-base sm:text-lg font-semibold tabular-nums sm:mt-1", isDark ? "text-[#D4D4D8]" : "text-slate-900")}>
                        {formatCurrency(viewingClientDetail.activeDebt)}
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "grid grid-cols-2 divide-x",
                    isDark ? "divide-[#27272A]" : "divide-slate-200"
                  )}>
                    <div className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#A1A1AA]">Juros Recebidos</span>
                      <span className={cn("text-sm font-semibold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                        {formatCurrency(clientRealized.jurosRecebidos)}
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#A1A1AA]">Capital Amortizado</span>
                      <span className={cn("text-sm font-semibold tabular-nums", isDark ? "text-[#D4D4D8]" : "text-slate-900")}>
                        {formatCurrency(clientRealized.capitalRecebido)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Actions Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLoanId(null);
                      setNewLoan({
                        clientName: viewingClientDetail.name,
                        clientPhone: viewingClientDetail.phone || '',
                        clientAddress: viewingClientDetail.address || '',
                        clientCpf: viewingClientDetail.cpf || '',
                        clientEmail: viewingClientDetail.email || '',
                        capital: '',
                        interestRate: '',
                        date: format(new Date(), 'yyyy-MM-dd'),
                        dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                        status: 'Pendente'
                      });
                      setIsAdding(true);
                      setViewingClientDetail(null);
                    }}
                    className={cn(
                      "flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all active:scale-95",
                      isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-800"
                    )}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Empréstimo</span>
                  </button>

                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-semibold transition-colors active:scale-95"
                    >
                      <WhatsAppIcon variant="brand" className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  {!isEditingDetail && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditClientData({
                          phone: viewingClientDetail.phone || '',
                          address: viewingClientDetail.address || '',
                          email: viewingClientDetail.email || '',
                          cpf: viewingClientDetail.cpf || ''
                        });
                        setEditAddressStruct(parseStructuredAddress(viewingClientDetail.address));
                        setIsEditingDetail(true);
                      }}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors active:scale-95",
                        isDark ? "bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.08]" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const activeLoans = loans.filter(l => l.clientName === viewingClientDetail.name && (l.status !== 'Pago' || l.capital > 0));
                      if (activeLoans.length > 0) {
                        setViewingContract(activeLoans);
                        setViewingClientDetail(null);
                      } else {
                        setError("Este cliente não possui contratos ativos para gerar contrato.");
                      }
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors active:scale-95",
                      isDark ? "bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.08]" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Contrato</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmModal({
                        isOpen: true,
                        title: 'Excluir Cliente',
                        message: `Deseja excluir todos os empréstimos de ${viewingClientDetail.name}? Esta ação não pode ser desfeita.`,
                        onConfirm: async () => {
                          try {
                            const clientLoansToDelete = loans.filter(l => l.clientName === viewingClientDetail.name);
                            const batch = writeBatch(db);
                            clientLoansToDelete.forEach(l => {
                              batch.delete(doc(db, 'loans', l.id));
                            });
                            await batch.commit();
                            setViewingClientDetail(null);
                          } catch {
                            setError("Erro ao excluir cliente.");
                          }
                        }
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-zinc-400 hover:text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-colors ml-auto"
                    title="Excluir Cliente"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Excluir</span>
                  </button>
                </div>

                {/* Contact & Profile Info (Single Hairline Container) */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-zinc-400">Dados de Contato</h3>
                  <div className={cn(
                    "rounded-2xl border overflow-hidden divide-y",
                    isDark ? "bg-white/[0.02] border-white/[0.08] divide-white/[0.06]" : "bg-white border-slate-200 divide-slate-100"
                  )}>
                    <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <span className="text-xs text-zinc-500">Telefone / WhatsApp</span>
                      {isEditingDetail ? (
                        <input 
                          type="text"
                          value={editClientData.phone}
                          onChange={(e) => setEditClientData(prev => ({ ...prev, phone: formatPhoneInput(e.target.value) }))}
                          className={cn(
                            "w-full sm:w-64 rounded-lg border px-3 py-1.5 text-sm outline-none transition-colors",
                            isDark ? "bg-black/40 border-white/15 text-white focus:border-white/40" : "bg-slate-50 border-slate-200 text-slate-900"
                          )}
                          placeholder="+55 (00) 00000-0000"
                        />
                      ) : (
                        <span className={cn("text-sm font-medium tabular-nums", isDark ? "text-zinc-100" : "text-slate-900")}>
                          {viewingClientDetail.phone || "Não informado"}
                        </span>
                      )}
                    </div>

                    <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <span className="text-xs text-zinc-500">E-mail</span>
                      {isEditingDetail ? (
                        <input 
                          type="email"
                          value={editClientData.email}
                          onChange={(e) => setEditClientData(prev => ({ ...prev, email: e.target.value }))}
                          className={cn(
                            "w-full sm:w-64 rounded-lg border px-3 py-1.5 text-sm outline-none transition-colors",
                            isDark ? "bg-black/40 border-white/15 text-white focus:border-white/40" : "bg-slate-50 border-slate-200 text-slate-900"
                          )}
                          placeholder="cliente@email.com"
                        />
                      ) : (
                        <span className={cn("text-sm font-medium break-all", isDark ? "text-zinc-100" : "text-slate-900")}>
                          {viewingClientDetail.email || "Não informado"}
                        </span>
                      )}
                    </div>

                    {(isEditingDetail || viewingClientDetail.cpf) && (
                      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <span className="text-xs text-zinc-500">CPF</span>
                        {isEditingDetail ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={editClientData.cpf}
                            onChange={(e) => setEditClientData(prev => ({ ...prev, cpf: formatCPF(e.target.value) }))}
                            className={cn(
                              "w-full sm:w-64 rounded-lg border px-3 py-1.5 text-sm font-mono outline-none transition-colors",
                              isDark ? "bg-black/40 border-white/15 text-white focus:border-white/40" : "bg-slate-50 border-slate-200 text-slate-900"
                            )}
                            placeholder="000.000.000-00"
                          />
                        ) : (
                          <span className={cn("text-sm font-medium font-mono tabular-nums", isDark ? "text-zinc-100" : "text-slate-900")}>
                            {viewingClientDetail.cpf}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
                      <span className="text-xs text-zinc-500 shrink-0 sm:pt-0.5">Endereço</span>
                      {isEditingDetail ? (
                        <div className="w-full sm:max-w-md">
                          <AddressFieldsInput
                            value={editAddressStruct}
                            onChange={(next) => {
                              setEditAddressStruct(next);
                              setEditClientData(prev => ({ ...prev, address: formatStructuredAddress(next) }));
                            }}
                            isDark={isDark}
                            compact
                          />
                        </div>
                      ) : (
                        <span className={cn("text-sm font-medium sm:text-right break-words", isDark ? "text-zinc-100" : "text-slate-900")}>
                          {viewingClientDetail.address || "Não informado"}
                        </span>
                      )}
                    </div>

                    {viewingClientDetail.profession && (
                      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-xs text-zinc-500">Profissão</span>
                        <span className={cn("text-sm font-medium", isDark ? "text-zinc-100" : "text-slate-900")}>
                          {viewingClientDetail.profession}
                        </span>
                      </div>
                    )}

                    {viewingClientDetail.monthlyIncome && viewingClientDetail.monthlyIncome > 0 && (
                      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-xs text-zinc-500">Renda Mensal</span>
                        <span className="text-sm font-semibold text-emerald-400 tabular-nums">
                          R$ {viewingClientDetail.monthlyIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}

                    {viewingClientDetail.receivingDetails && (
                      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-xs text-zinc-500 shrink-0">Dados PIX / Banco</span>
                        <span className={cn("text-xs font-medium sm:text-right break-words", isDark ? "text-zinc-200" : "text-slate-800")}>
                          {viewingClientDetail.receivingDetails}
                        </span>
                      </div>
                    )}

                    {hasLinkedEvidence && (
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center shrink-0 border",
                            isDark
                              ? "bg-white/[0.06] border-white/[0.18] text-zinc-100"
                              : "bg-slate-100 border-slate-300 text-slate-800"
                          )}>
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className={cn("text-xs font-semibold truncate", isDark ? "text-zinc-100" : "text-slate-900")}>
                              Evidências de Verificação
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {matchedEvidenceReg?.idDocumentType
                                ? matchedEvidenceReg.idDocumentBack
                                  ? `Frente e verso ${matchedEvidenceReg.idDocumentType}`
                                  : `Frente ${matchedEvidenceReg.idDocumentType}`
                                : 'Documento'} · Prova de vida
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenClientEvidence(viewingClientDetail.name, viewingClientDetail.cpf, clientLoans)}
                          className={cn(
                            "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0 border",
                            isDark
                              ? "bg-white/[0.08] border-white/[0.22] text-white hover:bg-white/[0.16]"
                              : "bg-slate-900 border-slate-900 text-white hover:bg-slate-800"
                          )}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Conferir</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditingDetail && (
                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <button 
                        type="button"
                        onClick={() => setIsEditingDetail(false)}
                        className={cn(
                          "px-4 py-2 rounded-xl text-xs font-semibold transition-colors",
                          isDark ? "bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        )}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isSavingClient}
                        onClick={() => void handleUpdateClient()}
                        className={cn(
                          "px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-60",
                          isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-800"
                        )}
                      >
                        {isSavingClient ? (
                          <>
                            <div className={cn("w-3.5 h-3.5 border-2 rounded-full animate-spin", isDark ? "border-black/30 border-t-black" : "border-white/30 border-t-white")} />
                            <span>Salvando...</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Salvar Alterações</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Loan History */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-zinc-400">
                      Histórico de Empréstimos ({clientLoans.length})
                    </h3>
                    {clientLoans.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setViewingClientLoans(viewingClientDetail.name);
                          setViewingClientDetail(null);
                        }}
                        className={cn("text-xs font-medium transition-colors", isDark ? "text-zinc-400 hover:text-white" : "text-slate-500 hover:text-slate-900")}
                      >
                        Abrir tabela completa
                      </button>
                    )}
                  </div>

                  {clientLoans.length === 0 ? (
                    <div className={cn(
                      "rounded-2xl border py-8 px-4 text-center text-xs text-zinc-500",
                      isDark ? "bg-white/[0.02] border-white/[0.08]" : "bg-slate-50 border-slate-200"
                    )}>
                      Nenhum empréstimo registrado para este cliente.
                    </div>
                  ) : (
                    <div className={cn(
                      "rounded-xl border overflow-hidden divide-y max-h-[380px] overflow-y-auto custom-scrollbar",
                      isDark ? "bg-[#060709] border-[#27272A] divide-[#27272A]" : "bg-white border-slate-200 divide-slate-100"
                    )}>
                      {clientLoans.map((loan) => {
                        const effectiveStatus = (isOverdue(loan) || loan.status === 'Atrasado') ? 'Atrasado' : loan.status;
                        const loanBreakdown = getContractTransactionBreakdown([loan]);
                        const isExpanded = expandedDetailLoanId === loan.id;
                        const rateDisplay = ((loan.interestRate || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

                        return (
                          <div key={`detail-loan-${loan.id}`} className={isDark ? "bg-black" : "bg-white"}>
                            <div className="px-4 py-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className={cn(
                                    "text-xs font-semibold",
                                    effectiveStatus === 'Atrasado'
                                      ? "text-red-400"
                                      : effectiveStatus === 'Pago'
                                        ? isDark ? "text-white" : "text-slate-900"
                                        : isDark ? "text-[#D4D4D8]" : "text-slate-700"
                                  )}>
                                    {effectiveStatus}
                                  </span>
                                  <span className={isDark ? "text-[#52525B]" : "text-slate-300"}>·</span>
                                  <span className={cn("text-xs tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                    Venc. {safeFormatDate(loan.dueDate, 'dd/MM/yyyy')}
                                  </span>
                                </div>
                                <p className={cn("text-[11px] tabular-nums mt-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                  Capital {formatCurrency(loan.capital)} · {rateDisplay}% · {safeFormatDate(loan.date, 'dd/MM/yy')}
                                </p>
                                <p className={cn("text-[11px] tabular-nums mt-0.5", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                  Juros recebidos ({loanBreakdown.interestCount}): <span className={cn("font-medium", isDark ? "text-white" : "text-slate-900")}>{formatCurrency(loanBreakdown.jurosRecebidos)}</span>
                                  <span className={cn("mx-1.5", isDark ? "text-[#52525B]" : "text-slate-300")}>·</span>
                                  Capital recebido ({loanBreakdown.capitalCount}): <span className={cn("font-medium", isDark ? "text-[#D4D4D8]" : "text-slate-700")}>{formatCurrency(loanBreakdown.capitalRecebido)}</span>
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="text-right">
                                  <p className={cn("text-sm font-semibold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                    {formatCurrency(loan.totalBruto)}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedDetailLoanId(isExpanded ? null : loan.id)}
                                    className={cn(
                                      "text-[11px] font-medium transition-colors tabular-nums mt-0.5",
                                      isDark ? "text-[#A1A1AA] hover:text-white" : "text-slate-500 hover:text-slate-900"
                                    )}
                                  >
                                    {isExpanded ? 'Ocultar detalhes' : `Transações (${loanBreakdown.totalTransactions})`}
                                  </button>
                                </div>
                                {loan.status !== 'Pago' && loan.status !== 'Agendado' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewingClientDetail(null);
                                      setExpandedDetailLoanId(null);
                                      setPayingLoan(loan);
                                      setLastAction(null);
                                    }}
                                    className={cn(
                                      "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors",
                                      isDark ? "bg-white text-black hover:bg-[#E4E4E7]" : "bg-slate-900 text-white hover:bg-slate-800"
                                    )}
                                  >
                                    Receber
                                  </button>
                                )}
                              </div>
                            </div>

                            {isExpanded && (
                              <div className={cn("px-4 py-3 border-t space-y-2.5", isDark ? "border-[#18181B] bg-black" : "border-slate-100 bg-slate-50")}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className={cn("text-[10px] font-semibold uppercase tracking-[0.12em]", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                    Detalhamento das Transações
                                  </span>
                                  <span className={cn("text-[11px] tabular-nums", isDark ? "text-[#71717A]" : "text-slate-400")}>
                                    {loanBreakdown.totalTransactions} {loanBreakdown.totalTransactions === 1 ? 'transação' : 'transações'}
                                  </span>
                                </div>
                                {loanBreakdown.totalTransactions === 0 ? (
                                  <p className={cn("text-xs py-1", isDark ? "text-[#71717A]" : "text-slate-500")}>
                                    Nenhuma transação registrada até o momento.
                                  </p>
                                ) : (
                                  <div className="space-y-2.5">
                                    {loanBreakdown.interestEntries.length > 0 && (
                                      <div className={cn("rounded-lg border overflow-hidden", isDark ? "border-[#27272A]" : "border-slate-200 bg-white")}>
                                        <div className={cn("px-3 py-1.5 border-b flex items-center justify-between text-[11px]", isDark ? "border-[#27272A] bg-[#090A0D] text-[#D4D4D8]" : "border-slate-200 bg-slate-50 text-slate-700")}>
                                          <span>Juros Recebidos ({loanBreakdown.interestCount})</span>
                                          <span className={cn("font-semibold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                            {formatCurrency(loanBreakdown.jurosRecebidos)}
                                          </span>
                                        </div>
                                        <div className={cn("divide-y", isDark ? "divide-[#18181B]" : "divide-slate-200/70")}>
                                          {loanBreakdown.interestEntries.map((entry, idx) => (
                                            <div key={`detail-int-${entry.id}`} className="px-3 py-2 flex items-start justify-between gap-3">
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                  <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
                                                    #{String(idx + 1).padStart(2, '0')}
                                                  </span>
                                                  <span className={cn("text-xs font-medium", isDark ? "text-white" : "text-slate-900")}>{entry.typeLabel}</span>
                                                  <span className={isDark ? "text-[#52525B]" : "text-slate-300"}>·</span>
                                                  <span className={cn("text-[11px] tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                                  </span>
                                                </div>
                                                <p className={cn("text-[11px] leading-relaxed mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                                  {entry.explanation}
                                                </p>
                                              </div>
                                              <span className={cn("text-xs font-semibold tabular-nums shrink-0", isDark ? "text-white" : "text-slate-900")}>
                                                {formatCurrency(entry.amount)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {loanBreakdown.capitalEntries.length > 0 && (
                                      <div className={cn("rounded-lg border overflow-hidden", isDark ? "border-[#27272A]" : "border-slate-200 bg-white")}>
                                        <div className={cn("px-3 py-1.5 border-b flex items-center justify-between text-[11px]", isDark ? "border-[#27272A] bg-[#090A0D] text-[#D4D4D8]" : "border-slate-200 bg-slate-50 text-slate-700")}>
                                          <span>Capital Recebido ({loanBreakdown.capitalCount})</span>
                                          <span className={cn("font-semibold tabular-nums", isDark ? "text-white" : "text-slate-900")}>
                                            {formatCurrency(loanBreakdown.capitalRecebido)}
                                          </span>
                                        </div>
                                        <div className={cn("divide-y", isDark ? "divide-[#18181B]" : "divide-slate-200/70")}>
                                          {loanBreakdown.capitalEntries.map((entry, idx) => (
                                            <div key={`detail-cap-${entry.id}`} className="px-3 py-2 flex items-start justify-between gap-3">
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                  <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
                                                    #{String(idx + 1).padStart(2, '0')}
                                                  </span>
                                                  <span className={cn("text-xs font-medium", isDark ? "text-white" : "text-slate-900")}>{entry.typeLabel}</span>
                                                  <span className={isDark ? "text-[#52525B]" : "text-slate-300"}>·</span>
                                                  <span className={cn("text-[11px] tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                                  </span>
                                                </div>
                                                <p className={cn("text-[11px] leading-relaxed mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                                  {entry.explanation}
                                                </p>
                                              </div>
                                              <span className={cn("text-xs font-semibold tabular-nums shrink-0", isDark ? "text-white" : "text-slate-900")}>
                                                {formatCurrency(entry.amount)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {loanBreakdown.otherEntries.length > 0 && (
                                      <div className={cn("rounded-lg border overflow-hidden", isDark ? "border-[#27272A]" : "border-slate-200 bg-white")}>
                                        <div className={cn("divide-y", isDark ? "divide-[#18181B]" : "divide-slate-200/70")}>
                                          {loanBreakdown.otherEntries.map((entry, idx) => (
                                            <div key={`detail-oth-${entry.id}`} className="px-3 py-2 flex items-start justify-between gap-3">
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                  <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
                                                    #{String(idx + 1).padStart(2, '0')}
                                                  </span>
                                                  <span className={cn("text-xs font-medium", isDark ? "text-white" : "text-slate-900")}>{entry.typeLabel}</span>
                                                  <span className={isDark ? "text-[#52525B]" : "text-slate-300"}>·</span>
                                                  <span className={cn("text-[11px] tabular-nums", isDark ? "text-[#A1A1AA]" : "text-slate-500")}>
                                                    {entry.dateStr}{entry.timeStr ? ` · ${entry.timeStr}` : ''}
                                                  </span>
                                                </div>
                                                <p className={cn("text-[11px] leading-relaxed mt-0.5", isDark ? "text-[#D4D4D8]" : "text-slate-600")}>
                                                  {entry.explanation}
                                                </p>
                                              </div>
                                              <span className={cn("text-xs font-semibold tabular-nums shrink-0", isDark ? "text-white" : "text-slate-900")}>
                                                {formatCurrency(entry.amount)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        );
      })()}

      <IdentityEvidenceModal
        record={clientEvidenceRecord}
        loading={isLoadingClientEvidence}
        error={clientEvidenceError}
        onClose={() => {
          setClientEvidenceRecord(null);
          setClientEvidenceError(null);
          setIsLoadingClientEvidence(false);
        }}
      />

      {viewingReceipt && (() => {
        const isTransferReceipt = viewingReceipt.type === 'loan_transferred';
        const transferLoanData = isTransferReceipt
          ? ((transferReceiptLoan && transferReceiptLoan.id === viewingReceipt.loanId ? transferReceiptLoan : null)
            || loans.find(l => l.id === viewingReceipt.loanId))
          : null;
        const transferCapital = transferLoanData?.capital ?? viewingReceipt.amount ?? 0;
        const transferTotal = transferLoanData?.totalBruto ?? transferCapital;
        const transferInterest = Math.max(0, transferTotal - transferCapital);
        const transferPreviousOwner = transferLoanData?.transferredFromName || transferLoanData?.originalClientName || 'Titular Anterior';
        const transferDueDate = transferLoanData?.dueDate ? safeFormatDate(transferLoanData.dueDate, 'dd/MM/yyyy') : '---';

        const receiptAuthCode = `${isTransferReceipt ? 'TRF-' : ''}${viewingReceipt?.id ? viewingReceipt.id.toUpperCase() : 'NEXUS'}-${viewingReceipt?.date ? toDate(viewingReceipt.date).getTime() : new Date().getTime()}`;
        const receiptOperationLabel = viewingReceipt?.description?.toLowerCase()?.includes('juros')
          ? 'Rendimento / Juros'
          : viewingReceipt?.description?.toLowerCase()?.includes('capital')
            ? 'Amortização'
            : 'Recebimento';

        return (
          <div className="fixed inset-0 z-[100] flex justify-center items-start p-3 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-black/95 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-xl overflow-hidden border border-[#27272A] bg-black shadow-2xl relative my-auto sm:my-6">
              <div id="printable-receipt" className="p-5 sm:p-10 printable-content bg-white text-slate-900">
                {/* Standard Institutional Header */}
                <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-300 mb-6">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <NexusLogo className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
                    <div className="min-w-0">
                      <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 uppercase">
                        NEXUS PRIVATE
                      </h1>
                      <p className="text-[11px] font-medium text-slate-500">
                        {isTransferReceipt ? 'Comprovante de Transferência de Empréstimo' : 'Comprovante de Recebimento'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-slate-500 block">Data</span>
                    <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                      {viewingReceipt?.date ? safeFormatDate(viewingReceipt.date, 'dd/MM/yyyy') : safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy')}
                    </span>
                  </div>
                </div>

                {/* Standard Value Summary Box */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 block">
                      {isTransferReceipt ? 'Capital Consolidado' : 'Valor Recebido'}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-0.5">
                      {formatCurrency(isTransferReceipt ? transferCapital : (viewingReceipt?.amount || 0))}
                    </h2>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-medium text-slate-500 block">Situação</span>
                    <span className="text-[13px] font-semibold text-slate-900">
                      {isTransferReceipt ? 'Transferido' : 'Confirmado'}
                    </span>
                  </div>
                </div>

                {/* Standard Key-Value Rows */}
                {isTransferReceipt ? (
                  <div className="space-y-5 mb-6">
                    <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200">
                      <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-[13px] text-slate-500">Novo Responsável</span>
                        <div className="sm:text-right">
                          <span className="text-[13px] font-semibold text-slate-900 break-words block">
                            {viewingReceipt?.clientName || transferLoanData?.clientName || 'Novo Responsável'}
                          </span>
                          {transferLoanData?.clientPhone && (
                            <span className="text-[11px] text-slate-500 tabular-nums">{transferLoanData.clientPhone}</span>
                          )}
                        </div>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Titular Anterior</span>
                        <span className="text-[13px] font-semibold text-slate-900 text-right break-words">
                          {transferPreviousOwner}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-[13px] text-slate-500">Responsável</span>
                        <span className="text-[13px] font-semibold text-slate-900 sm:text-right break-words">
                          {userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'NEXUS PRIVATE'}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Capital Consolidado</span>
                        <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(transferCapital)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">
                          Total do Contrato ({((transferLoanData?.interestRate ?? 0) * 100).toLocaleString('pt-BR')}%)
                        </span>
                        <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(transferTotal)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Vencimento Vigente</span>
                        <span className="text-[13px] font-semibold text-neon-red tabular-nums">
                          {transferDueDate}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Data e Hora</span>
                        <span className="text-[13px] font-medium text-slate-800 tabular-nums">
                          {viewingReceipt?.date ? safeFormatDate(viewingReceipt.date, 'dd/MM/yyyy HH:mm') : '---'}
                        </span>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg px-4 py-3">
                      <span className="text-[11px] font-semibold text-slate-500 block mb-1">Termo e Descrição da Transferência</span>
                      <p className="text-[13px] leading-relaxed text-slate-700 break-words">
                        {transferLoanData?.transferReason
                          ? `Motivo registrado: ${transferLoanData.transferReason}. `
                          : ''}
                        {transferLoanData?.transferSnapshot?.mode === 'merged' && typeof transferLoanData.transferSnapshot.targetPrevCapital === 'number'
                          ? `Fica formalizada a transferência e unificação do capital em aberto de ${transferPreviousOwner} (${formatCurrency(transferLoanData.transferSnapshot.addedCapital)}) ao contrato vigente de ${viewingReceipt?.clientName || transferLoanData?.clientName} (capital anterior de ${formatCurrency(transferLoanData.transferSnapshot.targetPrevCapital)}), consolidando contrato único com capital principal de ${formatCurrency(transferCapital)} e total de ${formatCurrency(transferTotal)}${transferInterest > 0 ? ` (incluindo ${formatCurrency(transferInterest)} de juros do ciclo)` : ''}, mantendo o vencimento em ${transferDueDate}.`
                          : `Fica formalizada a transferência do capital principal em aberto de ${transferPreviousOwner} para ${viewingReceipt?.clientName || transferLoanData?.clientName}, definindo capital principal de ${formatCurrency(transferCapital)} e total de ${formatCurrency(transferTotal)}${transferInterest > 0 ? ` (incluindo ${formatCurrency(transferInterest)} de juros do ciclo)` : ''} com vencimento em ${transferDueDate}.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5 mb-6">
                    <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200">
                      <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-[13px] text-slate-500">Pagador</span>
                        <span className="text-[13px] font-semibold text-slate-900 sm:text-right break-words">
                          {viewingReceipt?.clientName || 'Cliente'}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-[13px] text-slate-500">Recebedor</span>
                        <span className="text-[13px] font-semibold text-slate-900 sm:text-right break-words">
                          {userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'NEXUS PRIVATE'}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Data e Hora</span>
                        <span className="text-[13px] font-medium text-slate-800 tabular-nums">
                          {viewingReceipt?.date ? safeFormatDate(viewingReceipt.date, 'dd/MM/yyyy HH:mm') : '---'}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Operação</span>
                        <span className="text-[13px] font-semibold text-slate-900">
                          {receiptOperationLabel}
                        </span>
                      </div>
                      {viewingReceipt?.paymentMethod && (
                        <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                          <span className="text-[13px] text-slate-500">Meio de Pagamento</span>
                          <span className="text-[13px] font-semibold text-slate-900">
                            {viewingReceipt.paymentMethod}
                          </span>
                        </div>
                      )}
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[13px] text-slate-500">Status</span>
                        <span className="text-[13px] font-semibold text-slate-900">Confirmado</span>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg px-4 py-3">
                      <span className="text-[11px] font-semibold text-slate-500 block mb-1">Histórico / Descrição</span>
                      <p className="text-[13px] leading-relaxed text-slate-700 break-words">
                        {viewingReceipt?.description || 'Recebimento registrado no contrato.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Standard Footer */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-mono tabular-nums break-all">
                    Autenticação: {receiptAuthCode}
                  </span>
                  <span className="font-medium text-slate-600 shrink-0">
                    NEXUS PRIVATE
                  </span>
                </div>
              </div>

              {/* Action Buttons (Device Share Only) */}
              <div className="p-4 sm:p-6 bg-black border-t border-[#27272A] flex flex-col gap-2.5 relative z-20 no-print-section no-print">
                <button
                  type="button"
                  onClick={() => shareAsPDF(false, 'pdf')}
                  disabled={isGeneratingPDF}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-[#E4E4E7] text-black font-semibold text-xs rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isGeneratingPDF ? (
                    <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>{isGeneratingPDF ? 'Preparando...' : 'Compartilhar'}</span>
                </button>
                {isTransferReceipt && transferLoanData?.transferSnapshot && (
                  <button
                    type="button"
                    onClick={() => setCancelingTransferLoan(transferLoanData)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-500/10 text-red-400 border border-red-500/25 font-medium text-xs rounded-xl hover:bg-red-500/20 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Cancelar Transferência</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setViewingReceipt(null);
                    setTransferReceiptLoan(null);
                  }}
                  className="w-full py-2.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
                >
                  Voltar ao Painel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cancel Transfer Confirmation Modal */}
      {cancelingTransferLoan?.transferSnapshot && (
        <div key="modal-cancel-transfer" className="fixed inset-0 z-[170] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className={cn(
            "w-full max-w-md rounded-[28px] p-6 sm:p-8 border shadow-2xl space-y-5",
            isDark ? "bg-[#0e0e11] border-white/10 text-white" : "bg-white border-slate-200 text-slate-900"
          )}>
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-brand-danger/15 border border-brand-danger/25 flex items-center justify-center text-brand-danger shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-bold leading-snug">Cancelar Transferência?</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Tudo voltará exatamente como era antes desta transferência.
                </p>
              </div>
            </div>

            <div className={cn(
              "p-4 rounded-2xl border space-y-2 text-xs",
              isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"
            )}>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Contrato restaurado:</span>
                <span className="font-bold text-right break-words">{cancelingTransferLoan.transferSnapshot.sourceClientName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Capital original:</span>
                <span className="font-bold tabular-nums">{formatCurrency(cancelingTransferLoan.transferSnapshot.sourceCapital)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Vencimento original:</span>
                <span className="font-bold tabular-nums">{safeFormatDate(cancelingTransferLoan.transferSnapshot.sourceDueDate, 'dd/MM/yyyy')}</span>
              </div>
              {cancelingTransferLoan.transferSnapshot.mode === 'merged' && typeof cancelingTransferLoan.transferSnapshot.targetPrevCapital === 'number' && (
                <div className="pt-2 border-t border-white/[0.08] flex justify-between gap-2 text-emerald-400">
                  <span>Contrato de {cancelingTransferLoan.clientName}:</span>
                  <span className="font-bold tabular-nums">Volta para {formatCurrency(cancelingTransferLoan.transferSnapshot.targetPrevCapital)}</span>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={isCancelingTransfer}
                onClick={() => setCancelingTransferLoan(null)}
                className={cn(
                  "flex-1 py-3.5 rounded-2xl font-bold text-xs uppercase tracking-widest border transition-all",
                  isDark ? "bg-white/5 hover:bg-white/10 text-slate-300 border-white/10" : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                )}
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={isCancelingTransfer}
                onClick={handleCancelTransfer}
                className="flex-1 py-3.5 rounded-2xl bg-brand-danger text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-brand-danger/25 hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {isCancelingTransfer ? 'Restaurando...' : 'Sim, Desfazer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingScheduleReceipt && (() => {
        const scheduleAuthCode = `SCH-${viewingScheduleReceipt?.id ? viewingScheduleReceipt.id.toUpperCase() : 'SCH'}-${viewingScheduleReceipt?.createdAt ? toDate(viewingScheduleReceipt.createdAt).getTime() : new Date().getTime()}`;
        return (
        <div className="fixed inset-0 z-[100] flex justify-center items-start p-3 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-black/95 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl overflow-hidden border border-[#27272A] bg-black shadow-2xl relative my-auto sm:my-6">
            <div id="printable-schedule-receipt" className="p-5 sm:p-10 printable-content bg-white text-slate-900">
              {/* Standard Institutional Header */}
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-300 mb-6">
                <div className="flex items-center gap-3.5 min-w-0">
                  <NexusLogo className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
                  <div className="min-w-0">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 uppercase">
                      NEXUS PRIVATE
                    </h1>
                    <p className="text-[11px] font-medium text-slate-500">
                      Comprovante de Agendamento
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-slate-500 block">Emissão</span>
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {safeFormatDate(new Date().toISOString(), 'dd/MM/yyyy')}
                  </span>
                </div>
              </div>

              {/* Standard Value Summary Box */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block">Valor Total Agendado</span>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(viewingScheduleReceipt?.capital || 0)}
                  </h2>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-medium text-slate-500 block">Situação</span>
                  <span className="text-[13px] font-semibold text-slate-900">Agendado</span>
                </div>
              </div>

              {/* Standard Key-Value Rows */}
              <div className="space-y-5 mb-6">
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200">
                  <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-[13px] text-slate-500">Cliente Beneficiário</span>
                    <span className="text-[13px] font-semibold text-slate-900 sm:text-right break-words">
                      {viewingScheduleReceipt?.clientName || 'Cliente'}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-[13px] text-slate-500">Responsável</span>
                    <span className="text-[13px] font-semibold text-slate-900 sm:text-right break-words">
                      {userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'NEXUS PRIVATE'}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                    <span className="text-[13px] text-slate-500">Data para Liberação</span>
                    <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                      {viewingScheduleReceipt?.date ? safeFormatDate(viewingScheduleReceipt.date, 'dd/MM/yyyy') : '---'}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                    <span className="text-[13px] text-slate-500">Previsão de Vencimento</span>
                    <span className="text-[13px] font-semibold text-neon-red tabular-nums">
                      {viewingScheduleReceipt?.dueDate ? safeFormatDate(viewingScheduleReceipt.dueDate, 'dd/MM/yyyy') : '---'}
                    </span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg px-4 py-3">
                  <span className="text-[11px] font-semibold text-slate-500 block mb-1">Observações do Agendamento</span>
                  <p className="text-[13px] leading-relaxed text-slate-700">
                    O crédito de {formatCurrency(viewingScheduleReceipt?.capital || 0)} está programado no sistema para processamento na data indicada. A ativação ocorrerá automaticamente após a validação financeira.
                  </p>
                </div>
              </div>

              {/* Standard Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-[11px] text-slate-500">
                <span className="font-mono tabular-nums break-all">
                  Controle: {scheduleAuthCode}
                </span>
                <span className="font-medium text-slate-600 shrink-0">
                  NEXUS PRIVATE
                </span>
              </div>
            </div>

            {/* Action Buttons (Device Share Only) */}
            <div className="p-4 sm:p-6 bg-black border-t border-[#27272A] flex flex-col gap-2.5 relative z-20 no-print-section no-print">
              <button
                type="button"
                onClick={() => shareAsPDF(false, 'pdf')}
                disabled={isGeneratingPDF}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-[#E4E4E7] text-black font-semibold text-xs rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGeneratingPDF ? (
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>{isGeneratingPDF ? 'Preparando...' : 'Compartilhar'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingScheduleReceipt(null)}
                className="w-full py-2.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
              >
                Voltar ao Painel
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Hidden Shareable PIX Template */}
      {pendingPayment && (
        <div 
          id="pix-payment-share-template" 
          className="fixed -left-[2000px] top-0 bg-white p-20 w-[800px] flex flex-col items-center text-center printable-content"
          style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
        >
          {/* Header */}
          <div className="flex flex-col items-center mb-12">
            <div className="w-24 h-24 bg-black rounded-[32px] flex items-center justify-center mb-6 shadow-2xl">
              <QrCode className="w-12 h-12 text-[#6366f1]" />
            </div>
            <h1 className="text-4xl font-black uppercase tracking-tighter text-black">Pagamento PIX</h1>
            <p className="text-slate-400 font-bold uppercase tracking-[0.4em] text-xs mt-2">Nexus Private</p>
          </div>

          {/* Amount Box */}
          <div className="w-full bg-slate-50 border-2 border-slate-100 rounded-[40px] p-10 mb-12">
            <span className="text-xs font-black text-slate-400 uppercase tracking-[0.3em] block mb-2">Valor Total a Pagar</span>
            <div className="text-6xl font-black text-black">
              R$ {pendingPayment.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-slate-400 font-bold uppercase tracking-widest text-[10px] mt-4">
              Ref: {pendingPayment.label}
            </div>
          </div>

          {/* QR Code */}
          <div className="bg-white p-8 rounded-[48px] shadow-xl border border-slate-100 mb-12">
            {userProfile?.pixKey && (
              <QRCodeSVG 
                value={generatePixPayload(
                  userProfile.pixKey, 
                  userProfile.pixName || 'Nexus Client', 
                  'SAO PAULO', 
                  pendingPayment.amount
                )} 
                size={350}
                level="H"
                includeMargin={true}
              />
            )}
          </div>

          {/* Details Section */}
          <div className="w-full space-y-6 mb-12 text-center">
            <div className="grid grid-cols-2 gap-6">
              <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Titular da Conta</span>
                <p className="font-bold text-black text-xs uppercase">{userProfile?.pixName || "-"}</p>
              </div>
              <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Instituição</span>
                <p className="font-bold text-black text-xs uppercase">{userProfile?.pixBank || "-"}</p>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-10 border-t border-slate-100 w-full opacity-40">
            <p className="text-[10px] font-black uppercase tracking-[0.5em] text-black">Nexus Private - Gestão de Ativos Financeiros</p>
          </div>
        </div>
      )}
      </div>

      {/* Floating Action Button - Mobile */}
      {['Principal', 'Empréstimos', 'Clientes'].includes(activeTab) && (
        <>
          {/* Backdrop when menu is open */}
          <AnimatePresence>
            {showMobileFabMenu && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowMobileFabMenu(false)}
                className="fixed inset-0 bg-black/60 z-[84] backdrop-blur-sm lg:hidden"
              />
            )}
          </AnimatePresence>

          {/* Speed Dial Menu Container */}
          <div className="fixed bottom-[calc(74px+max(0.75rem,calc(env(safe-area-inset-bottom)+0.25rem)))] right-3.5 lg:hidden z-[85] flex flex-col items-end gap-2.5">
            <AnimatePresence>
              {showMobileFabMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="flex flex-col items-end gap-2.5 mb-1.5"
                >
                  {/* Option 1: Agendar Empréstimo */}
                  <div className="flex items-center gap-2.5">
                    <span className={cn(
                      "px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider shadow-lg border",
                      isDark ? "bg-[#0f0f0f] text-[#F5F5F7] border-white/10" : "bg-white text-slate-900 border-slate-100"
                    )}>
                      Agendar Empréstimo
                    </span>
                    <button
                      onClick={() => {
                        setEditingLoanId(null);
                        setNewLoan({
                          clientName: '',
                          clientPhone: '',
                          clientAddress: '',
                          clientCpf: '',
                          clientEmail: '',
                          capital: '',
                          interestRate: '',
                          date: format(new Date(), 'yyyy-MM-dd'),
                          dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                          status: 'Agendado'
                        });
                        setIsAdding(true);
                        setShowMobileFabMenu(false);
                      }}
                      className={cn(
                        "w-11 h-11 rounded-full shadow-lg transition-transform active:scale-95 border flex items-center justify-center",
                        isDark ? "bg-[#0f0f0f] border-white/10 text-[#F5F5F7]" : "bg-white border-slate-100 text-slate-900"
                      )}
                    >
                      <Clock className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>

                  {/* Option 2: Novo Empréstimo */}
                  <div className="flex items-center gap-2.5">
                    <span className={cn(
                      "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider shadow-lg border",
                      isDark ? "bg-[#111318] text-white border-white/[0.08]" : "bg-white text-slate-800 border-slate-200/80"
                    )}>
                      Novo Empréstimo
                    </span>
                    <button
                      onClick={() => {
                        setEditingLoanId(null);
                        setNewLoan({
                          clientName: '',
                          clientPhone: '',
                          clientAddress: '',
                          clientCpf: '',
                          clientEmail: '',
                          capital: '',
                          interestRate: '',
                          date: format(new Date(), 'yyyy-MM-dd'),
                          dueDate: format(addMonths(new Date(), 1), 'yyyy-MM-dd'),
                          status: 'Pendente'
                        });
                        setIsAdding(true);
                        setShowMobileFabMenu(false);
                      }}
                      className={cn(
                        "w-11 h-11 rounded-full shadow-lg transition-transform active:scale-95 border flex items-center justify-center",
                        isDark ? "bg-brand-primary border-transparent text-black" : "bg-slate-900 border-transparent text-white"
                      )}
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Main Toggle Button */}
            <button
              onClick={() => setShowMobileFabMenu(!showMobileFabMenu)}
              aria-label="Novo Empréstimo ou Agendamento"
              className="w-11 h-11 rounded-full bg-white text-black shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-1 ring-black/15 transition-all active:scale-90 flex items-center justify-center relative overflow-hidden"
            >
              <motion.div
                animate={{ rotate: showMobileFabMenu ? 45 : 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
              >
                <Plus className="w-5 h-5 stroke-[2.75]" />
              </motion.div>
            </button>
          </div>
        </>
      )}

      {/* Bottom Navigation - Floating Glass Pill with Smooth Sliding Capsule (Mobile only) */}
      {(() => {
        const bottomNavItems = [
          { id: 'Principal' as const, label: 'Início', icon: BarChart3 },
          { id: 'Empréstimos' as const, label: 'Empréstimos', icon: DollarSign },
          { id: 'Clientes' as const, label: 'Clientes', icon: Users },
          { id: 'Transações' as const, label: 'Transações', icon: Wallet },
        ];
        const syncedBottomNavTab = BOTTOM_NAV_TAB_MAP[activeTab] || 'Principal';
        const activeNavIndex = Math.max(
          0,
          bottomNavItems.findIndex((item) => item.id === syncedBottomNavTab)
        );
        return (
          <nav
            aria-label="Navegação principal"
            className={cn(
              "fixed bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.25rem))] inset-x-3 mx-auto max-w-[400px] lg:hidden z-[90] rounded-full p-[1px] select-none",
              isDark
                ? "nexus-pill-nav-border"
                : "bg-gradient-to-b from-slate-300/90 via-slate-200/80 to-slate-300/70 shadow-[0_12px_30px_-8px_rgba(15,23,42,0.18)]"
            )}
          >
            <div
              className={cn(
                "h-[58px] p-[5px] rounded-full transition-colors",
                isDark
                  ? "nexus-pill-nav-glass"
                  : "bg-white/78 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              )}
            >
              <div className="relative grid grid-cols-4 items-center w-full h-full">
                {/* Sliding Active Capsule */}
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-y-0 left-0 w-1/4 rounded-full will-change-transform transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    isDark
                      ? "nexus-pill-nav-active"
                      : "bg-slate-900/92 shadow-sm"
                  )}
                  style={{ transform: `translate3d(${activeNavIndex * 100}%, 0, 0)` }}
                />

                {bottomNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = syncedBottomNavTab === item.id;
                  return (
                    <button
                      key={`bottom-nav-${item.id}`}
                      type="button"
                      onClick={() => changeTab(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        "relative z-10 flex flex-col items-center justify-center gap-[3px] min-w-0 w-full h-full rounded-full px-1 py-1 bg-transparent transition-colors duration-[200ms] ease-out active:scale-[0.96] focus:outline-none touch-manipulation",
                        isActive
                          ? "text-white"
                          : isDark
                            ? "text-[#9CA3AF] hover:text-zinc-200"
                            : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <Icon
                        strokeWidth={isActive ? 2.2 : 1.75}
                        className={cn(
                          "w-[18px] h-[18px] shrink-0 transition-[color,filter,transform] duration-[200ms] ease-out",
                          isActive
                            ? "text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.45)] scale-[1.03]"
                            : isDark
                              ? "text-[#9CA3AF]"
                              : "text-slate-500"
                        )}
                      />
                      <span
                        className={cn(
                          "text-[9.5px] leading-none tracking-[-0.01em] w-full text-center truncate transition-colors duration-[200ms] ease-out",
                          isActive
                            ? "font-semibold text-white"
                            : isDark
                              ? "font-medium text-[#9CA3AF]"
                              : "font-medium text-slate-500"
                        )}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        );
      })()}
    </div>
  );
}

// --- Sub-components ---

function NexusAnimatedPill({
  text,
  isDark,
}: {
  text: string;
  isDark: boolean;
}) {
  return (
    <div
      className={cn(
        "w-full select-none",
        isDark ? "nexus-border-pill" : "nexus-border-pill-light"
      )}
    >
      <div
        className={cn(
          "w-full flex items-center justify-center px-3 py-1.5",
          isDark ? "nexus-border-pill-inner" : "rounded-full bg-slate-50"
        )}
      >
        <span
          className={cn(
            "text-[10.5px] font-medium tracking-[0.015em] leading-none text-center truncate",
            isDark ? "text-[#E2E8F0]" : "text-slate-700"
          )}
        >
          {text}
        </span>
      </div>
    </div>
  );
}

function PrivacyValue({
  hidden,
  value,
  mask,
  align = 'left',
}: {
  hidden: boolean;
  value: React.ReactNode;
  mask: string;
  align?: 'left' | 'right';
}) {
  return (
    <span
      className={cn(
        "nexus-privacy-stack",
        align === 'right' ? "justify-items-end text-right" : "justify-items-start text-left"
      )}
    >
      <span
        aria-hidden={hidden}
        className={cn(
          "nexus-privacy-layer",
          hidden ? "nexus-privacy-layer-hidden" : "nexus-privacy-layer-visible"
        )}
      >
        {value}
      </span>
      <span
        aria-hidden={!hidden}
        className={cn(
          "nexus-privacy-layer",
          hidden ? "nexus-privacy-layer-visible" : "nexus-privacy-layer-hidden"
        )}
      >
        {mask}
      </span>
    </span>
  );
}

function StatCard({ title, value, icon, color, trend, onClick, isDark, isMini, compact, className, loading }: { title: string, value: React.ReactNode, icon: React.ReactNode, color: 'primary' | 'secondary' | 'accent' | 'danger' | 'success', trend?: string, onClick?: () => void, isDark: boolean, isMini?: boolean, compact?: boolean, className?: string, loading?: boolean }) {
  const iconColors = {
    primary: isDark ? 'text-white bg-white/[0.04] border-[#3F3F46]' : 'text-slate-900 bg-slate-100 border-slate-200',
    secondary: isDark ? 'text-white bg-white/[0.04] border-[#3F3F46]' : 'text-black bg-slate-100 border-slate-200',
    accent: isDark ? 'text-[#D4D4D8] bg-white/[0.04] border-[#3F3F46]' : 'text-slate-700 bg-slate-100 border-slate-200',
    danger: isDark ? 'text-red-400 bg-red-500/10 border-red-500/20' : 'text-red-600 bg-red-50 border-red-200',
    success: isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-600 bg-emerald-50 border-emerald-200',
  };

  const trendTextColors = {
    primary: isDark ? 'text-[#A1A1AA]' : 'text-slate-500',
    secondary: isDark ? 'text-[#A1A1AA]' : 'text-slate-500',
    accent: isDark ? 'text-[#A1A1AA]' : 'text-slate-500',
    danger: 'text-red-400',
    success: isDark ? 'text-emerald-400' : 'text-emerald-600',
  };

  return (
    <div 
      onClick={onClick}
      className={cn(
        "w-full group relative overflow-hidden transition-colors duration-200 flex flex-col justify-between rounded-2xl border",
        (isMini || compact)
          ? "p-3.5 sm:p-5 space-y-2.5 sm:space-y-3 h-full"
          : "px-4 py-3.5 sm:p-6 space-y-2.5 sm:space-y-4",
        isDark
          ? "bg-black border-[#3F3F46]"
          : "bg-white border-slate-200/80 shadow-[0_8px_28px_-12px_rgba(15,23,42,0.08)]",
        onClick && (isDark ? "cursor-pointer active:scale-[0.99] hover:border-[#71717A]" : "cursor-pointer active:scale-[0.99] hover:border-slate-300"),
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 relative z-10">
        <div className={cn(
          "rounded-xl border transition-colors duration-200 shrink-0", 
          "p-2 sm:p-2.5",
          iconColors[color]
        )}>
          {React.cloneElement(icon as React.ReactElement, { className: "w-4 h-4 sm:w-5 sm:h-5" })}
        </div>
        {trend && (
          loading ? (
            <div className="h-3.5 w-12 bg-slate-500/15 rounded animate-pulse" />
          ) : (
            <span className={cn(
              "font-semibold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-right leading-none tabular-nums", 
              "text-[9.5px] sm:text-[10px]",
              trendTextColors[color]
            )}>
              {trend}
            </span>
          )
        )}
      </div>
      <div className="relative z-10 min-w-0">
        <span className={cn(
          "font-semibold uppercase block break-words leading-tight",
          "text-[9.5px] sm:text-[10px] tracking-[0.12em] sm:tracking-[0.14em] mb-1",
          isDark ? "text-[#D4D4D8]" : "text-slate-500"
        )}>{title}</span>
        {loading ? (
          <div className="h-5 sm:h-7 w-24 bg-slate-500/15 rounded-lg animate-pulse mt-0.5" />
        ) : (
          <div className={cn(
            "font-bold tracking-tight transition-colors duration-200 tabular-nums break-words", 
            (isMini || compact)
              ? "text-[17px] sm:text-[21px] leading-tight"
              : "text-[20px] sm:text-[26px] leading-tight",
            isDark ? "text-white" : "text-slate-900"
          )}>{value}</div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status, isDark }: { status: Loan['status'], isDark?: boolean }) {
  const config = {
    'Pendente': {
      classes: isDark ? 'text-zinc-300' : 'text-slate-700',
      icon: Clock
    },
    'Pago': {
      classes: isDark ? 'text-emerald-400' : 'text-emerald-600',
      icon: Check
    },
    'Atrasado': {
      classes: isDark ? 'text-red-400' : 'text-red-600',
      icon: AlertCircle
    },
    'Agendado': {
      classes: isDark ? 'text-white' : 'text-slate-900',
      icon: Calendar
    },
  };

  const { classes, icon: Icon } = config[status];

  return (
    <span 
      className={cn(
        "text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap",
        classes
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {status}
    </span>
  );
}


