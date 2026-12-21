import React, { useState, useRef, useEffect } from 'react';
import {
  HelpCircle,
  X,
  Send,
  ShieldCheck,
  AlertCircle,
  RotateCcw,
  Mic,
  MicOff,
  CheckCircle2,
  ArrowUpRight,
  MapPin,
  ScanFace,
  Camera,
  Upload,
  ArrowRight,
  ChevronLeft,
  Loader2,
  IdCard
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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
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

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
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
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseInputBeforeVoiceRef = useRef<string>('');
  const awaitingDocFromChatRef = useRef(false);
  const prevDocUploadedAtRef = useRef<string | null>(documentUploadedAt);

  const stageInfo = STAGE_CONFIG[stage] || STAGE_CONFIG.general;

  useEffect(() => {
    if (isOpen && !isLivenessEmbeddedOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => {
        if (window.matchMedia('(min-width: 640px)').matches) {
          inputRef.current?.focus();
        }
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, isLivenessEmbeddedOpen, messages.length, isLoading, showDocChoices]);

  // Announce document upload completion inside the assistant when initiated from chat
  useEffect(() => {
    const prev = prevDocUploadedAtRef.current;
    prevDocUploadedAtRef.current = documentUploadedAt;
    if (documentUploadedAt && documentUploadedAt !== prev && awaitingDocFromChatRef.current) {
      awaitingDocFromChatRef.current = false;
      setShowDocChoices(false);
      setMessages((current) => [
        ...current,
        {
          id: `doc-ok-${Date.now()}`,
          role: 'model',
          text: completionStatus.livenessDone
            ? 'Documento recebido com sucesso! Quer conferir o termo para finalizar?'
            : 'Documento recebido com sucesso! Agora vamos fazer a verificação facial rapidinho por aqui?',
          action: completionStatus.livenessDone ? undefined : 'start_liveness',
          showConfirmContinue: completionStatus.livenessDone,
          isSuccessNotice: true
        }
      ]);
    }
  }, [documentUploadedAt, completionStatus.livenessDone]);

  // Stop active voice recognition when panel closes or unmounts
  useEffect(() => {
    if (!isOpen && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setIsListening(false);
  };

  const toggleVoiceInput = () => {
    setVoiceNotice(null);
    setErrorMsg(null);

    if (isListening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(
        'Seu navegador não suporta ditado por voz. Você pode usar o microfone do teclado do celular.'
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'pt-BR';
      recognition.continuous = false;
      recognition.interimResults = true;
      baseInputBeforeVoiceRef.current = inputValue.trim();

      recognition.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalPart += text;
          } else {
            interimPart += text;
          }
        }
        const spoken = `${finalPart} ${interimPart}`.replace(/\s+/g, ' ').trim();
        const prefix = baseInputBeforeVoiceRef.current;
        setInputValue(prefix ? `${prefix} ${spoken}`.slice(0, 600) : spoken.slice(0, 600));
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNotice('Permita o uso do microfone no navegador para ditar sua dúvida ou dados.');
        } else if (event.error === 'no-speech') {
          setVoiceNotice('Não ouvi nenhuma fala. Toque no microfone e tente novamente.');
        } else if (event.error !== 'aborted') {
          setVoiceNotice('Não foi possível capturar o áudio agora. Você pode digitar normalmente.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('Não foi possível iniciar o microfone neste aparelho.');
    }
  };

  const handleUseLocation = async () => {
    if (isLocating) return;
    setErrorMsg(null);
    setVoiceNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMessages((prev) => [
        ...prev,
        {
          id: `loc-err-${Date.now()}`,
          role: 'model',
          text: 'Este aparelho não permite buscar a localização automaticamente. Você pode digitar sua rua, bairro e cidade aqui no chat que eu preencho para você.'
        }
      ]);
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
          timeout: 12000,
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
        setMessages((prev) => [
          ...prev,
          {
            id: `loc-fail-${Date.now()}`,
            role: 'model',
            text:
              data.error ||
              'Não consegui localizar o endereço agora. Diga sua rua, bairro e cidade por aqui que eu preencho para você.'
          }
        ]);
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
        setMessages((prev) => [
          ...prev,
          {
            id: `loc-empty-${Date.now()}`,
            role: 'model',
            text: 'Não encontrei detalhes suficientes neste ponto. Pode me dizer sua rua, bairro e cidade que eu preencho agora.'
          }
        ]);
        return;
      }

      onAutofillFields(foundFields);
      setMessages((prev) => [
        ...prev,
        {
          id: `loc-ok-${Date.now()}`,
          role: 'model',
          text: 'Encontrei este endereço pela sua localização e já preenchi no formulário! Agora é só informar o número da casa (ou S/N) e algum complemento, se houver.',
          filledItems: summary,
          targetStage: 'address',
          showConfirmContinue: true,
          isSuccessNotice: true
        }
      ]);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'number'
          ? err.code
          : 0;
      const friendly =
        code === 1
          ? 'A permissão de localização foi negada. Você pode liberar nas configurações do navegador ou me dizer sua rua, bairro e cidade aqui no chat.'
          : code === 3
          ? 'A localização demorou um pouco para responder. Tente novamente em um local aberto ou digite seu endereço aqui.'
          : 'Não foi possível obter sua localização agora. Você pode informar seu endereço por texto ou áudio aqui mesmo.';
      setMessages((prev) => [
        ...prev,
        {
          id: `loc-catch-${Date.now()}`,
          role: 'model',
          text: friendly,
          action: code === 1 ? undefined : 'use_location'
        }
      ]);
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirmAndContinue = () => {
    const nextStage = getNextPendingStage(completionStatus);
    onJumpToStage(nextStage);

    const nextTextMap: Partial<Record<AssistantStage, { text: string; action?: AssistantAction }>> = {
      address: {
        text: 'Certo! Agora estamos na etapa de Endereço. Se não souber o CEP, pode usar sua localização abaixo ou falar seu endereço.',
        action: 'use_location'
      },
      profession: {
        text: 'Perfeito! Agora me diga ou fale qual é a sua profissão para eu preencher para você.'
      },
      income: {
        text: 'Ótimo! Qual é a sua renda mensal aproximada? Pode digitar ou falar o valor aqui.'
      },
      document: {
        text: 'Agora falta enviar a foto apenas da frente do seu RG ou CNH. Quer enviar agora por aqui?',
        action: 'upload_document'
      },
      liveness: {
        text: 'Chegamos na verificação facial! Vamos fazer rapidinho aqui dentro do assistente?',
        action: 'start_liveness'
      },
      terms: {
        text: 'Quase pronto! Confira o resumo no formulário, marque o termo de concordância e toque em Enviar Cadastro para Análise.'
      }
    };

    const nextGuide = nextTextMap[nextStage];
    if (nextGuide) {
      setMessages((prev) => [
        ...prev,
        {
          id: `next-${Date.now()}`,
          role: 'model',
          text: nextGuide.text,
          action: nextGuide.action
        }
      ]);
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

    setMessages((prev) => [
      ...prev,
      {
        id: `live-ok-${Date.now()}`,
        role: 'model',
        text:
          nextStage === 'document'
            ? 'Verificação facial concluída! Agora falta apenas enviar a foto da frente do seu RG ou CNH.'
            : nextStage === 'terms'
            ? 'Verificação facial concluída! Agora é só conferir os dados, aceitar o termo e enviar o cadastro para análise.'
            : 'Verificação facial concluída! Vamos continuar para a próxima etapa pendente?',
        action: nextStage === 'document' ? 'upload_document' : undefined,
        showConfirmContinue: true,
        isSuccessNotice: true
      }
    ]);
  };

  const replyWithGuidedFallback = (question: string) => {
    const guided = getGuidedFallbackResponse(question, stage);
    if (guided) {
      setMessages((prev) => [
        ...prev,
        {
          id: `m-fb-${Date.now()}`,
          role: 'model',
          text: guided.text,
          action: guided.action
        }
      ]);
      return;
    }
    setMessages((prev) => [
      ...prev,
      {
        id: `m-fb-${Date.now()}`,
        role: 'model',
        text: 'Estou aqui com você! Você pode falar ou escrever seus dados aqui, ou usar os botões abaixo para avançar.',
        action: inferContextualAction(question, stage)
      }
    ]);
  };

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    if (isListening) stopListening();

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
            text: m.text
          }))
        })
      });

      let data: {
        answer?: string;
        fields?: ExtractedRegistrationFields;
        suggestedAction?: AssistantAction;
        error?: string;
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
        (!filledItems ? inferContextualAction(question, stage) : undefined);

      const defaultConfirmText = filledItems?.length
        ? 'Preenchi estes campos automaticamente. Confira se está tudo certo antes de avançar.'
        : action === 'use_location'
        ? 'Posso usar a localização do seu aparelho para preencher seu CEP e endereço automaticamente.'
        : action === 'start_liveness'
        ? 'Podemos fazer a verificação facial agora mesmo por aqui!'
        : action === 'upload_document'
        ? 'Você pode enviar a foto da frente do RG ou CNH agora mesmo por aqui.'
        : '';

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: (data.answer || defaultConfirmText).trim(),
          filledItems,
          targetStage,
          action,
          showConfirmContinue: Boolean(filledItems && filledItems.length > 0)
        }
      ]);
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
    if (isListening) stopListening();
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
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 shrink-0" />
          )}
          {isLocating ? 'Buscando endereço...' : 'Usar minha localização'}
        </button>
      );
    }
    if (action === 'start_liveness') {
      return (
        <button
          type="button"
          onClick={() => handleActionClick('start_liveness')}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
        >
          <ScanFace className="w-3.5 h-3.5 shrink-0" />
          {completionStatus.livenessDone ? 'Refazer verificação facial' : 'Vamos fazer agora'}
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => handleActionClick('upload_document')}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
      >
        <IdCard className="w-3.5 h-3.5 shrink-0" />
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
      {/* Discreet Floating Trigger (never covers primary form buttons) */}
      {!isOpen && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Abrir ajuda do cadastro"
            className="group flex items-center gap-2 rounded-full bg-[#11141B]/95 backdrop-blur-md border border-white/[0.18] hover:border-white/40 hover:bg-[#171B24] px-3.5 py-2.5 text-xs font-medium text-zinc-100 shadow-[0_10px_30px_rgba(0,0,0,0.65)] transition-all active:scale-[0.98]"
          >
            <HelpCircle className="w-4 h-4 text-zinc-200 group-hover:text-white shrink-0" />
            <span>Ajuda</span>
          </button>
        </div>
      )}

      {/* Interactive Guided Agent Panel */}
      {isOpen && (
        <aside
          aria-label="Assistente de Ajuda"
          className={cn(
            'fixed z-50 bottom-4 right-4 sm:bottom-6 sm:right-6',
            'w-[calc(100vw-2rem)] sm:w-[400px]',
            isLivenessEmbeddedOpen ? 'max-h-[86dvh]' : 'max-h-[78dvh]',
            'rounded-2xl bg-[#0C0F14]/98 backdrop-blur-xl border border-white/[0.16]',
            'shadow-[0_24px_64px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden'
          )}
        >
          {/* Header with Real Scroll-Synced Stage */}
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-white/[0.02]">
            <div className="flex items-center gap-2.5 min-w-0">
              {isLivenessEmbeddedOpen ? (
                <button
                  type="button"
                  onClick={() => setIsLivenessEmbeddedOpen(false)}
                  aria-label="Voltar para a conversa"
                  className="p-1.5 -ml-1 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              ) : (
                <div className="w-7 h-7 rounded-lg bg-white/[0.07] border border-white/[0.14] flex items-center justify-center text-white shrink-0">
                  <HelpCircle className="w-3.5 h-3.5" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-white leading-tight truncate">
                  {isLivenessEmbeddedOpen ? 'Verificação facial' : 'Assistente de Cadastro'}
                </h3>
                <p className="text-[11px] text-zinc-400 leading-tight truncate mt-0.5">
                  {isLivenessEmbeddedOpen ? (
                    'Faça direto por aqui'
                  ) : (
                    <>
                      Etapa atual:{' '}
                      <span className="text-white font-medium">{stageInfo.label}</span>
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
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsLivenessEmbeddedOpen(false);
                  onOpenChange(false);
                }}
                aria-label="Fechar ajuda"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Embedded Real Liveness Check inside the Assistant Window */}
          {isLivenessEmbeddedOpen ? (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              <LivenessCheck
                evidence={livenessEvidence}
                onComplete={handleEmbeddedLivenessComplete}
                onReset={onLivenessReset}
              />
            </div>
          ) : (
            <>
              {/* Conversation & Interactive Actions */}
              <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 min-h-[210px]">
                {/* Current Stage Welcome, Action Shortcut & Quick Questions */}
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.09] p-3 space-y-2.5">
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    {stageInfo.greeting}
                  </p>
                  {stagePrimaryAction && (
                    <div className="pt-0.5">{renderActionButton(stagePrimaryAction)}</div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {stageInfo.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={isLoading || isLocating}
                        onClick={() => sendQuestion(suggestion)}
                        className="text-left px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.12] hover:border-white/30 text-[11px] font-medium text-zinc-200 hover:text-white transition-colors disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chat Messages */}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex flex-col gap-1.5',
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-line break-words',
                        msg.role === 'user'
                          ? 'bg-white text-black font-medium'
                          : msg.isSuccessNotice
                          ? 'bg-white/[0.06] border border-emerald-400/25 text-zinc-100'
                          : 'bg-white/[0.05] border border-white/[0.1] text-zinc-100'
                      )}
                    >
                      {msg.isSuccessNotice && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 inline-block mr-1.5 -mt-0.5" />
                      )}
                      {msg.text}
                    </div>

                    {/* Autofill / Location Confirmation Card */}
                    {msg.filledItems && msg.filledItems.length > 0 && (
                      <div className="w-[94%] rounded-xl bg-white/[0.04] border border-white/[0.16] p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
                              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap"
                            >
                              Conferir
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1 border-t border-white/[0.08] pt-2">
                          {msg.filledItems.map((item) => (
                            <div
                              key={`${item.label}-${item.value}`}
                              className="flex items-baseline justify-between gap-3 text-[11px]"
                            >
                              <span className="text-zinc-400 shrink-0">{item.label}</span>
                              <span className="text-zinc-100 font-medium text-right break-words">
                                {item.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Inline Real Interactive Action Button */}
                    {(msg.action || msg.showConfirmContinue) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {msg.action && renderActionButton(msg.action)}
                        {msg.showConfirmContinue && (
                          <button
                            type="button"
                            onClick={handleConfirmAndContinue}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.18] text-xs font-medium text-white transition-colors"
                          >
                            Confirmar e continuar
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {/* Inline Document Upload Choice Card */}
                {showDocChoices && (
                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.16] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        Escolha como enviar a frente do RG ou CNH:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDocChoices(false)}
                        aria-label="Fechar opções de envio"
                        className="text-zinc-500 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          awaitingDocFromChatRef.current = true;
                          onTriggerDocumentCamera();
                        }}
                        className="py-2.5 px-3 rounded-xl bg-white text-black hover:bg-zinc-200 text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        Fotografar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          awaitingDocFromChatRef.current = true;
                          onTriggerDocumentFile();
                        }}
                        className="py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.16] text-white text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        Arquivo
                      </button>
                    </div>
                  </div>
                )}

                {/* Loading Indicator */}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-xl px-3 py-2 bg-white/[0.05] border border-white/[0.1] flex items-center gap-2 text-xs text-zinc-400">
                      <span className="w-3.5 h-3.5 border-[1.5px] border-white/20 border-t-white rounded-full animate-spin" />
                      <span>Preparando resposta...</span>
                    </div>
                  </div>
                )}

                {/* Error Feedback */}
                {errorMsg && (
                  <div className="rounded-xl bg-red-500/[0.08] border border-red-400/30 px-3 py-2 flex items-start gap-2 text-[11px] text-red-300 leading-relaxed">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input, Voice Mic & Privacy Note */}
              <div className="p-3 border-t border-white/[0.08] bg-black/30 space-y-2">
                {(isListening || voiceNotice) && (
                  <div
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-[11px] flex items-center gap-2',
                      isListening
                        ? 'bg-white/[0.08] border border-white/[0.2] text-white'
                        : 'bg-white/[0.04] border border-white/[0.1] text-zinc-300'
                    )}
                  >
                    {isListening && (
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
                    )}
                    <span className="leading-snug">
                      {isListening
                        ? 'Ouvindo... fale sua dúvida ou seus dados e toque em enviar.'
                        : voiceNotice}
                    </span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={
                      isListening ? 'Captando sua voz...' : 'Pergunte ou dite seus dados...'
                    }
                    maxLength={600}
                    disabled={isLoading}
                    className="flex-1 min-w-0 rounded-xl bg-white/[0.04] border border-white/[0.12] focus:border-white/45 px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-500 outline-none transition-colors disabled:opacity-60"
                  />

                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={isLoading}
                    aria-label={isListening ? 'Parar gravação de voz' : 'Falar pelo microfone'}
                    title={isListening ? 'Parar gravação' : 'Falar pelo microfone'}
                    className={cn(
                      'p-2.5 rounded-xl border transition-colors shrink-0 disabled:opacity-40',
                      isListening
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.14] text-zinc-200 hover:text-white'
                    )}
                  >
                    {isListening ? (
                      <MicOff className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={isLoading || !inputValue.trim()}
                    aria-label="Enviar mensagem"
                    className="p-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-40 disabled:hover:bg-white transition-colors shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 leading-tight px-0.5">
                  <ShieldCheck className="w-3 h-3 shrink-0 text-zinc-400" />
                  <span>Suas fotos ficam protegidas. O envio passa por análise.</span>
                </div>
              </div>
            </>
          )}
        </aside>
      )}
    </>
  );
};
