import React, { useState, useRef, useEffect } from 'react';
import {
  HelpCircle,
  X,
  Send,
  ShieldCheck,
  AlertCircle,
  RotateCcw
} from 'lucide-react';
import { cn } from '../lib/utils';

export type AssistantStage =
  | 'address'
  | 'profession'
  | 'income'
  | 'document'
  | 'liveness'
  | 'terms'
  | 'general';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface StageConfig {
  label: string;
  greeting: string;
  suggestions: string[];
}

const STAGE_CONFIG: Record<AssistantStage, StageConfig> = {
  address: {
    label: 'Endereço',
    greeting: 'Estou aqui para ajudar você a preencher seu endereço sem erros.',
    suggestions: [
      'Não sei meu CEP, o que faço?',
      'Moro sem número, como preencher?',
      'O que colocar em complemento?'
    ]
  },
  profession: {
    label: 'Profissão',
    greeting: 'Posso ajudar a escolher ou escrever sua profissão corretamente.',
    suggestions: [
      'Sou autônomo, o que coloco?',
      'Não achei minha profissão na lista',
      'Sou aposentado ou pensionista'
    ]
  },
  income: {
    label: 'Renda mensal',
    greeting: 'Tire dúvidas rápidas sobre como informar sua renda mensal.',
    suggestions: [
      'Minha renda varia todo mês',
      'Preciso enviar comprovante agora?',
      'Qual valor devo informar?'
    ]
  },
  document: {
    label: 'Documentação',
    greeting: 'Veja como enviar a foto da frente do seu documento de forma nítida.',
    suggestions: [
      'Como tirar a foto do documento?',
      'Posso enviar RG ou CNH?',
      'A foto saiu escura ou com reflexo'
    ]
  },
  liveness: {
    label: 'Verificação facial',
    greeting: 'Se a verificação facial não avançar, posso orientar passo a passo.',
    suggestions: [
      'A facial não está passando',
      'Por que precisa virar o rosto?',
      'Minha câmera não abriu'
    ]
  },
  terms: {
    label: 'Termo e envio',
    greeting: 'Tem alguma dúvida antes de aceitar o termo e finalizar o cadastro?',
    suggestions: [
      'Enviar já aprova o empréstimo?',
      'O que significa 10% ao mês?',
      'Meu progresso fica salvo?'
    ]
  },
  general: {
    label: 'Cadastro',
    greeting: 'Como posso ajudar você a concluir seu cadastro hoje?',
    suggestions: [
      'Como tirar a foto do documento?',
      'A facial não está passando',
      'Sou autônomo, o que coloco?'
    ]
  }
};

interface RegistrationHelpAssistantProps {
  stage: AssistantStage;
  completedCount: number;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export const RegistrationHelpAssistant: React.FC<RegistrationHelpAssistantProps> = ({
  stage,
  completedCount,
  isOpen,
  onOpenChange
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    setErrorMsg(null);
    setInputValue('');

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question.slice(0, 500)
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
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

      let data: { answer?: string; error?: string } = {};
      try {
        data = (await response.json()) as { answer?: string; error?: string };
      } catch {
        data = {};
      }

      if (!response.ok || !data.answer) {
        setErrorMsg(
          data.error || 'Não foi possível responder agora. Tente novamente em instantes.'
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.answer!.trim()
        }
      ]);
    } catch {
      setErrorMsg('Sem conexão no momento. Verifique sua internet e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(inputValue);
  };

  const handleClearChat = () => {
    setMessages([]);
    setErrorMsg(null);
  };

  return (
    <>
      {/* Discreet Floating Trigger (positioned cleanly outside form buttons) */}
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
            'w-[calc(100vw-2rem)] sm:w-[372px] max-h-[70dvh]',
            'rounded-2xl bg-[#0C0F14]/98 backdrop-blur-xl border border-white/[0.16]',
            'shadow-[0_24px_64px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden'
          )}
        >
          {/* Header */}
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
                  Etapa atual: <span className="text-zinc-200">{stageInfo.label}</span>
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
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 min-h-[190px]">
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
                  'flex',
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-line break-words',
                    msg.role === 'user'
                      ? 'bg-white text-black font-medium'
                      : 'bg-white/[0.05] border border-white/[0.1] text-zinc-100'
                  )}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-xl px-3 py-2 bg-white/[0.05] border border-white/[0.1] flex items-center gap-2 text-xs text-zinc-400">
                  <span className="w-3.5 h-3.5 border-[1.5px] border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Respondendo...</span>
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

          {/* Input & Privacy Note */}
          <div className="p-3 border-t border-white/[0.08] bg-black/30 space-y-2">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Digite sua dúvida..."
                maxLength={500}
                disabled={isLoading}
                className="flex-1 min-w-0 rounded-xl bg-white/[0.04] border border-white/[0.12] focus:border-white/45 px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-500 outline-none transition-colors disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading || !inputValue.trim()}
                aria-label="Enviar dúvida"
                className="p-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-40 disabled:hover:bg-white transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 leading-tight px-0.5">
              <ShieldCheck className="w-3 h-3 shrink-0 text-zinc-400" />
              <span>Não envie CPF, fotos ou senhas aqui. O envio passa por análise.</span>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
