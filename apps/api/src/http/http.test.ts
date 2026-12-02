import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { readCookie } from './cookies.ts';
import { errorHandler } from './errors.ts';
import { originCheck } from './origin-check.ts';

describe('readCookie', () => {
  it('encuentra la cookie pedida entre varias', () => {
    expect(readCookie('a=1; sid=abc%2Fd; b=2', 'sid')).toBe('abc/d');
  });

  it('devuelve undefined si no está o la cabecera falta', () => {
    expect(readCookie('a=1', 'sid')).toBeUndefined();
    expect(readCookie(undefined, 'sid')).toBeUndefined();
  });
});

describe('originCheck', () => {
  const app = express();
  app.use((req, _res, next) => {
    (req as { id?: string }).id = 'test';
    next();
  });
  app.use(originCheck('http://localhost:5180'));
  app.all('/x', (_req, res) => {
    res.sendStatus(204);
  });
  app.use(errorHandler);

  it('deja pasar un POST del propio sitio', async () => {
    const res = await request(app).post('/x').set('Origin', 'http://localhost:5180');
    expect(res.status).toBe(204);
  });

  it('frena un POST desde otro origen', async () => {
    const res = await request(app).post('/x').set('Origin', 'https://malo.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('frena un POST sin Origin que el navegador marca de otro sitio', async () => {
    const res = await request(app).post('/x').set('Sec-Fetch-Site', 'cross-site');
    expect(res.status).toBe(403);
  });

  it('no mira los GET', async () => {
    const res = await request(app).get('/x').set('Origin', 'https://malo.example');
    expect(res.status).toBe(204);
  });
});
