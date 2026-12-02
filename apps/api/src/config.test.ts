import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

const base = {
  APP_URL: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/turnok',
  DATABASE_URL_DIRECT: 'postgresql://user:pass@localhost:5432/turnok',
  SESSION_SECRET: 'x'.repeat(32),
  CRON_SECRET: 'y'.repeat(32),
};

describe('loadConfig', () => {
  it('acepta la configuración mínima de desarrollo y completa los valores por defecto', () => {
    const config = loadConfig(base);
    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.MAIL_PROVIDER).toBe('ethereal');
    expect(config.R2_ACCOUNT_ID).toBeUndefined();
  });

  it('falla si falta la base o un secreto es corto', () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...base, SESSION_SECRET: 'corto' })).toThrow(/SESSION_SECRET/);
  });

  it('rechaza una URL de base que no es de Postgres', () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('en producción exige mail y R2', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/SMTP_USER[\s\S]*R2_/);
  });

  it('si se carga una variable de R2, exige todas', () => {
    expect(() => loadConfig({ ...base, R2_ACCOUNT_ID: 'abc' })).toThrow(/R2_BUCKET_PRIVATE/);
  });
});
