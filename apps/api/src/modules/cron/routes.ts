import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { AppError } from '../../http/errors.ts';

export interface CronDeps {
  cronSecret: string;
  /** Tareas vencidas: cada una es idempotente (si una corrida falla, la siguiente se pone al día). */
  tasks: Record<string, () => Promise<number>>;
  /** Procesa la cola (los mails que encolaron las tareas). */
  drain: () => Promise<void>;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** `POST /internal/cron`: lo llama el Cloudflare Worker cada 15 minutos con `X-Cron-Secret`. */
export function cronRoutes({ cronSecret, tasks, drain }: CronDeps): Router {
  const router = Router();
  router.post('/cron', async (req, res) => {
    const given = req.get('X-Cron-Secret') ?? '';
    if (!timingSafeEqual(digest(given), digest(cronSecret))) {
      throw new AppError(401, 'UNAUTHENTICATED', 'No autorizado');
    }
    const results: Record<string, number> = {};
    for (const [name, task] of Object.entries(tasks)) results[name] = await task();
    await drain();
    res.json(results);
  });
  return router;
}
