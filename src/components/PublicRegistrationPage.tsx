import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  User,
  MapPin,
  Briefcase,
  DollarSign,
  Phone,
  CreditCard,
  Landmark,
  CheckCircle2,
  AlertCircle,
  Search,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  FileText,
  ArrowRight,
  Lock,
  Calculator,
  Info,
  Mail,
  Camera,
  Upload,
  IdCard,
  RotateCcw,
  ScanFace,
  Trash2,
  HelpCircle
} from 'lucide-react';
import { db } from '../firebase';
import { cn } from '../lib/utils';
import { NexusLogo } from './NexusLogo';
import { PROFESSIONS_LIST } from '../data/professions';
import {
  formatCPF,
  isValidCPF,
  formatBrPhone,
  formatCurrencyInputBRL,
  parseCurrencyBRL,
  formatBRL,
  lookupAddressByCEP,
  StructuredAddress,
  EMPTY_STRUCTURED_ADDRESS,
  formatStructuredAddress
} from '../utils/brFormatters';
import { AddressFieldsInput } from './AddressFieldsInput';
import { LivenessCheck } from './LivenessCheck';
import {
  AssistantStage,
  AutofillApplyResult,
  ExtractedRegistrationFields,
  FormSnapshot,
  RegistrationHelpAssistant
} from './RegistrationHelpAssistant';
import {
  formatFilledFieldsSummary,
  matchProfessionOption,
  sanitizeAddressFieldValues
} from '../utils/registrationAssistantHelpers';
import {
  LivenessEvidence,
  RegistrationLink,
  RegistrationLinkProgress,
  RegistrationProgressStep
} from '../types/registration';
import {
  compressDocumentImage,
  formatBytesCompact,
  validateImageFile
} from '../utils/imageCompression';
import {
  clearRegistrationDraft,
  hasMeaningfulDraft,
  loadRegistrationDraft,
  loadRegistrationMedia,
  RegistrationDraftData,
  saveRegistrationDraft,
  saveRegistrationMedia
} from '../utils/registrationDraft';

interface PublicRegistrationPageProps {
  linkId: string;
}

const POPULAR_BANKS = [
  'Nubank',
  'Itaú',
  'Banco do Brasil',
  'Caixa Econômica',
  'Bradesco',
  'Santander',
  'Inter',
  'C6 Bank',
  'PicPay',
  'Mercado Pago',
  'PagBank',
  'Sicredi',
  'Sicoob',
  'Outro Banco'
];

export const PublicRegistrationPage: React.FC<PublicRegistrationPageProps> = ({ linkId }) => {
  const [linkData, setLinkData] = useState<RegistrationLink | null>(null);
  const [linkStatus, setLinkStatus] = useState<'loading' | 'valid' | 'invalid' | 'already_submitted'>('loading');

  // Form states
  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [structuredAddress, setStructuredAddress] = useState<StructuredAddress>({ ...EMPTY_STRUCTURED_ADDRESS });
  const [profession, setProfession] = useState('');
  const [customProfession, setCustomProfession] = useState('');
  const [professionSearch, setProfessionSearch] = useState('');
  const [isProfessionDropdownOpen, setIsProfessionDropdownOpen] = useState(false);

  const [monthlyIncomeStr, setMonthlyIncomeStr] = useState('');
  const [requestedAmountStr, setRequestedAmountStr] = useState('');

  const [receivingType, setReceivingType] = useState<'PIX' | 'CONTA_BANCARIA'>('PIX');
  const [pixKeyType, setPixKeyType] = useState<'CPF' | 'Celular' | 'E-mail' | 'Aleatória'>('CPF');
  const [pixKey, setPixKey] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAgency, setBankAgency] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [accountType, setAccountType] = useState<'Corrente' | 'Poupança'>('Corrente');
  const [accountHolder, setAccountHolder] = useState('');
  const [confirmSameHolder, setConfirmSameHolder] = useState(false);
  const [confirmTerms, setConfirmTerms] = useState(false);
  const [notes, setNotes] = useState('');

  // Identity verification states (mandatory)
  const [idDocumentType, setIdDocumentType] = useState<'RG' | 'CNH'>('RG');
  const [idDocumentFront, setIdDocumentFront] = useState<string | null>(null);
  const [idDocumentFileName, setIdDocumentFileName] = useState<string>('');
  const [idDocumentApproxBytes, setIdDocumentApproxBytes] = useState<number>(0);
  const [idDocumentUploadedAt, setIdDocumentUploadedAt] = useState<string | null>(null);
  const [isProcessingDoc, setIsProcessingDoc] = useState(false);
  const [docErrorMsg, setDocErrorMsg] = useState<string | null>(null);
  const [livenessEvidence, setLivenessEvidence] = useState<LivenessEvidence | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<{
    name: string;
    amount: number;
    receiving: string;
    documentType: 'RG' | 'CNH';
  } | null>(null);

  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const professionDropdownRef = useRef<HTMLDivElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const docCameraInputRef = useRef<HTMLInputElement>(null);
  const personalSectionRef = useRef<HTMLDivElement>(null);
  const addressSectionRef = useRef<HTMLDivElement>(null);
  const professionSectionRef = useRef<HTMLDivElement>(null);
  const incomeFieldRef = useRef<HTMLDivElement>(null);
  const amountSectionRef = useRef<HTMLDivElement>(null);
  const receivingSectionRef = useRef<HTMLDivElement>(null);
  const docSectionRef = useRef<HTMLDivElement>(null);
  const livenessSectionRef = useRef<HTMLDivElement>(null);
  const termsSectionRef = useRef<HTMLLabelElement>(null);
  const accessedAtRef = useRef<string | null>(null);
  const lastSyncedProgressKeyRef = useRef<string>('');
  const lastSyncedMilestoneKeyRef = useRef<string>('');
  const pendingProgressPayloadRef = useRef<{
    linkId: string;
    syncKey: string;
    milestoneKey: string;
    payload: RegistrationLinkProgress;
  } | null>(null);
  const pendingDraftPayloadRef = useRef<{
    linkId: string;
    data: RegistrationDraftData;
  } | null>(null);
  const draftHydratedRef = useRef(false);
  const hasSubmittedRef = useRef(false);

  const flushPendingDraft = useCallback(() => {
    const pending = pendingDraftPayloadRef.current;
    if (!pending || hasSubmittedRef.current) return;
    pendingDraftPayloadRef.current = null;
    saveRegistrationDraft(pending.linkId, pending.data);
  }, []);

  const flushPendingProgress = useCallback(() => {
    const pending = pendingProgressPayloadRef.current;
    if (!pending || hasSubmittedRef.current) return;
    pendingProgressPayloadRef.current = null;
    lastSyncedProgressKeyRef.current = pending.syncKey;
    lastSyncedMilestoneKeyRef.current = pending.milestoneKey;
    updateDoc(doc(db, 'registration_links', pending.linkId), {
      progress: pending.payload
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const handleFlush = () => {
      flushPendingDraft();
      flushPendingProgress();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushPendingDraft, flushPendingProgress]);

  useEffect(() => {
    draftHydratedRef.current = false;
    setHasRestoredDraft(false);

    const fetchLink = async () => {
      if (!linkId || !/^[a-zA-Z0-9_-]+$/.test(linkId)) {
        setLinkStatus('invalid');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'registration_links', linkId));
        if (!snap.exists()) {
          setLinkStatus('invalid');
          return;
        }
        const data = { id: snap.id, ...snap.data() } as RegistrationLink;
        if (data.progress?.submittedAt) {
          clearRegistrationDraft(linkId);
          setLinkData(data);
          setLinkStatus('already_submitted');
          return;
        }
        if (!data.active) {
          setLinkStatus('invalid');
          return;
        }

        // Restore isolated local draft & media for this exclusive link before activating auto-save
        const savedDraft = loadRegistrationDraft(data.linkId);
        const savedMedia = loadRegistrationMedia(data.linkId);
        const restoredText = hasMeaningfulDraft(savedDraft);
        const restoredMedia = Boolean(savedMedia?.idDocumentFront || savedMedia?.livenessEvidence);

        if (savedDraft) {
          if (typeof savedDraft.fullName === 'string') setFullName(savedDraft.fullName);
          if (typeof savedDraft.cpf === 'string') setCpf(savedDraft.cpf);
          if (typeof savedDraft.email === 'string') setEmail(savedDraft.email);
          if (typeof savedDraft.phone === 'string') setPhone(savedDraft.phone);
          if (savedDraft.structuredAddress && typeof savedDraft.structuredAddress === 'object') {
            setStructuredAddress({
              ...EMPTY_STRUCTURED_ADDRESS,
              ...savedDraft.structuredAddress
            });
          }
          if (typeof savedDraft.profession === 'string') setProfession(savedDraft.profession);
          if (typeof savedDraft.customProfession === 'string') {
            setCustomProfession(savedDraft.customProfession);
          }
          if (typeof savedDraft.monthlyIncomeStr === 'string') {
            setMonthlyIncomeStr(savedDraft.monthlyIncomeStr);
          }
          if (typeof savedDraft.requestedAmountStr === 'string') {
            setRequestedAmountStr(savedDraft.requestedAmountStr);
          }
          if (savedDraft.receivingType === 'PIX' || savedDraft.receivingType === 'CONTA_BANCARIA') {
            setReceivingType(savedDraft.receivingType);
          }
          if (
            savedDraft.pixKeyType === 'CPF' ||
            savedDraft.pixKeyType === 'Celular' ||
            savedDraft.pixKeyType === 'E-mail' ||
            savedDraft.pixKeyType === 'Aleatória'
          ) {
            setPixKeyType(savedDraft.pixKeyType);
          }
          if (typeof savedDraft.pixKey === 'string') setPixKey(savedDraft.pixKey);
          if (typeof savedDraft.bankName === 'string') setBankName(savedDraft.bankName);
          if (typeof savedDraft.bankAgency === 'string') setBankAgency(savedDraft.bankAgency);
          if (typeof savedDraft.bankAccount === 'string') setBankAccount(savedDraft.bankAccount);
          if (savedDraft.accountType === 'Corrente' || savedDraft.accountType === 'Poupança') {
            setAccountType(savedDraft.accountType);
          }
          if (typeof savedDraft.accountHolder === 'string') {
            setAccountHolder(savedDraft.accountHolder);
          }
          if (typeof savedDraft.confirmSameHolder === 'boolean') {
            setConfirmSameHolder(savedDraft.confirmSameHolder);
          }
          if (typeof savedDraft.confirmTerms === 'boolean') {
            setConfirmTerms(savedDraft.confirmTerms);
          }
          if (typeof savedDraft.notes === 'string') setNotes(savedDraft.notes);
          if (savedDraft.idDocumentType === 'RG' || savedDraft.idDocumentType === 'CNH') {
            setIdDocumentType(savedDraft.idDocumentType);
          }
          if (savedMedia?.idDocumentFront) {
            setIdDocumentFront(savedMedia.idDocumentFront);
            setIdDocumentFileName(savedDraft.idDocumentFileName || '');
            setIdDocumentApproxBytes(Number(savedDraft.idDocumentApproxBytes) || 0);
            setIdDocumentUploadedAt(savedDraft.idDocumentUploadedAt || new Date().toISOString());
          }
        } else if (savedMedia?.idDocumentFront) {
          setIdDocumentFront(savedMedia.idDocumentFront);
          setIdDocumentUploadedAt(new Date().toISOString());
        }

        if (savedMedia?.livenessEvidence) {
          setLivenessEvidence(savedMedia.livenessEvidence);
        }

        if (restoredText || restoredMedia) {
          setHasRestoredDraft(true);
        }

        // Seed refs from persisted server progress without dropping any milestone flags
        const firstAccessAt = data.progress?.accessedAt || new Date().toISOString();
        accessedAtRef.current = firstAccessAt;
        const existingProgress: RegistrationLinkProgress = {
          currentStep: data.progress?.currentStep || 'accessed',
          accessedAt: firstAccessAt,
          basicDataDone: Boolean(data.progress?.basicDataDone),
          addressDone: Boolean(data.progress?.addressDone),
          professionDone: Boolean(data.progress?.professionDone),
          incomeDone: Boolean(data.progress?.incomeDone),
          pixDone: Boolean(data.progress?.pixDone),
          documentDone: Boolean(data.progress?.documentDone),
          livenessDone: Boolean(data.progress?.livenessDone),
          termsAccepted: Boolean(data.progress?.termsAccepted),
          updatedAt: new Date().toISOString()
        };
        if (data.progress?.clientLabel) {
          existingProgress.clientLabel = data.progress.clientLabel;
        }

        const existingMilestoneKey = JSON.stringify({
          currentStep: existingProgress.currentStep,
          basicDataDone: existingProgress.basicDataDone,
          addressDone: existingProgress.addressDone,
          professionDone: existingProgress.professionDone,
          incomeDone: existingProgress.incomeDone,
          pixDone: existingProgress.pixDone,
          documentDone: existingProgress.documentDone,
          livenessDone: existingProgress.livenessDone,
          termsAccepted: existingProgress.termsAccepted
        });
        const existingSyncKey = JSON.stringify({
          ...JSON.parse(existingMilestoneKey),
          clientLabel: existingProgress.clientLabel || ''
        });

        lastSyncedMilestoneKeyRef.current = existingMilestoneKey;
        lastSyncedProgressKeyRef.current = existingSyncKey;

        if (!data.progress?.accessedAt) {
          updateDoc(doc(db, 'registration_links', data.linkId), {
            progress: existingProgress
          }).catch(() => {});
        }

        setLinkData(data);
        setLinkStatus('valid');
        draftHydratedRef.current = true;
      } catch (err) {
        console.error('Erro ao validar link de cadastro:', err);
        setLinkStatus('invalid');
      }
    };
    fetchLink();
  }, [linkId]);

  // Live milestone sync (strictly non-PII booleans & step status)
  const liveBasicDataDone = useMemo(() => {
    const cleanName = fullName.trim();
    const phoneDigits = phone.replace(/\D/g, '');
    return (
      cleanName.length >= 5 &&
      cleanName.includes(' ') &&
      isValidCPF(cpf) &&
      phoneDigits.length >= 10
    );
  }, [fullName, cpf, phone]);

  const livePixDone = useMemo(() => {
    if (receivingType === 'PIX') {
      return pixKey.trim().length >= 3;
    }
    return (
      bankName.trim().length >= 2 &&
      bankAgency.trim().length >= 2 &&
      bankAccount.trim().length >= 3
    );
  }, [receivingType, pixKey, bankName, bankAgency, bankAccount]);

  const liveAddressDone = useMemo(() => {
    return (
      structuredAddress.street.trim().length > 0 &&
      structuredAddress.number.trim().length > 0 &&
      structuredAddress.neighborhood.trim().length > 0 &&
      structuredAddress.city.trim().length > 0 &&
      structuredAddress.state.trim().length >= 2
    );
  }, [structuredAddress]);

  const liveProfessionDone = useMemo(() => {
    const resolved =
      profession === 'Outra Profissão' ? customProfession.trim() : profession.trim();
    return resolved.length > 0;
  }, [profession, customProfession]);

  const liveIncomeDone = useMemo(() => {
    return parseCurrencyBRL(monthlyIncomeStr) > 0;
  }, [monthlyIncomeStr]);

  const liveTermsAccepted = Boolean(confirmTerms);

  const liveDocumentDone = Boolean(idDocumentFront && idDocumentUploadedAt);
  const liveLivenessDone = Boolean(
    livenessEvidence &&
      livenessEvidence.status === 'verified' &&
      livenessEvidence.steps?.includes('center') &&
      livenessEvidence.steps?.includes('left') &&
      livenessEvidence.steps?.includes('right') &&
      livenessEvidence.frontSnapshot?.startsWith('data:image/jpeg;base64,') &&
      livenessEvidence.leftSnapshot?.startsWith('data:image/jpeg;base64,') &&
      livenessEvidence.rightSnapshot?.startsWith('data:image/jpeg;base64,')
  );
  const liveClientLabel = useMemo(() => {
    const trimmed = fullName.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 3) return '';
    return trimmed.slice(0, 40);
  }, [fullName]);

  const liveFormSnapshot = useMemo<FormSnapshot>(
    () => ({
      fullName,
      cpf,
      phone,
      email,
      cep: structuredAddress.cep,
      street: structuredAddress.street,
      number: structuredAddress.number,
      complement: structuredAddress.complement,
      neighborhood: structuredAddress.neighborhood,
      city: structuredAddress.city,
      state: structuredAddress.state,
      profession: profession === 'Outra Profissão' ? customProfession.trim() : profession.trim(),
      monthlyIncome: parseCurrencyBRL(monthlyIncomeStr),
      requestedAmount: parseCurrencyBRL(requestedAmountStr),
      receivingType,
      pixKeyType,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      confirmSameHolder,
      confirmTerms,
      documentType: idDocumentType,
      documentDone: liveDocumentDone,
      livenessDone: liveLivenessDone
    }),
    [
      fullName,
      cpf,
      phone,
      email,
      structuredAddress,
      profession,
      customProfession,
      monthlyIncomeStr,
      requestedAmountStr,
      receivingType,
      pixKeyType,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      confirmSameHolder,
      confirmTerms,
      idDocumentType,
      liveDocumentDone,
      liveLivenessDone
    ]
  );

  // Auto-save text draft per exclusive link so clients resume exactly where they stopped
  useEffect(() => {
    if (!draftHydratedRef.current || linkStatus !== 'valid' || !linkData || hasSubmittedRef.current) {
      return;
    }

    const draftData: RegistrationDraftData = {
      fullName,
      cpf,
      email,
      phone,
      structuredAddress,
      profession,
      customProfession,
      monthlyIncomeStr,
      requestedAmountStr,
      receivingType,
      pixKeyType,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      accountHolder,
      confirmSameHolder,
      confirmTerms,
      notes,
      idDocumentType,
      idDocumentFileName,
      idDocumentApproxBytes,
      idDocumentUploadedAt,
      updatedAt: new Date().toISOString()
    };

    pendingDraftPayloadRef.current = { linkId: linkData.linkId, data: draftData };
    const timer = window.setTimeout(() => {
      flushPendingDraft();
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    linkStatus,
    linkData,
    fullName,
    cpf,
    email,
    phone,
    structuredAddress,
    profession,
    customProfession,
    monthlyIncomeStr,
    requestedAmountStr,
    receivingType,
    pixKeyType,
    pixKey,
    bankName,
    bankAgency,
    bankAccount,
    accountType,
    accountHolder,
    confirmSameHolder,
    confirmTerms,
    notes,
    idDocumentType,
    idDocumentFileName,
    idDocumentApproxBytes,
    idDocumentUploadedAt,
    flushPendingDraft
  ]);

  // Auto-save captured document & liveness evidence separately (quota-safe)
  useEffect(() => {
    if (!draftHydratedRef.current || linkStatus !== 'valid' || !linkData || hasSubmittedRef.current) {
      return;
    }
    saveRegistrationMedia(linkData.linkId, {
      idDocumentFront,
      livenessEvidence
    });
  }, [linkStatus, linkData, idDocumentFront, livenessEvidence]);

  useEffect(() => {
    if (!draftHydratedRef.current || linkStatus !== 'valid' || !linkData || hasSubmittedRef.current) {
      return;
    }

    let currentStep: RegistrationProgressStep = 'accessed';
    if (liveLivenessDone) {
      currentStep = 'liveness';
    } else if (liveDocumentDone) {
      currentStep = 'liveness';
    } else if (liveBasicDataDone && livePixDone) {
      currentStep = 'document';
    } else if (
      liveBasicDataDone ||
      liveAddressDone ||
      liveProfessionDone ||
      liveIncomeDone ||
      livePixDone ||
      liveClientLabel
    ) {
      currentStep = 'basic_data';
    }

    const milestoneKey = JSON.stringify({
      currentStep,
      basicDataDone: liveBasicDataDone,
      addressDone: liveAddressDone,
      professionDone: liveProfessionDone,
      incomeDone: liveIncomeDone,
      pixDone: livePixDone,
      documentDone: liveDocumentDone,
      livenessDone: liveLivenessDone,
      termsAccepted: liveTermsAccepted
    });

    const syncKey = JSON.stringify({
      currentStep,
      basicDataDone: liveBasicDataDone,
      addressDone: liveAddressDone,
      professionDone: liveProfessionDone,
      incomeDone: liveIncomeDone,
      pixDone: livePixDone,
      documentDone: liveDocumentDone,
      livenessDone: liveLivenessDone,
      termsAccepted: liveTermsAccepted,
      clientLabel: liveClientLabel
    });

    if (syncKey === lastSyncedProgressKeyRef.current) return;

    const nowIso = new Date().toISOString();
    const progressPayload: RegistrationLinkProgress = {
      currentStep,
      accessedAt: accessedAtRef.current || nowIso,
      basicDataDone: liveBasicDataDone,
      addressDone: liveAddressDone,
      professionDone: liveProfessionDone,
      incomeDone: liveIncomeDone,
      pixDone: livePixDone,
      documentDone: liveDocumentDone,
      livenessDone: liveLivenessDone,
      termsAccepted: liveTermsAccepted,
      updatedAt: nowIso
    };
    if (liveClientLabel) {
      progressPayload.clientLabel = liveClientLabel;
    }

    pendingProgressPayloadRef.current = {
      linkId: linkData.linkId,
      syncKey,
      milestoneKey,
      payload: progressPayload
    };

    const milestoneChanged = milestoneKey !== lastSyncedMilestoneKeyRef.current;
    if (milestoneChanged) {
      // Flush immediately whenever a registration milestone changes
      flushPendingProgress();
      return;
    }

    // Short debounce only when typing the client display name
    const timer = window.setTimeout(() => {
      flushPendingProgress();
    }, 220);

    return () => window.clearTimeout(timer);
  }, [
    linkStatus,
    linkData,
    liveBasicDataDone,
    liveAddressDone,
    liveProfessionDone,
    liveIncomeDone,
    livePixDone,
    liveDocumentDone,
    liveLivenessDone,
    liveTermsAccepted,
    liveClientLabel,
    flushPendingProgress
  ]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        professionDropdownRef.current &&
        !professionDropdownRef.current.contains(event.target as Node)
      ) {
        setIsProfessionDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredProfessions = useMemo(() => {
    const term = professionSearch.trim().toLowerCase();
    if (!term) return PROFESSIONS_LIST;
    return PROFESSIONS_LIST.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term)
    );
  }, [professionSearch]);

  const groupedProfessions = useMemo(() => {
    const groups: Record<string, string[]> = {};
    filteredProfessions.forEach((p) => {
      if (!groups[p.category]) groups[p.category] = [];
      groups[p.category].push(p.name);
    });
    return groups;
  }, [filteredProfessions]);

  const MONTHLY_INTEREST_RATE = 0.10;
  const simulatedAmount = useMemo(() => parseCurrencyBRL(requestedAmountStr), [requestedAmountStr]);
  const simulatedInterest = useMemo(
    () => Math.round(simulatedAmount * MONTHLY_INTEREST_RATE * 100) / 100,
    [simulatedAmount]
  );
  const simulatedTotal = useMemo(
    () => Math.round((simulatedAmount + simulatedInterest) * 100) / 100,
    [simulatedAmount, simulatedInterest]
  );

  const handleDocumentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setDocErrorMsg(null);
    setErrorMsg(null);

    const validationError = validateImageFile(file);
    if (validationError) {
      setDocErrorMsg(validationError);
      return;
    }

    setIsProcessingDoc(true);
    try {
      const compressed = await compressDocumentImage(file, 1024, 280000);
      setIdDocumentFront(compressed.dataUrl);
      setIdDocumentFileName(compressed.fileName);
      setIdDocumentApproxBytes(compressed.approxBytes);
      setIdDocumentUploadedAt(new Date().toISOString());
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem do documento. Tente novamente.';
      setDocErrorMsg(msg);
    } finally {
      setIsProcessingDoc(false);
    }
  };

  const handleClearDocument = () => {
    setIdDocumentFront(null);
    setIdDocumentFileName('');
    setIdDocumentApproxBytes(0);
    setIdDocumentUploadedAt(null);
    setDocErrorMsg(null);
  };

  const handleResetLocalDraft = () => {
    if (!linkData) return;
    pendingDraftPayloadRef.current = null;
    clearRegistrationDraft(linkData.linkId);
    setFullName('');
    setCpf('');
    setEmail('');
    setPhone('');
    setStructuredAddress({ ...EMPTY_STRUCTURED_ADDRESS });
    setProfession('');
    setCustomProfession('');
    setProfessionSearch('');
    setMonthlyIncomeStr('');
    setRequestedAmountStr('');
    setReceivingType('PIX');
    setPixKeyType('CPF');
    setPixKey('');
    setBankName('');
    setBankAgency('');
    setBankAccount('');
    setAccountType('Corrente');
    setAccountHolder('');
    setConfirmSameHolder(false);
    setConfirmTerms(false);
    setNotes('');
    setIdDocumentType('RG');
    setIdDocumentFront(null);
    setIdDocumentFileName('');
    setIdDocumentApproxBytes(0);
    setIdDocumentUploadedAt(null);
    setLivenessEvidence(null);
    setDocErrorMsg(null);
    setErrorMsg(null);
    setHasRestoredDraft(false);
  };

  const handleJumpToAssistantStage = useCallback((target: AssistantStage) => {
    const refMap: Partial<Record<AssistantStage, React.RefObject<HTMLElement | null>>> = {
      personal: personalSectionRef,
      address: addressSectionRef,
      profession: professionSectionRef,
      income: incomeFieldRef,
      amount: amountSectionRef,
      receiving: receivingSectionRef,
      document: docSectionRef,
      liveness: livenessSectionRef,
      terms: termsSectionRef
    };
    const targetRef = refMap[target];
    targetRef?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleAssistantAutofill = useCallback(
    async (fields: ExtractedRegistrationFields): Promise<AutofillApplyResult> => {
      let firstStage: AssistantStage | null = null;
      const markStage = (s: AssistantStage) => {
        if (!firstStage) firstStage = s;
      };

      const mergedFields: ExtractedRegistrationFields = { ...fields };
      const updatedSnapshot: FormSnapshot = { ...liveFormSnapshot };
      let cepLookupFailed = false;
      let cepFound = false;

      if (fields.fullName) {
        const clean = fields.fullName.trim();
        setFullName(clean);
        updatedSnapshot.fullName = clean;
        markStage('personal');
      }
      if (fields.cpf) {
        const formatted = formatCPF(fields.cpf);
        setCpf(formatted);
        updatedSnapshot.cpf = formatted;
        markStage('personal');
      }
      if (fields.phone) {
        const formatted = formatBrPhone(fields.phone);
        setPhone(formatted);
        updatedSnapshot.phone = formatted;
        markStage('personal');
      }
      if (fields.email) {
        const clean = fields.email.trim().toLowerCase();
        setEmail(clean);
        updatedSnapshot.email = clean;
        markStage('personal');
      }

      const hasAddressUpdate = Boolean(
        fields.cep ||
          fields.street ||
          fields.number ||
          fields.complement ||
          fields.neighborhood ||
          fields.city ||
          fields.state
      );

      if (hasAddressUpdate) {
        // First sanitize incoming address fields against themselves & existing city/state
        const cleanIncoming = sanitizeAddressFieldValues(
          {
            cep: fields.cep,
            street: fields.street,
            number: fields.number,
            complement: fields.complement,
            neighborhood: fields.neighborhood,
            city: fields.city,
            state: fields.state
          },
          {
            existingCity: fields.city ? undefined : structuredAddress.city,
            existingState: fields.state ? undefined : structuredAddress.state,
            formatCepOutput: true
          }
        );

        let nextCep = cleanIncoming.cep || structuredAddress.cep;
        let nextStreet = cleanIncoming.street || structuredAddress.street;
        const nextNumber = cleanIncoming.number || structuredAddress.number;
        const nextComplement = cleanIncoming.complement || structuredAddress.complement;
        let nextNeighborhood = cleanIncoming.neighborhood || structuredAddress.neighborhood;
        let nextCity = cleanIncoming.city || structuredAddress.city;
        let nextState = cleanIncoming.state || structuredAddress.state;

        // Track ONLY the exact fields actually written/confirmed in this update for 1:1 card parity
        const writtenAddress: ExtractedRegistrationFields = {};
        if (cleanIncoming.cep) writtenAddress.cep = cleanIncoming.cep;
        if (cleanIncoming.street) writtenAddress.street = cleanIncoming.street;
        if (cleanIncoming.number) writtenAddress.number = cleanIncoming.number;
        if (cleanIncoming.complement) writtenAddress.complement = cleanIncoming.complement;
        if (cleanIncoming.neighborhood) writtenAddress.neighborhood = cleanIncoming.neighborhood;
        if (cleanIncoming.city) writtenAddress.city = cleanIncoming.city;
        if (cleanIncoming.state) writtenAddress.state = cleanIncoming.state;

        // Immediately enrich via ViaCEP when user or GPS provides an 8-digit CEP
        const cepDigits = (cleanIncoming.cep || '').replace(/\D/g, '');
        if (cepDigits.length === 8 && (!nextStreet || !nextCity || !nextNeighborhood || !nextState)) {
          try {
            const found = await lookupAddressByCEP(cepDigits);
            if (found) {
              cepFound = true;
              const sanitizedFound = sanitizeAddressFieldValues(found, {
                existingCity: cleanIncoming.city || structuredAddress.city,
                existingState: cleanIncoming.state || structuredAddress.state,
                formatCepOutput: true
              });

              if (sanitizedFound.cep) {
                nextCep = sanitizedFound.cep;
                writtenAddress.cep = sanitizedFound.cep;
              }
              if (!cleanIncoming.street && !structuredAddress.street && sanitizedFound.street) {
                nextStreet = sanitizedFound.street;
                writtenAddress.street = sanitizedFound.street;
              }
              if (!cleanIncoming.neighborhood && !structuredAddress.neighborhood && sanitizedFound.neighborhood) {
                nextNeighborhood = sanitizedFound.neighborhood;
                writtenAddress.neighborhood = sanitizedFound.neighborhood;
              }
              if (!cleanIncoming.city && !structuredAddress.city && sanitizedFound.city) {
                nextCity = sanitizedFound.city;
                writtenAddress.city = sanitizedFound.city;
              }
              if (!cleanIncoming.state && !structuredAddress.state && sanitizedFound.state) {
                nextState = sanitizedFound.state;
                writtenAddress.state = sanitizedFound.state;
              }
            } else {
              cepLookupFailed = true;
            }
          } catch (err) {
            console.error('[assistant-cep] Falha ao consultar ViaCEP:', err);
            cepLookupFailed = true;
          }
        } else if (!nextCep && nextStreet && nextCity && nextState) {
          try {
            const res = await fetch('/api/lookup-cep-by-address', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                state: nextState,
                city: nextCity,
                street: nextStreet
              })
            });
            if (res.ok) {
              const found = (await res.json()) as {
                cep?: string;
                street?: string;
                neighborhood?: string;
                city?: string;
                state?: string;
              };
              const sanitizedFound = sanitizeAddressFieldValues(found, {
                existingCity: nextCity,
                existingState: nextState,
                formatCepOutput: true
              });
              if (sanitizedFound.cep) {
                cepFound = true;
                nextCep = sanitizedFound.cep;
                writtenAddress.cep = sanitizedFound.cep;
                if (!nextNeighborhood && sanitizedFound.neighborhood) {
                  nextNeighborhood = sanitizedFound.neighborhood;
                  writtenAddress.neighborhood = sanitizedFound.neighborhood;
                }
              }
            }
          } catch (err) {
            console.error('[assistant-cep] Falha ao buscar CEP pelo endereço:', err);
          }
        }

        // Final guarantee: written values never put city/state inside neighborhood or street
        const finalSanitized = sanitizeAddressFieldValues(
          {
            cep: nextCep,
            street: nextStreet,
            number: nextNumber,
            complement: nextComplement,
            neighborhood: nextNeighborhood,
            city: nextCity,
            state: nextState
          },
          { formatCepOutput: true }
        );
        const finalAddress: StructuredAddress = {
          cep: finalSanitized.cep || '',
          street: finalSanitized.street || '',
          number: finalSanitized.number || '',
          complement: finalSanitized.complement || '',
          neighborhood: finalSanitized.neighborhood || '',
          city: finalSanitized.city || '',
          state: finalSanitized.state || ''
        };

        // Sync mergedFields address slice strictly with what actually landed in finalAddress
        delete mergedFields.cep;
        delete mergedFields.street;
        delete mergedFields.number;
        delete mergedFields.complement;
        delete mergedFields.neighborhood;
        delete mergedFields.city;
        delete mergedFields.state;

        if (writtenAddress.cep && finalAddress.cep) mergedFields.cep = finalAddress.cep;
        if (writtenAddress.street && finalAddress.street) mergedFields.street = finalAddress.street;
        if (writtenAddress.number && finalAddress.number) mergedFields.number = finalAddress.number;
        if (writtenAddress.complement && finalAddress.complement) {
          mergedFields.complement = finalAddress.complement;
        }
        if (writtenAddress.neighborhood && finalAddress.neighborhood) {
          mergedFields.neighborhood = finalAddress.neighborhood;
        }
        if (writtenAddress.city && finalAddress.city) mergedFields.city = finalAddress.city;
        if (writtenAddress.state && finalAddress.state) mergedFields.state = finalAddress.state;

        setStructuredAddress(finalAddress);

        updatedSnapshot.cep = finalAddress.cep;
        updatedSnapshot.street = finalAddress.street;
        updatedSnapshot.number = finalAddress.number;
        updatedSnapshot.complement = finalAddress.complement;
        updatedSnapshot.neighborhood = finalAddress.neighborhood;
        updatedSnapshot.city = finalAddress.city;
        updatedSnapshot.state = finalAddress.state;
        markStage('address');
      }

      if (fields.profession) {
        const matched = matchProfessionOption(fields.profession);
        if (matched.profession) {
          setProfession(matched.profession);
          setCustomProfession(matched.customProfession);
          updatedSnapshot.profession =
            matched.profession === 'Outra Profissão' && matched.customProfession
              ? matched.customProfession
              : matched.profession;
          markStage('profession');
        }
      }

      if (typeof fields.monthlyIncome === 'number' && fields.monthlyIncome > 0) {
        setMonthlyIncomeStr(
          fields.monthlyIncome.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        );
        updatedSnapshot.monthlyIncome = fields.monthlyIncome;
        markStage('income');
      }

      if (typeof fields.requestedAmount === 'number' && fields.requestedAmount > 0) {
        setRequestedAmountStr(
          fields.requestedAmount.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        );
        updatedSnapshot.requestedAmount = fields.requestedAmount;
        markStage('amount');
      }

      if (fields.pixKey || fields.pixKeyType) {
        setReceivingType('PIX');
        updatedSnapshot.receivingType = 'PIX';
        if (fields.pixKeyType) {
          setPixKeyType(fields.pixKeyType);
          updatedSnapshot.pixKeyType = fields.pixKeyType;
        }
        if (fields.pixKey) {
          setPixKey(fields.pixKey);
          updatedSnapshot.pixKey = fields.pixKey;
        }
        markStage('receiving');
      }

      if (fields.bankName) {
        setBankName(fields.bankName);
        updatedSnapshot.bankName = fields.bankName;
        if (!fields.pixKey && (fields.bankAgency || fields.bankAccount)) {
          setReceivingType('CONTA_BANCARIA');
          updatedSnapshot.receivingType = 'CONTA_BANCARIA';
        }
        markStage('receiving');
      }
      if (fields.bankAgency) {
        setReceivingType('CONTA_BANCARIA');
        setBankAgency(fields.bankAgency);
        updatedSnapshot.receivingType = 'CONTA_BANCARIA';
        updatedSnapshot.bankAgency = fields.bankAgency;
        markStage('receiving');
      }
      if (fields.bankAccount) {
        setReceivingType('CONTA_BANCARIA');
        setBankAccount(fields.bankAccount);
        updatedSnapshot.receivingType = 'CONTA_BANCARIA';
        updatedSnapshot.bankAccount = fields.bankAccount;
        markStage('receiving');
      }
      if (fields.accountType) {
        setAccountType(fields.accountType);
        updatedSnapshot.accountType = fields.accountType;
      }
      if (fields.confirmSameHolder === true) {
        setConfirmSameHolder(true);
        updatedSnapshot.confirmSameHolder = true;
        markStage('receiving');
      }
      if (fields.confirmTerms === true) {
        setConfirmTerms(true);
        updatedSnapshot.confirmTerms = true;
        markStage('terms');
      }
      if (fields.notes) {
        setNotes(fields.notes);
      }

      if (firstStage) {
        setErrorMsg(null);
      }

      return {
        appliedFields: mergedFields,
        filledSummary: formatFilledFieldsSummary(mergedFields),
        targetStage: firstStage,
        updatedSnapshot,
        cepLookupFailed,
        cepFound
      };
    },
    [liveFormSnapshot, structuredAddress]
  );

  const handleJumpToPendingStep = () => {
    const targetRef =
      !liveAddressDone
        ? addressSectionRef
        : !liveProfessionDone || !liveIncomeDone
        ? professionSectionRef
        : !liveDocumentDone
        ? docSectionRef
        : !liveLivenessDone
        ? livenessSectionRef
        : termsSectionRef;
    targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const submitRegistration = async (): Promise<boolean> => {
    setErrorMsg(null);

    if (!linkData) {
      setErrorMsg('Link de cadastro inválido ou expirado.');
      return false;
    }

    const cleanName = fullName.trim();
    if (cleanName.length < 5 || !cleanName.includes(' ')) {
      setErrorMsg('Por favor, informe seu nome completo (nome e sobrenome).');
      return false;
    }

    if (!isValidCPF(cpf)) {
      setErrorMsg('CPF inválido. Verifique os 11 dígitos informados.');
      return false;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setErrorMsg('Informe um número de telefone/WhatsApp válido com DDD.');
      return false;
    }

    if (!structuredAddress.street.trim()) {
      setErrorMsg('Informe a rua / logradouro do seu endereço.');
      return false;
    }

    if (!structuredAddress.number.trim()) {
      setErrorMsg('Informe o número do endereço (ou S/N).');
      return false;
    }

    if (!structuredAddress.neighborhood.trim()) {
      setErrorMsg('Informe o bairro do seu endereço.');
      return false;
    }

    if (!structuredAddress.city.trim() || structuredAddress.state.trim().length < 2) {
      setErrorMsg('Informe a cidade e o estado (UF), ou pesquise pelo CEP.');
      return false;
    }

    const formattedAddress = formatStructuredAddress(structuredAddress);
    if (formattedAddress.length < 5) {
      setErrorMsg('Informe seu endereço completo (Rua, número, bairro e cidade).');
      return false;
    }

    const finalProfession =
      profession === 'Outra Profissão' ? customProfession.trim() : profession.trim();
    if (!finalProfession) {
      setErrorMsg('Selecione ou informe sua profissão.');
      return false;
    }

    const monthlyIncome = parseCurrencyBRL(monthlyIncomeStr);
    if (monthlyIncome <= 0) {
      setErrorMsg('Informe sua renda mensal aproximada.');
      return false;
    }

    const requestedAmount = parseCurrencyBRL(requestedAmountStr);
    if (requestedAmount <= 0) {
      setErrorMsg('Informe o valor do empréstimo desejado.');
      return false;
    }

    const holder = (accountHolder.trim() || cleanName).slice(0, 120);
    let receivingDetails = '';

    if (receivingType === 'PIX') {
      if (!pixKey.trim()) {
        setErrorMsg('Informe sua Chave PIX para recebimento.');
        return false;
      }
      receivingDetails = `PIX (${pixKeyType}): ${pixKey.trim()}${bankName.trim() ? ` | Banco: ${bankName.trim()}` : ''} | Titular: ${holder}`;
    } else {
      if (!bankName.trim() || !bankAgency.trim() || !bankAccount.trim()) {
        setErrorMsg('Preencha banco, agência e conta para recebimento.');
        return false;
      }
      receivingDetails = `Conta ${accountType} - ${bankName.trim()} | Ag: ${bankAgency.trim()} | Conta: ${bankAccount.trim()} | Titular: ${holder}`;
    }

    if (!confirmSameHolder) {
      setErrorMsg('Confirme que a conta ou Chave PIX informada é de titularidade do próprio solicitante do empréstimo.');
      return false;
    }

    if (!idDocumentFront || !idDocumentUploadedAt) {
      setDocErrorMsg('Anexe ou fotografe a frente do seu RG ou CNH para continuar.');
      setErrorMsg('Envie a foto da frente do seu documento de identidade (RG ou CNH) antes de finalizar.');
      docSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }

    if (!liveLivenessDone || !livenessEvidence) {
      setErrorMsg('Conclua a prova de vida validando os 3 ângulos (frente, esquerda e direita) antes de finalizar.');
      livenessSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }

    if (!confirmTerms) {
      setErrorMsg('Marque a caixa no final do formulário confirmando que concorda com os juros de 10% ao mês e demais condições.');
      return false;
    }

    setIsSubmitting(true);
    try {
      const regId = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const payload: Record<string, unknown> = {
        uid: linkData.uid,
        linkId: linkData.linkId,
        fullName: cleanName.slice(0, 120),
        cpf: formatCPF(cpf),
        phone: formatBrPhone(phone),
        address: formattedAddress,
        profession: finalProfession.slice(0, 100),
        monthlyIncome,
        requestedAmount,
        receivingType,
        accountHolder: holder,
        receivingDetails: receivingDetails.slice(0, 500),
        status: 'pending',
        submittedAt: new Date().toISOString(),
        idDocumentType,
        idDocumentFront,
        idDocumentFileName: (idDocumentFileName || `${idDocumentType.toLowerCase()}_frente.jpg`).slice(0, 150),
        idDocumentUploadedAt,
        livenessStatus: livenessEvidence.status,
        livenessCompletedAt: livenessEvidence.completedAt,
        livenessMethod: livenessEvidence.method,
        livenessSteps: livenessEvidence.steps,
        livenessFrontSnapshot: livenessEvidence.frontSnapshot,
        livenessLeftSnapshot: livenessEvidence.leftSnapshot,
        livenessRightSnapshot: livenessEvidence.rightSnapshot
      };

      if (email.trim()) {
        payload.email = email.trim().toLowerCase().slice(0, 256);
      }

      if (receivingType === 'PIX') {
        payload.pixKeyType = pixKeyType;
        payload.pixKey = pixKey.trim().slice(0, 200);
        if (bankName.trim()) payload.bankName = bankName.trim().slice(0, 100);
      } else {
        payload.bankName = bankName.trim().slice(0, 100);
        payload.bankAgency = bankAgency.trim().slice(0, 30);
        payload.bankAccount = `${bankAccount.trim()} (${accountType})`.slice(0, 40);
      }

      if (notes.trim()) {
        payload.notes = notes.trim().slice(0, 500);
      }

      const submittedAtIso = payload.submittedAt as string;
      await setDoc(doc(db, 'client_registrations', regId), payload);
      hasSubmittedRef.current = true;
      pendingDraftPayloadRef.current = null;
      pendingProgressPayloadRef.current = null;
      clearRegistrationDraft(linkData.linkId);
      setHasRestoredDraft(false);

      updateDoc(doc(db, 'registration_links', linkData.linkId), {
        progress: {
          currentStep: 'submitted',
          accessedAt: accessedAtRef.current || submittedAtIso,
          basicDataDone: true,
          addressDone: true,
          professionDone: true,
          incomeDone: true,
          pixDone: true,
          documentDone: true,
          livenessDone: true,
          termsAccepted: true,
          submittedAt: submittedAtIso,
          updatedAt: submittedAtIso,
          clientLabel: cleanName.slice(0, 40)
        }
      }).catch(() => {});

      setSubmittedSummary({
        name: cleanName,
        amount: requestedAmount,
        receiving: receivingDetails,
        documentType: idDocumentType
      });
      setSubmittedProtocol(regId.toUpperCase().slice(0, 16));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    } catch (err) {
      console.error('Erro ao enviar cadastro:', err);
      setErrorMsg('Não foi possível enviar sua solicitação no momento. Tente novamente.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegistration();
  };

  if (linkStatus === 'loading') {
    return (
      <div className="min-h-dvh w-full bg-[#06070A] text-white flex flex-col items-center justify-center p-6 gap-4">
        <NexusLogo className="w-12 h-12" />
        <div className="w-7 h-7 border-2 border-white/15 border-t-white rounded-full animate-spin" />
        <p className="text-xs font-medium tracking-[0.04em] text-zinc-400">
          Carregando cadastro seguro...
        </p>
      </div>
    );
  }

  if (linkStatus === 'already_submitted') {
    return (
      <div className="min-h-dvh w-full bg-[#06070A] text-white flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#0D0F14] border border-white/[0.14] rounded-2xl p-7 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="flex justify-center">
            <NexusLogo className="w-12 h-12" />
          </div>
          <div className="w-12 h-12 mx-auto rounded-full bg-white/[0.08] border border-white/[0.2] flex items-center justify-center text-white">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold tracking-tight text-white">
              Cadastro já concluído
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Este link exclusivo já foi utilizado e seu cadastro foi enviado para análise. Caso precise de um novo link, solicite ao seu consultor.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (linkStatus === 'invalid') {
    return (
      <div className="min-h-dvh w-full bg-[#06070A] text-white flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#0D0F14] border border-white/[0.12] rounded-2xl p-7 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="flex justify-center">
            <NexusLogo className="w-12 h-12" />
          </div>
          <div className="w-12 h-12 mx-auto rounded-full bg-white/[0.06] border border-white/[0.18] flex items-center justify-center text-zinc-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold tracking-tight text-white">
              Link indisponível
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Este link de cadastro online está pausado, expirado ou não foi encontrado. Entre em contato com seu consultor para receber um novo link.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (submittedProtocol && submittedSummary) {
    return (
      <div className="min-h-dvh w-full bg-[#06070A] text-white flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-lg w-full bg-[#0D0F14] border border-white/[0.16] rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-2xl relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,_rgba(255,255,255,0.08)_0%,_transparent_60%)] pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="flex items-center gap-3">
              <NexusLogo className="w-10 h-10" />
              <div className="text-left">
                <p className="text-sm font-bold tracking-[0.06em] uppercase text-white leading-tight">
                  Nexus Private
                </p>
                {linkData?.lenderName && linkData.lenderName.trim().toLowerCase() !== 'nexus private' && (
                  <p className="text-[11px] text-zinc-400 leading-tight">
                    Credor: <span className="text-zinc-200 font-medium">{linkData.lenderName}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.2)]">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium tracking-[0.08em] uppercase text-zinc-400 tabular-nums">
                Protocolo {submittedProtocol}
              </p>
              <h1 className="text-xl font-bold tracking-tight text-white">
                Solicitação enviada
              </h1>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Recebemos seu cadastro com sucesso, <span className="text-white font-semibold">{submittedSummary.name}</span>. Seus dados já estão em análise.
              </p>
            </div>

            <div className="w-full bg-white/[0.03] border border-white/[0.1] rounded-xl p-4 text-left space-y-3">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <span className="text-xs text-zinc-400">Valor solicitado</span>
                <span className="text-base font-bold text-white font-mono tabular-nums">
                  {formatBRL(submittedSummary.amount)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-zinc-400 block mb-0.5">
                  Dados para recebimento
                </span>
                <p className="text-xs font-medium text-zinc-200 break-words">
                  {submittedSummary.receiving}
                </p>
              </div>
              <div className="pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                  <span>Frente {submittedSummary.documentType}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                  <span>Prova de vida</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <ShieldCheck className="w-4 h-4 text-white shrink-0" />
              <span>Em breve retornaremos com a aprovação.</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh w-full bg-[#06070A] text-white py-3.5 px-3 sm:py-8 sm:px-6 relative overflow-x-clip">
      {/* Subtle monochrome silver ambient light */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(circle_at_15%_0%,_rgba(255,255,255,0.06)_0%,_transparent_45%),radial-gradient(circle_at_85%_100%,_rgba(255,255,255,0.03)_0%,_transparent_45%)]" />

      <div className="max-w-2xl mx-auto relative z-10 space-y-3.5 sm:space-y-4">
        {/* Compact Executive Header */}
        <header className="bg-[#0D0F14]/95 border border-white/[0.13] rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4 shadow-xl">
          <div className="flex items-center gap-3.5">
            <NexusLogo className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <h1 className="text-base sm:text-lg font-bold tracking-[0.04em] uppercase text-white leading-tight whitespace-nowrap">
                  Nexus <span className="text-zinc-300 font-semibold">Private</span>
                </h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 whitespace-nowrap">
                  <Lock className="w-3 h-3 text-zinc-300 shrink-0" />
                  Cadastro seguro
                </span>
              </div>
              <p className="text-xs text-zinc-300 leading-snug truncate">
                <span className="text-zinc-500">Credor:</span>{' '}
                <span className="font-medium text-zinc-100">
                  {linkData?.lenderName && linkData.lenderName.trim().toLowerCase() !== 'nexus private'
                    ? linkData.lenderName
                    : 'Credor Autorizado'}
                </span>
              </p>
            </div>
          </div>
          <p className="mt-2.5 pt-2.5 border-t border-white/[0.07] text-[11px] sm:text-xs text-zinc-400 leading-relaxed">
            Preencha os dados abaixo para análise de crédito. Todas as informações são confidenciais.
          </p>
        </header>

        {/* Registration Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#0D0F14]/95 border border-white/[0.1] rounded-2xl p-4 sm:p-7 shadow-xl space-y-7"
        >
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-500/[0.08] border border-red-400/30 text-red-300 text-xs font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {hasRestoredDraft && (
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.14] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-zinc-200 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white leading-tight">
                    Progresso retomado automaticamente
                  </p>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    Seus dados salvos neste link foram restaurados.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleJumpToPendingStep}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.16] text-[11px] font-medium text-white transition-colors whitespace-nowrap"
                >
                  Ir para etapa pendente
                </button>
                <button
                  type="button"
                  onClick={handleResetLocalDraft}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                >
                  Limpar
                </button>
              </div>
            </div>
          )}

          {/* Section 1: Dados Pessoais */}
          <div ref={personalSectionRef} className="space-y-4 scroll-mt-4">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.08]">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                  1. Dados Pessoais
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Identificação e contato do solicitante
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: João da Silva Santos"
                  className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  CPF *
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={cpf}
                    onChange={(e) => setCpf(formatCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    className={cn(
                      "w-full rounded-xl bg-white/[0.035] border pl-10 pr-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors font-mono tabular-nums",
                      cpf.replace(/\D/g, '').length === 11
                        ? isValidCPF(cpf)
                          ? "border-white/45 focus:border-white/70"
                          : "border-red-400/60"
                        : "border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05]"
                    )}
                  />
                </div>
                {cpf.replace(/\D/g, '').length === 11 && !isValidCPF(cpf) && (
                  <p className="text-[11px] text-red-400 font-medium">CPF inválido</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  Telefone / WhatsApp *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(formatBrPhone(e.target.value))}
                    placeholder="(00) 00000-0000"
                    maxLength={15}
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] pl-10 pr-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  E-mail *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] pl-10 pr-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 leading-snug">
                  Para acesso ao Portal do Cliente e envio de cobranças.
                </p>
              </div>

              <div className="sm:col-span-2 pt-1.5">
                <div
                  ref={addressSectionRef}
                  className="rounded-xl border border-white/[0.09] bg-white/[0.018] p-3.5 sm:p-4 space-y-3 scroll-mt-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-200">
                      <MapPin className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                      <span>Endereço residencial *</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHelpOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
                    >
                      <HelpCircle className="w-3 h-3" />
                      Dúvida?
                    </button>
                  </div>
                  <AddressFieldsInput
                    value={structuredAddress}
                    onChange={setStructuredAddress}
                    required
                    isDark
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Profissão e Renda */}
          <div ref={professionSectionRef} className="space-y-4 scroll-mt-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                    2. Profissão e Renda
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Atividade profissional e ganho mensal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHelpOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
              >
                <HelpCircle className="w-3 h-3" />
                Dúvida?
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              {/* Searchable Profession Picker */}
              <div
                className="space-y-1.5 relative"
                ref={professionDropdownRef}
              >
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  Profissão *
                </label>
                <button
                  type="button"
                  onClick={() => setIsProfessionDropdownOpen((o) => !o)}
                  className={cn(
                    "w-full rounded-xl bg-white/[0.035] border px-3.5 py-3 text-base sm:text-sm text-left flex items-center justify-between gap-2 transition-colors",
                    isProfessionDropdownOpen
                      ? "border-white/55 bg-white/[0.05]"
                      : "border-white/[0.12] hover:border-white/25"
                  )}
                >
                  <span className={profession ? "text-white font-medium truncate" : "text-zinc-500 truncate"}>
                    {profession || 'Selecione sua profissão'}
                  </span>
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 text-zinc-400 shrink-0 transition-transform",
                      isProfessionDropdownOpen && "rotate-180 text-white"
                    )}
                  />
                </button>

                {isProfessionDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-[#12151C] border border-white/20 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] overflow-hidden">
                    <div className="p-2.5 border-b border-white/[0.08] bg-black/40">
                      <div className="relative">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={professionSearch}
                          onChange={(e) => setProfessionSearch(e.target.value)}
                          placeholder="Buscar profissão..."
                          autoFocus
                          className="w-full rounded-lg bg-white/[0.04] border border-white/[0.12] focus:border-white/50 pl-9 pr-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-500 outline-none"
                        />
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto p-1.5 space-y-2">
                      {Object.keys(groupedProfessions).length === 0 ? (
                        <div className="p-4 text-center space-y-2">
                          <p className="text-xs text-zinc-400">Profissão não encontrada na lista.</p>
                          <button
                            type="button"
                            onClick={() => {
                              setProfession('Outra Profissão');
                              setCustomProfession(professionSearch);
                              setIsProfessionDropdownOpen(false);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white text-black text-[11px] font-semibold"
                          >
                            Usar &quot;{professionSearch}&quot;
                          </button>
                        </div>
                      ) : (
                        (Object.entries(groupedProfessions) as [string, string[]][]).map(([category, items]) => (
                          <div key={category}>
                            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                              {category}
                            </div>
                            {items.map((item) => (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  setProfession(item);
                                  setIsProfessionDropdownOpen(false);
                                }}
                                className={cn(
                                  "w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between",
                                  profession === item
                                    ? "bg-white text-black font-semibold"
                                    : "text-zinc-200 hover:bg-white/[0.08]"
                                )}
                              >
                                <span>{item}</span>
                                {profession === item && <CheckCircle2 className="w-3.5 h-3.5" />}
                              </button>
                            ))}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {profession === 'Outra Profissão' && (
                  <input
                    type="text"
                    required
                    value={customProfession}
                    onChange={(e) => setCustomProfession(e.target.value)}
                    placeholder="Digite sua profissão..."
                    className="mt-2 w-full rounded-xl bg-white/[0.035] border border-white/25 px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none focus:border-white/55"
                  />
                )}
              </div>

              <div
                ref={incomeFieldRef}
                className="space-y-1.5 scroll-mt-4"
              >
                <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                  Renda mensal *
                </label>
                <div className="relative">
                  <span className="text-xs font-semibold text-zinc-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    R$
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={monthlyIncomeStr}
                    onChange={(e) => setMonthlyIncomeStr(formatCurrencyInputBRL(e.target.value))}
                    placeholder="0,00"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] pl-10 pr-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors font-mono font-semibold tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Valor do Empréstimo */}
          <div ref={amountSectionRef} className="space-y-4 scroll-mt-4">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.08]">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                  3. Valor do Empréstimo
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Quanto você precisa solicitar?
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="relative">
                <span className="text-sm font-semibold text-zinc-300 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={requestedAmountStr}
                  onChange={(e) => setRequestedAmountStr(formatCurrencyInputBRL(e.target.value))}
                  placeholder="0,00"
                  className="w-full rounded-xl bg-white/[0.045] border border-white/[0.2] focus:border-white/65 pl-11 pr-4 py-3.5 text-lg sm:text-xl text-white placeholder:text-zinc-500 outline-none transition-colors font-mono font-bold tabular-nums"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {[500, 1000, 1500, 2000, 3000, 5000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setRequestedAmountStr(
                        val.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2
                        })
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.12] hover:border-white/35 text-xs font-medium text-zinc-300 hover:text-white transition-colors font-mono tabular-nums"
                  >
                    R$ {val.toLocaleString('pt-BR')}
                  </button>
                ))}
              </div>

              {/* Simulação de Juros (10% ao mês) */}
              {simulatedAmount > 0 ? (
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.15] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-zinc-200 shrink-0" />
                      <span className="text-xs font-semibold text-white">
                        Simulação do empréstimo
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-zinc-300">
                      Juros: 10% ao mês
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-lg bg-black/35 border border-white/[0.09] p-3">
                      <span className="text-[11px] text-zinc-400 block">
                        Valor solicitado
                      </span>
                      <span className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedAmount)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/35 border border-white/[0.09] p-3">
                      <span className="text-[11px] text-zinc-400 block">
                        Juros (10% ao mês)
                      </span>
                      <span className="text-sm sm:text-base font-bold text-zinc-100 font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedInterest)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white/[0.06] border border-white/[0.28] p-3">
                      <span className="text-[11px] text-zinc-200 block">
                        Total em 30 dias
                      </span>
                      <span className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.07] space-y-1 text-xs text-zinc-300 leading-relaxed">
                    <p className="text-[11px] font-semibold text-zinc-200">
                      Como funciona após 30 dias:
                    </p>
                    <p>
                      · <strong className="text-white">Quitação total:</strong> Pague{' '}
                      <strong className="text-white font-mono tabular-nums">{formatBRL(simulatedTotal)}</strong> (valor emprestado + 10% de juros) e encerre o contrato.
                    </p>
                    <p>
                      · <strong className="text-white">Renovação mensal:</strong> Pague apenas os juros de{' '}
                      <strong className="text-white font-mono tabular-nums">{formatBRL(simulatedInterest)}</strong> para renovar por mais 30 dias.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white/[0.02] border border-white/[0.09] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-zinc-400">
                  <Calculator className="w-4 h-4 text-zinc-300 shrink-0" />
                  <span>
                    Taxa da Nexus Private: <strong className="text-zinc-100">10% ao mês</strong>. Informe um valor acima para ver a simulação.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Dados para Recebimento */}
          <div ref={receivingSectionRef} className="space-y-4 scroll-mt-4">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.08]">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                <Landmark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                  4. Dados para Recebimento
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Conta ou chave PIX em nome e CPF do solicitante
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.14] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-zinc-100 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-white">
                  Titularidade obrigatória do solicitante
                </p>
                <p className="text-[11px] sm:text-xs text-zinc-400 leading-relaxed">
                  A conta bancária ou chave PIX informada <strong className="text-zinc-200">deve estar no mesmo nome e CPF deste cadastro</strong>. Não transferimos para terceiros.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/[0.03] rounded-xl border border-white/[0.1]">
              <button
                type="button"
                onClick={() => setReceivingType('PIX')}
                className={cn(
                  "py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap",
                  receivingType === 'PIX'
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                )}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                Chave PIX
              </button>
              <button
                type="button"
                onClick={() => setReceivingType('CONTA_BANCARIA')}
                className={cn(
                  "py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap",
                  receivingType === 'CONTA_BANCARIA'
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                )}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                Conta Bancária
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.02] border border-white/[0.08] px-3.5 py-2.5 flex items-start gap-2 text-[11px] sm:text-xs text-zinc-400 leading-relaxed">
              <Info className="w-3.5 h-3.5 text-zinc-300 shrink-0 mt-0.5" />
              {receivingType === 'PIX' ? (
                <span>
                  <strong className="text-zinc-200">Via PIX:</strong> após a aprovação, o valor será transferido para a chave vinculada ao seu CPF.
                </span>
              ) : (
                <span>
                  <strong className="text-zinc-200">Via Conta Bancária:</strong> após a aprovação, o depósito será feito na conta corrente ou poupança em seu nome e CPF.
                </span>
              )}
            </div>

            {receivingType === 'PIX' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Tipo de chave PIX *
                  </label>
                  <select
                    value={pixKeyType}
                    onChange={(e) =>
                      setPixKeyType(
                        e.target.value as 'CPF' | 'Celular' | 'E-mail' | 'Aleatória'
                      )
                    }
                    className="w-full rounded-xl bg-[#12151C] border border-white/[0.12] focus:border-white/55 px-3.5 py-3 text-base sm:text-sm text-white outline-none transition-colors"
                  >
                    <option value="CPF">CPF</option>
                    <option value="Celular">Celular / WhatsApp</option>
                    <option value="E-mail">E-mail</option>
                    <option value="Aleatória">Chave Aleatória</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300">
                      Chave PIX *
                    </label>
                    {(cpf || phone) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (pixKeyType === 'CPF' && cpf) setPixKey(cpf);
                          else if (pixKeyType === 'Celular' && phone) setPixKey(phone);
                          else if (cpf) {
                            setPixKeyType('CPF');
                            setPixKey(cpf);
                          }
                        }}
                        className="text-[11px] font-medium text-zinc-300 hover:text-white hover:underline whitespace-nowrap shrink-0"
                      >
                        Preencher
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    placeholder="Informe sua chave PIX"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Banco / Instituição
                  </label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full rounded-xl bg-[#12151C] border border-white/[0.12] focus:border-white/55 px-3.5 py-3 text-base sm:text-sm text-white outline-none transition-colors"
                  >
                    <option value="">Selecione o banco (opcional)</option>
                    {POPULAR_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300">
                      Titular da conta
                    </label>
                    {fullName.trim() && accountHolder !== fullName && (
                      <button
                        type="button"
                        onClick={() => setAccountHolder(fullName)}
                        className="text-[11px] font-medium text-zinc-300 hover:text-white hover:underline whitespace-nowrap shrink-0"
                      >
                        Usar meu nome
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder={fullName || 'Nome do solicitante'}
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                  />
                  <p className="text-[11px] text-zinc-500 leading-snug">
                    Mesma titularidade e CPF do solicitante.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Banco *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Ex: Nubank, Itaú, Bradesco"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Tipo de conta *
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as 'Corrente' | 'Poupança')}
                    className="w-full rounded-xl bg-[#12151C] border border-white/[0.12] focus:border-white/55 px-3.5 py-3 text-base sm:text-sm text-white outline-none transition-colors"
                  >
                    <option value="Corrente">Conta Corrente</option>
                    <option value="Poupança">Conta Poupança</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Agência *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAgency}
                    onChange={(e) => setBankAgency(e.target.value)}
                    placeholder="0001"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors font-mono tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                    Conta com dígito *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="123456-7"
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300">
                      Nome do titular
                    </label>
                    {fullName.trim() && accountHolder !== fullName && (
                      <button
                        type="button"
                        onClick={() => setAccountHolder(fullName)}
                        className="text-[11px] font-medium text-zinc-300 hover:text-white hover:underline whitespace-nowrap shrink-0"
                      >
                        Usar meu nome
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder={fullName || 'Nome completo do solicitante'}
                    className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                  />
                  <p className="text-[11px] text-zinc-500 leading-snug">
                    A conta deve estar obrigatoriamente no nome e CPF do solicitante.
                  </p>
                </div>
              </div>
            )}

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white/[0.025] border border-white/[0.1] hover:border-white/30 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={confirmSameHolder}
                onChange={(e) => setConfirmSameHolder(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-white shrink-0 cursor-pointer"
              />
              <span className="text-xs text-zinc-300 leading-relaxed">
                Declaro que a conta bancária ou chave PIX informada acima é de <strong className="text-white">minha própria titularidade</strong> (mesmo nome e CPF deste cadastro).
              </span>
            </label>

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-semibold tracking-[0.01em] text-zinc-300 block">
                Observações
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Alguma informação adicional..."
                className="w-full rounded-xl bg-white/[0.035] border border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
              />
              <p className="text-[11px] text-zinc-500 leading-snug">
                Campo opcional.
              </p>
            </div>
          </div>

          {/* Section 5: Documento de Identidade (Frente RG/CNH) */}
          <div ref={docSectionRef} className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                  <IdCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                    5. Documento de Identidade *
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Foto nítida da frente do seu RG ou CNH
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {idDocumentFront && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Anexado
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
                >
                  <HelpCircle className="w-3 h-3" />
                  Dúvida?
                </button>
              </div>
            </div>

            {/* Document type selector */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/[0.03] rounded-xl border border-white/[0.1]">
              {(['RG', 'CNH'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setIdDocumentType(type)}
                  className={cn(
                    'py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap',
                    idDocumentType === type
                      ? 'bg-white text-black shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  )}
                >
                  <IdCard className="w-3.5 h-3.5 shrink-0" />
                  {type === 'RG' ? 'RG (Identidade)' : 'CNH (Motorista)'}
                </button>
              ))}
            </div>

            {/* Hidden inputs for gallery upload and mobile camera */}
            <input
              ref={docFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleDocumentFileChange}
              className="hidden"
            />
            <input
              ref={docCameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleDocumentFileChange}
              className="hidden"
            />

            {docErrorMsg && (
              <div className="p-3.5 rounded-xl bg-red-500/[0.08] border border-red-400/30 text-red-300 text-xs font-medium flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{docErrorMsg}</span>
              </div>
            )}

            {isProcessingDoc ? (
              <div className="rounded-xl border border-white/[0.12] bg-white/[0.025] p-7 flex flex-col items-center justify-center gap-3 text-center">
                <div className="w-7 h-7 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <p className="text-xs font-medium text-zinc-300">
                  Otimizando e validando imagem do documento...
                </p>
              </div>
            ) : idDocumentFront ? (
              <div className="rounded-xl border border-white/[0.2] bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white/[0.07] border border-white/[0.16] flex items-center justify-center text-white shrink-0">
                      <IdCard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs sm:text-[13px] font-semibold text-white">
                          Documento recebido
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Concluído
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                        Frente · {idDocumentType} · {idDocumentFileName || `${idDocumentType}_frente.jpg`}
                        {idDocumentApproxBytes > 0 ? ` · ${formatBytesCompact(idDocumentApproxBytes)}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => docCameraInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.16] text-xs font-medium text-white transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Refazer
                  </button>
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-zinc-200 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Trocar
                  </button>
                  <button
                    type="button"
                    onClick={handleClearDocument}
                    aria-label="Remover foto do documento"
                    className="p-2 rounded-lg bg-white/[0.04] hover:bg-red-500/15 border border-white/[0.12] hover:border-red-400/35 text-zinc-300 hover:text-red-300 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/[0.2] bg-white/[0.02] p-5 space-y-4">
                <div className="flex flex-col items-center text-center space-y-1.5">
                  <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/[0.16] flex items-center justify-center text-zinc-100">
                    <IdCard className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Envie a frente do seu {idDocumentType}
                  </p>
                  <p className="text-[11px] sm:text-xs text-zinc-400 leading-relaxed max-w-sm">
                    Retire do plástico, evite reflexos e deixe foto, nome e CPF legíveis.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => docCameraInputRef.current?.click()}
                    className="py-3 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 active:scale-[0.99] text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    Fotografar Frente
                  </button>
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.16] text-white active:scale-[0.99] text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    Escolher Arquivo
                  </button>
                </div>

                <p className="text-center text-[11px] text-zinc-500">
                  JPG, PNG ou WEBP · Máximo 10 MB
                </p>
              </div>
            )}
          </div>

          {/* Section 6: Prova de Vida */}
          <div ref={livenessSectionRef} className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] text-zinc-100 flex items-center justify-center shrink-0">
                  <ScanFace className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-[13px] font-bold tracking-[0.02em] text-white">
                    6. Prova de Vida (Verificação Facial) *
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Confirmação rápida em 3 ângulos do rosto
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {liveLivenessDone && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Validado
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
                >
                  <HelpCircle className="w-3 h-3" />
                  Dúvida?
                </button>
              </div>
            </div>

            <LivenessCheck
              evidence={livenessEvidence}
              onComplete={(result) => {
                setLivenessEvidence(result);
                setErrorMsg(null);
              }}
              onReset={() => setLivenessEvidence(null)}
            />
          </div>

          {/* Final Terms & Simulation Agreement */}
          <label
            ref={termsSectionRef}
            className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.03] border border-white/[0.18] hover:border-white/35 cursor-pointer transition-colors scroll-mt-4"
          >
            <input
              type="checkbox"
              checked={confirmTerms}
              onChange={(e) => setConfirmTerms(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-white shrink-0 cursor-pointer"
            />
            <span className="text-xs text-zinc-200 leading-relaxed">
              Li e <strong className="text-white">concordo com os termos da simulação da Nexus Private</strong> (juros de <strong className="text-white">10% ao mês</strong>
              {simulatedAmount > 0 ? `, equivalente a ${formatBRL(simulatedInterest)} de juros mensais e ${formatBRL(simulatedTotal)} para quitação em 30 dias` : ''}, formas de recebimento e regras de pagamento), confirmando que todas as informações enviadas são verdadeiras.
            </span>
          </label>

          {/* Compact Verification Status Checklist */}
          {(!idDocumentFront || !liveLivenessDone) && (
            <div className="rounded-xl bg-white/[0.025] border border-white/[0.1] px-4 py-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-400">
                Etapas obrigatórias para liberar o envio:
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
                <span className={cn('flex items-center gap-1.5', idDocumentFront ? 'text-white' : 'text-zinc-400')}>
                  {idDocumentFront ? <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-zinc-500 shrink-0" />}
                  Foto frente ({idDocumentType})
                </span>
                <span className={cn('flex items-center gap-1.5', liveLivenessDone ? 'text-white' : 'text-zinc-400')}>
                  {liveLivenessDone ? <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-zinc-500 shrink-0" />}
                  Prova de vida facial
                </span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isProcessingDoc}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-white via-[#E5E5E5] to-[#D4D4D8] text-black font-black text-xs sm:text-sm uppercase tracking-[0.18em] shadow-[0_10px_30px_rgba(255,255,255,0.16)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                <span>Enviando Cadastro...</span>
              </>
            ) : (
              <>
                <span>Enviar Cadastro para Análise</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-[11px] font-medium tracking-[0.04em] text-zinc-500 pb-24 sm:pb-12">
          Nexus Private · Ambiente seguro e confidencial
        </p>
      </div>

      <RegistrationHelpAssistant
        formSnapshot={liveFormSnapshot}
        livenessEvidence={livenessEvidence}
        documentUploadedAt={idDocumentUploadedAt}
        isOpen={isHelpOpen}
        isSubmitting={isSubmitting}
        onOpenChange={setIsHelpOpen}
        onAutofillFields={handleAssistantAutofill}
        onJumpToStage={handleJumpToAssistantStage}
        onConfirmSameHolder={() => {
          setConfirmSameHolder(true);
          setErrorMsg(null);
        }}
        onAcceptTerms={() => {
          setConfirmTerms(true);
          setErrorMsg(null);
        }}
        onLivenessComplete={(result) => {
          setLivenessEvidence(result);
          setErrorMsg(null);
        }}
        onLivenessReset={() => setLivenessEvidence(null)}
        onTriggerDocumentCamera={() => docCameraInputRef.current?.click()}
        onTriggerDocumentFile={() => docFileInputRef.current?.click()}
        onSubmitRegistration={submitRegistration}
      />
    </div>
  );
};
