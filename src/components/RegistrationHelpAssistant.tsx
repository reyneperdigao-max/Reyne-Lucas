import React, { useState, useRef, useEffect, useCallback } from 'react';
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
  ArrowRight,
  ChevronLeft,
  Loader2,
  IdCard,
  Volume2,
  VolumeX,
  Trash2
} from 'lucide-react';
import { cn } from '../lib/utils';
import { LivenessCheck } from './LivenessCheck';
import { LivenessEvidence } from '../types/registration';
import {
  AssistantAction,
  AssistantStage,
  ExtractedRegistrationFields,
  formatFilledFieldsSummary,
  getGuidedFallbackResponse,
  getNextPendingStage,
  inferContextualAction,
  RegistrationCompletionStatus,
  STAGE_CONFIG
} from '../utils/registrationAssistantHelpers';

export type { AssistantStage, ExtractedRegistrationFields };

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
  showConfirmContinue?: boolean;
  isSuccessNotice?: boolean;
}

interface RegistrationHelpAssistantProps {
  stage: AssistantStage;
  completedCount: number;
  completionStatus: RegistrationCompletionStatus;
  livenessEvidence: LivenessEvidence | null;
  documentUploadedAt: string | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onAutofillFields: (fields: ExtractedRegistrationFields) => AssistantStage | null;
  onJumpToStage: (stage: AssistantStage) => void;
  onLivenessComplete: (evidence: LivenessEvidence) => void;
  onLivenessReset: () => void;
  onTriggerDocumentCamera: () => void;
  onTriggerDocumentFile: () => void;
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
    ? [
        'audio/mp4',
        'audio/aac',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg'
      ]
    : [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/mp4',
        'audio/aac'
      ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore browser quirks probing MIME types
    }
  }
  return '';
}

function normalizeClientAudioMime(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'video/mp4' || base === 'audio/m4a' || base === 'audio/x-m4a' || base === 'audio/mp4a-latm') {
    return 'audio/mp4';
  }
  if (base === 'video/webm' || base === 'audio/x-webm') {
    return 'audio/webm';
  }
  if (base === 'audio/x-wav' || base === 'audio/wave') {
    return 'audio/wav';
  }
  if (base === 'audio/mp3' || base === 'audio/x-mpeg') {
    return 'audio/mpeg';
  }
  if (base === 'audio/opus' || base === 'audio/x-ogg') {
    return 'audio/ogg';
  }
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
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export const RegistrationHelpAssistant: React.FC<RegistrationHelpAssistantProps> = ({
  stage,
  completedCount,
  completionStatus,
  livenessEvidence,
  documentUploadedAt,
  isOpen,
  onOpenChange,
  onAutofillFields,
  onJumpToStage,
  onLivenessComplete,
  onLivenessReset,
  onTriggerDocumentCamera,
  onTriggerDocumentFile
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isLivenessEmbeddedOpen, setIsLivenessEmbeddedOpen] = useState(false);
  const [showDocChoices, setShowDocChoices] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Neural voice-aloud (Gemini TTS) state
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

  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsRequestSeqRef = useRef(0);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  const stageInfo = STAGE_CONFIG[stage] || STAGE_CONFIG.general;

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
        // Ignore pause errors on detached media elements
      }
    }
    setTtsLoadingId(null);
    setSpeakingMessageId(null);
  }, []);

  const playAudioUrl = useCallback(
    async (url: string, messageId: string, requestSeq: number, isAutoPlay: boolean) => {
      if (ttsRequestSeqRef.current !== requestSeq) return;
      let audioEl = ttsAudioRef.current;
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.preload = 'auto';
        audioEl.setAttribute('playsinline', 'true');
        ttsAudioRef.current = audioEl;
      }

      audioEl.onended = () => {
        if (ttsRequestSeqRef.current === requestSeq) {
          setSpeakingMessageId(null);
        }
      };
      audioEl.onerror = () => {
        if (ttsRequestSeqRef.current === requestSeq) {
          console.error('[assistant-tts] Erro ao reproduzir áudio WAV gerado.');
          setSpeakingMessageId(null);
          setTtsLoadingId(null);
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
          console.info('[assistant-tts] Autoplay bloqueado pelo navegador; aguardando toque do usuário.');
          setTtsAutoplayHintId(messageId);
        } else {
          console.error('[assistant-tts] Falha ao tocar áudio:', err);
          setVoiceNotice('Não foi possível reproduzir o áudio agora. Toque novamente em "Ouvir resposta".');
        }
      }
    },
    []
  );

  const speakText = useCallback(
    async (text: string, messageId: string, force = false) => {
      if (!force && !isTtsEnabled) return;
      const clean = text.trim();
      if (!clean) return;

      stopSpeaking();
      const requestSeq = ttsRequestSeqRef.current;
      setTtsAutoplayHintId(null);

      // Replay immediately from cache if already generated for this message
      const cachedUrl = ttsCacheRef.current.get(messageId);
      if (cachedUrl) {
        await playAudioUrl(cachedUrl, messageId, requestSeq, !force);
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

        let data: { mimeType?: string; data?: string; error?: string; code?: string } = {};
        try {
          data = (await response.json()) as typeof data;
        } catch {
          data = {};
        }

        if (ttsRequestSeqRef.current !== requestSeq) return;

        if (!response.ok || !data.data) {
          console.error('[assistant-tts] Falha ao obter voz natural:', response.status, data.code, data.error);
          setTtsLoadingId(null);
          if (force) {
            setVoiceNotice('Não consegui gerar a voz agora. Tente tocar em "Ouvir resposta" em instantes.');
          }
          return;
        }

        const blobUrl = base64ToBlobUrl(data.data, data.mimeType || 'audio/wav');
        createdAudioUrlsRef.current.push(blobUrl);
        ttsCacheRef.current.set(messageId, blobUrl);

        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, ttsAudioUrl: blobUrl } : m))
        );

        await playAudioUrl(blobUrl, messageId, requestSeq, !force);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (ttsRequestSeqRef.current !== requestSeq) return;
        console.error('[assistant-tts] Erro de rede ao buscar voz natural:', err);
        setTtsLoadingId(null);
        if (force) {
          setVoiceNotice('Falha de conexão ao carregar o áudio. Tente novamente em instantes.');
        }
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
      }
    },
    [isTtsEnabled, stopSpeaking, playAudioUrl]
  );

  const addAssistantMessage = useCallback(
    (msg: Omit<ChatMessage, 'role'>) => {
      const fullMsg: ChatMessage = { ...msg, role: 'model' };
      setMessages((prev) => [...prev, fullMsg]);
      void speakText(fullMsg.text, fullMsg.id, false);
    },
    [speakText]
  );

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

  // Cleanup audio URLs, recording streams, and TTS on unmount
  useEffect(() => {
    const urls = createdAudioUrlsRef.current;
    return () => {
      releaseRecordingResources();
      stopSpeaking();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [releaseRecordingResources, stopSpeaking]);

  // Stop speech/recording when modal closes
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
  }, [isOpen, isLivenessEmbeddedOpen, messages.length, isLoading, showDocChoices, isLocating]);

  // Announce document upload completion inside the assistant when initiated from chat
  useEffect(() => {
    const prev = prevDocUploadedAtRef.current;
    prevDocUploadedAtRef.current = documentUploadedAt;
    if (documentUploadedAt && documentUploadedAt !== prev && awaitingDocFromChatRef.current) {
      awaitingDocFromChatRef.current = false;
      setShowDocChoices(false);
      addAssistantMessage({
        id: `doc-ok-${Date.now()}`,
        text: completionStatus.livenessDone
          ? 'Documento recebido com sucesso! Agora você já pode conferir o termo e finalizar.'
          : 'Documento recebido com sucesso! Agora vamos fazer a verificação facial rapidinho por aqui?',
        action: completionStatus.livenessDone ? undefined : 'start_liveness',
        showConfirmContinue: completionStatus.livenessDone,
        isSuccessNotice: true
      });
    }
  }, [documentUploadedAt, completionStatus.livenessDone, addAssistantMessage]);

  const processServerResponse = useCallback(
    (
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

      let filledItems: Array<{ label: string; value: string }> | undefined;
      let targetStage: AssistantStage | undefined;

      if (data.fields && Object.keys(data.fields).length > 0) {
        const appliedStage = onAutofillFields(data.fields);
        const summary = formatFilledFieldsSummary(data.fields);
        if (summary.length > 0) {
          filledItems = summary;
          targetStage = appliedStage || undefined;
        }
      }

      const action: AssistantAction | undefined =
        data.suggestedAction ||
        (!filledItems ? inferContextualAction(data.transcript || fallbackText || '', stage) : undefined);

      const defaultConfirmText = filledItems?.length
        ? 'Preenchi estes campos no seu cadastro! Confira se está tudo certo antes de continuar.'
        : action === 'use_location'
        ? 'Posso tentar buscar seu CEP e endereço automaticamente pela localização do aparelho.'
        : action === 'start_liveness'
        ? 'Podemos fazer a verificação facial agora mesmo aqui dentro!'
        : action === 'upload_document'
        ? 'Você pode enviar a foto da frente do RG ou CNH agora mesmo por aqui.'
        : '';

      addAssistantMessage({
        id: `m-${Date.now()}`,
        text: (data.answer || defaultConfirmText).trim(),
        filledItems,
        targetStage,
        action,
        showConfirmContinue: Boolean(filledItems && filledItems.length > 0)
      });
    },
    [onAutofillFields, stage, addAssistantMessage]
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

      try {
        const base64Data = await blobToBase64(playableBlob);

        if (!base64Data) {
          console.error('[assistant-audio] Base64 vazio após leitura do Blob.');
          setVoiceNotice('O arquivo de áudio ficou vazio. Tente gravar novamente ou digite abaixo.');
          return;
        }

        const response = await fetch('/api/registration-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audio: {
              mimeType: normalizedMime,
              data: base64Data
            },
            stage,
            completedCount,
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
        } = {};
        try {
          data = (await response.json()) as typeof data;
        } catch {
          data = {};
        }

        if (!response.ok || (!data.answer && !data.fields && !data.transcript)) {
          console.error('[assistant-audio] Erro na resposta do servidor:', {
            status: response.status,
            code: data.code,
            error: data.error,
            normalizedMime,
            sizeBytes: playableBlob.size
          });
          addAssistantMessage({
            id: `m-aerr-${Date.now()}`,
            text:
              data.error ||
              'Não consegui ouvir o áudio agora. Pode tentar falar mais perto do microfone ou escrever aqui mesmo.'
          });
          return;
        }

        processServerResponse(data, userMsgId);
      } catch (err: unknown) {
        console.error('[assistant-audio] Falha de conexão ao enviar áudio:', err);
        addAssistantMessage({
          id: `m-acatch-${Date.now()}`,
          text: 'Tive uma falha de conexão ao enviar seu áudio. Verifique sua internet ou digite sua mensagem abaixo.'
        });
      } finally {
        setIsLoading(false);
      }
    },
    [stage, completedCount, messages, processServerResponse, addAssistantMessage]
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
        console.info('[assistant-audio] Fallback para getUserMedia({ audio: true }):', constraintErr);
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      const preferredMime = pickPreferredAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      } catch (mimeErr) {
        console.info('[assistant-audio] Fallback para MediaRecorder sem mimeType:', mimeErr);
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
        setVoiceNotice('Ocorreu um problema na gravação. Tente gravar novamente ou digite sua mensagem.');
      };

      recorder.onstop = () => {
        const wasCanceled = cancelRecordingRef.current;
        const rawDurationSec = (Date.now() - recordStartMsRef.current) / 1000;
        const resolvedMime = recorder.mimeType || preferredMime || '';

        const finalize = () => {
          const chunks = audioChunksRef.current.slice();
          audioChunksRef.current = [];
          const totalBytes = chunks.reduce((sum, c) => sum + c.size, 0);
          const firstChunkType = chunks.find((c) => c.type)?.type || '';
          const finalMime = resolvedMime || firstChunkType || (isAppleWebKit() ? 'audio/mp4' : 'audio/webm');
          const blob = new Blob(chunks, { type: finalMime });

          console.info('[assistant-audio] Gravação finalizada:', {
            chunksCount: chunks.length,
            totalBytes,
            blobSize: blob.size,
            finalMime,
            durationSec: Number(rawDurationSec.toFixed(2)),
            wasCanceled
          });

          releaseRecordingResources();
          if (!wasCanceled) {
            void sendAudioBlob(blob, rawDurationSec, finalMime);
          }
        };

        // Some mobile browsers (iOS Safari / WhatsApp WebView) flush the final audio chunk a few ms after onstop fires
        if (audioChunksRef.current.length === 0 && !wasCanceled) {
          window.setTimeout(finalize, 120);
        } else {
          finalize();
        }
      };

      // Avoid short timeslices on iOS Safari / WebKit, which can fragment or drop MP4 audio frames
      if (isAppleWebKit()) {
        recorder.start();
      } else {
        recorder.start(1000);
      }

      console.info('[assistant-audio] Gravação iniciada:', {
        preferredMime,
        recorderMime: recorder.mimeType,
        appleWebKit: isAppleWebKit()
      });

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
        // Ignore browsers that throw on requestData right before stop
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
        text: 'Não deu para pegar a localização automática neste navegador. Sem problema! Fale ou digite sua rua, bairro, número e cidade que eu preencho para você e tento buscar o CEP automaticamente.'
      });
      return;
    }

    setIsLocating(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-loc-${Date.now()}`,
        role: 'user',
        text: 'Usar minha localização'
      }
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
        addAssistantMessage({
          id: `loc-fail-${Date.now()}`,
          text: 'Não consegui localizar o endereço automático agora. Fale ou digite sua rua, bairro, número e cidade que eu preencho tudo e busco o CEP para você!'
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
          text: 'Não encontrei seu endereço completo por aqui. Pode falar ou digitar sua rua, bairro, número e cidade que eu preencho na hora!'
        });
        return;
      }

      onAutofillFields(foundFields);
      addAssistantMessage({
        id: `loc-ok-${Date.now()}`,
        text: 'Encontrei este endereço e já preenchi no formulário! Agora é só falar ou digitar o número da casa (ou S/N) e algum complemento, se tiver.',
        filledItems: summary,
        targetStage: 'address',
        showConfirmContinue: true,
        isSuccessNotice: true
      });
    } catch {
      addAssistantMessage({
        id: `loc-catch-${Date.now()}`,
        text: 'Não deu para pegar a localização automática (pode estar bloqueada neste navegador). Sem problema! Fale ou digite sua rua, bairro, número e cidade que eu preencho na hora e busco o CEP automaticamente.'
      });
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirmAndContinue = () => {
    const nextStage = getNextPendingStage(completionStatus);
    onJumpToStage(nextStage);

    const nextTextMap: Partial<Record<AssistantStage, { text: string; action?: AssistantAction }>> = {
      address: {
        text: 'Certo! Agora estamos na etapa de Endereço. Pode tocar em Usar minha localização ou falar sua rua, bairro, número e cidade.',
        action: 'use_location'
      },
      profession: {
        text: 'Perfeito! Agora me diga ou grave um áudio contando qual é a sua profissão.'
      },
      income: {
        text: 'Ótimo! Qual é a sua renda mensal aproximada? Pode falar ou escrever o valor.'
      },
      document: {
        text: 'Agora falta apenas a foto da frente do seu RG ou CNH. Quer enviar agora por aqui?',
        action: 'upload_document'
      },
      liveness: {
        text: 'Chegamos na verificação facial! Vamos fazer rapidinho aqui dentro do assistente?',
        action: 'start_liveness'
      },
      terms: {
        text: 'Quase pronto! Confira seus dados no formulário, aceite o termo e toque em Enviar Cadastro para Análise.'
      }
    };

    const nextGuide = nextTextMap[nextStage];
    if (nextGuide) {
      addAssistantMessage({
        id: `next-${Date.now()}`,
        text: nextGuide.text,
        action: nextGuide.action
      });
    }

    if (nextStage === 'terms' && !window.matchMedia('(min-width: 640px)').matches) {
      onOpenChange(false);
    }
  };

  const handleEmbeddedLivenessComplete = (evidence: LivenessEvidence) => {
    onLivenessComplete(evidence);
    setIsLivenessEmbeddedOpen(false);

    const nextStage = getNextPendingStage({
      ...completionStatus,
      livenessDone: true
    });

    addAssistantMessage({
      id: `live-ok-${Date.now()}`,
      text:
        nextStage === 'document'
          ? 'Verificação facial concluída! Agora falta apenas enviar a foto da frente do seu RG ou CNH.'
          : nextStage === 'terms'
          ? 'Verificação facial concluída! Agora é só conferir os dados, aceitar o termo e enviar para análise.'
          : 'Verificação facial concluída! Vamos para a próxima etapa?',
      action: nextStage === 'document' ? 'upload_document' : undefined,
      showConfirmContinue: true,
      isSuccessNotice: true
    });
  };

  const replyWithGuidedFallback = (question: string) => {
    const guided = getGuidedFallbackResponse(question, stage);
    if (guided) {
      addAssistantMessage({
        id: `m-fb-${Date.now()}`,
        text: guided.text,
        action: guided.action
      });
      return;
    }
    addAssistantMessage({
      id: `m-fb-${Date.now()}`,
      text: 'Estou aqui com você! Fale ou escreva seus dados aqui, ou use os botões abaixo para avançar.',
      action: inferContextualAction(question, stage)
    });
  };

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    stopSpeaking();
    setErrorMsg(null);
    setVoiceNotice(null);
    setInputValue('');
    setShowDocChoices(false);

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question.slice(0, 600)
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const response = await fetch('/api/registration-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userMessage.text,
          stage,
          completedCount,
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
      } = {};
      try {
        data = (await response.json()) as typeof data;
      } catch {
        data = {};
      }

      if (!response.ok || (!data.answer && !data.fields && !data.suggestedAction)) {
        replyWithGuidedFallback(question);
        return;
      }

      processServerResponse(data, undefined, question);
    } catch {
      replyWithGuidedFallback(question);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: AssistantAction) => {
    setErrorMsg(null);
    setVoiceNotice(null);
    if (action === 'use_location') {
      handleUseLocation();
      return;
    }
    if (action === 'start_liveness') {
      stopSpeaking();
      setIsLivenessEmbeddedOpen(true);
      return;
    }
    if (action === 'upload_document') {
      setShowDocChoices(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(inputValue);
  };

  const handleClearChat = () => {
    stopSpeaking();
    cancelRecording();
    createdAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    createdAudioUrlsRef.current = [];
    ttsCacheRef.current.clear();
    setTtsAutoplayHintId(null);
    setMessages([]);
    setShowDocChoices(false);
    setErrorMsg(null);
    setVoiceNotice(null);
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
          {completionStatus.livenessDone ? 'Refazer verificação facial' : 'Vamos fazer agora'}
        </button>
      );
    }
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
  };

  const stagePrimaryAction: AssistantAction | undefined =
    stage === 'address' && !completionStatus.addressDone
      ? 'use_location'
      : stage === 'document' && !completionStatus.documentDone
      ? 'upload_document'
      : stage === 'liveness' && !completionStatus.livenessDone
      ? 'start_liveness'
      : undefined;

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
              'inset-x-2.5 bottom-2.5 top-[5dvh]',
              'sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[460px] sm:h-[min(84dvh,740px)]',
              'rounded-3xl bg-[#F7F8FA] text-slate-900 border border-slate-200',
              'shadow-[0_28px_80px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden'
            )}
          >
            {/* Light Executive Header */}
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
                        'Faça direto por aqui com segurança'
                      ) : (
                        <>
                          Etapa atual:{' '}
                          <span className="text-slate-900 font-semibold">{stageInfo.label}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isLivenessEmbeddedOpen && messages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearChat}
                      aria-label="Limpar conversa"
                      title="Limpar conversa"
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

              {/* Clear Audio Toggle in Header */}
              {!isLivenessEmbeddedOpen && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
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

                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    {completedCount}/9 etapas
                  </span>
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
                {/* Welcoming Scrollable Conversation */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
                  {/* Stage Welcome Card */}
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                    <p className="text-sm text-slate-800 leading-relaxed font-medium">
                      {stageInfo.greeting}
                    </p>
                    {stagePrimaryAction && (
                      <div className="pt-0.5">{renderActionButton(stagePrimaryAction)}</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {stageInfo.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={isLoading || isLocating || isRecording}
                          onClick={() => sendQuestion(suggestion)}
                          className="text-left px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-medium text-slate-800 transition-colors disabled:opacity-50"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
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
                      {/* User audio bubble */}
                      {msg.role === 'user' && msg.audioUrl ? (
                        <div className="max-w-[92%] w-[280px] rounded-2xl rounded-br-md bg-slate-900 text-white p-3 space-y-2 shadow-sm">
                          <div className="flex items-center justify-between text-[11px] text-slate-300">
                            <span className="font-medium">Seu áudio</span>
                            {msg.durationSec ? (
                              <span className="tabular-nums">
                                {formatDuration(msg.durationSec)}
                              </span>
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
                            'max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words shadow-[0_1px_4px_rgba(15,23,42,0.05)]',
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

                      {/* Autofill / Location Confirmation Card */}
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

                      {/* Real Action Buttons */}
                      {(msg.action || msg.showConfirmContinue) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {msg.action && renderActionButton(msg.action)}
                          {msg.showConfirmContinue && (
                            <button
                              type="button"
                              onClick={handleConfirmAndContinue}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-sm font-semibold text-slate-900 shadow-sm transition-colors"
                            >
                              Confirmar e continuar
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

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
                        <span>Entendendo sua mensagem...</span>
                      </div>
                    </div>
                  )}

                  {/* Error Feedback */}
                  {errorMsg && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800 leading-relaxed">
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
                    <form onSubmit={handleSubmit} className="flex items-center gap-2">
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
