import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  HelpCircle,
  X,
  Send,
  ShieldCheck,
  AlertCircle,
  RotateCcw,
  Mic,
  CheckCircle2,
  ArrowUpRight,
  MapPin,
  ScanFace,
  Camera,
  Upload,
  ChevronLeft,
  Loader2,
  IdCard,
  Volume2,
  VolumeX,
  Trash2,
  PencilLine
} from 'lucide-react';
import { cn } from '../lib/utils';
import { LivenessCheck } from './LivenessCheck';
import { LivenessEvidence } from '../types/registration';
import {
  AssistantAction,
  AssistantStage,
  buildAssistantFormContext,
  ExtractedRegistrationFields,
  FormSnapshot,
  formatFilledFieldsSummary,
  formatFinalReviewSummary,
  formatWelcomeMessage,
  getGuidedFallbackResponse,
  inferContextualAction,
  inspectRegistrationProgress,
  STAGE_CONFIG
} from '../utils/registrationAssistantHelpers';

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
  audioUrl?: string;
  ttsAudioUrl?: string;
  transcript?: string;
  durationSec?: number;
  filledItems?: Array<{ label: string; value: string }>;
  targetStage?: AssistantStage;
  action?: AssistantAction;
  isReviewCard?: boolean;
  isSuccessNotice?: boolean;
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
  onAcceptTerms: () => void;
  onLivenessComplete: (evidence: LivenessEvidence) => void;
  onLivenessReset: () => void;
  onTriggerDocumentCamera: () => void;
  onTriggerDocumentFile: () => void;
  onSubmitRegistration: () => Promise<boolean>;
}

const MAX_RECORD_SECONDS = 45;

function isAppleWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Android/i.test(ua);
  return isIOS || isSafari;
}

function pickPreferredAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = isAppleWebKit()
    ? ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4', 'audio/aac'];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser MIME probe quirks
    }
  }
  return '';
}

function normalizeClientAudioMime(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'video/mp4' || base === 'audio/m4a' || base === 'audio/x-m4a' || base === 'audio/mp4a-latm') {
    return 'audio/mp4';
  }
  if (base === 'video/webm' || base === 'audio/x-webm') return 'audio/webm';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/mp3' || base === 'audio/x-mpeg') return 'audio/mpeg';
  if (base === 'audio/opus' || base === 'audio/x-ogg') return 'audio/ogg';
  if (base) return base;
  return isAppleWebKit() ? 'audio/mp4' : 'audio/webm';
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Falha ao ler áudio'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao processar áudio'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }));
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
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isLivenessEmbeddedOpen, setIsLivenessEmbeddedOpen] = useState(false);
  const [showDocChoices, setShowDocChoices] = useState(false);
  const [showCorrectionMenu, setShowCorrectionMenu] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Voice-aloud state (Gemini neural TTS + silent browser speechSynthesis pt-BR fallback)
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsAutoplayHintId, setTtsAutoplayHintId] = useState<string | null>(null);

  // Real audio recording state (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const cancelRecordingRef = useRef(false);
  const createdAudioUrlsRef = useRef<string[]>([]);
  const awaitingDocFromChatRef = useRef(false);
  const prevDocUploadedAtRef = useRef<string | null>(documentUploadedAt);
  const hasSeededWelcomeRef = useRef(false);
  const lastShownReviewSignatureRef = useRef<string>('');

  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsRequestSeqRef = useRef(0);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  // Always inspect live form state in real time!
  const inspected = useMemo(
    () => inspectRegistrationProgress(formSnapshot, skippedEmail),
    [formSnapshot, skippedEmail]
  );
  const stageInfo = STAGE_CONFIG[inspected.activeStage] || STAGE_CONFIG.general;
  const progressPct = Math.round(
    (inspected.completedStepsCount / Math.max(1, inspected.totalStepsCount)) * 100
  );

  const stopSpeaking = useCallback(() => {
    ttsRequestSeqRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    const audioEl = ttsAudioRef.current;
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
      } catch {
        // Ignore pause errors
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel errors
      }
    }
    setTtsLoadingId(null);
    setSpeakingMessageId(null);
  }, []);

  const fallbackBrowserSpeak = useCallback(
    (cleanText: string, messageId: string, requestSeq: number) => {
      if (ttsRequestSeqRef.current !== requestSeq) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTtsLoadingId(null);
        setSpeakingMessageId(null);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = 'pt-BR';
        utterance.rate = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const ptVoice =
          voices.find((v) => v.lang.toLowerCase() === 'pt-br') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptVoice) utterance.voice = ptVoice;

        utterance.onend = () => {
          if (ttsRequestSeqRef.current === requestSeq) setSpeakingMessageId(null);
        };
        utterance.onerror = () => {
          if (ttsRequestSeqRef.current === requestSeq) setSpeakingMessageId(null);
        };

        setTtsLoadingId(null);
        setSpeakingMessageId(messageId);
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.error('[assistant-tts] Fallback speechSynthesis falhou:', err);
        setTtsLoadingId(null);
        setSpeakingMessageId(null);
      }
    },
    []
  );

  const playAudioUrl = useCallback(
    async (
      url: string,
      cleanText: string,
      messageId: string,
      requestSeq: number,
      isAutoPlay: boolean
    ) => {
      if (ttsRequestSeqRef.current !== requestSeq) return;
      let audioEl = ttsAudioRef.current;
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.preload = 'auto';
        audioEl.setAttribute('playsinline', 'true');
        ttsAudioRef.current = audioEl;
      }

      audioEl.onended = () => {
        if (ttsRequestSeqRef.current === requestSeq) setSpeakingMessageId(null);
      };
      audioEl.onerror = () => {
        if (ttsRequestSeqRef.current === requestSeq) {
          console.error('[assistant-tts] Erro ao reproduzir WAV neural; usando voz local pt-BR.');
          fallbackBrowserSpeak(cleanText, messageId, requestSeq);
        }
      };

      audioEl.src = url;
      setTtsLoadingId(null);
      setTtsAutoplayHintId(null);

      try {
        await audioEl.play();
        if (ttsRequestSeqRef.current === requestSeq) {
          setSpeakingMessageId(messageId);
        }
      } catch (err: unknown) {
        if (ttsRequestSeqRef.current !== requestSeq) return;
        setSpeakingMessageId(null);
        const errName = err instanceof DOMException ? err.name : '';
        if (isAutoPlay || errName === 'NotAllowedError') {
          console.info('[assistant-tts] Autoplay bloqueado; aguardando toque em Ouvir resposta.');
          setTtsAutoplayHintId(messageId);
        } else {
          console.error('[assistant-tts] Falha ao tocar áudio neural; acionando fallback pt-BR:', err);
          fallbackBrowserSpeak(cleanText, messageId, requestSeq);
        }
      }
    },
    [fallbackBrowserSpeak]
  );

  const speakText = useCallback(
    async (text: string, messageId: string, force = false) => {
      if (!force && !isTtsEnabled) return;
      const clean = text.trim();
      if (!clean) return;

      stopSpeaking();
      const requestSeq = ttsRequestSeqRef.current;
      setTtsAutoplayHintId(null);

      const cachedUrl = ttsCacheRef.current.get(messageId);
      if (cachedUrl) {
        await playAudioUrl(cachedUrl, clean, messageId, requestSeq, !force);
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setTtsLoadingId(messageId);

      try {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean }),
          signal: controller.signal
        });

        let data: {
          mimeType?: string;
          data?: string;
          error?: string;
          code?: string;
          detail?: string;
        } = {};
        try {
          data = (await response.json()) as typeof data;
        } catch {
          data = {};
        }

        if (ttsRequestSeqRef.current !== requestSeq) return;

        if (!response.ok || !data.data) {
          console.error('[assistant-tts] API neural TTS falhou; usando fallback local pt-BR:', {
            status: response.status,
            code: data.code,
            error: data.error,
            detail: data.detail
          });
          // Silent seamless browser fallback — ZERO yellow banner!
          fallbackBrowserSpeak(clean, messageId, requestSeq);
          return;
        }

        const blobUrl = base64ToBlobUrl(data.data, data.mimeType || 'audio/wav');
        createdAudioUrlsRef.current.push(blobUrl);
        ttsCacheRef.current.set(messageId, blobUrl);

        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, ttsAudioUrl: blobUrl } : m))
        );

        await playAudioUrl(blobUrl, clean, messageId, requestSeq, !force);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (ttsRequestSeqRef.current !== requestSeq) return;
        console.error('[assistant-tts] Erro de rede no TTS neural; usando fallback local pt-BR:', err);
        // Silent seamless browser fallback — ZERO yellow banner!
        fallbackBrowserSpeak(clean, messageId, requestSeq);
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
      }
    },
    [isTtsEnabled, stopSpeaking, playAudioUrl, fallbackBrowserSpeak]
  );

  const addAssistantMessage = useCallback(
    (msg: Omit<ChatMessage, 'role'>, autoSpeak = true) => {
      const fullMsg: ChatMessage = { ...msg, role: 'model' };
      setMessages((prev) => [...prev, fullMsg]);
      if (autoSpeak) {
        void speakText(fullMsg.text, fullMsg.id, false);
      }
    },
    [speakText]
  );

  const pushNextStepOrReview = useCallback(
    (
      snapshot: FormSnapshot,
      effectiveSkipEmail: boolean,
      prefixText: string,
      options?: {
        filledItems?: Array<{ label: string; value: string }>;
        targetStage?: AssistantStage;
        isSuccessNotice?: boolean;
        autoSpeak?: boolean;
      }
    ) => {
      const nextInspected = inspectRegistrationProgress(snapshot, effectiveSkipEmail);
      const cleanPrefix = prefixText.trim();

      if (nextInspected.isReadyToSubmit) {
        const reviewSig = JSON.stringify(formatFinalReviewSummary(snapshot));
        lastShownReviewSignatureRef.current = reviewSig;
        const reviewQuestion =
          'Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?';
        const combined = cleanPrefix
          ? cleanPrefix.toLowerCase().includes('está tudo certo')
            ? cleanPrefix
            : `${cleanPrefix}\n\n${reviewQuestion}`
          : reviewQuestion;

        addAssistantMessage(
          {
            id: `rev-${Date.now()}`,
            text: combined,
            filledItems: options?.filledItems,
            targetStage: options?.targetStage,
            isReviewCard: true,
            isSuccessNotice: true
          },
          options?.autoSpeak ?? true
        );
        return;
      }

      const nextStep = nextInspected.nextPending;
      let combinedText = cleanPrefix;
      if (nextStep) {
        const prefixLower = cleanPrefix.toLowerCase();
        const promptCore = nextStep.prompt.toLowerCase().slice(0, 24);
        const alreadyAsksNext =
          prefixLower.includes(promptCore) ||
          (nextStep.key === 'fullName' && prefixLower.includes('nome completo')) ||
          (nextStep.key === 'cpf' && prefixLower.includes('cpf')) ||
          (nextStep.key === 'phone' && (prefixLower.includes('telefone') || prefixLower.includes('whatsapp'))) ||
          (nextStep.key === 'email' && prefixLower.includes('e-mail')) ||
          (nextStep.key === 'cep' && prefixLower.includes('cep')) ||
          (nextStep.key === 'number' && prefixLower.includes('número')) ||
          (nextStep.key === 'profession' && prefixLower.includes('profissão')) ||
          (nextStep.key === 'monthlyIncome' && prefixLower.includes('renda')) ||
          (nextStep.key === 'requestedAmount' && prefixLower.includes('valor')) ||
          (nextStep.key === 'pixKey' && prefixLower.includes('pix')) ||
          (nextStep.key === 'confirmSameHolder' && prefixLower.includes('titular')) ||
          (nextStep.key === 'document' && prefixLower.includes('documento')) ||
          (nextStep.key === 'liveness' && prefixLower.includes('facial')) ||
          (nextStep.key === 'confirmTerms' && prefixLower.includes('termo'));

        if (!alreadyAsksNext) {
          combinedText = cleanPrefix ? `${cleanPrefix}\n\n${nextStep.prompt}` : nextStep.prompt;
        }
      }

      addAssistantMessage(
        {
          id: `m-${Date.now()}`,
          text: combinedText,
          filledItems: options?.filledItems,
          targetStage: options?.targetStage,
          action: nextStep?.action,
          isSuccessNotice: options?.isSuccessNotice
        },
        options?.autoSpeak ?? true
      );
    },
    [addAssistantMessage]
  );

  // Seed live state-aware welcome message on first open (reading EVERY already-filled field!)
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
        isSuccessNotice: inspected.isReadyToSubmit
      }
    ]);
  }, [isOpen, messages.length, inspected, formSnapshot]);

  // If user finishes the last missing field directly on the page while chat is open, show final review card automatically!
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
        text: 'Perfeito! Agora todas as etapas obrigatórias estão completas. Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?',
        isReviewCard: true,
        isSuccessNotice: true
      });
    }
  }, [isOpen, isLoading, isLivenessEmbeddedOpen, inspected.isReadyToSubmit, formSnapshot, addAssistantMessage]);

  const releaseRecordingResources = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  useEffect(() => {
    const urls = createdAudioUrlsRef.current;
    return () => {
      releaseRecordingResources();
      stopSpeaking();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [releaseRecordingResources, stopSpeaking]);

  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelRecordingRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          releaseRecordingResources();
        }
      }
    }
  }, [isOpen, stopSpeaking, releaseRecordingResources]);

  useEffect(() => {
    if (isOpen && !isLivenessEmbeddedOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [
    isOpen,
    isLivenessEmbeddedOpen,
    messages.length,
    isLoading,
    showDocChoices,
    showCorrectionMenu,
    isLocating
  ]);

  // Announce document upload completion and immediately advance to the real next pending step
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

  const processServerResponse = useCallback(
    async (
      data: {
        answer?: string;
        transcript?: string;
        fields?: ExtractedRegistrationFields;
        suggestedAction?: AssistantAction;
      },
      userMessageId?: string,
      fallbackText?: string
    ) => {
      if (data.transcript && userMessageId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === userMessageId ? { ...m, transcript: data.transcript } : m))
        );
      }

      let effectiveSkipEmail = skippedEmail;
      if (data.fields?.skipEmail) {
        effectiveSkipEmail = true;
        setSkippedEmail(true);
      }

      const hasFields = Boolean(data.fields && Object.keys(data.fields).length > 0);
      if (hasFields && data.fields) {
        const applied = await onAutofillFields(data.fields);
        const replyBase = (
          data.answer ||
          (applied.cepFound
            ? 'Encontrei seu endereço pelo CEP e já preenchi no formulário!'
            : 'Perfeito! Já preenchi estes dados no formulário para você conferir.')
        ).trim();

        const cepNote = applied.cepLookupFailed
          ? ' (Não encontrei esse CEP automaticamente — se puder, informe sua rua, bairro e cidade.)'
          : '';

        pushNextStepOrReview(
          applied.updatedSnapshot,
          effectiveSkipEmail,
          `${replyBase}${cepNote}`,
          {
            filledItems: applied.filledSummary.length > 0 ? applied.filledSummary : undefined,
            targetStage: applied.targetStage || undefined
          }
        );
        return;
      }

      // No structured fields extracted: still read current real state before replying!
      const liveInspected = inspectRegistrationProgress(formSnapshot, effectiveSkipEmail);
      const inferredAction =
        data.suggestedAction ||
        inferContextualAction(data.transcript || fallbackText || '', liveInspected.activeStage) ||
        liveInspected.nextPending?.action;

      if (liveInspected.isReadyToSubmit && !data.suggestedAction) {
        pushNextStepOrReview(formSnapshot, effectiveSkipEmail, data.answer || '');
        return;
      }

      addAssistantMessage({
        id: `m-${Date.now()}`,
        text: (data.answer || liveInspected.nextPending?.prompt || '').trim(),
        action: inferredAction
      });
    },
    [skippedEmail, onAutofillFields, formSnapshot, pushNextStepOrReview, addAssistantMessage]
  );

  const sendAudioBlob = useCallback(
    async (blob: Blob, rawDurationSec: number, recorderMime: string) => {
      const normalizedMime = normalizeClientAudioMime(blob.type || recorderMime);
      const displayDurationSec = Math.max(1, Math.round(rawDurationSec));

      console.info('[assistant-audio] Enviando áudio capturado:', {
        blobType: blob.type,
        recorderMime,
        normalizedMime,
        sizeBytes: blob.size,
        durationSec: Number(rawDurationSec.toFixed(2))
      });

      if (blob.size === 0 || (rawDurationSec < 0.35 && blob.size < 64)) {
        console.error('[assistant-audio] Áudio realmente vazio ou instantâneo:', {
          sizeBytes: blob.size,
          durationSec: Number(rawDurationSec.toFixed(2))
        });
        setVoiceNotice(
          'Não consegui captar nenhum áudio. Toque no microfone, fale sua mensagem e depois toque em Enviar áudio.'
        );
        return;
      }

      const playableBlob =
        blob.type && blob.type.trim() ? blob : new Blob([blob], { type: normalizedMime });
      const audioUrl = URL.createObjectURL(playableBlob);
      createdAudioUrlsRef.current.push(audioUrl);
      const userMsgId = `ua-${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: 'user',
          text: 'Áudio enviado',
          audioUrl,
          durationSec: displayDurationSec
        }
      ]);
      setIsLoading(true);
      setErrorMsg(null);
      setVoiceNotice(null);
      setShowCorrectionMenu(false);

      try {
        const base64Data = await blobToBase64(playableBlob);
        if (!base64Data) {
          console.error('[assistant-audio] Base64 vazio após leitura do Blob.');
          setVoiceNotice('O arquivo de áudio ficou vazio. Tente gravar novamente ou digite abaixo.');
          return;
        }

        const liveContext = buildAssistantFormContext(formSnapshot, skippedEmail);
        const response = await fetch('/api/registration-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audio: {
              mimeType: normalizedMime,
              data: base64Data
            },
            stage: liveContext.activeStage,
            completedCount: liveContext.completedStepsCount,
            formContext: liveContext,
            history: messages.slice(-6).map((m) => ({
              role: m.role,
              text: m.transcript || m.text
            }))
          })
        });

        let data: {
          answer?: string;
          transcript?: string;
          fields?: ExtractedRegistrationFields;
          suggestedAction?: AssistantAction;
          error?: string;
          code?: string;
          detail?: string;
        } = {};
        try {
          data = (await response.json()) as typeof data;
        } catch {
          data = {};
        }

        if (!response.ok || (!data.answer && !data.fields && !data.transcript)) {
          console.error('[assistant-audio] Erro real da API de áudio:', {
            status: response.status,
            code: data.code,
            error: data.error,
            detail: data.detail,
            normalizedMime,
            sizeBytes: playableBlob.size
          });
          setErrorMsg(data.error || `Erro ao processar áudio (HTTP ${response.status}).`);
          return;
        }

        await processServerResponse(data, userMsgId);
      } catch (err: unknown) {
        console.error('[assistant-audio] Falha de conexão ao enviar áudio:', err);
        setErrorMsg(
          err instanceof Error
            ? `Falha de conexão ao enviar áudio: ${err.message}`
            : 'Falha de conexão ao enviar áudio.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [formSnapshot, skippedEmail, messages, processServerResponse]
  );

  const startRecording = async () => {
    setErrorMsg(null);
    setVoiceNotice(null);
    stopSpeaking();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceNotice(
        'Seu aparelho não permite gravar áudio por aqui. Você pode digitar ou usar o microfone do teclado.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      } catch (constraintErr) {
        console.info('[assistant-audio] Fallback getUserMedia({ audio: true }):', constraintErr);
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      const preferredMime = pickPreferredAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      } catch (mimeErr) {
        console.info('[assistant-audio] Fallback MediaRecorder sem mimeType:', mimeErr);
        recorder = new MediaRecorder(stream);
      }

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      recordStartMsRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        console.error('[assistant-audio] Erro no MediaRecorder:', event);
        releaseRecordingResources();
        setVoiceNotice('Ocorreu um problema na gravação. Tente novamente ou digite sua mensagem.');
      };

      recorder.onstop = () => {
        const wasCanceled = cancelRecordingRef.current;
        const rawDurationSec = (Date.now() - recordStartMsRef.current) / 1000;
        const resolvedMime = recorder.mimeType || preferredMime || '';

        const finalize = () => {
          const chunks = audioChunksRef.current.slice();
          audioChunksRef.current = [];
          const firstChunkType = chunks.find((c) => c.type)?.type || '';
          const finalMime =
            resolvedMime || firstChunkType || (isAppleWebKit() ? 'audio/mp4' : 'audio/webm');
          const blob = new Blob(chunks, { type: finalMime });

          releaseRecordingResources();
          if (!wasCanceled) {
            void sendAudioBlob(blob, rawDurationSec, finalMime);
          }
        };

        if (audioChunksRef.current.length === 0 && !wasCanceled) {
          window.setTimeout(finalize, 120);
        } else {
          finalize();
        }
      };

      if (isAppleWebKit()) {
        recorder.start();
      } else {
        recorder.start(1000);
      }

      setIsRecording(true);
      setRecordingSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_RECORD_SECONDS && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 300);
    } catch (err: unknown) {
      console.error('[assistant-audio] Falha ao iniciar gravação:', err);
      releaseRecordingResources();
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setVoiceNotice(
        isDenied
          ? 'Permita o acesso ao microfone no navegador para gravar sua voz, ou digite sua mensagem.'
          : 'Não foi possível abrir o microfone agora. Você pode digitar normalmente.'
      );
    }
  };

  const finishRecordingAndSend = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      cancelRecordingRef.current = false;
      try {
        if (recorder.state === 'recording' && typeof recorder.requestData === 'function' && !isAppleWebKit()) {
          recorder.requestData();
        }
      } catch {
        // Ignore browsers that throw on requestData before stop
      }
      recorder.stop();
    }
  };

  const cancelRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      cancelRecordingRef.current = true;
      recorder.stop();
    } else {
      releaseRecordingResources();
    }
  };

  const handleUseLocation = async () => {
    if (isLocating) return;
    setErrorMsg(null);
    setVoiceNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      addAssistantMessage({
        id: `loc-nosup-${Date.now()}`,
        text: 'Este navegador não disponibilizou a localização automática (comum em alguns links abertos no WhatsApp). Sem problema! Me diga sua rua, bairro e cidade que eu preencho manualmente para você.'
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

      const data = (await response.json()) as {
        cep?: string;
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
        error?: string;
      };

      if (!response.ok) {
        console.error('[assistant-geo] Erro ao converter coordenadas:', response.status, data.error);
        addAssistantMessage({
          id: `loc-fail-${Date.now()}`,
          text: `${data.error || 'Não consegui consultar o endereço pela localização agora.'} Sem problema! Me diga sua rua, bairro e cidade que eu preencho para você e busco o CEP.`
        });
        return;
      }

      const foundFields: ExtractedRegistrationFields = {};
      if (data.cep) foundFields.cep = data.cep;
      if (data.street) foundFields.street = data.street;
      if (data.neighborhood) foundFields.neighborhood = data.neighborhood;
      if (data.city) foundFields.city = data.city;
      if (data.state) foundFields.state = data.state;

      const summary = formatFilledFieldsSummary(foundFields);
      if (summary.length === 0) {
        addAssistantMessage({
          id: `loc-empty-${Date.now()}`,
          text: 'Não encontrei um endereço completo neste ponto. Me diga sua rua, bairro e cidade que eu preencho manualmente para você!'
        });
        return;
      }

      const applied = await onAutofillFields(foundFields);
      pushNextStepOrReview(
        applied.updatedSnapshot,
        skippedEmail,
        'Encontrei seu endereço pela localização e já preenchi no formulário!',
        {
          filledItems: applied.filledSummary,
          targetStage: 'address',
          isSuccessNotice: true
        }
      );
    } catch (err: unknown) {
      const geoErr = err as { code?: number; message?: string };
      console.error('[assistant-geo] Falha de geolocalização:', geoErr?.code, geoErr?.message);
      const reason =
        geoErr?.code === 1
          ? 'O acesso ao GPS foi bloqueado pelo navegador ou WhatsApp.'
          : geoErr?.code === 3
          ? 'A busca pelo GPS demorou demais para responder.'
          : 'Não foi possível obter sua localização agora.';
      addAssistantMessage({
        id: `loc-catch-${Date.now()}`,
        text: `${reason} Sem problema! Me diga ou fale sua rua, bairro e cidade que eu preencho manualmente e busco o CEP automaticamente.`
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

    stopSpeaking();
    setErrorMsg(null);
    setVoiceNotice(null);
    setInputValue('');
    setShowDocChoices(false);
    setShowCorrectionMenu(false);

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question.slice(0, 600)
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const liveContext = buildAssistantFormContext(formSnapshot, skippedEmail);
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
            text: m.transcript || m.text
          }))
        })
      });

      let data: {
        answer?: string;
        fields?: ExtractedRegistrationFields;
        suggestedAction?: AssistantAction;
        error?: string;
        code?: string;
        detail?: string;
      } = {};
      try {
        data = (await response.json()) as typeof data;
      } catch {
        data = {};
      }

      if (!response.ok || (!data.answer && !data.fields && !data.suggestedAction)) {
        console.error('[assistant-chat] Erro real da API:', {
          status: response.status,
          code: data.code,
          error: data.error,
          detail: data.detail
        });
        setErrorMsg(data.error || `Falha na resposta da IA (HTTP ${response.status}).`);
        const guided = getGuidedFallbackResponse(question, inspected);
        addAssistantMessage(
          {
            id: `m-fb-${Date.now()}`,
            text: guided.text,
            action: guided.action
          },
          false
        );
        return;
      }

      await processServerResponse(data, undefined, question);
    } catch (err: unknown) {
      console.error('[assistant-chat] Erro de rede ao consultar assistente:', err);
      setErrorMsg(
        err instanceof Error
          ? `Falha de conexão com o assistente: ${err.message}`
          : 'Falha de conexão com o assistente.'
      );
      const guided = getGuidedFallbackResponse(question, inspected);
      addAssistantMessage(
        {
          id: `m-fb-${Date.now()}`,
          text: guided.text,
          action: guided.action
        },
        false
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: AssistantAction) => {
    setErrorMsg(null);
    setVoiceNotice(null);
    if (action === 'use_location') {
      void handleUseLocation();
      return;
    }
    if (action === 'start_liveness') {
      stopSpeaking();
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
    setErrorMsg(null);
    const ok = await onSubmitRegistration();
    if (ok) {
      stopSpeaking();
      onOpenChange(false);
    } else {
      setErrorMsg('Confira se todos os campos obrigatórios do formulário estão válidos antes de enviar.');
    }
  };

  const handleClearChat = () => {
    stopSpeaking();
    cancelRecording();
    createdAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    createdAudioUrlsRef.current = [];
    ttsCacheRef.current.clear();
    setTtsAutoplayHintId(null);
    setShowDocChoices(false);
    setShowCorrectionMenu(false);
    setErrorMsg(null);
    setVoiceNotice(null);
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
        isSuccessNotice: inspected.isReadyToSubmit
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

  return (
    <>
      {/* Discreet Floating Trigger (matches dark registration screen) */}
      {!isOpen && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Abrir ajuda do cadastro"
            className="group flex items-center gap-2 rounded-full bg-white text-slate-900 hover:bg-zinc-100 border border-white/80 px-4 py-3 text-sm font-semibold shadow-[0_12px_34px_rgba(0,0,0,0.55)] transition-all active:scale-[0.97]"
          >
            <HelpCircle className="w-4.5 h-4.5 text-slate-900 shrink-0" />
            <span>Ajuda</span>
          </button>
        </div>
      )}

      {/* Large, Welcoming, High-Contrast Light Modal */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px]"
            onClick={() => {
              setIsLivenessEmbeddedOpen(false);
              onOpenChange(false);
            }}
          />

          <aside
            aria-label="Assistente de Cadastro"
            className={cn(
              'fixed z-50',
              'inset-x-2.5 bottom-2.5 top-[4dvh]',
              'sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[470px] sm:h-[min(86dvh,760px)]',
              'rounded-3xl bg-[#F7F8FA] text-slate-900 border border-slate-200',
              'shadow-[0_28px_80px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden'
            )}
          >
            {/* Header with REAL first-pending stage */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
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
                    <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <HelpCircle className="w-5 h-5" />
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
                      onClick={handleClearChat}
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

              {!isLivenessEmbeddedOpen && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isTtsEnabled) {
                          stopSpeaking();
                          setIsTtsEnabled(false);
                        } else {
                          setIsTtsEnabled(true);
                        }
                      }}
                      className={cn(
                        'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                        isTtsEnabled
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      )}
                    >
                      {isTtsEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <span>Áudio da IA: {isTtsEnabled ? 'Ligado' : 'Desligado'}</span>
                    </button>

                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      {inspected.completedStepsCount}/{inspected.totalStepsCount} etapas
                    </span>
                  </div>

                  {/* Subtle progress bar aligned with live form state */}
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
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[#F7F8FA]">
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
                {/* Scrollable Guided Conversation */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
                  {/* Quick Context Shortcuts for Current Pending Stage */}
                  <div className="flex flex-wrap gap-1.5">
                    {stageInfo.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={isLoading || isLocating || isRecording}
                        onClick={() => void sendQuestion(suggestion)}
                        className="text-left px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 transition-colors disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>

                  {/* Conversation Messages */}
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex flex-col gap-2',
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      )}
                    >
                      {msg.role === 'user' && msg.audioUrl ? (
                        <div className="max-w-[92%] w-[280px] rounded-2xl rounded-br-md bg-slate-900 text-white p-3 space-y-2 shadow-sm">
                          <div className="flex items-center justify-between text-[11px] text-slate-300">
                            <span className="font-medium">Seu áudio</span>
                            {msg.durationSec ? (
                              <span className="tabular-nums">{formatDuration(msg.durationSec)}</span>
                            ) : null}
                          </div>
                          <audio
                            controls
                            playsInline
                            preload="metadata"
                            src={msg.audioUrl}
                            className="w-full h-9 rounded-lg"
                          />
                          {msg.transcript && (
                            <p className="text-xs text-slate-200 leading-snug pt-1 border-t border-white/15">
                              “{msg.transcript}”
                            </p>
                          )}
                        </div>
                      ) : (
                        <div
                          className={cn(
                            'max-w-[94%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words shadow-[0_1px_4px_rgba(15,23,42,0.05)]',
                            msg.role === 'user'
                              ? 'bg-slate-900 text-white font-medium rounded-br-md'
                              : msg.isSuccessNotice
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-bl-md'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                          )}
                        >
                          {msg.isSuccessNotice && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 inline-block mr-1.5 -mt-0.5" />
                          )}
                          <span>{msg.text}</span>

                          {msg.role === 'model' && (
                            <div className="mt-2 pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={ttsLoadingId === msg.id}
                                onClick={() => {
                                  if (speakingMessageId === msg.id) {
                                    stopSpeaking();
                                  } else {
                                    void speakText(msg.text, msg.id, true);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-60"
                              >
                                {ttsLoadingId === msg.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                {ttsLoadingId === msg.id
                                  ? 'Gerando voz...'
                                  : speakingMessageId === msg.id
                                  ? 'Parar áudio'
                                  : 'Ouvir resposta'}
                              </button>
                              {ttsAutoplayHintId === msg.id && speakingMessageId !== msg.id && (
                                <span className="text-[11px] text-slate-400">
                                  Toque para reproduzir
                                </span>
                              )}
                            </div>
                          )}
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
                                onClick={() => {
                                  onJumpToStage(msg.targetStage!);
                                  if (!window.matchMedia('(min-width: 640px)').matches) {
                                    onOpenChange(false);
                                  }
                                }}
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

                      {/* Final Review Summary Card ("Está tudo certo?") */}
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
                  ))}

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
                        Você também pode simplesmente digitar ou falar a correção aqui no chat.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CORRECTION_TARGETS.map((item) => (
                          <button
                            key={item.stage}
                            type="button"
                            onClick={() => {
                              setShowCorrectionMenu(false);
                              onJumpToStage(item.stage);
                              if (!window.matchMedia('(min-width: 640px)').matches) {
                                onOpenChange(false);
                              }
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
                          Como prefere enviar a frente do RG ou CNH?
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

                  {/* Unmasked Real Error Feedback (only for chat/audio API failures, never TTS fallback) */}
                  {errorMsg && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800 leading-relaxed break-words">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Bottom Input Bar with Real Audio Recording */}
                <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
                  {voiceNotice && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{voiceNotice}</span>
                    </div>
                  )}

                  {isRecording ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                        <span className="text-sm font-semibold text-red-900 tabular-nums">
                          Gravando {formatDuration(recordingSeconds)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={cancelRecording}
                          aria-label="Cancelar áudio"
                          className="p-2 rounded-xl bg-white border border-red-200 text-red-700 hover:bg-red-100 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={finishRecordingAndSend}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Enviar áudio
                        </button>
                      </div>
                    </div>
                  ) : (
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
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        placeholder="Escreva ou toque no microfone..."
                        maxLength={600}
                        disabled={isLoading}
                        className="flex-1 min-w-0 rounded-2xl bg-slate-100 border border-slate-200 focus:border-slate-500 focus:bg-white px-4 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-500 outline-none transition-colors disabled:opacity-60"
                      />

                      <button
                        type="button"
                        onClick={startRecording}
                        disabled={isLoading}
                        aria-label="Gravar áudio"
                        title="Gravar áudio"
                        className="p-3 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 transition-colors shrink-0 disabled:opacity-40"
                      >
                        <Mic className="w-5 h-5" />
                      </button>

                      <button
                        type="submit"
                        disabled={isLoading || !inputValue.trim()}
                        aria-label="Enviar mensagem"
                        className="p-3 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    </form>
                  )}

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 px-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                    <span>Suas fotos ficam protegidas. O cadastro passa por análise.</span>
                  </div>
                </div>
              </>
            )}
          </aside>
        </>
      )}
    </>
  );
};
