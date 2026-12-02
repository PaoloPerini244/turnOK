import type { Request, RequestHandler, Response } from 'express';
import { AppError } from './errors.ts';

export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

export interface RateLimiter {
  /** Suma un intento a la clave. Devuelve en cuántos segundos se libera si se pasó del límite. */
  hit(key: string): { allowed: true } | { allowed: false; retryAfterSeconds: number };
}

/**
 * Límite en memoria por ventana fija. Alcanza con una sola instancia de la API
 * (ver 🧱 Tecnologías y arquitectura); con varias, pasa a Postgres.
 */
export function createRateLimiter(
  { limit, windowMs }: RateLimitRule,
  now: () => number = Date.now,
): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();

  function sweep(time: number) {
    for (const [key, entry] of windows) if (entry.resetAt <= time) windows.delete(key);
  }

  return {
    hit(key) {
      const time = now();
      if (windows.size > 10_000) sweep(time);
      let entry = windows.get(key);
      if (!entry || entry.resetAt <= time) {
        entry = { count: 0, resetAt: time + windowMs };
        windows.set(key, entry);
      }
      entry.count += 1;
      if (entry.count <= limit) return { allowed: true };
      return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAt - time) / 1000) };
    },
  };
}

/**
 * Middleware que aplica el límite a la clave que devuelve `keyOf`
 * (sin clave, no limita: por ejemplo, un cuerpo sin mail).
 */
export function rateLimit(
  rule: RateLimitRule,
  keyOf: (req: Request, res: Response) => string | undefined,
): RequestHandler {
  const limiter = createRateLimiter(rule);
  return (req, res, next) => {
    const key = keyOf(req, res);
    if (key === undefined) {
      next();
      return;
    }
    const result = limiter.hit(key);
    if (!result.allowed) {
      res.set('Retry-After', String(result.retryAfterSeconds));
      throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Probá de nuevo en un rato.');
    }
    next();
  };
}

export const byIp = (req: Request): string => req.ip ?? 'desconocida';

/** Clave por cuenta: el mail del cuerpo, en minúsculas. */
export const byBodyEmail = (req: Request): string | undefined => {
  const email: unknown = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : undefined;
};
