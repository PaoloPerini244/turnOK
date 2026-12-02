import type { HealthLive, HealthReady } from '@turnok/shared';
import { Router } from 'express';
import { AppError } from '../../http/errors.ts';

export interface HealthDeps {
  /** Hace una consulta mínima a la base; rechaza si no responde. */
  checkDatabase: () => Promise<void>;
}

export function healthRoutes({ checkDatabase }: HealthDeps): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Vivo: no toca la base (lo llama el cron para que Render no se duerma).
  router.get('/live', (_req, res) => {
    const body: HealthLive = { status: 'OK' };
    res.json(body);
  });

  // Listo: la API puede atender pedidos porque la base responde.
  router.get('/ready', async (req, res) => {
    try {
      await checkDatabase();
    } catch (err) {
      req.log.warn({ err }, 'la base no responde');
      throw new AppError(503, 'NOT_READY', 'La base de datos no responde');
    }
    const body: HealthReady = { status: 'OK', database: 'UP' };
    res.json(body);
  });

  return router;
}
