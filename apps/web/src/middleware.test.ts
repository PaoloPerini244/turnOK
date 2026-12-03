import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/_middleware.ts';

describe('redirección de turnok.pages.dev', () => {
  it('manda el dominio viejo al nuevo con la misma ruta y método (308)', async () => {
    const next = vi.fn();
    const res = await onRequest({
      request: new Request('https://turnok.pages.dev/verificar-mail?token=abc', { method: 'POST' }),
      next,
    });
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe(
      'https://turnok.paoloperini.dev/verificar-mail?token=abc',
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('deja pasar el dominio nuevo y las vistas previas', async () => {
    const ok = new Response('ok');
    const next = vi.fn().mockResolvedValue(ok);
    for (const host of ['turnok.paoloperini.dev', 'abc123.turnok.pages.dev']) {
      expect(await onRequest({ request: new Request(`https://${host}/`), next })).toBe(ok);
    }
  });
});
