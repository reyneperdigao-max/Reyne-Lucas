import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import registrationAssistantHandler from './api/registration-assistant';
import reverseGeocodeHandler from './api/reverse-geocode';
import lookupCepByAddressHandler from './api/lookup-cep-by-address';
import logRegistrationEventHandler from './api/log-registration-event';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const requestLogByIp = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (requestLogByIp.get(ip) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestLogByIp.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  requestLogByIp.set(ip, timestamps);
  if (requestLogByIp.size > 600) {
    for (const [key, list] of requestLogByIp.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) requestLogByIp.delete(key);
      else requestLogByIp.set(key, fresh);
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const withRateLimit =
    (handler: (req: express.Request, res: express.Response) => Promise<void>) =>
    async (req: express.Request, res: express.Response) => {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientIp)) {
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: 'Muitas mensagens em pouco tempo. Aguarde alguns segundos.'
        });
        return;
      }
      await handler(req, res);
    };

  app.post('/api/registration-assistant', withRateLimit(registrationAssistantHandler));
  app.post('/api/reverse-geocode', withRateLimit(reverseGeocodeHandler));
  app.post('/api/lookup-cep-by-address', withRateLimit(lookupCepByAddressHandler));
  app.post('/api/log-registration-event', withRateLimit(logRegistrationEventHandler));

  app.use(
    '/api',
    (
      err: { type?: string; status?: number },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({ error: 'Mensagem muito grande.' });
        return;
      }
      if (err?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Não foi possível ler os dados enviados.' });
        return;
      }
      next(err);
    }
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexus Private server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
