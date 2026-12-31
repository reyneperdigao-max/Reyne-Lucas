interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const ALLOWED_EVENTS = new Set([
  'submit_failed',
  'submit_succeeded',
  'compression_failed',
  'link_load_failed'
]);

const ALLOWED_STEPS = new Set([
  'validation',
  'image_compression',
  'payload_check',
  'database_write',
  'link_progress_update',
  'network_offline',
  'network_timeout',
  'link_load',
  'api'
]);

const ALLOWED_LEVELS = new Set(['info', 'warn', 'error']);

function cleanId(value: unknown, maxLen = 64): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  return /^[a-zA-Z0-9_-]+$/.test(trimmed) ? trimmed : undefined;
}

function cleanText(value: unknown, maxLen = 220): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.replace(/[\r\n\t]+/g, ' ').trim();
  return normalized ? normalized.slice(0, maxLen) : undefined;
}

function cleanNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

/**
 * Lightweight, non-PII diagnostic endpoint so Vercel / Express logs capture
 * the exact failing step of the public registration submission flow.
 * Never logs names, CPFs, emails, phones, addresses, PIX keys, or images.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    body = req.body as Record<string, unknown>;
  }

  const event = typeof body.event === 'string' && ALLOWED_EVENTS.has(body.event) ? body.event : null;
  const step = typeof body.step === 'string' && ALLOWED_STEPS.has(body.step) ? body.step : null;
  const level = typeof body.level === 'string' && ALLOWED_LEVELS.has(body.level) ? body.level : 'error';

  if (!event || !step) {
    res.status(400).json({ error: 'Evento ou etapa inválida.' });
    return;
  }

  const rawSizes =
    body.imageSizes && typeof body.imageSizes === 'object' && !Array.isArray(body.imageSizes)
      ? (body.imageSizes as Record<string, unknown>)
      : null;

  const imageSizes = rawSizes
    ? {
        frontLen: cleanNumber(rawSizes.frontLen),
        backLen: cleanNumber(rawSizes.backLen),
        livenessFrontLen: cleanNumber(rawSizes.livenessFrontLen),
        livenessLeftLen: cleanNumber(rawSizes.livenessLeftLen),
        livenessRightLen: cleanNumber(rawSizes.livenessRightLen)
      }
    : undefined;

  const entry = {
    source: 'nexus_public_registration',
    timestamp: new Date().toISOString(),
    level,
    event,
    step,
    linkId: cleanId(body.linkId),
    regId: cleanId(body.regId),
    errorCode: cleanText(body.errorCode, 80),
    errorMessage: cleanText(body.errorMessage, 240),
    payloadBytes: cleanNumber(body.payloadBytes),
    imageSizes,
    online: typeof body.online === 'boolean' ? body.online : undefined,
    userAgent: cleanText(body.userAgent, 180)
  };

  if (level === 'error') {
    console.error('[registration-flow]', JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn('[registration-flow]', JSON.stringify(entry));
  } else {
    console.info('[registration-flow]', JSON.stringify(entry));
  }

  res.status(200).json({ ok: true });
}
