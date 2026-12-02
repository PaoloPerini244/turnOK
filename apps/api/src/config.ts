import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const secret = z.string().min(32, 'tiene que tener 32 caracteres o más');

const r2Keys = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_PUBLIC',
  'R2_BUCKET_PRIVATE',
  'R2_PUBLIC_BASE_URL',
] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3100),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_URL: z.url(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_URL_DIRECT: z.url({ protocol: /^postgres(ql)?$/ }),
    SESSION_SECRET: secret,
    CRON_SECRET: secret,
    /** Lo comparte con la Pages Function de Cloudflare (D44); obligatorio en producción. */
    PROXY_SECRET: secret.optional(),
    MAIL_PROVIDER: z.enum(['ethereal', 'gmail']).default('ethereal'),
    SMTP_USER: optional,
    SMTP_PASS: optional,
    MAIL_FROM: z.string().min(1).default('turnOK <no-reply@turnok.local>'),
    R2_ACCOUNT_ID: optional,
    R2_ACCESS_KEY_ID: optional,
    R2_SECRET_ACCESS_KEY: optional,
    R2_BUCKET_PUBLIC: optional,
    R2_BUCKET_PRIVATE: optional,
    R2_PUBLIC_BASE_URL: optional.pipe(z.url({ protocol: /^https$/ }).optional()),
  })
  .superRefine((env, ctx) => {
    // Fallar cerrado: una APP_URL con https es un ambiente público y tiene que correr como
    // producción (si no, los mails con enlaces irían al log y R2 sería opcional).
    if (new URL(env.APP_URL).protocol === 'https:' && env.NODE_ENV !== 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['NODE_ENV'],
        message: 'tiene que ser production con una APP_URL https',
      });
    }
    if (env.NODE_ENV === 'production' && env.MAIL_PROVIDER !== 'gmail') {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_PROVIDER'],
        message: 'en producción tiene que ser gmail',
      });
    }
    if (env.NODE_ENV === 'production' && !env.PROXY_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['PROXY_SECRET'], message: 'es obligatoria' });
    }
    if (env.MAIL_PROVIDER === 'gmail' || env.NODE_ENV === 'production') {
      for (const key of ['SMTP_USER', 'SMTP_PASS'] as const) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'es obligatoria' });
      }
    }
    // R2 es opcional en desarrollo hasta que existan las subidas; en producción, obligatorio.
    const r2Set = r2Keys.filter((key) => env[key]);
    if (env.NODE_ENV === 'production' || r2Set.length > 0) {
      for (const key of r2Keys) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'es obligatoria' });
      }
    }
  });

export type Config = z.infer<typeof envSchema>;

/** Valida las variables de entorno. Si falta algo, la API no arranca. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuración inválida:\n${problems}`);
  }
  return result.data;
}
