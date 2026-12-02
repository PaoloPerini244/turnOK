import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { byBodyEmailAndIp, createFailureDelay, createRateLimiter } from './rate-limit.ts';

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

describe('byBodyEmailAndIp', () => {
  it('separa la misma cuenta por IP', () => {
    const req = (ip: string) => ({ ip, body: { email: ' Ana@Example.com ' } }) as Request;
    expect(byBodyEmailAndIp(req('203.0.113.9'))).toBe('ana@example.com|203.0.113.9');
    expect(byBodyEmailAndIp(req('198.51.100.7'))).not.toBe(byBodyEmailAndIp(req('203.0.113.9')));
    expect(byBodyEmailAndIp({ ip: '1.1.1.1', body: {} } as Request)).toBeUndefined();
  });
});

describe('createFailureDelay', () => {
  it('después de los fallos libres, la espera se duplica hasta 10 s', () => {
    const delay = createFailureDelay({ limit: 3, windowMs: 60_000 }, () => 0);
    const waits = [];
    for (let i = 0; i < 9; i++) {
      waits.push(delay.delayFor('a'));
      delay.fail('a');
    }
    expect(waits).toEqual([0, 0, 0, 1000, 2000, 4000, 8000, 10_000, 10_000]);
    expect(delay.delayFor('b')).toBe(0);
  });

  it('se olvida al entrar bien o al pasar la ventana sin fallos', () => {
    let time = 0;
    const delay = createFailureDelay({ limit: 1, windowMs: 60_000 }, () => time);
    delay.fail('a');
    expect(delay.delayFor('a')).toBe(1000);
    delay.reset('a');
    expect(delay.delayFor('a')).toBe(0);
    delay.fail('a');
    time = 60_000;
    expect(delay.delayFor('a')).toBe(0);
  });
});
