export type RegistrationLogEvent =
  | 'submit_failed'
  | 'submit_succeeded'
  | 'compression_failed'
  | 'link_load_failed';

export type RegistrationLogStep =
  | 'validation'
  | 'image_compression'
  | 'payload_check'
  | 'database_write'
  | 'link_progress_update'
  | 'network_offline'
  | 'network_timeout'
  | 'link_load'
  | 'api';

export interface RegistrationLogPayload {
  event: RegistrationLogEvent;
  step: RegistrationLogStep;
  level?: 'info' | 'warn' | 'error';
  linkId?: string;
  regId?: string;
  errorCode?: string;
  errorMessage?: string;
  payloadBytes?: number;
  imageSizes?: {
    frontLen?: number;
    backLen?: number;
    livenessFrontLen?: number;
    livenessLeftLen?: number;
    livenessRightLen?: number;
  };
}

/**
 * Non-blocking, privacy-safe diagnostic reporter sent to /api/log-registration-event.
 * Never transmits personal data (name, CPF, email, phone, address, PIX) or images.
 */
export function reportRegistrationEvent(payload: RegistrationLogPayload): void {
  try {
    const body = JSON.stringify({
      ...payload,
      online: typeof navigator !== 'undefined' ? navigator.onLine : undefined,
      userAgent:
        typeof navigator !== 'undefined' && navigator.userAgent
          ? navigator.userAgent.slice(0, 180)
          : undefined
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 4500) : null;

    fetch('/api/log-registration-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      signal: controller?.signal
    })
      .catch(() => {
        // Diagnostics must never interrupt or delay the user's registration flow
      })
      .finally(() => {
        if (timer !== null) window.clearTimeout(timer);
      });
  } catch {
    // Ignore client reporting errors silently
  }
}

export interface FriendlySubmitError {
  step: RegistrationLogStep;
  code: string;
  userMessage: string;
  rawMessage: string;
}

/**
 * Classifies Firestore / network / timeout errors into actionable, friendly Portuguese messages.
 */
export function classifyRegistrationSubmitError(err: unknown): FriendlySubmitError {
  const errObj = err as { code?: unknown; message?: unknown } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(err ?? 'unknown_error');
  const lower = rawMessage.toLowerCase();

  if (code === 'submit_timeout' || lower.includes('submit_timeout') || lower.includes('timed out')) {
    return {
      step: 'network_timeout',
      code: 'submit_timeout',
      userMessage:
        'O envio demorou mais que o esperado por conta da conexão. Seus dados e fotos continuam salvos na tela — verifique sua internet e tente novamente.',
      rawMessage
    };
  }

  if (
    code === 'unavailable' ||
    lower.includes('offline') ||
    lower.includes('failed to fetch') ||
    lower.includes('network')
  ) {
    return {
      step: 'network_offline',
      code: code || 'network_unavailable',
      userMessage:
        'Sem conexão estável com a internet no momento. Seus dados e fotos foram mantidos na tela — reconecte e toque em enviar novamente.',
      rawMessage
    };
  }

  if (code === 'resource-exhausted' || lower.includes('quota exceeded')) {
    return {
      step: 'database_write',
      code: code || 'resource-exhausted',
      userMessage:
        'Nosso sistema atingiu o limite temporário de recebimentos agora. Seus dados estão salvos — tente novamente em alguns minutos ou avise seu consultor.',
      rawMessage
    };
  }

  if (
    code === 'invalid-argument' ||
    lower.includes('maximum size') ||
    lower.includes('exceeds the maximum') ||
    lower.includes('payload') ||
    lower.includes('too large')
  ) {
    return {
      step: 'payload_check',
      code: code || 'payload_too_large',
      userMessage:
        'As fotos ficaram acima do tamanho aceito pelo servidor. Tire novas fotos mais próximas do documento e da verificação facial e tente novamente.',
      rawMessage
    };
  }

  if (code === 'permission-denied' || lower.includes('missing or insufficient permissions')) {
    return {
      step: 'database_write',
      code: code || 'permission-denied',
      userMessage:
        'O servidor recusou o envio porque este link pode já ter sido utilizado, pausado ou alguma foto/campo está fora do padrão exigido. Seus dados continuam salvos — revise as fotos e, se persistir, solicite um novo link ao seu consultor.',
      rawMessage
    };
  }

  if (code === 'deadline-exceeded') {
    return {
      step: 'network_timeout',
      code,
      userMessage:
        'Tempo limite esgotado ao gravar no servidor. Seus dados e fotos continuam preenchidos — tente enviar novamente.',
      rawMessage
    };
  }

  return {
    step: 'database_write',
    code: code || 'unknown_submit_error',
    userMessage:
      'Ocorreu uma instabilidade no servidor ao registrar seu cadastro. Seus dados e fotos permanecem salvos na tela — tente novamente em instantes.',
    rawMessage
  };
}
