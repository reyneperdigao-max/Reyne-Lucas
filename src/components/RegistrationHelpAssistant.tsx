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
  ArrowUpRight
} from 'lucide-react';
import { cn } from '../lib/utils';
import {
  AssistantStage,
  ExtractedRegistrationFields,
  formatFilledFieldsSummary,
  getLocalFaqFallback,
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
  isOfflineTip?: boolean;
}

interface RegistrationHelpAssistantProps {
  stage: AssistantStage;
  completedCount: number;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onAutofillFields?: (fields: ExtractedRegistrationFields) => AssistantStage | null;
  onJumpToStage?: (stage: AssistantStage) => void;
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
  isOpen,
  onOpenChange,
  onAutofillFields,
  onJumpToStage
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseInputBeforeVoiceRef = useRef<string>('');

  const stageInfo = STAGE_CONFIG[stage] || STAGE_CONFIG.general;

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => {
        if (window.matchMedia('(min-width: 640px)').matches) {
          inputRef.current?.focus();
        }
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages.length, isLoading]);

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

  const replyWithLocalFallback = (question: string, reasonMessage?: string) => {
    const localTip = getLocalFaqFallback(question, stage);
    if (localTip) {
      setMessages((prev) => [
        ...prev,
        {
          id: `m-fb-${Date.now()}`,
          role: 'model',
          text: localTip,
          isOfflineTip: true
        }
      ]);
      return true;
    }
    setErrorMsg(
      reasonMessage ||
        'O assistente está momentaneamente ocupado. Tente novamente em instantes ou use uma das dúvidas rápidas acima.'
    );
    return false;
  };

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    if (isListening) stopListening();

    setErrorMsg(null);
    setVoiceNotice(null);
    setInputValue('');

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
        error?: string;
        code?: string;
      } = {};
      try {
        data = (await response.json()) as typeof data;
      } catch {
        data = {};
      }

      if (!response.ok || (!data.answer && !data.fields)) {
        replyWithLocalFallback(question, data.error);
        return;
      }

      let filledItems: Array<{ label: string; value: string }> | undefined;
      let targetStage: AssistantStage | undefined;

      if (data.fields && Object.keys(data.fields).length > 0 && onAutofillFields) {
        const appliedStage = onAutofillFields(data.fields);
        const summary = formatFilledFieldsSummary(data.fields);
        if (summary.length > 0) {
          filledItems = summary;
          targetStage = appliedStage || undefined;
        }
      }

      const defaultConfirmText = filledItems?.length
        ? 'Preenchi os campos abaixo automaticamente. Confira no formulário se está tudo certo antes de continuar.'
        : '';

      const answerText = (data.answer || defaultConfirmText).trim();

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: answerText,
          filledItems,
          targetStage
        }
      ]);
    } catch {
      replyWithLocalFallback(
        question,
        'Sem conexão no momento. Verifique sua internet e tente novamente.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(inputValue);
  };

  const handleClearChat = () => {
    if (isListening) stopListening();
    setMessages([]);
    setErrorMsg(null);
    setVoiceNotice(null);
  };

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

      {/* Compact Executive Assistant Panel */}
      {isOpen && (
        <aside
          aria-label="Assistente de Ajuda"
          className={cn(
            'fixed z-50 bottom-4 right-4 sm:bottom-6 sm:right-6',
            'w-[calc(100vw-2rem)] sm:w-[384px] max-h-[74dvh]',
            'rounded-2xl bg-[#0C0F14]/98 backdrop-blur-xl border border-white/[0.16]',
            'shadow-[0_24px_64px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden'
          )}
        >
          {/* Header with Real Scroll-Synced Stage */}
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-white/[0.02]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-white/[0.07] border border-white/[0.14] flex items-center justify-center text-white shrink-0">
                <HelpCircle className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-white leading-tight truncate">
                  Assistente de Ajuda
                </h3>
                <p className="text-[11px] text-zinc-400 leading-tight truncate mt-0.5">
                  Etapa atual: <span className="text-white font-medium">{stageInfo.label}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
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
                onClick={() => onOpenChange(false)}
                aria-label="Fechar ajuda"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Conversation & Contextual Shortcuts */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 min-h-[200px]">
            {/* Current Stage Welcome & Quick Questions */}
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.09] p-3 space-y-2.5">
              <p className="text-xs text-zinc-200 leading-relaxed">
                {stageInfo.greeting}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {stageInfo.suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={isLoading}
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
                      : 'bg-white/[0.05] border border-white/[0.1] text-zinc-100'
                  )}
                >
                  {msg.text}
                </div>

                {/* Autofill Confirmation Summary Card */}
                {msg.filledItems && msg.filledItems.length > 0 && (
                  <div className="w-[92%] rounded-xl bg-white/[0.04] border border-white/[0.16] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        Preenchido automaticamente
                      </span>
                      {msg.targetStage && onJumpToStage && (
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

                {msg.isOfflineTip && (
                  <span className="text-[10px] text-zinc-500 px-1">
                    Orientação rápida do guia do cadastro
                  </span>
                )}
              </div>
            ))}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-xl px-3 py-2 bg-white/[0.05] border border-white/[0.1] flex items-center gap-2 text-xs text-zinc-400">
                  <span className="w-3.5 h-3.5 border-[1.5px] border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Processando...</span>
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
                placeholder={isListening ? 'Captando sua voz...' : 'Pergunte ou dite seus dados...'}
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
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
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
              <span>Não envie fotos ou senhas aqui. O cadastro passa por análise.</span>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
