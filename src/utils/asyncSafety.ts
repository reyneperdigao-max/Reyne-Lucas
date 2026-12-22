export class AsyncTimeoutError extends Error {
  readonly isTimeout = true;

  constructor(message = 'A operação demorou mais que o esperado.') {
    super(message);
    this.name = 'AsyncTimeoutError';
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMessage = 'A conexão demorou mais que o esperado.'
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new AsyncTimeoutError(timeoutMessage));
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  });
}

export function isTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof AsyncTimeoutError) return true;
  if (typeof err === 'object' && (err as { isTimeout?: boolean }).isTimeout) return true;
  const code = typeof err === 'object' ? String((err as { code?: unknown }).code || '') : '';
  return code === 'deadline-exceeded';
}

export function isDefinitiveFirestoreError(err: unknown): boolean {
  if (!err || isTimeoutError(err)) return false;
  const code = typeof err === 'object' ? String((err as { code?: unknown }).code || '') : '';
  return (
    code === 'permission-denied' ||
    code === 'invalid-argument' ||
    code === 'unauthenticated' ||
    code === 'failed-precondition' ||
    code === 'resource-exhausted' ||
    code === 'not-found'
  );
}

export function formatFriendlyFirestoreError(
  err: unknown,
  fallback = 'Não foi possível concluir a operação agora. Tente novamente.'
): string {
  if (isTimeoutError(err)) {
    return 'A conexão está lenta no momento. Verifique sua internet e tente novamente.';
  }
  const code = typeof err === 'object' && err !== null ? String((err as { code?: unknown }).code || '') : '';
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return 'Sua sessão expirou ou você não tem permissão para esta ação. Entre novamente.';
  }
  if (code === 'unavailable') {
    return 'Sem conexão com o servidor no momento. Tente novamente em instantes.';
  }
  if (code === 'invalid-argument') {
    return 'Verifique os dados informados e tente novamente.';
  }
  if (code === 'resource-exhausted') {
    return 'Limite temporário de requisições atingido. Aguarde alguns segundos.';
  }
  if (code === 'not-found') {
    return 'O registro não foi encontrado. Atualize a lista e tente novamente.';
  }
  return fallback;
}
