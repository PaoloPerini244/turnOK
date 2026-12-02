import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit.ts';

describe('createRateLimiter', () => {
  it('deja pasar hasta el límite y frena el siguiente con el tiempo de espera', () => {
    let time = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 }, () => time);
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('a').allowed).toBe(true);
    time = 15_000;
    expect(limiter.hit('a')).toEqual({ allowed: false, retryAfterSeconds: 45 });
  });

  it('cuenta cada clave por separado', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 }, () => 0);
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('b').allowed).toBe(true);
    expect(limiter.hit('a').allowed).toBe(false);
  });

  it('vuelve a dejar pasar cuando termina la ventana', () => {
    let time = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 }, () => time);
    limiter.hit('a');
    expect(limiter.hit('a').allowed).toBe(false);
    time = 1000;
    expect(limiter.hit('a').allowed).toBe(true);
  });
});
