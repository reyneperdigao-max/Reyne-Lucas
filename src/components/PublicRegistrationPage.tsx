import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  User,
  MapPin,
  Briefcase,
  DollarSign,
  Phone,
  Landmark,
  CheckCircle2,
  AlertCircle,
  Search,
  ChevronDown,
  ChevronLeft,
  ShieldCheck,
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
import { DocumentCameraCaptureResult, DocumentCameraModal } from './DocumentCameraModal';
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
  formatPixKeyByType,
  getPixKeyValidationError,
  isValidPixKeyByType,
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
  isValidJpegDataUrl,
  recompressJpegDataUrl,
  validateImageFile
} from '../utils/imageCompression';
import {
  classifyRegistrationSubmitError,
  reportRegistrationEvent
} from '../utils/registrationLogger';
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

  const receivingType = 'PIX' as const;
  const [pixKeyType, setPixKeyType] = useState<'CPF' | 'Celular' | 'E-mail' | 'Aleatória'>('Celular');
  const [pixKeyTypeSelected, setPixKeyTypeSelected] = useState(false);
  const [pixKey, setPixKey] = useState('');
  const [bankName, setBankName] = useState('');
  const bankAgency = '';
  const bankAccount = '';
  const accountType = 'Corrente' as const;
  const [accountHolder, setAccountHolder] = useState('');
  const [confirmSameHolder, setConfirmSameHolder] = useState(false);
  const [paymentRulesAccepted, setPaymentRulesAccepted] = useState(false);
  const [confirmTerms, setConfirmTerms] = useState(false);
  const [notes, setNotes] = useState('');

  // Identity verification states (mandatory: front + back)
  const [idDocumentType, setIdDocumentType] = useState<'RG' | 'CNH'>('RG');
  const [idDocumentFront, setIdDocumentFront] = useState<string | null>(null);
  const [idDocumentFileName, setIdDocumentFileName] = useState<string>('');
  const [idDocumentApproxBytes, setIdDocumentApproxBytes] = useState<number>(0);
  const [idDocumentUploadedAt, setIdDocumentUploadedAt] = useState<string | null>(null);
  const [isProcessingDoc, setIsProcessingDoc] = useState(false);
  const [docErrorMsg, setDocErrorMsg] = useState<string | null>(null);
  const [idDocumentBack, setIdDocumentBack] = useState<string | null>(null);
  const [idDocumentBackFileName, setIdDocumentBackFileName] = useState<string>('');
  const [idDocumentBackApproxBytes, setIdDocumentBackApproxBytes] = useState<number>(0);
  const [idDocumentBackUploadedAt, setIdDocumentBackUploadedAt] = useState<string | null>(null);
  const [isProcessingDocBack, setIsProcessingDocBack] = useState(false);
  const [docBackErrorMsg, setDocBackErrorMsg] = useState<string | null>(null);
  const [docCameraSide, setDocCameraSide] = useState<'front' | 'back' | null>(null);
  const [livenessEvidence, setLivenessEvidence] = useState<LivenessEvidence | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'compressing' | 'sending'>('idle');
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<{
    name: string;
    amount: number;
    receiving: string;
    documentType: 'RG' | 'CNH';
  } | null>(null);

  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isLivenessModalOpen, setIsLivenessModalOpen] = useState(false);

  useEffect(() => {
    if (!isLivenessModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLivenessModalOpen]);

  const professionDropdownRef = useRef<HTMLDivElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const docBackFileInputRef = useRef<HTMLInputElement>(null);
  const docBackStepRef = useRef<HTMLDivElement>(null);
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
        const restoredMedia = Boolean(
          savedMedia?.idDocumentFront || savedMedia?.idDocumentBack || savedMedia?.livenessEvidence
        );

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
          if (
            savedDraft.pixKeyType === 'CPF' ||
            savedDraft.pixKeyType === 'Celular' ||
            savedDraft.pixKeyType === 'E-mail' ||
            savedDraft.pixKeyType === 'Aleatória'
          ) {
            setPixKeyType(savedDraft.pixKeyType);
          }
          if (typeof savedDraft.pixKeyTypeSelected === 'boolean') {
            setPixKeyTypeSelected(savedDraft.pixKeyTypeSelected);
          }
          if (typeof savedDraft.pixKey === 'string') setPixKey(savedDraft.pixKey);
          if (typeof savedDraft.bankName === 'string') setBankName(savedDraft.bankName);
          if (typeof savedDraft.accountHolder === 'string') {
            setAccountHolder(savedDraft.accountHolder);
          }
          if (typeof savedDraft.confirmSameHolder === 'boolean') {
            setConfirmSameHolder(savedDraft.confirmSameHolder);
          }
          if (typeof savedDraft.paymentRulesAccepted === 'boolean') {
            setPaymentRulesAccepted(savedDraft.paymentRulesAccepted);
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
          if (savedMedia?.idDocumentBack) {
            setIdDocumentBack(savedMedia.idDocumentBack);
            setIdDocumentBackFileName(savedDraft.idDocumentBackFileName || '');
            setIdDocumentBackApproxBytes(Number(savedDraft.idDocumentBackApproxBytes) || 0);
            setIdDocumentBackUploadedAt(
              savedDraft.idDocumentBackUploadedAt || new Date().toISOString()
            );
          }
        } else {
          if (savedMedia?.idDocumentFront) {
            setIdDocumentFront(savedMedia.idDocumentFront);
            setIdDocumentUploadedAt(new Date().toISOString());
          }
          if (savedMedia?.idDocumentBack) {
            setIdDocumentBack(savedMedia.idDocumentBack);
            setIdDocumentBackUploadedAt(new Date().toISOString());
          }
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
        const msg = err instanceof Error ? err.message : String(err);
        console.error('Erro ao validar link de cadastro:', err);
        reportRegistrationEvent({
          event: 'link_load_failed',
          step: 'link_load',
          level: 'error',
          linkId,
          errorCode: (err as { code?: string })?.code || 'link_load_error',
          errorMessage: msg
        });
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
    return isValidPixKeyByType(pixKeyType, pixKey);
  }, [pixKeyType, pixKey]);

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

  const liveDocumentDone = Boolean(
    idDocumentFront && idDocumentUploadedAt && idDocumentBack && idDocumentBackUploadedAt
  );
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
      pixKeyTypeSelected,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      confirmSameHolder,
      paymentRulesAccepted,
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
      pixKeyTypeSelected,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      confirmSameHolder,
      paymentRulesAccepted,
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
      pixKeyTypeSelected,
      pixKey,
      bankName,
      bankAgency,
      bankAccount,
      accountType,
      accountHolder,
      confirmSameHolder,
      paymentRulesAccepted,
      confirmTerms,
      notes,
      idDocumentType,
      idDocumentFileName,
      idDocumentApproxBytes,
      idDocumentUploadedAt,
      idDocumentBackFileName,
      idDocumentBackApproxBytes,
      idDocumentBackUploadedAt,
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
    pixKeyType,
    pixKeyTypeSelected,
    pixKey,
    bankName,
    accountHolder,
    confirmSameHolder,
    paymentRulesAccepted,
    confirmTerms,
    notes,
    idDocumentType,
    idDocumentFileName,
    idDocumentApproxBytes,
    idDocumentUploadedAt,
    idDocumentBackFileName,
    idDocumentBackApproxBytes,
    idDocumentBackUploadedAt,
    flushPendingDraft
  ]);

  // Auto-save captured document & liveness evidence separately (quota-safe)
  useEffect(() => {
    if (!draftHydratedRef.current || linkStatus !== 'valid' || !linkData || hasSubmittedRef.current) {
      return;
    }
    saveRegistrationMedia(linkData.linkId, {
      idDocumentFront,
      idDocumentBack,
      livenessEvidence
    });
  }, [linkStatus, linkData, idDocumentFront, idDocumentBack, livenessEvidence]);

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

  const scrollToBackStepIfMissing = useCallback(() => {
    if (!idDocumentBack) {
      window.setTimeout(() => {
        docBackStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 160);
    }
  }, [idDocumentBack]);

  const handleDocumentFileChange = async (
    side: 'front' | 'back',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    const setErr = side === 'front' ? setDocErrorMsg : setDocBackErrorMsg;
    const setBusy = side === 'front' ? setIsProcessingDoc : setIsProcessingDocBack;

    setErr(null);
    setErrorMsg(null);

    const validationError = validateImageFile(file);
    if (validationError) {
      setErr(validationError);
      return;
    }

    setBusy(true);
    try {
      // Compress each side to <= 240 KB data URL so front + back + 3 liveness frames stay comfortably under Firestore 1 MiB limit
      const compressed = await compressDocumentImage(file, 1024, 240000);
      const uploadedAt = new Date().toISOString();
      if (side === 'front') {
        setIdDocumentFront(compressed.dataUrl);
        setIdDocumentFileName(compressed.fileName);
        setIdDocumentApproxBytes(compressed.approxBytes);
        setIdDocumentUploadedAt(uploadedAt);
        scrollToBackStepIfMissing();
      } else {
        setIdDocumentBack(compressed.dataUrl);
        setIdDocumentBackFileName(compressed.fileName);
        setIdDocumentBackApproxBytes(compressed.approxBytes);
        setIdDocumentBackUploadedAt(uploadedAt);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem do documento. Tente novamente.';
      setErr(msg);
      reportRegistrationEvent({
        event: 'compression_failed',
        step: 'image_compression',
        level: 'warn',
        linkId: linkData?.linkId,
        errorCode: 'doc_compress_error',
        errorMessage: `${side}: ${msg}`
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDocumentCameraCapture = (result: DocumentCameraCaptureResult) => {
    const activeSide = docCameraSide;
    setDocCameraSide(null);
    if (!activeSide) return;

    const uploadedAt = new Date().toISOString();
    setErrorMsg(null);

    if (activeSide === 'front') {
      setDocErrorMsg(null);
      setIdDocumentFront(result.dataUrl);
      setIdDocumentFileName(result.fileName);
      setIdDocumentApproxBytes(result.approxBytes);
      setIdDocumentUploadedAt(uploadedAt);
      scrollToBackStepIfMissing();
    } else {
      setDocBackErrorMsg(null);
      setIdDocumentBack(result.dataUrl);
      setIdDocumentBackFileName(result.fileName);
      setIdDocumentBackApproxBytes(result.approxBytes);
      setIdDocumentBackUploadedAt(uploadedAt);
    }
  };

  const handleClearDocument = (side: 'front' | 'back') => {
    if (side === 'front') {
      setIdDocumentFront(null);
      setIdDocumentFileName('');
      setIdDocumentApproxBytes(0);
      setIdDocumentUploadedAt(null);
      setDocErrorMsg(null);
    } else {
      setIdDocumentBack(null);
      setIdDocumentBackFileName('');
      setIdDocumentBackApproxBytes(0);
      setIdDocumentBackUploadedAt(null);
      setDocBackErrorMsg(null);
    }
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
    setPixKeyType('Celular');
    setPixKeyTypeSelected(false);
    setPixKey('');
    setBankName('');
    setAccountHolder('');
    setConfirmSameHolder(false);
    setPaymentRulesAccepted(false);
    setConfirmTerms(false);
    setNotes('');
    setIdDocumentType('RG');
    setIdDocumentFront(null);
    setIdDocumentFileName('');
    setIdDocumentApproxBytes(0);
    setIdDocumentUploadedAt(null);
    setIdDocumentBack(null);
    setIdDocumentBackFileName('');
    setIdDocumentBackApproxBytes(0);
    setIdDocumentBackUploadedAt(null);
    setDocCameraSide(null);
    setLivenessEvidence(null);
    setDocErrorMsg(null);
    setDocBackErrorMsg(null);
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
        if (isValidCPF(fields.cpf)) {
          const formatted = formatCPF(fields.cpf);
          setCpf(formatted);
          updatedSnapshot.cpf = formatted;
          mergedFields.cpf = formatted;
          markStage('personal');
        } else {
          delete mergedFields.cpf;
        }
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
        } else if (!nextCep && nextCity && nextState) {
          try {
            const res = await fetch('/api/lookup-cep-by-address', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                state: nextState,
                city: nextCity,
                street: nextStreet,
                neighborhood: nextNeighborhood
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
        const prevAmount = liveFormSnapshot.requestedAmount;
        setRequestedAmountStr(
          fields.requestedAmount.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        );
        updatedSnapshot.requestedAmount = fields.requestedAmount;
        if (Math.abs(fields.requestedAmount - prevAmount) > 0.009) {
          setPaymentRulesAccepted(false);
          updatedSnapshot.paymentRulesAccepted = false;
        }
        markStage('amount');
      }

      if (fields.pixKey || fields.pixKeyType) {
        const hasExplicitType = Boolean(fields.pixKeyType || pixKeyTypeSelected);
        if (!hasExplicitType) {
          // Never assume Celular (or any type) before the client explicitly chooses a PIX key type
          delete mergedFields.pixKey;
        } else {
          const targetType = fields.pixKeyType || pixKeyType;
          updatedSnapshot.receivingType = 'PIX';
          if (fields.pixKeyType) {
            setPixKeyType(fields.pixKeyType);
            setPixKeyTypeSelected(true);
            updatedSnapshot.pixKeyType = fields.pixKeyType;
            updatedSnapshot.pixKeyTypeSelected = true;
          }
          if (fields.pixKey) {
            const formattedKey = formatPixKeyByType(targetType, fields.pixKey);
            if (isValidPixKeyByType(targetType, formattedKey)) {
              setPixKey(formattedKey);
              updatedSnapshot.pixKey = formattedKey;
              mergedFields.pixKey = formattedKey;
            } else {
              delete mergedFields.pixKey;
            }
          }
          markStage('receiving');
        }
      }

      if (fields.bankName) {
        setBankName(fields.bankName);
        updatedSnapshot.bankName = fields.bankName;
        markStage('receiving');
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
    [liveFormSnapshot, structuredAddress, pixKeyType, pixKeyTypeSelected]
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
    if (isSubmitting) return false;
    setErrorMsg(null);

    const failValidation = (
      message: string,
      scrollRef?: React.RefObject<HTMLElement | null>,
      reasonCode = 'validation_missing_field'
    ): false => {
      setErrorMsg(message);
      if (scrollRef?.current) {
        scrollRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      reportRegistrationEvent({
        event: 'submit_failed',
        step: 'validation',
        level: 'warn',
        linkId: linkData?.linkId,
        errorCode: reasonCode,
        errorMessage: message
      });
      return false;
    };

    if (!linkData) {
      return failValidation(
        'Link de cadastro inválido ou expirado. Solicite um novo link ao seu consultor.',
        undefined,
        'missing_link_data'
      );
    }

    const cleanName = fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 5 || !cleanName.includes(' ')) {
      return failValidation(
        'Por favor, informe seu nome completo (nome e sobrenome).',
        personalSectionRef,
        'invalid_full_name'
      );
    }

    if (!isValidCPF(cpf)) {
      return failValidation(
        'CPF inválido. Verifique os 11 dígitos informados.',
        personalSectionRef,
        'invalid_cpf'
      );
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      return failValidation(
        'Informe um número de telefone/WhatsApp válido com DDD.',
        personalSectionRef,
        'invalid_phone'
      );
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return failValidation(
        'O e-mail informado não parece válido. Corrija o endereço ou deixe em branco.',
        personalSectionRef,
        'invalid_email'
      );
    }

    if (!structuredAddress.street.trim()) {
      return failValidation(
        'Informe a rua / logradouro do seu endereço.',
        addressSectionRef,
        'missing_street'
      );
    }

    if (!structuredAddress.number.trim()) {
      return failValidation(
        'Informe o número do endereço (ou S/N).',
        addressSectionRef,
        'missing_number'
      );
    }

    if (!structuredAddress.neighborhood.trim()) {
      return failValidation(
        'Informe o bairro do seu endereço.',
        addressSectionRef,
        'missing_neighborhood'
      );
    }

    if (!structuredAddress.city.trim() || structuredAddress.state.trim().length < 2) {
      return failValidation(
        'Informe a cidade e o estado (UF), ou pesquise pelo CEP.',
        addressSectionRef,
        'missing_city_state'
      );
    }

    const formattedAddress = formatStructuredAddress(structuredAddress).slice(0, 300);
    if (formattedAddress.length < 5) {
      return failValidation(
        'Informe seu endereço completo (Rua, número, bairro e cidade).',
        addressSectionRef,
        'invalid_address'
      );
    }

    const finalProfession =
      profession === 'Outra Profissão' ? customProfession.trim() : profession.trim();
    if (!finalProfession || finalProfession.length < 2) {
      return failValidation(
        'Selecione ou informe sua profissão.',
        professionSectionRef,
        'missing_profession'
      );
    }

    const monthlyIncome = parseCurrencyBRL(monthlyIncomeStr);
    if (!Number.isFinite(monthlyIncome) || monthlyIncome <= 0) {
      return failValidation(
        'Informe sua renda mensal aproximada.',
        incomeFieldRef,
        'missing_income'
      );
    }

    const requestedAmount = parseCurrencyBRL(requestedAmountStr);
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      return failValidation(
        'Informe o valor do empréstimo desejado.',
        amountSectionRef,
        'missing_requested_amount'
      );
    }

    const holder = (accountHolder.trim() || cleanName).slice(0, 120);
    const pixErr = getPixKeyValidationError(pixKeyType, pixKey);
    if (pixErr) {
      return failValidation(pixErr, receivingSectionRef, 'invalid_pix_key');
    }
    const formattedPixKey = formatPixKeyByType(pixKeyType, pixKey).slice(0, 200);
    const receivingDetails = `PIX (${pixKeyType}): ${formattedPixKey}${bankName.trim() ? ` | Banco: ${bankName.trim()}` : ''} | Titular: ${holder}`.slice(0, 500);

    if (!confirmSameHolder) {
      return failValidation(
        'Confirme que a Chave PIX informada é de titularidade do próprio solicitante do empréstimo.',
        receivingSectionRef,
        'missing_same_holder'
      );
    }

    if (!idDocumentFront || !idDocumentUploadedAt) {
      setDocErrorMsg(`Anexe ou fotografe a frente do seu ${idDocumentType} para continuar.`);
      return failValidation(
        `Envie a foto da frente do seu ${idDocumentType} antes de finalizar.`,
        docSectionRef,
        'missing_doc_front'
      );
    }

    if (!idDocumentBack || !idDocumentBackUploadedAt) {
      setDocBackErrorMsg(`Anexe ou fotografe o verso do seu ${idDocumentType} para continuar.`);
      return failValidation(
        `Envie a foto do verso do seu ${idDocumentType} antes de finalizar.`,
        docBackStepRef,
        'missing_doc_back'
      );
    }

    if (!liveLivenessDone || !livenessEvidence) {
      return failValidation(
        'Conclua a verificação facial (frente, esquerda e direita) antes de finalizar.',
        livenessSectionRef,
        'missing_liveness'
      );
    }

    if (!confirmTerms) {
      return failValidation(
        'Marque a caixa acima confirmando que concorda com os termos da simulação antes de enviar.',
        termsSectionRef,
        'missing_terms'
      );
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(
        'Você parece estar sem conexão com a internet. Seus dados e fotos continuam salvos — reconecte e toque em enviar novamente.'
      );
      reportRegistrationEvent({
        event: 'submit_failed',
        step: 'network_offline',
        level: 'warn',
        linkId: linkData.linkId,
        errorCode: 'navigator_offline',
        errorMessage: 'Client reported offline before Firestore write'
      });
      return false;
    }

    const regId = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setIsSubmitting(true);
    setSubmitPhase('compressing');

    let safeDocFront = idDocumentFront;
    let safeDocBack = idDocumentBack;
    let safeLiveFront = livenessEvidence.frontSnapshot;
    let safeLiveLeft = livenessEvidence.leftSnapshot;
    let safeLiveRight = livenessEvidence.rightSnapshot;

    try {
      // Automatically re-compress any image exceeding strict Firestore rule limits (covers old restored drafts too)
      const [reFront, reBack, reLiveFront, reLiveLeft, reLiveRight] = await Promise.all([
        recompressJpegDataUrl(idDocumentFront, 1024, 240000),
        recompressJpegDataUrl(idDocumentBack, 1024, 240000),
        recompressJpegDataUrl(livenessEvidence.frontSnapshot, 480, 82000),
        recompressJpegDataUrl(livenessEvidence.leftSnapshot, 440, 80000),
        recompressJpegDataUrl(livenessEvidence.rightSnapshot, 440, 80000)
      ]);

      safeDocFront = reFront;
      safeDocBack = reBack;
      safeLiveFront = reLiveFront;
      safeLiveLeft = reLiveLeft;
      safeLiveRight = reLiveRight;

      // Persist lighter versions in state so subsequent retries skip re-compression
      if (reFront !== idDocumentFront) setIdDocumentFront(reFront);
      if (reBack !== idDocumentBack) setIdDocumentBack(reBack);
      if (
        reLiveFront !== livenessEvidence.frontSnapshot ||
        reLiveLeft !== livenessEvidence.leftSnapshot ||
        reLiveRight !== livenessEvidence.rightSnapshot
      ) {
        setLivenessEvidence({
          ...livenessEvidence,
          frontSnapshot: reLiveFront,
          leftSnapshot: reLiveLeft,
          rightSnapshot: reLiveRight
        });
      }
    } catch (compressErr) {
      const msg =
        compressErr instanceof Error
          ? compressErr.message
          : 'Não foi possível otimizar as fotos para envio. Tire novas fotos mais simples e tente novamente.';
      console.error('[registration-submit][image_compression]', compressErr);
      setErrorMsg(
        `${msg} Seus demais dados continuam preenchidos na tela.`
      );
      reportRegistrationEvent({
        event: 'compression_failed',
        step: 'image_compression',
        level: 'error',
        linkId: linkData.linkId,
        regId,
        errorCode: 'pre_submit_compression_failed',
        errorMessage: msg,
        imageSizes: {
          frontLen: idDocumentFront.length,
          backLen: idDocumentBack.length,
          livenessFrontLen: livenessEvidence.frontSnapshot.length,
          livenessLeftLen: livenessEvidence.leftSnapshot.length,
          livenessRightLen: livenessEvidence.rightSnapshot.length
        }
      });
      setIsSubmitting(false);
      setSubmitPhase('idle');
      return false;
    }

    const imageSizes = {
      frontLen: safeDocFront.length,
      backLen: safeDocBack.length,
      livenessFrontLen: safeLiveFront.length,
      livenessLeftLen: safeLiveLeft.length,
      livenessRightLen: safeLiveRight.length
    };

    const imagesValid =
      isValidJpegDataUrl(safeDocFront, 100, 320000) &&
      isValidJpegDataUrl(safeDocBack, 100, 320000) &&
      isValidJpegDataUrl(safeLiveFront, 100, 90000) &&
      isValidJpegDataUrl(safeLiveLeft, 100, 90000) &&
      isValidJpegDataUrl(safeLiveRight, 100, 90000);

    if (!imagesValid) {
      const msg =
        'Uma das fotos não ficou no formato ou tamanho aceito. Refaça a captura da imagem e tente enviar novamente — seus dados de texto foram mantidos.';
      setErrorMsg(msg);
      reportRegistrationEvent({
        event: 'submit_failed',
        step: 'payload_check',
        level: 'error',
        linkId: linkData.linkId,
        regId,
        errorCode: 'invalid_image_bounds',
        errorMessage: 'Image JPEG header or byte limit check failed before write',
        imageSizes
      });
      setIsSubmitting(false);
      setSubmitPhase('idle');
      return false;
    }

    const submittedAtIso = new Date().toISOString();
    const safeFrontName = (idDocumentFileName.trim() || `${idDocumentType.toLowerCase()}_frente.jpg`).slice(0, 150);
    const safeBackName = (idDocumentBackFileName.trim() || `${idDocumentType.toLowerCase()}_verso.jpg`).slice(0, 150);

    const payload: Record<string, unknown> = {
      uid: linkData.uid,
      linkId: linkData.linkId,
      fullName: cleanName.slice(0, 120),
      cpf: formatCPF(cpf).slice(0, 20),
      phone: formatBrPhone(phone).slice(0, 30),
      address: formattedAddress,
      profession: finalProfession.slice(0, 100),
      monthlyIncome,
      requestedAmount,
      receivingType,
      accountHolder: holder,
      receivingDetails,
      status: 'pending',
      submittedAt: submittedAtIso,
      idDocumentType,
      idDocumentFront: safeDocFront,
      idDocumentFileName: safeFrontName,
      idDocumentUploadedAt: idDocumentUploadedAt.slice(0, 50),
      idDocumentBack: safeDocBack,
      idDocumentBackFileName: safeBackName,
      idDocumentBackUploadedAt: idDocumentBackUploadedAt.slice(0, 50),
      livenessStatus: 'verified',
      livenessCompletedAt: (livenessEvidence.completedAt || submittedAtIso).slice(0, 50),
      livenessMethod:
        livenessEvidence.method === 'motion_guided' ? 'motion_guided' : 'face_detector_guided',
      livenessSteps: ['center', 'left', 'right'],
      livenessFrontSnapshot: safeLiveFront,
      livenessLeftSnapshot: safeLiveLeft,
      livenessRightSnapshot: safeLiveRight,
      pixKeyType,
      pixKey: formattedPixKey
    };

    if (trimmedEmail) {
      payload.email = trimmedEmail.slice(0, 256);
    }

    if (bankName.trim()) {
      payload.bankName = bankName.trim().slice(0, 100);
    }

    if (notes.trim()) {
      payload.notes = notes.trim().slice(0, 500);
    }

    const payloadBytes = JSON.stringify(payload).length;
    if (payloadBytes > 950000) {
      setErrorMsg(
        'O tamanho total das fotos ultrapassou o limite do servidor. Tire novas fotos mais próximas do documento e tente novamente — seus dados continuam salvos.'
      );
      reportRegistrationEvent({
        event: 'submit_failed',
        step: 'payload_check',
        level: 'error',
        linkId: linkData.linkId,
        regId,
        errorCode: 'payload_over_budget',
        errorMessage: `Serialized payload ${payloadBytes} bytes exceeds 950000 safety limit`,
        payloadBytes,
        imageSizes
      });
      setIsSubmitting(false);
      setSubmitPhase('idle');
      return false;
    }

    setSubmitPhase('sending');
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      // Wait for real Firestore server commit with a hard timeout so the button can never hang silently
      await Promise.race([
        setDoc(doc(db, 'client_registrations', regId), payload),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(Object.assign(new Error('submit_timeout'), { code: 'submit_timeout' }));
          }, 25000);
        })
      ]);
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      hasSubmittedRef.current = true;
      pendingDraftPayloadRef.current = null;
      pendingProgressPayloadRef.current = null;
      clearRegistrationDraft(linkData.linkId);
      setHasRestoredDraft(false);

      // Non-blocking progress update (main registration record is already safely committed on the server)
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
      }).catch((progressErr: unknown) => {
        const msg = progressErr instanceof Error ? progressErr.message : String(progressErr);
        console.warn('[registration-submit][link_progress_update]', msg);
        reportRegistrationEvent({
          event: 'submit_failed',
          step: 'link_progress_update',
          level: 'warn',
          linkId: linkData.linkId,
          regId,
          errorCode: 'progress_update_failed',
          errorMessage: msg
        });
      });

      reportRegistrationEvent({
        event: 'submit_succeeded',
        step: 'database_write',
        level: 'info',
        linkId: linkData.linkId,
        regId,
        payloadBytes,
        imageSizes
      });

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
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      const classified = classifyRegistrationSubmitError(err);
      console.error(
        '[registration-submit] Firestore Error:',
        JSON.stringify({
          operationType: 'create',
          path: `client_registrations/${regId}`,
          linkId: linkData.linkId,
          step: classified.step,
          code: classified.code,
          error: classified.rawMessage,
          payloadBytes,
          imageSizes
        })
      );
      reportRegistrationEvent({
        event: 'submit_failed',
        step: classified.step,
        level: 'error',
        linkId: linkData.linkId,
        regId,
        errorCode: classified.code,
        errorMessage: classified.rawMessage,
        payloadBytes,
        imageSizes
      });
      setErrorMsg(classified.userMessage);
      return false;
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      setIsSubmitting(false);
      setSubmitPhase('idle');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegistration();
  };

  if (linkStatus === 'loading') {
    return (
      <div className="min-h-dvh w-full bg-[#F1F3F6] text-slate-900 flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center shadow-lg">
          <NexusLogo className="w-9 h-9" />
        </div>
        <div className="w-7 h-7 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
        <p className="text-xs font-medium tracking-[0.03em] text-slate-600">
          Carregando cadastro seguro...
        </p>
      </div>
    );
  }

  if (linkStatus === 'already_submitted') {
    return (
      <div className="min-h-dvh w-full bg-[#F1F3F6] text-slate-900 flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl p-7 sm:p-8 text-center space-y-5 shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
          <div className="flex justify-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center shadow-md">
              <NexusLogo className="w-9 h-9" />
            </div>
          </div>
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Cadastro já concluído
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Este link exclusivo já foi utilizado e seu cadastro foi enviado para análise. Caso precise de um novo link, solicite ao seu consultor.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (linkStatus === 'invalid') {
    return (
      <div className="min-h-dvh w-full bg-[#F1F3F6] text-slate-900 flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl p-7 sm:p-8 text-center space-y-5 shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
          <div className="flex justify-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center shadow-md">
              <NexusLogo className="w-9 h-9" />
            </div>
          </div>
          <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Link indisponível
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Este link de cadastro online está pausado, expirado ou não foi encontrado. Entre em contato com seu consultor para receber um novo link.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (submittedProtocol && submittedSummary) {
    return (
      <div className="min-h-dvh w-full bg-[#F1F3F6] text-slate-900 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-lg w-full bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-[0_14px_44px_rgba(15,23,42,0.08)] relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,_rgba(226,232,240,0.65)_0%,_transparent_70%)] pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shadow-sm">
                <NexusLogo className="w-7 h-7" />
              </div>
              <div className="text-left">
                <p className="text-sm font-bold tracking-[0.06em] uppercase text-slate-900 leading-tight">
                  Nexus Private
                </p>
                {linkData?.lenderName && linkData.lenderName.trim().toLowerCase() !== 'nexus private' && (
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Credor: <span className="text-slate-900 font-semibold">{linkData.lenderName}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold tracking-[0.08em] uppercase text-slate-500 tabular-nums">
                Protocolo {submittedProtocol}
              </p>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Solicitação enviada
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                Recebemos seu cadastro com sucesso, <span className="text-slate-900 font-semibold">{submittedSummary.name}</span>. Seus dados já estão em análise.
              </p>
            </div>

            <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs text-slate-500 font-medium">Valor solicitado</span>
                <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                  {formatBRL(submittedSummary.amount)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block mb-0.5 font-medium">
                  Dados para recebimento
                </span>
                <p className="text-xs font-semibold text-slate-900 break-words">
                  {submittedSummary.receiving}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Frente e verso {submittedSummary.documentType}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Verificação facial</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
              <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
              <span>Em breve retornaremos com a aprovação.</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh w-full bg-[#F1F3F6] text-slate-900 py-4 px-3 sm:py-9 sm:px-6 relative overflow-x-clip">
      {/* Subtle platinum/white top illumination */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,_rgba(255,255,255,0.95)_0%,_rgba(241,243,246,0)_62%),radial-gradient(circle_at_90%_100%,_rgba(226,232,240,0.45)_0%,_transparent_45%)]" />

      <div className="max-w-2xl mx-auto relative z-10 space-y-4 sm:space-y-5">
        {/* Executive Light Silver-and-White Header */}
        <header className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)] space-y-3.5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(15,23,42,0.18)]">
              <NexusLogo className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h1 className="text-base sm:text-lg font-extrabold tracking-[0.05em] uppercase text-slate-900 leading-tight whitespace-nowrap">
                  Nexus <span className="text-slate-500 font-semibold">Private</span>
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  Cadastro seguro
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5">
                Formulário oficial para análise de crédito. Suas informações são confidenciais.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-gradient-to-r from-slate-50 via-slate-100/90 to-slate-50 border border-slate-200/90 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 block leading-tight">
                Credor responsável
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-[0.015em] block truncate mt-0.5">
                {linkData?.lenderName && linkData.lenderName.trim().toLowerCase() !== 'nexus private'
                  ? linkData.lenderName
                  : 'Credor Autorizado'}
              </span>
            </div>
            <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0" />
          </div>
        </header>

        {/* Registration Form — distinct card per section */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 sm:space-y-5"
        >
          {errorMsg && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2.5 shadow-[0_4px_16px_rgba(220,38,38,0.06)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {hasRestoredDraft && (
            <div className="rounded-2xl bg-white border border-slate-200/95 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    Progresso retomado automaticamente
                  </p>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Seus dados salvos neste link foram restaurados.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleJumpToPendingStep}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
                >
                  Ir para etapa pendente
                </button>
                <button
                  type="button"
                  onClick={handleResetLocalDraft}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  Limpar
                </button>
              </div>
            </div>
          )}

          {/* Section 1: Dados Pessoais */}
          <div
            ref={personalSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                  1. Dados Pessoais
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Identificação e contato do solicitante
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: João da Silva Santos"
                  className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  CPF *
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={cpf}
                    onChange={(e) => setCpf(formatCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    className={cn(
                      "w-full rounded-xl bg-slate-50/80 border pl-10 pr-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors font-mono tabular-nums",
                      cpf.replace(/\D/g, '').length === 11
                        ? isValidCPF(cpf)
                          ? "border-emerald-500/70 bg-emerald-50/20 focus:border-emerald-600 focus:bg-white"
                          : "border-red-400 bg-red-50/20 focus:border-red-500"
                        : "border-slate-300/90 focus:border-slate-900 focus:bg-white"
                    )}
                  />
                </div>
                {cpf.replace(/\D/g, '').length === 11 && !isValidCPF(cpf) && (
                  <p className="text-[11px] text-red-600 font-medium">CPF inválido</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Telefone / WhatsApp *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(formatBrPhone(e.target.value))}
                    placeholder="(00) 00000-0000"
                    maxLength={15}
                    className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white pl-10 pr-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com (opcional)"
                    className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white pl-10 pr-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 pt-1">
                <div
                  ref={addressSectionRef}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4 space-y-3 scroll-mt-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                      <MapPin className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>Endereço residencial *</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHelpOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors shrink-0"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Dúvida?
                    </button>
                  </div>
                  <AddressFieldsInput
                    value={structuredAddress}
                    onChange={setStructuredAddress}
                    required
                    isDark={false}
                  />
                </div>
              </div>
            </div>
            </div>
          </div>

          {/* Section 2: Profissão e Renda */}
          <div
            ref={professionSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                    2. Profissão e Renda
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500">
                    Atividade profissional e ganho mensal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHelpOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors shrink-0"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Dúvida?
              </button>
            </div>

            <div className="p-4 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              {/* Searchable Profession Picker */}
              <div
                className="space-y-1.5 relative"
                ref={professionDropdownRef}
              >
                <label className="text-xs font-semibold text-slate-700 block">
                  Profissão *
                </label>
                <button
                  type="button"
                  onClick={() => setIsProfessionDropdownOpen((o) => !o)}
                  className={cn(
                    "w-full rounded-xl bg-slate-50/80 border px-3.5 py-3 text-base sm:text-sm text-left flex items-center justify-between gap-2 transition-colors",
                    isProfessionDropdownOpen
                      ? "border-slate-900 bg-white"
                      : "border-slate-300/90 hover:border-slate-400"
                  )}
                >
                  <span className={profession ? "text-slate-900 font-medium truncate" : "text-slate-400 truncate"}>
                    {profession || 'Selecione sua profissão'}
                  </span>
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 text-slate-500 shrink-0 transition-transform",
                      isProfessionDropdownOpen && "rotate-180 text-slate-900"
                    )}
                  />
                </button>

                {isProfessionDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white border border-slate-200 rounded-xl shadow-[0_20px_50px_rgba(15,23,42,0.16)] overflow-hidden">
                    <div className="p-2.5 border-b border-slate-200 bg-slate-50">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={professionSearch}
                          onChange={(e) => setProfessionSearch(e.target.value)}
                          placeholder="Buscar profissão..."
                          autoFocus
                          className="w-full rounded-lg bg-white border border-slate-300 focus:border-slate-900 pl-9 pr-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 outline-none"
                        />
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto p-1.5 space-y-2">
                      {Object.keys(groupedProfessions).length === 0 ? (
                        <div className="p-4 text-center space-y-2">
                          <p className="text-xs text-slate-500">Profissão não encontrada na lista.</p>
                          <button
                            type="button"
                            onClick={() => {
                              setProfession('Outra Profissão');
                              setCustomProfession(professionSearch);
                              setIsProfessionDropdownOpen(false);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
                          >
                            Usar &quot;{professionSearch}&quot;
                          </button>
                        </div>
                      ) : (
                        (Object.entries(groupedProfessions) as [string, string[]][]).map(([category, items]) => (
                          <div key={category}>
                            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500">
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
                                    ? "bg-slate-900 text-white font-semibold"
                                    : "text-slate-700 hover:bg-slate-100"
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
                    className="mt-2 w-full rounded-xl bg-slate-50/80 border border-slate-300/90 px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:bg-white"
                  />
                )}
              </div>

              <div
                ref={incomeFieldRef}
                className="space-y-1.5 scroll-mt-4"
              >
                <label className="text-xs font-semibold text-slate-700 block">
                  Renda mensal *
                </label>
                <div className="relative">
                  <span className="text-xs font-semibold text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    R$
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={monthlyIncomeStr}
                    onChange={(e) => setMonthlyIncomeStr(formatCurrencyInputBRL(e.target.value))}
                    placeholder="0,00"
                    className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white pl-10 pr-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors font-mono font-semibold tabular-nums"
                  />
                </div>
              </div>
            </div>
            </div>
          </div>

          {/* Section 3: Valor do Empréstimo */}
          <div
            ref={amountSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                  3. Valor do Empréstimo
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Quanto você precisa solicitar?
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-3">
              <div className="relative">
                <span className="text-sm font-semibold text-slate-600 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none">
                  R$
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={requestedAmountStr}
                  onChange={(e) => {
                    const nextVal = formatCurrencyInputBRL(e.target.value);
                    if (nextVal !== requestedAmountStr) {
                      setPaymentRulesAccepted(false);
                    }
                    setRequestedAmountStr(nextVal);
                  }}
                  placeholder="0,00"
                  className="w-full rounded-xl bg-slate-50/90 border border-slate-300 focus:border-slate-900 focus:bg-white pl-11 pr-4 py-3.5 text-lg sm:text-xl text-slate-900 placeholder:text-slate-400 outline-none transition-colors font-mono font-bold tabular-nums"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {[500, 1000, 1500, 2000, 3000, 5000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      const nextVal = val.toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      });
                      if (nextVal !== requestedAmountStr) {
                        setPaymentRulesAccepted(false);
                      }
                      setRequestedAmountStr(nextVal);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 hover:border-slate-400 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors font-mono tabular-nums"
                  >
                    R$ {val.toLocaleString('pt-BR')}
                  </button>
                ))}
              </div>

              {/* Simulação de Juros (10% ao mês) */}
              {simulatedAmount > 0 ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200/90 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-slate-700 shrink-0" />
                      <span className="text-xs font-bold text-slate-900">
                        Simulação do empréstimo
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">
                      Juros: 10% ao mês
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <span className="text-[11px] text-slate-500 block font-medium">
                        Valor solicitado
                      </span>
                      <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedAmount)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <span className="text-[11px] text-slate-500 block font-medium">
                        Juros (10% ao mês)
                      </span>
                      <span className="text-sm sm:text-base font-bold text-slate-800 font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedInterest)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-slate-900 p-3">
                      <span className="text-[11px] text-slate-300 block font-medium">
                        Total em 30 dias
                      </span>
                      <span className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
                        {formatBRL(simulatedTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200 space-y-1 text-xs text-slate-600 leading-relaxed">
                    <p className="text-[11px] font-bold text-slate-800">
                      Como funciona após 30 dias:
                    </p>
                    <p>
                      · <strong className="text-slate-900">Quitação total:</strong> Pague{' '}
                      <strong className="text-slate-900 font-mono tabular-nums">{formatBRL(simulatedTotal)}</strong> (valor emprestado + 10% de juros) e encerre o contrato.
                    </p>
                    <p>
                      · <strong className="text-slate-900">Renovação mensal:</strong> Pague apenas os juros de{' '}
                      <strong className="text-slate-900 font-mono tabular-nums">{formatBRL(simulatedInterest)}</strong> para renovar por mais 30 dias.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-600">
                  <Calculator className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    Taxa da Nexus Private: <strong className="text-slate-900">10% ao mês</strong>. Informe um valor acima para ver a simulação.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Dados para Recebimento (Exclusivo PIX) */}
          <div
            ref={receivingSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                <Landmark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                  4. Dados para Recebimento (PIX)
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Chave PIX em nome e CPF do solicitante
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Titularidade obrigatória do solicitante
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                    A chave PIX informada <strong className="text-slate-900">deve estar no mesmo nome e CPF deste cadastro</strong>. Não transferimos para terceiros.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 px-3.5 py-2.5 flex items-start gap-2 text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900">Recebimento via PIX:</strong> após a aprovação, o valor será transferido para a chave vinculada ao seu CPF.
                </span>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Escolha o tipo de chave PIX *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Celular', 'CPF', 'E-mail'] as const).map((typeOption) => {
                      const isActive = pixKeyTypeSelected && pixKeyType === typeOption;
                      return (
                        <button
                          key={typeOption}
                          type="button"
                          onClick={() => {
                            if (pixKeyType !== typeOption) {
                              setPixKey('');
                            }
                            setPixKeyType(typeOption);
                            setPixKeyTypeSelected(true);
                            setErrorMsg(null);
                          }}
                          className={cn(
                            'py-2.5 px-3 rounded-xl border text-xs font-bold transition-all text-center',
                            isActive
                              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500 hover:bg-slate-50'
                          )}
                        >
                          {typeOption}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (pixKeyType !== 'Aleatória') {
                          setPixKey('');
                        }
                        setPixKeyType('Aleatória');
                        setPixKeyTypeSelected(true);
                        setErrorMsg(null);
                      }}
                      className={cn(
                        'text-[11px] font-medium transition-colors underline underline-offset-2',
                        pixKeyTypeSelected && pixKeyType === 'Aleatória'
                          ? 'text-slate-900 font-semibold'
                          : 'text-slate-500 hover:text-slate-900'
                      )}
                    >
                      Usar chave aleatória
                    </button>
                    {pixKeyTypeSelected && (
                      <span className="text-[11px] text-slate-500">
                        Selecionado: <strong className="text-slate-900">{pixKeyType}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {pixKeyTypeSelected ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                    <div className="space-y-1.5 sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-700">
                          Chave PIX ({pixKeyType}) *
                        </label>
                        {((pixKeyType === 'CPF' && cpf) ||
                          (pixKeyType === 'Celular' && phone) ||
                          (pixKeyType === 'E-mail' && email)) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (pixKeyType === 'CPF' && cpf) setPixKey(formatCPF(cpf));
                              else if (pixKeyType === 'Celular' && phone) setPixKey(formatBrPhone(phone));
                              else if (pixKeyType === 'E-mail' && email) setPixKey(email.trim().toLowerCase());
                              setErrorMsg(null);
                            }}
                            className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0"
                          >
                            Usar meu {pixKeyType}
                          </button>
                        )}
                      </div>
                      <input
                        type={pixKeyType === 'E-mail' ? 'email' : 'text'}
                        inputMode={
                          pixKeyType === 'CPF' || pixKeyType === 'Celular'
                            ? 'numeric'
                            : pixKeyType === 'E-mail'
                            ? 'email'
                            : 'text'
                        }
                        required
                        value={pixKey}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (pixKeyType === 'CPF') setPixKey(formatCPF(raw));
                          else if (pixKeyType === 'Celular') setPixKey(formatBrPhone(raw));
                          else setPixKey(raw);
                        }}
                        placeholder={
                          pixKeyType === 'Celular'
                            ? '(00) 00000-0000'
                            : pixKeyType === 'CPF'
                            ? '000.000.000-00'
                            : pixKeyType === 'E-mail'
                            ? 'seuemail@exemplo.com'
                            : 'Cole sua chave aleatória'
                        }
                        className={cn(
                          'w-full rounded-xl bg-slate-50/80 border focus:bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors',
                          pixKey.trim() && getPixKeyValidationError(pixKeyType, pixKey)
                            ? 'border-red-400 focus:border-red-500 bg-red-50/20'
                            : 'border-slate-300/90 focus:border-slate-900'
                        )}
                      />
                      {pixKey.trim() && getPixKeyValidationError(pixKeyType, pixKey) && (
                        <p className="text-[11px] text-red-600 font-medium">
                          {getPixKeyValidationError(pixKeyType, pixKey)}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 px-3.5 py-3 text-xs text-slate-600">
                    Escolha acima entre <strong className="text-slate-900">Celular</strong>, <strong className="text-slate-900">CPF</strong> ou <strong className="text-slate-900">E-mail</strong> para liberar o campo da chave PIX.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Banco / Instituição
                    </label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 outline-none transition-colors"
                    >
                      <option value="">Selecione o banco</option>
                      {POPULAR_BANKS.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700">
                        Titular da chave PIX
                      </label>
                      {fullName.trim() && accountHolder !== fullName && (
                        <button
                          type="button"
                          onClick={() => setAccountHolder(fullName)}
                          className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0"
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
                      className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
                    />
                    <p className="text-[11px] text-slate-500 leading-snug">
                      Mesma titularidade e CPF do solicitante.
                    </p>
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-slate-400 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={confirmSameHolder}
                  onChange={(e) => setConfirmSameHolder(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-slate-900 shrink-0 cursor-pointer"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  Declaro que a chave PIX informada acima é de <strong className="text-slate-900">minha própria titularidade</strong> (mesmo nome e CPF deste cadastro).
                </span>
              </label>

              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-700 block">
                  Observações
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Alguma informação adicional..."
                  className="w-full rounded-xl bg-slate-50/80 border border-slate-300/90 focus:border-slate-900 focus:bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
                />
                <p className="text-[11px] text-slate-500 leading-snug">
                  Campo opcional.
                </p>
              </div>
            </div>
          </div>

          {/* Section 5: Documento de Identidade (Frente e Verso RG/CNH) */}
          <div
            ref={docSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                  <IdCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                    5. Documento de Identidade *
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500">
                    Envie frente e verso do seu {idDocumentType}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {liveDocumentDone ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    2/2 anexados
                  </span>
                ) : (idDocumentFront || idDocumentBack) ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    1/2 anexado
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Dúvida?
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              {/* Document type selector */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/90">
                {(['RG', 'CNH'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setIdDocumentType(type)}
                    className={cn(
                      'py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap',
                      idDocumentType === type
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    <IdCard className="w-3.5 h-3.5 shrink-0" />
                    {type === 'RG' ? 'RG (Identidade)' : 'CNH (Motorista)'}
                  </button>
                ))}
              </div>

              {/* Hidden file inputs for gallery upload */}
              <input
                ref={docFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleDocumentFileChange('front', e)}
                className="hidden"
              />
              <input
                ref={docBackFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleDocumentFileChange('back', e)}
                className="hidden"
              />

              {/* Step 1: Frente do Documento */}
              <div className="rounded-xl border border-slate-200/95 bg-slate-50/75 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0',
                        idDocumentFront
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white'
                      )}
                    >
                      {idDocumentFront ? <CheckCircle2 className="w-3.5 h-3.5" /> : '1'}
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      Frente do {idDocumentType} *
                    </p>
                  </div>
                  {idDocumentFront && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0 whitespace-nowrap">
                      Concluído
                    </span>
                  )}
                </div>

                {docErrorMsg && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{docErrorMsg}</span>
                  </div>
                )}

                {isProcessingDoc ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col items-center justify-center gap-2.5 text-center">
                    <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
                    <p className="text-xs font-medium text-slate-600">
                      Processando frente do {idDocumentType}...
                    </p>
                  </div>
                ) : idDocumentFront ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={idDocumentFront}
                        alt={`Frente do ${idDocumentType}`}
                        className="w-20 h-14 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">
                          Frente recebida
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {idDocumentFileName || `${idDocumentType}_frente.jpg`}
                          {idDocumentApproxBytes > 0 ? ` · ${formatBytesCompact(idDocumentApproxBytes)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setDocCameraSide('front')}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Refazer
                      </button>
                      <button
                        type="button"
                        onClick={() => docFileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Trocar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearDocument('front')}
                        aria-label={`Remover frente do ${idDocumentType}`}
                        className="p-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 text-slate-500 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                      Retire do plástico, evite reflexos e deixe os dados nítidos.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDocCameraSide('front')}
                        className="py-3 px-4 rounded-xl bg-slate-900 text-white hover:bg-black active:scale-[0.99] text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shadow-sm"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        Fotografar Frente
                      </button>
                      <button
                        type="button"
                        onClick={() => docFileInputRef.current?.click()}
                        className="py-3 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 active:scale-[0.99] text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Upload className="w-4 h-4 shrink-0" />
                        Escolher Arquivo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Verso do Documento (mandatory — highlights automatically once front is confirmed) */}
              <div
                ref={docBackStepRef}
                className={cn(
                  'rounded-xl border p-4 space-y-3 scroll-mt-4 transition-colors',
                  idDocumentFront && !idDocumentBack
                    ? 'border-slate-400 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200/95 bg-slate-50/75'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0',
                        idDocumentBack
                          ? 'bg-emerald-600 text-white'
                          : idDocumentFront
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200 text-slate-700'
                      )}
                    >
                      {idDocumentBack ? <CheckCircle2 className="w-3.5 h-3.5" /> : '2'}
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      Verso do {idDocumentType} *
                    </p>
                  </div>
                  {idDocumentBack && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0 whitespace-nowrap">
                      Concluído
                    </span>
                  )}
                </div>

                {docBackErrorMsg && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{docBackErrorMsg}</span>
                  </div>
                )}

                {isProcessingDocBack ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col items-center justify-center gap-2.5 text-center">
                    <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
                    <p className="text-xs font-medium text-slate-600">
                      Processando verso do {idDocumentType}...
                    </p>
                  </div>
                ) : idDocumentBack ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={idDocumentBack}
                        alt={`Verso do ${idDocumentType}`}
                        className="w-20 h-14 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">
                          Verso recebido
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {idDocumentBackFileName || `${idDocumentType}_verso.jpg`}
                          {idDocumentBackApproxBytes > 0 ? ` · ${formatBytesCompact(idDocumentBackApproxBytes)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setDocCameraSide('back')}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Refazer
                      </button>
                      <button
                        type="button"
                        onClick={() => docBackFileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Trocar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearDocument('back')}
                        aria-label={`Remover verso do ${idDocumentType}`}
                        className="p-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 text-slate-500 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                      Agora vire o documento e fotografe o verso com todos os dados legíveis.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDocCameraSide('back')}
                        className={cn(
                          'py-3 px-4 rounded-xl active:scale-[0.99] text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap',
                          idDocumentFront
                            ? 'bg-slate-900 text-white hover:bg-black shadow-sm'
                            : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                        )}
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        Fotografar Verso
                      </button>
                      <button
                        type="button"
                        onClick={() => docBackFileInputRef.current?.click()}
                        className="py-3 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 active:scale-[0.99] text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Upload className="w-4 h-4 shrink-0" />
                        Escolher Arquivo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <p className="text-center text-[11px] text-slate-500">
                JPG, PNG ou WEBP · Máximo 10 MB por foto
              </p>
            </div>
          </div>

          {/* Section 6: Prova de Vida (Dedicated Full-Screen Launch Card) */}
          <div
            ref={livenessSectionRef}
            className="bg-white border border-slate-200/95 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.05)] scroll-mt-4"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-slate-100/80 to-slate-50 border-b border-slate-200/90 rounded-t-2xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-300/85 text-slate-900 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
                  <ScanFace className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold tracking-[0.01em] text-slate-900">
                    6. Prova de Vida (Verificação Facial) *
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500">
                    Confirmação rápida em tela cheia
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {liveLivenessDone && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Concluído
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Dúvida?
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6">
              {liveLivenessDone ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 sm:p-5 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Verificação facial concluída
                  </p>
                  <p className="text-xs text-slate-600">
                    Identidade confirmada. Você já pode finalizar o cadastro.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 sm:p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Confirme sua identidade em poucos segundos pela câmera.
                </p>

                <button
                  type="button"
                  onClick={() => setIsLivenessModalOpen(true)}
                  className="w-full py-3.5 px-5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(15,23,42,0.14)] active:scale-[0.99]"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Iniciar verificação facial</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
            </div>
          </div>

          {/* Final Terms & Submit Card */}
          <div className="bg-white border border-slate-200/95 rounded-2xl p-4 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.05)] space-y-4">
            <label
              ref={termsSectionRef}
              className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-slate-400 cursor-pointer transition-colors scroll-mt-4"
            >
              <input
                type="checkbox"
                checked={confirmTerms}
                onChange={(e) => setConfirmTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-slate-900 shrink-0 cursor-pointer"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                Li e <strong className="text-slate-900">concordo com os termos da simulação da Nexus Private</strong> (juros de <strong className="text-slate-900">10% ao mês</strong>
                {simulatedAmount > 0 ? `, equivalente a ${formatBRL(simulatedInterest)} de juros mensais e ${formatBRL(simulatedTotal)} para quitação em 30 dias` : ''}, recebimento via PIX e regras de pagamento), confirmando que todas as informações enviadas são verdadeiras.
              </span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isProcessingDoc || isProcessingDocBack}
              className="w-full py-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs sm:text-sm uppercase tracking-[0.14em] shadow-[0_12px_28px_rgba(15,23,42,0.2)] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>
                    {submitPhase === 'compressing'
                      ? 'Otimizando fotos...'
                      : 'Enviando Cadastro...'}
                  </span>
                </>
              ) : (
                <>
                  <span>Enviar Cadastro para Análise</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        <p className="text-center text-[11px] font-medium tracking-[0.04em] text-slate-500 pb-24 sm:pb-12">
          Nexus Private · Ambiente seguro e confidencial
        </p>
      </div>

      {/* Dedicated Full-Screen Facial Verification Modal (Bank-App Style) */}
      {isLivenessModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Verificação facial"
            className="fixed inset-0 z-[120] bg-[#06070B] text-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          >
            <header className="shrink-0 h-14 flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-white/[0.08] bg-[#080A0F]">
              <button
                type="button"
                onClick={() => setIsLivenessModalOpen(false)}
                className="min-h-[40px] -ml-1 px-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Voltar</span>
              </button>
              <span className="text-sm font-semibold tracking-tight text-white truncate">
                Verificação facial
              </span>
              <span className="w-16 flex items-center justify-end text-zinc-500 shrink-0" aria-hidden="true">
                <Lock className="w-4 h-4" />
              </span>
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-6 flex flex-col">
              <div className="w-full max-w-md mx-auto my-auto">
                <LivenessCheck
                  fullscreenMode
                  evidence={livenessEvidence}
                  onComplete={(result) => {
                    setLivenessEvidence(result);
                    setErrorMsg(null);
                  }}
                  onReset={() => setLivenessEvidence(null)}
                  onExit={() => setIsLivenessModalOpen(false)}
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      <DocumentCameraModal
        isOpen={docCameraSide !== null}
        side={docCameraSide ?? 'front'}
        documentType={idDocumentType}
        onCapture={handleDocumentCameraCapture}
        onFallbackFile={() => {
          const targetRef = docCameraSide === 'back' ? docBackFileInputRef : docFileInputRef;
          targetRef.current?.click();
        }}
        onClose={() => setDocCameraSide(null)}
      />

      <RegistrationHelpAssistant
        formSnapshot={liveFormSnapshot}
        livenessEvidence={livenessEvidence}
        documentUploadedAt={liveDocumentDone ? idDocumentBackUploadedAt || idDocumentUploadedAt : null}
        isOpen={isHelpOpen}
        isSubmitting={isSubmitting}
        onOpenChange={setIsHelpOpen}
        onAutofillFields={handleAssistantAutofill}
        onJumpToStage={handleJumpToAssistantStage}
        onConfirmSameHolder={() => {
          setConfirmSameHolder(true);
          setErrorMsg(null);
        }}
        onAcceptPaymentRules={() => {
          setPaymentRulesAccepted(true);
          setErrorMsg(null);
        }}
        onSelectPixKeyType={(type) => {
          if (pixKeyType !== type) {
            setPixKey('');
          }
          setPixKeyType(type);
          setPixKeyTypeSelected(true);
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
        onTriggerDocumentCamera={() => setDocCameraSide(!idDocumentFront ? 'front' : 'back')}
        onTriggerDocumentFile={() => {
          if (!idDocumentFront) {
            docFileInputRef.current?.click();
          } else {
            docBackFileInputRef.current?.click();
          }
        }}
        onSubmitRegistration={submitRegistration}
      />
    </div>
  );
};
