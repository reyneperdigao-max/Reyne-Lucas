import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  X,
  Send,
  ShieldCheck,
  RotateCcw,
  CheckCircle2,
  ArrowUpRight,
  MapPin,
  ScanFace,
  Camera,
  Upload,
  ChevronLeft,
  Loader2,
  IdCard,
  PencilLine
} from 'lucide-react';
import { cn } from '../lib/utils';
import { LivenessCheck } from './LivenessCheck';
import { LivenessEvidence } from '../types/registration';
import {
  AssistantAction,
  AssistantStage,
  buildAssistantFormContext,
  detectInvalidCpfAttempt,
  ExtractedRegistrationFields,
  extractFieldsLocally,
  extractPhoneDigits,
  FormSnapshot,
  formatFilledFieldsSummary,
  formatFinalReviewSummary,
  formatListPtBr,
  formatPaymentRulesSummary,
  formatPixKeyByType,
  formatWelcomeMessage,
  getGuidedFallbackResponse,
  getPixKeyValidationError,
  hasExplicitCpfIntent,
  inferContextualAction,
  inspectRegistrationProgress,
  isValidPixKeyByType,
  matchBankName,
  POPULAR_BANKS,
  sanitizeAddressFieldValues,
  STAGE_CONFIG
} from '../utils/registrationAssistantHelpers';
import { formatBRL, formatBrPhone } from '../utils/brFormatters';

export type { AssistantStage, ExtractedRegistrationFields, FormSnapshot };

export interface AutofillApplyResult {
  appliedFields: ExtractedRegistrationFields;
  filledSummary: Array<{ label: string; value: string }>;
  targetStage: AssistantStage | null;
  updatedSnapshot: FormSnapshot;
  cepLookupFailed?: boolean;
  cepFound?: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  filledItems?: Array<{ label: string; value: string }>;
  targetStage?: AssistantStage;
  action?: AssistantAction;
  isReviewCard?: boolean;
  isSuccessNotice?: boolean;
  isErrorNotice?: boolean;
  showPaymentRulesCard?: boolean;
  paymentRulesAmount?: number;
  showPixTypeSelector?: boolean;
  showBankSelector?: boolean;
  showAmountQuickChips?: boolean;
}

interface RegistrationHelpAssistantProps {
  formSnapshot: FormSnapshot;
  livenessEvidence: LivenessEvidence | null;
  documentUploadedAt: string | null;
  isOpen: boolean;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onAutofillFields: (fields: ExtractedRegistrationFields) => Promise<AutofillApplyResult>;
  onJumpToStage: (stage: AssistantStage) => void;
  onConfirmSameHolder: () => void;
  onAcceptPaymentRules: () => void;
  onSelectPixKeyType: (type: 'CPF' | 'Celular' | 'E-mail' | 'Aleatória') => void;
  onAcceptTerms: () => void;
  onLivenessComplete: (evidence: LivenessEvidence) => void;
  onLivenessReset: () => void;
  onTriggerDocumentCamera: () => void;
  onTriggerDocumentFile: () => void;
  onSubmitRegistration: () => Promise<boolean>;
}

const CORRECTION_TARGETS: Array<{ stage: AssistantStage; label: string }> = [
  { stage: 'personal', label: 'Dados pessoais' },
  { stage: 'address', label: 'Endereço / CEP' },
  { stage: 'profession', label: 'Profissão' },
  { stage: 'income', label: 'Renda mensal' },
  { stage: 'amount', label: 'Valor solicitado' },
  { stage: 'receiving', label: 'PIX / Conta' },
  { stage: 'document', label: 'Documento' },
  { stage: 'liveness', label: 'Facial' }
];

export const RegistrationHelpAssistant: React.FC<RegistrationHelpAssistantProps> = ({
  formSnapshot,
  livenessEvidence,
  documentUploadedAt,
  isOpen,
  isSubmitting,
  onOpenChange,
  onAutofillFields,
  onJumpToStage,
  onConfirmSameHolder,
  onAcceptPaymentRules,
  onSelectPixKeyType,
  onAcceptTerms,
  onLivenessComplete,
  onLivenessReset,
  onTriggerDocumentCamera,
  onTriggerDocumentFile,
  onSubmitRegistration
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [skippedEmail, setSkippedEmail] = useState(false);
  const [skippedBank, setSkippedBank] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isLivenessEmbeddedOpen, setIsLivenessEmbeddedOpen] = useState(false);
  const [showDocChoices, setShowDocChoices] = useState(false);
  const [showCorrectionMenu, setShowCorrectionMenu] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isCompactMobile, setIsCompactMobile] = useState(false);

  const asideRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const awaitingDocFromChatRef = useRef(false);
  const prevDocUploadedAtRef = useRef<string | null>(documentUploadedAt);
  const hasSeededWelcomeRef = useRef(false);
  const lastShownReviewSignatureRef = useRef<string>('');
  const baselineViewportHeightRef = useRef<number>(0);
  const lastViewportWidthRef = useRef<number>(0);
  const isInputFocusedRef = useRef(false);
  const lastViewportChangeAtRef = useRef<number>(0);
  const viewportRafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const scrollTimersRef = useRef<number[]>([]);

  // Always inspect live form state in real time
  const inspected = useMemo(
    () => inspectRegistrationProgress(formSnapshot, skippedEmail, skippedBank),
    [formSnapshot, skippedEmail, skippedBank]
  );
  const stageInfo = STAGE_CONFIG[inspected.activeStage] || STAGE_CONFIG.general;
  const progressPct = Math.round(
    (inspected.completedStepsCount / Math.max(1, inspected.totalStepsCount)) * 100
  );

  const addAssistantMessage = useCallback((msg: Omit<ChatMessage, 'role'>) => {
    setMessages((prev) => [...prev, { ...msg, role: 'model' }]);
  }, []);

  const pushNextStepOrReview = useCallback(
    (
      snapshot: FormSnapshot,
      effectiveSkipEmail: boolean,
      prefixText: string,
      options?: {
        filledItems?: Array<{ label: string; value: string }>;
        targetStage?: AssistantStage;
        isSuccessNotice?: boolean;
        effectiveSkipBank?: boolean;
      }
    ) => {
      const nextInspected = inspectRegistrationProgress(
        snapshot,
        effectiveSkipEmail,
        options?.effectiveSkipBank ?? skippedBank
      );
      const cleanPrefix = prefixText.trim();

      if (nextInspected.isReadyToSubmit) {
        lastShownReviewSignatureRef.current = JSON.stringify(formatFinalReviewSummary(snapshot));
        const reviewQuestion =
          'Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?';
        const combined = cleanPrefix
          ? cleanPrefix.toLowerCase().includes('está tudo certo')
            ? cleanPrefix
            : `${cleanPrefix}\n\n${reviewQuestion}`
          : reviewQuestion;

        addAssistantMessage({
          id: `rev-${Date.now()}`,
          text: combined,
          filledItems: options?.filledItems,
          targetStage: options?.targetStage,
          isReviewCard: true,
          isSuccessNotice: true
        });
        return;
      }

      const nextStep = nextInspected.nextPending;
      let combinedText = cleanPrefix;
      if (nextStep) {
        const prefixLower = cleanPrefix.toLowerCase();
        const promptCore = nextStep.prompt.toLowerCase().slice(0, 24);
        const hasQuestionMark = prefixLower.includes('?');
        const alreadyAsksNext =
          prefixLower.includes(promptCore) ||
          (hasQuestionMark &&
            ((nextStep.key === 'fullName' && prefixLower.includes('nome completo')) ||
              (nextStep.key === 'cpf' && prefixLower.includes('cpf')) ||
              (nextStep.key === 'phone' &&
                (prefixLower.includes('telefone') || prefixLower.includes('whatsapp'))) ||
              (nextStep.key === 'email' && prefixLower.includes('e-mail')) ||
              (nextStep.key === 'cep' && prefixLower.includes('cep')) ||
              (nextStep.key === 'street' &&
                (prefixLower.includes('rua') || prefixLower.includes('logradouro'))) ||
              (nextStep.key === 'neighborhood' && prefixLower.includes('bairro')) ||
              (nextStep.key === 'city' && prefixLower.includes('cidade')) ||
              (nextStep.key === 'state' &&
                (prefixLower.includes('estado') || prefixLower.includes('uf'))) ||
              (nextStep.key === 'number' && prefixLower.includes('número')) ||
              (nextStep.key === 'profession' && prefixLower.includes('profissão')) ||
              (nextStep.key === 'monthlyIncome' && prefixLower.includes('renda')) ||
              (nextStep.key === 'requestedAmount' && prefixLower.includes('valor')) ||
              (nextStep.key === 'pixKey' && prefixLower.includes('pix')) ||
              (nextStep.key === 'bankName' && prefixLower.includes('banco')) ||
              (nextStep.key === 'confirmSameHolder' && prefixLower.includes('titular')) ||
              (nextStep.key === 'document' && prefixLower.includes('documento')) ||
              (nextStep.key === 'liveness' && prefixLower.includes('facial')) ||
              (nextStep.key === 'confirmTerms' && prefixLower.includes('termo'))));

        if (!alreadyAsksNext) {
          combinedText = cleanPrefix ? `${cleanPrefix}\n\n${nextStep.prompt}` : nextStep.prompt;
        }
      }

      addAssistantMessage({
        id: `m-${Date.now()}`,
        text: combinedText,
        filledItems: options?.filledItems,
        targetStage: options?.targetStage,
        action: nextStep?.action,
        isSuccessNotice: options?.isSuccessNotice,
        showPaymentRulesCard: nextStep?.key === 'acceptPaymentRules',
        paymentRulesAmount:
          nextStep?.key === 'acceptPaymentRules' ? snapshot.requestedAmount : undefined,
        showPixTypeSelector: nextStep?.key === 'pixKeyType',
        showBankSelector: nextStep?.key === 'bankName',
        showAmountQuickChips: nextStep?.key === 'requestedAmount'
      });
    },
    [addAssistantMessage, skippedBank]
  );

  // Seed state-aware welcome message on first open
  useEffect(() => {
    if (!isOpen) return;
    if (messages.length > 0 || hasSeededWelcomeRef.current) return;
    hasSeededWelcomeRef.current = true;
    const welcomeText = formatWelcomeMessage(inspected);
    if (inspected.isReadyToSubmit) {
      lastShownReviewSignatureRef.current = JSON.stringify(formatFinalReviewSummary(formSnapshot));
    }
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'model',
        text: welcomeText,
        action: inspected.nextPending?.action,
        isReviewCard: inspected.isReadyToSubmit,
        isSuccessNotice: inspected.isReadyToSubmit,
        showPaymentRulesCard: inspected.nextPending?.key === 'acceptPaymentRules',
        paymentRulesAmount:
          inspected.nextPending?.key === 'acceptPaymentRules'
            ? formSnapshot.requestedAmount
            : undefined,
        showPixTypeSelector: inspected.nextPending?.key === 'pixKeyType',
        showBankSelector: inspected.nextPending?.key === 'bankName',
        showAmountQuickChips: inspected.nextPending?.key === 'requestedAmount'
      }
    ]);
  }, [isOpen, messages.length, inspected, formSnapshot]);

  // Show review summary automatically when the user finishes the last field on the page
  useEffect(() => {
    if (!isOpen || !hasSeededWelcomeRef.current || isLoading || isLivenessEmbeddedOpen) return;
    if (!inspected.isReadyToSubmit) {
      lastShownReviewSignatureRef.current = '';
      return;
    }
    const sig = JSON.stringify(formatFinalReviewSummary(formSnapshot));
    if (sig !== lastShownReviewSignatureRef.current) {
      lastShownReviewSignatureRef.current = sig;
      addAssistantMessage({
        id: `auto-rev-${Date.now()}`,
        text: 'Perfeito! Todas as etapas obrigatórias estão completas. Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?',
        isReviewCard: true,
        isSuccessNotice: true
      });
    }
  }, [
    isOpen,
    isLoading,
    isLivenessEmbeddedOpen,
    inspected.isReadyToSubmit,
    formSnapshot,
    addAssistantMessage
  ]);

  const clearScrollTimers = useCallback(() => {
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
    for (const id of scrollTimersRef.current) {
      window.clearTimeout(id);
    }
    scrollTimersRef.current = [];
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (behavior === 'auto') {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior });
    }
  }, []);

  const scheduleScrollToBottom = useCallback(
    (delays: number[] = [], behavior: ScrollBehavior = 'auto') => {
      clearScrollTimers();
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        scrollToBottom(behavior);
      });
      for (const delay of delays) {
        const timerId = window.setTimeout(() => scrollToBottom('auto'), delay);
        scrollTimersRef.current.push(timerId);
      }
    },
    [clearScrollTimers, scrollToBottom]
  );

  const focusInputSafely = useCallback(() => {
    const el = inputRef.current;
    if (!el || el.disabled) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
  }, []);

  const blurInput = useCallback(() => {
    const el = inputRef.current;
    if (el && document.activeElement === el) {
      el.blur();
    } else if (document.activeElement instanceof HTMLElement && document.activeElement === el) {
      document.activeElement.blur();
    }
    isInputFocusedRef.current = false;
    setIsInputFocused(false);
  }, []);

  useEffect(() => {
    isInputFocusedRef.current = isInputFocused;
  }, [isInputFocused]);

  // Isolate background page scroll and sync mobile visualViewport directly via DOM ref (zero per-frame React re-renders)
  useEffect(() => {
    if (!isOpen) {
      clearScrollTimers();
      if (viewportRafRef.current !== null) {
        window.cancelAnimationFrame(viewportRafRef.current);
        viewportRafRef.current = null;
      }
      setIsCompactMobile(false);
      setIsInputFocused(false);
      isInputFocusedRef.current = false;
      return;
    }

    const savedScrollY = window.scrollY;
    const isInitialMobile = window.innerWidth < 640;

    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPosition = document.body.style.position;
    const prevBodyTop = document.body.style.top;
    const prevBodyLeft = document.body.style.left;
    const prevBodyRight = document.body.style.right;
    const prevBodyWidth = document.body.style.width;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;

    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overflow = 'hidden';

    if (isInitialMobile) {
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }

    const vv = window.visualViewport;
    let lastAppliedHeight = 0;
    let lastAppliedTop = -1;
    let lastCompact = false;

    const applyViewportNow = () => {
      viewportRafRef.current = null;
      const aside = asideRef.current;
      const header = headerRef.current;
      const width = window.innerWidth;
      const isMobile = width < 640;

      if (!isMobile) {
        if (aside) {
          aside.style.top = '';
          aside.style.height = '';
        }
        if (header) {
          header.style.paddingTop = '';
        }
        if (lastCompact) {
          lastCompact = false;
          setIsCompactMobile(false);
        }
        return;
      }

      const height = Math.round(vv ? vv.height : window.innerHeight);
      const offsetTop = Math.round(vv ? Math.max(0, vv.offsetTop) : 0);

      if (
        lastViewportWidthRef.current === 0 ||
        Math.abs(width - lastViewportWidthRef.current) > 60
      ) {
        lastViewportWidthRef.current = width;
        baselineViewportHeightRef.current = Math.max(window.innerHeight, height);
      } else if (!isInputFocusedRef.current && height > baselineViewportHeightRef.current) {
        baselineViewportHeightRef.current = height;
      } else if (!isInputFocusedRef.current && Math.abs(window.innerHeight - height) < 60) {
        baselineViewportHeightRef.current = Math.max(baselineViewportHeightRef.current, height);
      }

      const heightDiff = baselineViewportHeightRef.current - height;
      const isKeyboardOpen =
        heightDiff > 110 || (isInputFocusedRef.current && height < 560);
      const nextCompact = isKeyboardOpen || height < 540;

      if (aside) {
        if (offsetTop !== lastAppliedTop) {
          aside.style.top = `${offsetTop}px`;
        }
        if (height !== lastAppliedHeight) {
          aside.style.height = `${height}px`;
        }
      }

      if (header) {
        header.style.paddingTop =
          offsetTop <= 2 ? 'max(0.5rem, env(safe-area-inset-top))' : '0.5rem';
      }

      if (nextCompact !== lastCompact) {
        lastCompact = nextCompact;
        setIsCompactMobile(nextCompact);
      }

      if (lastAppliedHeight !== 0 && height !== lastAppliedHeight) {
        lastViewportChangeAtRef.current = Date.now();
        // Keep the latest message anchored smoothly above the input as the keyboard animates
        scrollToBottom('auto');
      }

      lastAppliedHeight = height;
      lastAppliedTop = offsetTop;
    };

    const scheduleViewportUpdate = () => {
      if (viewportRafRef.current !== null) return;
      viewportRafRef.current = window.requestAnimationFrame(applyViewportNow);
    };

    applyViewportNow();
    vv?.addEventListener('resize', scheduleViewportUpdate);
    vv?.addEventListener('scroll', scheduleViewportUpdate);
    window.addEventListener('resize', scheduleViewportUpdate);
    window.addEventListener('orientationchange', scheduleViewportUpdate);

    return () => {
      clearScrollTimers();
      if (viewportRafRef.current !== null) {
        window.cancelAnimationFrame(viewportRafRef.current);
        viewportRafRef.current = null;
      }
      vv?.removeEventListener('resize', scheduleViewportUpdate);
      vv?.removeEventListener('scroll', scheduleViewportUpdate);
      window.removeEventListener('resize', scheduleViewportUpdate);
      window.removeEventListener('orientationchange', scheduleViewportUpdate);
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.position = prevBodyPosition;
      document.body.style.top = prevBodyTop;
      document.body.style.left = prevBodyLeft;
      document.body.style.right = prevBodyRight;
      document.body.style.width = prevBodyWidth;
      if (isInitialMobile) {
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [isOpen, clearScrollTimers, scrollToBottom]);

  useEffect(() => {
    if (isOpen && !isLivenessEmbeddedOpen) {
      const keyboardRecentlyMoved = Date.now() - lastViewportChangeAtRef.current < 320;
      const shouldSnap = messages.length <= 1 || isInputFocusedRef.current || keyboardRecentlyMoved;
      scheduleScrollToBottom([], shouldSnap ? 'auto' : 'smooth');
    }
  }, [
    isOpen,
    isLivenessEmbeddedOpen,
    messages.length,
    isLoading,
    showDocChoices,
    showCorrectionMenu,
    isLocating,
    scheduleScrollToBottom
  ]);

  // Announce document upload completion and jump straight to the next pending step
  useEffect(() => {
    const prev = prevDocUploadedAtRef.current;
    prevDocUploadedAtRef.current = documentUploadedAt;
    if (documentUploadedAt && documentUploadedAt !== prev && awaitingDocFromChatRef.current) {
      awaitingDocFromChatRef.current = false;
      setShowDocChoices(false);
      pushNextStepOrReview(
        { ...formSnapshot, documentDone: true },
        skippedEmail,
        'Documento recebido com sucesso!',
        { isSuccessNotice: true }
      );
    }
  }, [documentUploadedAt, formSnapshot, skippedEmail, pushNextStepOrReview]);

  const applyExtractedAndAdvance = useCallback(
    async (
      extracted: ExtractedRegistrationFields,
      serverReply?: string
    ) => {
      let effectiveSkipEmail = skippedEmail;
      if (extracted.skipEmail) {
        effectiveSkipEmail = true;
        setSkippedEmail(true);
      }

      let effectiveSkipBank = skippedBank;
      if (extracted.skipBank) {
        effectiveSkipBank = true;
        setSkippedBank(true);
      }

      const applied = await onAutofillFields(extracted);
      const filledLabelsList = applied.filledSummary.map((item) => item.label);
      const filledSummaryText =
        filledLabelsList.length > 0 ? formatListPtBr(filledLabelsList) : '';

      let replyBase = (serverReply || '').trim();
      if (applied.targetStage === 'address' && filledLabelsList.length > 0 && !replyBase) {
        replyBase = applied.cepFound
          ? `Localizei o CEP e preenchi: ${filledSummaryText}.`
          : `Preenchi: ${filledSummaryText}.`;
      } else if (!replyBase) {
        replyBase =
          applied.filledSummary.length > 0
            ? `Pronto! Preenchi: ${filledSummaryText}.`
            : extracted.skipEmail
            ? 'Sem problema! Vamos seguir sem e-mail.'
            : extracted.skipBank
            ? 'Sem problema! Seguimos para confirmar a titularidade.'
            : 'Anotado!';
      }

      const cepNote = applied.cepLookupFailed
        ? ' (Não localizei esse CEP automaticamente — informe sua rua, bairro e cidade.)'
        : '';

      pushNextStepOrReview(
        applied.updatedSnapshot,
        effectiveSkipEmail,
        `${replyBase}${cepNote}`,
        {
          filledItems: applied.filledSummary.length > 0 ? applied.filledSummary : undefined,
          targetStage: applied.targetStage || undefined,
          effectiveSkipBank
        }
      );
    },
    [skippedEmail, skippedBank, onAutofillFields, pushNextStepOrReview]
  );

  const handleLocalFallback = useCallback(
    async (question: string) => {
      if (detectInvalidCpfAttempt(question, inspected.nextPending?.key)) {
        addAssistantMessage({
          id: `cpf-err-fb-${Date.now()}`,
          text: 'Esse CPF parece inválido. Confira os números e digite novamente, por favor.',
          isErrorNotice: true
        });
        return;
      }

      const localFields = extractFieldsLocally(
        question,
        inspected,
        formSnapshot.pixKeyTypeSelected ? formSnapshot.pixKeyType : undefined
      );
      if (localFields && Object.keys(localFields).length > 0) {
        await applyExtractedAndAdvance(localFields);
        return;
      }

      const guided = getGuidedFallbackResponse(question, inspected);
      addAssistantMessage({
        id: `m-fb-${Date.now()}`,
        text: guided.text,
        action: guided.action
      });
    },
    [inspected, formSnapshot.pixKeyType, formSnapshot.pixKeyTypeSelected, applyExtractedAndAdvance, addAssistantMessage]
  );

  const handleUseLocation = async () => {
    if (isLocating) return;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      addAssistantMessage({
        id: `loc-nosup-${Date.now()}`,
        text: 'Este navegador não liberou a localização automática. Sem problema! Escreva sua rua, bairro e cidade que eu preencho para você.'
      });
      return;
    }

    setIsLocating(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-loc-${Date.now()}`, role: 'user', text: 'Usar minha localização' }
    ]);

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000
        });
      });

      const { latitude, longitude } = position.coords;
      const response = await fetch('/api/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: latitude, lng: longitude })
      });

      const data = (await response.json().catch(() => ({}))) as {
        cep?: string;
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
        error?: string;
      };

      if (!response.ok) {
        console.error('[assistant-geo]', response.status, data.error);
        addAssistantMessage({
          id: `loc-fail-${Date.now()}`,
          text: 'Não consegui localizar o endereço automaticamente agora. Escreva sua rua, bairro e cidade que eu preencho para você.'
        });
        return;
      }

      const sanitizedGeo = sanitizeAddressFieldValues({
        cep: data.cep,
        street: data.street,
        neighborhood: data.neighborhood,
        city: data.city,
        state: data.state
      });

      const foundFields: ExtractedRegistrationFields = {};
      if (sanitizedGeo.cep) foundFields.cep = sanitizedGeo.cep;
      if (sanitizedGeo.street) foundFields.street = sanitizedGeo.street;
      if (sanitizedGeo.neighborhood) foundFields.neighborhood = sanitizedGeo.neighborhood;
      if (sanitizedGeo.city) foundFields.city = sanitizedGeo.city;
      if (sanitizedGeo.state) foundFields.state = sanitizedGeo.state;

      const summary = formatFilledFieldsSummary(foundFields);
      if (summary.length === 0) {
        addAssistantMessage({
          id: `loc-empty-${Date.now()}`,
          text: 'Não encontrei dados de endereço neste ponto. Escreva sua rua, número, bairro e cidade que eu preencho para você!'
        });
        return;
      }

      const applied = await onAutofillFields(foundFields);
      const filledLabels = applied.filledSummary.map((item) => item.label);
      const hasResolvedCep = applied.updatedSnapshot.cep.replace(/\D/g, '').length === 8;
      const missingCepNote = !hasResolvedCep
        ? ' A localização não encontrou o CEP exato automaticamente. Se puder, digite seu CEP (ou confirme rua, número e bairro).'
        : '';
      const locationPrefix =
        filledLabels.length > 0
          ? `Encontrei sua localização e preenchi: ${formatListPtBr(filledLabels)}.${missingCepNote}`
          : `Não encontrei dados novos para preencher com a localização.${missingCepNote}`;

      pushNextStepOrReview(
        applied.updatedSnapshot,
        skippedEmail,
        locationPrefix,
        {
          filledItems: applied.filledSummary.length > 0 ? applied.filledSummary : undefined,
          targetStage: 'address',
          isSuccessNotice: filledLabels.length > 0 && hasResolvedCep
        }
      );
    } catch (err: unknown) {
      const geoErr = err as { code?: number; message?: string };
      console.error('[assistant-geo]', geoErr?.code, geoErr?.message);
      const reason =
        geoErr?.code === 1
          ? 'O acesso à localização foi bloqueado pelo navegador ou WhatsApp.'
          : geoErr?.code === 3
          ? 'A busca pela localização demorou demais.'
          : 'Não foi possível obter sua localização agora.';
      addAssistantMessage({
        id: `loc-catch-${Date.now()}`,
        text: `${reason} Sem problema! Escreva sua rua, bairro e cidade que eu preencho manualmente e busco o CEP.`
      });
    } finally {
      setIsLocating(false);
    }
  };

  const handleEmbeddedLivenessComplete = (evidence: LivenessEvidence) => {
    onLivenessComplete(evidence);
    setIsLivenessEmbeddedOpen(false);
    pushNextStepOrReview(
      { ...formSnapshot, livenessDone: true },
      skippedEmail,
      'Verificação facial concluída com sucesso!',
      { isSuccessNotice: true }
    );
  };

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    // Immediately dismiss virtual keyboard on mobile for unobstructed reading
    blurInput();
    setInputValue('');
    setShowDocChoices(false);
    setShowCorrectionMenu(false);

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question.slice(0, 600)
    };

    setMessages((prev) => [...prev, userMessage]);

    // Immediate client-side CPF check ONLY when CPF is active or explicitly referenced
    const preCheckInspected = inspectRegistrationProgress(formSnapshot, skippedEmail, skippedBank);
    const isCpfStepNow = preCheckInspected.nextPending?.key === 'cpf';
    const isExplicitCpf = hasExplicitCpfIntent(question);
    if (detectInvalidCpfAttempt(question, preCheckInspected.nextPending?.key)) {
      addAssistantMessage({
        id: `cpf-err-${Date.now()}`,
        text: 'Esse CPF parece inválido. Confira os números e digite novamente, por favor.',
        isErrorNotice: true
      });
      return;
    }

    // Immediate phone capture on the phone step (never touches CPF or triggers CPF error)
    if (
      preCheckInspected.nextPending?.key === 'phone' &&
      !question.includes('?') &&
      !isExplicitCpf
    ) {
      const phoneDigits = extractPhoneDigits(question);
      if (phoneDigits) {
        const formattedPhone = formatBrPhone(phoneDigits);
        setIsLoading(true);
        try {
          await applyExtractedAndAdvance(
            { phone: phoneDigits },
            `Pronto! Salvei seu WhatsApp ${formattedPhone}.`
          );
        } finally {
          setIsLoading(false);
        }
        return;
      }
    }

    // Immediate explicit PIX key validation when the user has selected a type
    if (
      preCheckInspected.nextPending?.key === 'pixKey' &&
      !question.includes('?') &&
      !question.toLowerCase().includes('outra pessoa') &&
      !question.toLowerCase().includes('conta banc') &&
      !question.toLowerCase().includes('prefiro')
    ) {
      const formattedKey = formatPixKeyByType(formSnapshot.pixKeyType, question);
      if (!isValidPixKeyByType(formSnapshot.pixKeyType, formattedKey)) {
        const pixErr =
          getPixKeyValidationError(formSnapshot.pixKeyType, question) ||
          `Confira sua chave PIX (${formSnapshot.pixKeyType}) e digite novamente.`;
        addAssistantMessage({
          id: `pix-err-${Date.now()}`,
          text: pixErr,
          isErrorNotice: true
        });
        return;
      }
      setIsLoading(true);
      try {
        await applyExtractedAndAdvance(
          { pixKeyType: formSnapshot.pixKeyType, pixKey: formattedKey },
          `Perfeito! Salvei sua chave PIX (${formSnapshot.pixKeyType}).`
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Never jump past payment rules acceptance via text unless the client explicitly accepts
    if (preCheckInspected.nextPending?.key === 'acceptPaymentRules') {
      const norm = question
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      if (norm === 'aceito' || norm === 'aceitar' || norm === 'concordo' || norm === 'sim aceito') {
        handleActionClick('accept_payment_rules');
        return;
      }
    }

    // Quick handling when choosing PIX type via text
    if (preCheckInspected.nextPending?.key === 'pixKeyType' && !question.includes('?')) {
      const norm = question
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      if (norm === 'celular' || norm === 'telefone' || norm === 'whatsapp') {
        handleSelectPixType('Celular');
        return;
      }
      if (norm === 'cpf') {
        handleSelectPixType('CPF');
        return;
      }
      if (norm === 'email' || norm === 'e-mail') {
        handleSelectPixType('E-mail');
        return;
      }
      if (norm.includes('aleatoria')) {
        handleSelectPixType('Aleatória');
        return;
      }
    }

    // Immediate bank capture when on bankName step (never marked mandatory)
    if (preCheckInspected.nextPending?.key === 'bankName' && !question.includes('?')) {
      const norm = question
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      if (
        norm === 'pular' ||
        norm.includes('nao sei') ||
        norm.includes('nao informar') ||
        norm.includes('prefiro nao') ||
        norm === 'depois'
      ) {
        handleSkipBank();
        return;
      }
      const matchedBank = matchBankName(question);
      if (matchedBank) {
        setIsLoading(true);
        try {
          await applyExtractedAndAdvance(
            { bankName: matchedBank },
            `Perfeito! Banco registrado: ${matchedBank}.`
          );
        } finally {
          setIsLoading(false);
        }
        return;
      }
    }

    setIsLoading(true);

    try {
      const liveContext = buildAssistantFormContext(formSnapshot, skippedEmail, skippedBank);
      const response = await fetch('/api/registration-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userMessage.text,
          stage: liveContext.activeStage,
          completedCount: liveContext.completedStepsCount,
          formContext: liveContext,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            text: m.text
          }))
        })
      });

      const data = (await response.json().catch(() => ({}))) as {
        answer?: string;
        fields?: ExtractedRegistrationFields;
        suggestedAction?: AssistantAction;
        invalidCpf?: boolean;
        error?: string;
        detail?: string;
      };

      if (data.invalidCpf && (isCpfStepNow || isExplicitCpf)) {
        addAssistantMessage({
          id: `cpf-srv-err-${Date.now()}`,
          text:
            data.answer ||
            'Esse CPF parece inválido. Confira os números e digite novamente, por favor.',
          isErrorNotice: true
        });
        return;
      }

      if (!response.ok || (!data.answer && !data.fields && !data.suggestedAction)) {
        console.error('[assistant]', {
          status: response.status,
          error: data.error,
          detail: data.detail
        });
        await handleLocalFallback(question);
        return;
      }

      if (data.fields && Object.keys(data.fields).length > 0) {
        await applyExtractedAndAdvance(data.fields, data.answer);
        return;
      }

      const liveInspected = inspectRegistrationProgress(formSnapshot, skippedEmail, skippedBank);

      // If client typed a direct/partial address in the address stage and API returned no fields, parse locally
      if (liveInspected.activeStage === 'address') {
        const localAddrFields = extractFieldsLocally(
          question,
          liveInspected,
          formSnapshot.pixKeyTypeSelected ? formSnapshot.pixKeyType : undefined
        );
        if (localAddrFields && Object.keys(localAddrFields).length > 0) {
          await applyExtractedAndAdvance(localAddrFields);
          return;
        }
      }

      const inferredAction =
        data.suggestedAction ||
        inferContextualAction(question, liveInspected.activeStage) ||
        liveInspected.nextPending?.action;

      if (liveInspected.isReadyToSubmit && !data.suggestedAction) {
        pushNextStepOrReview(formSnapshot, skippedEmail, data.answer || '');
        return;
      }

      addAssistantMessage({
        id: `m-${Date.now()}`,
        text: (data.answer || liveInspected.nextPending?.prompt || '').trim(),
        action: inferredAction
      });
    } catch (err: unknown) {
      console.error('[assistant] Conexão falhou; usando apoio local:', err);
      await handleLocalFallback(question);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectPixType = (type: 'CPF' | 'Celular' | 'E-mail' | 'Aleatória') => {
    onSelectPixKeyType(type);
    const updatedSnapshot: FormSnapshot = {
      ...formSnapshot,
      receivingType: 'PIX',
      pixKeyType: type,
      pixKeyTypeSelected: true,
      pixKey: formSnapshot.pixKeyType === type ? formSnapshot.pixKey : ''
    };
    setMessages((prev) => [
      ...prev,
      { id: `u-pixtype-${Date.now()}`, role: 'user', text: `Tipo de PIX: ${type}` }
    ]);
    pushNextStepOrReview(updatedSnapshot, skippedEmail, `Certo! Chave PIX selecionada: ${type}.`, {
      isSuccessNotice: true
    });
    focusInputSafely();
  };

  const handleSelectBank = async (bank: string) => {
    if (bank === 'Outro Banco') {
      focusInputSafely();
      addAssistantMessage({
        id: `bank-other-${Date.now()}`,
        text: 'Sem problema! Digite o nome do seu banco ou instituição aqui embaixo.'
      });
      return;
    }
    setMessages((prev) => [
      ...prev,
      { id: `u-bank-${Date.now()}`, role: 'user', text: bank }
    ]);
    setIsLoading(true);
    try {
      await applyExtractedAndAdvance(
        { bankName: bank },
        `Perfeito! Banco selecionado: ${bank}.`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkipBank = () => {
    setSkippedBank(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-bankskip-${Date.now()}`, role: 'user', text: 'Continuar sem informar o banco' }
    ]);
    pushNextStepOrReview(
      formSnapshot,
      skippedEmail,
      'Tudo bem! Vamos seguir para confirmar a titularidade.',
      { effectiveSkipBank: true }
    );
  };

  const handleSelectQuickAmount = async (amount: number) => {
    setMessages((prev) => [
      ...prev,
      { id: `u-amt-${Date.now()}`, role: 'user', text: formatBRL(amount) }
    ]);
    setIsLoading(true);
    try {
      await applyExtractedAndAdvance(
        { requestedAmount: amount },
        `Preenchi o valor solicitado de ${formatBRL(amount)}.`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: AssistantAction) => {
    if (action === 'use_location') {
      void handleUseLocation();
      return;
    }
    if (action === 'accept_payment_rules') {
      onAcceptPaymentRules();
      setMessages((prev) => [
        ...prev,
        { id: `u-payrules-${Date.now()}`, role: 'user', text: 'Aceito as formas de pagamento' }
      ]);
      pushNextStepOrReview(
        { ...formSnapshot, paymentRulesAccepted: true },
        skippedEmail,
        'Combinado! Formas de pagamento confirmadas.',
        { isSuccessNotice: true }
      );
      return;
    }
    if (action === 'start_liveness') {
      setIsLivenessEmbeddedOpen(true);
      return;
    }
    if (action === 'upload_document') {
      setShowDocChoices(true);
      return;
    }
    if (action === 'confirm_holder') {
      onConfirmSameHolder();
      setMessages((prev) => [
        ...prev,
        { id: `u-hold-${Date.now()}`, role: 'user', text: 'Sim, está no meu nome' }
      ]);
      pushNextStepOrReview(
        { ...formSnapshot, confirmSameHolder: true },
        skippedEmail,
        'Titularidade confirmada!',
        { isSuccessNotice: true }
      );
      return;
    }
    if (action === 'accept_terms') {
      onAcceptTerms();
      setMessages((prev) => [
        ...prev,
        { id: `u-term-${Date.now()}`, role: 'user', text: 'Aceito o termo da simulação' }
      ]);
      pushNextStepOrReview(
        { ...formSnapshot, confirmTerms: true },
        skippedEmail,
        'Termo aceito com sucesso!',
        { isSuccessNotice: true }
      );
    }
  };

  const handleFinalSubmitFromChat = async () => {
    const ok = await onSubmitRegistration();
    if (ok) {
      onOpenChange(false);
    } else {
      addAssistantMessage({
        id: `sub-chk-${Date.now()}`,
        text: 'Não conseguimos concluir o envio agora, mas todos os seus dados e fotos continuam salvos. Feche esta janela para ver o aviso detalhado no formulário e tentar novamente.'
      });
    }
  };

  const handleResetToCurrentStep = () => {
    setShowDocChoices(false);
    setShowCorrectionMenu(false);
    lastShownReviewSignatureRef.current = inspected.isReadyToSubmit
      ? JSON.stringify(formatFinalReviewSummary(formSnapshot))
      : '';
    hasSeededWelcomeRef.current = true;
    setMessages([
      {
        id: `welcome-reset-${Date.now()}`,
        role: 'model',
        text: formatWelcomeMessage(inspected),
        action: inspected.nextPending?.action,
        isReviewCard: inspected.isReadyToSubmit,
        isSuccessNotice: inspected.isReadyToSubmit,
        showPaymentRulesCard: inspected.nextPending?.key === 'acceptPaymentRules',
        paymentRulesAmount:
          inspected.nextPending?.key === 'acceptPaymentRules'
            ? formSnapshot.requestedAmount
            : undefined,
        showPixTypeSelector: inspected.nextPending?.key === 'pixKeyType',
        showBankSelector: inspected.nextPending?.key === 'bankName',
        showAmountQuickChips: inspected.nextPending?.key === 'requestedAmount'
      }
    ]);
  };

  const renderActionButton = (action: AssistantAction) => {
    if (action === 'use_location') {
      return (
        <button
          type="button"
          disabled={isLocating}
          onClick={() => handleActionClick('use_location')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold shadow-sm transition-all disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <MapPin className="w-4 h-4 shrink-0" />
          )}
          {isLocating ? 'Buscando localização...' : 'Usar minha localização'}
        </button>
      );
    }
    if (action === 'accept_payment_rules') {
      return (
        <button
          type="button"
          disabled={Boolean(formSnapshot.paymentRulesAccepted)}
          onClick={() => handleActionClick('accept_payment_rules')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 active:scale-[0.99] text-sm font-bold shadow-sm transition-all disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {formSnapshot.paymentRulesAccepted ? 'Formas de pagamento aceitas' : 'Aceito'}
        </button>
      );
    }
    if (action === 'start_liveness') {
      return (
        <button
          type="button"
          onClick={() => handleActionClick('start_liveness')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold shadow-sm transition-all"
        >
          <ScanFace className="w-4 h-4 shrink-0" />
          {formSnapshot.livenessDone ? 'Refazer verificação facial' : 'Vamos fazer agora'}
        </button>
      );
    }
    if (action === 'upload_document') {
      return (
        <button
          type="button"
          onClick={() => handleActionClick('upload_document')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold shadow-sm transition-all"
        >
          <IdCard className="w-4 h-4 shrink-0" />
          Enviar documento agora
        </button>
      );
    }
    if (action === 'confirm_holder') {
      return (
        <button
          type="button"
          disabled={formSnapshot.confirmSameHolder}
          onClick={() => handleActionClick('confirm_holder')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold shadow-sm transition-all disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {formSnapshot.confirmSameHolder ? 'Titularidade confirmada' : 'Sim, está no meu nome'}
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled={formSnapshot.confirmTerms}
        onClick={() => handleActionClick('accept_terms')}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] text-sm font-semibold shadow-sm transition-all disabled:opacity-50"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        {formSnapshot.confirmTerms ? 'Termo aceito' : 'Aceitar termo'}
      </button>
    );
  };

  const reviewSummaryItems = useMemo(() => formatFinalReviewSummary(formSnapshot), [formSnapshot]);

  const handleJumpAndClose = useCallback(
    (stage: AssistantStage) => {
      if (!window.matchMedia('(min-width: 640px)').matches) {
        onOpenChange(false);
        window.setTimeout(() => onJumpToStage(stage), 60);
      } else {
        onJumpToStage(stage);
      }
    },
    [onJumpToStage, onOpenChange]
  );

  // Memoize rendered message list so typing in the input bar never re-renders chat history
  const renderedMessages = useMemo(
    () =>
      messages.map((msg) => (
        <div
          key={msg.id}
          className={cn(
            'flex flex-col gap-2',
            msg.role === 'user' ? 'items-end' : 'items-start'
          )}
        >
          <div
            className={cn(
              'max-w-[94%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words shadow-[0_1px_4px_rgba(15,23,42,0.05)]',
              msg.role === 'user'
                ? 'bg-slate-900 text-white font-medium rounded-br-md'
                : msg.isErrorNotice
                ? 'bg-red-50 border border-red-200 text-red-900 rounded-bl-md'
                : msg.isSuccessNotice
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-bl-md'
                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
            )}
          >
            {msg.isSuccessNotice && !msg.isErrorNotice && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 inline-block mr-1.5 -mt-0.5" />
            )}
            <span>{msg.text}</span>
          </div>

          {/* Quick Loan Amount Picker */}
          {msg.showAmountQuickChips && inspected.nextPending?.key === 'requestedAmount' && (
            <div className="w-[95%] flex flex-wrap gap-1.5 pt-0.5">
              {[500, 1000, 1500, 2000, 3000, 5000].map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void handleSelectQuickAmount(val)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-900 shadow-xs transition-colors font-mono tabular-nums disabled:opacity-50"
                >
                  {formatBRL(val)}
                </button>
              ))}
            </div>
          )}

          {/* Loan Payment Rules Card */}
          {msg.showPaymentRulesCard && (msg.paymentRulesAmount || formSnapshot.requestedAmount) > 0 && (() => {
            const sim = formatPaymentRulesSummary(
              msg.paymentRulesAmount || formSnapshot.requestedAmount
            );
            return (
              <div className="w-[95%] rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-sm">
                <p className="text-xs font-bold text-slate-900">
                  Formas de pagamento (10% ao mês)
                </p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
                    <span className="text-[10px] text-slate-500 block">Valor</span>
                    <span className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                      {formatBRL(sim.amount)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
                    <span className="text-[10px] text-slate-500 block">Juros 10%</span>
                    <span className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                      {formatBRL(sim.interest)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-900 text-white p-2">
                    <span className="text-[10px] text-slate-300 block">Em 30 dias</span>
                    <span className="text-xs font-bold font-mono tabular-nums">
                      {formatBRL(sim.total30Days)}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-700 space-y-1 leading-relaxed border-t border-slate-100 pt-2">
                  <p>
                    · <strong>Quitação total:</strong> pague {formatBRL(sim.total30Days)} em 30 dias.
                  </p>
                  <p>
                    · <strong>Renovação mensal:</strong> pague apenas {formatBRL(sim.interest)} de juros por mais 30 dias.
                  </p>
                  <p className="text-[11px] text-slate-500 pt-0.5">
                    O envio serve para análise e não garante aprovação.
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Explicit PIX Key Type Selector */}
          {msg.showPixTypeSelector && (
            <div className="w-[95%] rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5 shadow-sm">
              <span className="text-xs font-bold text-slate-900 block">
                Selecione o tipo da sua chave PIX:
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['Celular', 'CPF', 'E-mail'] as const).map((typeOption) => {
                  const isSelected =
                    formSnapshot.pixKeyTypeSelected &&
                    formSnapshot.pixKeyType === typeOption;
                  return (
                    <button
                      key={typeOption}
                      type="button"
                      onClick={() => handleSelectPixType(typeOption)}
                      className={cn(
                        'py-2.5 px-2.5 rounded-xl border text-xs font-bold transition-all text-center',
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-900'
                      )}
                    >
                      {typeOption}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => handleSelectPixType('Aleatória')}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline underline-offset-2"
              >
                Usar chave aleatória
              </button>
            </div>
          )}

          {/* Bank / Institution Selector (invited, never marked mandatory) */}
          {msg.showBankSelector && inspected.nextPending?.key === 'bankName' && (
            <div className="w-[95%] rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5 shadow-sm">
              <span className="text-xs font-bold text-slate-900 block">
                Banco / Instituição
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {POPULAR_BANKS.filter((b) => b !== 'Outro Banco').map((bank) => {
                  const isSelected = formSnapshot.bankName === bank;
                  return (
                    <button
                      key={bank}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleSelectBank(bank)}
                      className={cn(
                        'py-2 px-2.5 rounded-xl border text-xs font-semibold transition-all text-center truncate disabled:opacity-50',
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-900'
                      )}
                    >
                      {bank}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSelectBank('Outro Banco')}
                  className="text-[11px] font-semibold text-slate-700 hover:text-slate-950 underline underline-offset-2"
                >
                  Outro banco (digitar)
                </button>
                <button
                  type="button"
                  onClick={handleSkipBank}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline underline-offset-2"
                >
                  Continuar sem informar
                </button>
              </div>
            </div>
          )}

          {/* Autofill Confirmation Card */}
          {msg.filledItems && msg.filledItems.length > 0 && (
            <div className="w-[95%] rounded-2xl bg-white border border-emerald-200 p-4 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  Preenchido no formulário
                </span>
                {msg.targetStage && (
                  <button
                    type="button"
                    onClick={() => handleJumpAndClose(msg.targetStage!)}
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap"
                  >
                    Conferir
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                {msg.filledItems.map((item) => (
                  <div
                    key={`${item.label}-${item.value}`}
                    className="flex items-baseline justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-500 shrink-0">{item.label}</span>
                    <span className="text-slate-900 font-semibold text-right break-words">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Final Review Summary Card */}
          {msg.isReviewCard && inspected.isReadyToSubmit && (
            <div className="w-full rounded-2xl bg-white border border-emerald-200 p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  Resumo do seu cadastro
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  Pronto para envio
                </span>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                {reviewSummaryItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-baseline justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-500 shrink-0">{item.label}</span>
                    <span className="text-slate-900 font-semibold text-right break-words">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCorrectionMenu((prev) => !prev)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-900 transition-colors"
                >
                  <PencilLine className="w-3.5 h-3.5 shrink-0" />
                  Corrigir algum dado
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleFinalSubmitFromChat()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {isSubmitting ? 'Enviando...' : 'Confirmar e enviar cadastro'}
                </button>
              </div>
            </div>
          )}

          {/* Inline Action Button */}
          {msg.action && <div className="pt-0.5">{renderActionButton(msg.action)}</div>}
        </div>
      )),
    [
      messages,
      inspected.nextPending?.key,
      inspected.isReadyToSubmit,
      formSnapshot.requestedAmount,
      formSnapshot.pixKeyTypeSelected,
      formSnapshot.pixKeyType,
      formSnapshot.bankName,
      formSnapshot.paymentRulesAccepted,
      formSnapshot.livenessDone,
      formSnapshot.confirmSameHolder,
      formSnapshot.confirmTerms,
      reviewSummaryItems,
      isSubmitting,
      isLoading,
      isLocating,
      handleJumpAndClose
    ]
  );

  return (
    <>
      {/* Discreet Floating Trigger */}
      {!isOpen && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Abrir Assistente de Cadastro"
            className="group flex items-center gap-2 rounded-full bg-slate-900 text-white hover:bg-slate-800 border border-slate-700/70 px-4 py-3 text-sm font-semibold shadow-[0_12px_32px_rgba(15,23,42,0.28)] transition-all active:scale-[0.97]"
          >
            <HelpCircle className="w-4.5 h-4.5 text-white shrink-0" />
            <span>Ajuda</span>
          </button>
        </div>
      )}

      {/* Large, Welcoming, Fully Opaque Isolated Modal (portaled outside form DOM) */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Solid opaque mobile shield prevents the manual form behind from ever showing during keyboard animations or rubber-banding */}
            <div
              className="fixed inset-0 z-[58] bg-[#F7F8FA] sm:hidden touch-none"
              aria-hidden="true"
            />
            {/* Desktop backdrop */}
            <div
              className="hidden sm:block fixed inset-0 z-[58] bg-black/65 backdrop-blur-[2px]"
              onClick={() => {
                setIsLivenessEmbeddedOpen(false);
                onOpenChange(false);
              }}
            />

            <aside
              ref={asideRef}
              aria-label="Assistente de Cadastro"
              className={cn(
                'fixed z-[60]',
                'inset-x-0 top-0 h-[100dvh] rounded-none border-0',
                'sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[460px] sm:h-[min(86dvh,740px)] sm:rounded-3xl sm:border sm:border-slate-200',
                'bg-[#F7F8FA] text-slate-900',
                'sm:shadow-[0_28px_80px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden'
              )}
            >
              {/* Header */}
              <div
                ref={headerRef}
                className={cn(
                  'px-4 sm:px-5 border-b border-slate-200 bg-white shrink-0',
                  isCompactMobile
                    ? 'pt-2 pb-2 space-y-0'
                    : 'pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:py-3.5 space-y-2.5'
                )}
              >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isLivenessEmbeddedOpen ? (
                    <button
                      type="button"
                      onClick={() => setIsLivenessEmbeddedOpen(false)}
                      aria-label="Voltar para a conversa"
                      className="p-2 -ml-1.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  ) : (
                    <div
                      className={cn(
                        'rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0',
                        isCompactMobile ? 'w-8 h-8' : 'w-9 h-9'
                      )}
                    >
                      <HelpCircle className={isCompactMobile ? 'w-4 h-4' : 'w-5 h-5'} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-slate-900 leading-tight truncate">
                      {isLivenessEmbeddedOpen ? 'Verificação facial' : 'Assistente de Cadastro'}
                    </h3>
                    <p className="text-xs text-slate-500 leading-tight truncate mt-0.5">
                      {isLivenessEmbeddedOpen ? (
                        'Olhos abertos: frente, esquerda e direita'
                      ) : (
                        <>
                          Etapa atual:{' '}
                          <span className="text-slate-900 font-semibold">
                            {inspected.activeStageLabel}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isLivenessEmbeddedOpen && (
                    <button
                      type="button"
                      onClick={handleResetToCurrentStep}
                      aria-label="Retomar conversa do ponto atual"
                      title="Retomar do ponto atual"
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsLivenessEmbeddedOpen(false);
                      onOpenChange(false);
                    }}
                    aria-label="Fechar assistente"
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {!isLivenessEmbeddedOpen && !isCompactMobile && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>Progresso do cadastro</span>
                    <span className="tabular-nums">
                      {inspected.completedStepsCount}/{inspected.totalStepsCount} etapas
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        inspected.isReadyToSubmit ? 'bg-emerald-600' : 'bg-slate-900'
                      )}
                      style={{ width: `${Math.max(4, progressPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Embedded Real Liveness Check View */}
            {isLivenessEmbeddedOpen ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-3.5 sm:p-4 space-y-3 bg-[#F7F8FA]">
                <p className="text-xs text-slate-600 leading-relaxed px-1">
                  Fique em um local bem claro e siga as instruções na tela (frente, esquerda e direita com os olhos abertos).
                </p>
                <div className="rounded-2xl bg-[#0B0D12] p-3 border border-slate-800 shadow-lg">
                  <LivenessCheck
                    evidence={livenessEvidence}
                    onComplete={handleEmbeddedLivenessComplete}
                    onReset={onLivenessReset}
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Scrollable Text Conversation */}
                <div
                  ref={messagesContainerRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] [contain:layout_paint] bg-[#F7F8FA] px-4 sm:px-5 py-3.5 sm:py-4 space-y-3.5"
                >
                  {/* Quick Context Shortcuts */}
                  <div className="flex flex-wrap gap-1.5">
                    {stageInfo.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={isLoading || isLocating}
                        onClick={() => void sendQuestion(suggestion)}
                        className="text-left px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition-colors disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>

                  {/* Memoized Conversation Messages */}
                  {renderedMessages}

                  {/* Quick Correction Section Picker */}
                  {showCorrectionMenu && (
                    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Qual informação você quer corrigir?
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCorrectionMenu(false)}
                          className="p-1 text-slate-400 hover:text-slate-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Você também pode escrever a correção direto aqui no chat.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CORRECTION_TARGETS.map((item) => (
                          <button
                            key={item.stage}
                            type="button"
                            onClick={() => {
                              setShowCorrectionMenu(false);
                              handleJumpAndClose(item.stage);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-800 transition-colors"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Document Upload Choice Card */}
                  {showDocChoices && (
                    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          Como prefere enviar a frente e o verso do RG ou CNH?
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDocChoices(false)}
                          aria-label="Fechar opções de envio"
                          className="p-1 text-slate-400 hover:text-slate-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            awaitingDocFromChatRef.current = true;
                            onTriggerDocumentCamera();
                          }}
                          className="py-3 px-3 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <Camera className="w-4 h-4 shrink-0" />
                          Fotografar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            awaitingDocFromChatRef.current = true;
                            onTriggerDocumentFile();
                          }}
                          className="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <Upload className="w-4 h-4 shrink-0" />
                          Arquivo
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Loading Indicator */}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="rounded-2xl px-4 py-3 bg-white border border-slate-200 flex items-center gap-2.5 text-sm text-slate-600 shadow-sm">
                        <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                        <span>Atualizando seu cadastro...</span>
                      </div>
                    </div>
                  )}

                </div>

                {/* Simple Text-Only Input Bar */}
                <div
                  className={cn(
                    'border-t border-slate-200 bg-white shrink-0',
                    isCompactMobile
                      ? 'px-3 py-2'
                      : 'px-3.5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 space-y-2.5'
                  )}
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendQuestion(inputValue);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      enterKeyHint="send"
                      autoComplete="off"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onFocus={() => {
                        setIsInputFocused(true);
                        isInputFocusedRef.current = true;
                        scheduleScrollToBottom([140, 320], 'auto');
                      }}
                      onBlur={() => {
                        setIsInputFocused(false);
                        isInputFocusedRef.current = false;
                        // Realign scroll cleanly once the virtual keyboard finishes retracting
                        if (window.innerWidth < 640) {
                          scheduleScrollToBottom([180, 360], 'auto');
                        }
                      }}
                      placeholder={
                        inspected.nextPending?.key === 'pixKeyType'
                          ? 'Escolha Celular, CPF ou E-mail acima...'
                          : inspected.nextPending?.key === 'pixKey'
                          ? formSnapshot.pixKeyType === 'Celular'
                            ? 'Digite seu celular com DDD...'
                            : formSnapshot.pixKeyType === 'CPF'
                            ? 'Digite o CPF da sua chave PIX...'
                            : formSnapshot.pixKeyType === 'E-mail'
                            ? 'Digite o e-mail da sua chave PIX...'
                            : 'Cole sua chave aleatória...'
                          : 'Digite aqui...'
                      }
                      maxLength={600}
                      disabled={inspected.nextPending?.key === 'pixKeyType'}
                      className="flex-1 min-w-0 rounded-2xl bg-slate-100 border border-slate-200 focus:border-slate-500 focus:bg-white px-4 py-2.5 sm:py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-500 outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    />

                    <button
                      type="submit"
                      disabled={isLoading || inspected.nextPending?.key === 'pixKeyType' || !inputValue.trim()}
                      aria-label="Enviar mensagem"
                      className="p-2.5 sm:p-3 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </form>

                  {!isCompactMobile && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 px-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>Suas fotos ficam protegidas. O cadastro passa por análise.</span>
                    </div>
                  )}
                </div>
              </>
            )}
            </aside>
          </>,
          document.body
        )}
    </>
  );
};
