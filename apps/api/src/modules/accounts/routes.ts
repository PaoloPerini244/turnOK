import {
  deleteMeInputSchema,
  forgotPasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
  resetPasswordInputSchema,
  updateMeInputSchema,
  verifyEmailInputSchema,
  type Me,
  type Membership,
} from '@turnok/shared';
import {
  Router,
  type CookieOptions,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { readCookie } from '../../http/cookies.ts';
import { AppError } from '../../http/errors.ts';
import {
  byBodyEmail,
  byBodyEmailAndIp,
  byIp,
  createFailureDelay,
  rateLimit,
  type LimitStore,
  type RateLimitRule,
} from '../../http/rate-limit.ts';
import type { PrivacyService } from '../privacy/service.ts';
import { SESSION_TTL_MS, type AccountsService, type Authenticated } from './service.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Límites de 🔗 API › Límites de pedidos. */
export const defaultAuthLimits = {
  loginPerIp: { limit: 5, windowMs: MINUTE },
  // Por cuenta + IP: quien prueba contraseñas desde otra IP no bloquea al dueño.
  loginPerAccountIp: { limit: 10, windowMs: HOUR },
  // Demora progresiva por cuenta (desde cualquier IP) tras 3 fallos seguidos.
  loginDelay: { limit: 3, windowMs: 15 * MINUTE },
  // Contra llenar de mails una casilla ajena (registro y recuperar clave mandan mails).
  mailsPerAccount: { limit: 10, windowMs: HOUR },
  registerPerIp: { limit: 5, windowMs: HOUR },
  linkPerIp: { limit: 10, windowMs: MINUTE },
  resendPerUser: { limit: 3, windowMs: HOUR },
} satisfies Record<string, RateLimitRule>;
export type AuthLimits = typeof defaultAuthLimits;

/**
 * Límites amplios para los tests (integración y E2E, con `NODE_ENV=test`): muchas cuentas desde
 * la misma IP. Una APP_URL https no puede correr en modo test (ver `config.ts`).
 */
export const relaxedAuthLimits = Object.fromEntries(
  Object.keys(defaultAuthLimits).map((key) => [key, { limit: 1000, windowMs: MINUTE }]),
) as AuthLimits;

/**
 * Nombre de la cookie de sesión. Con https lleva el prefijo `__Host-`: el navegador solo la acepta
 * con `Secure`, `Path=/` y sin `Domain`, así un subdominio no puede pisarla ni leerla.
 */
export const sessionCookieName = (appUrl: string) =>
  new URL(appUrl).protocol === 'https:' ? '__Host-sid' : 'sid';

export interface AccountRoutesDeps {
  accounts: AccountsService;
  privacy: PrivacyService;
  appUrl: string;
  limits?: AuthLimits | undefined;
  limitStore: LimitStore;
  requireAuth: RequestHandler;
  /** Negocios de la persona para `/me` (los da el módulo businesses). */
  membershipsOf: (userId: string) => Promise<Membership[]>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function sessionCookieOptions(appUrl: string): CookieOptions {
  return {
    httpOnly: true,
    secure: new URL(appUrl).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
}

/** Exige sesión: deja el usuario en `res.locals.auth` (ver `authOf`) y renueva la cookie. */
export function createRequireAuth(accounts: AccountsService, appUrl: string): RequestHandler {
  const cookieOptions = sessionCookieOptions(appUrl);
  const cookieName = sessionCookieName(appUrl);
  return async (req, res, next) => {
    const token = readCookie(req.headers.cookie, cookieName);
    const auth = token ? await accounts.authenticate(token) : null;
    if (!token || !auth) throw new AppError(401, 'UNAUTHENTICATED', 'Tenés que iniciar sesión');
    if (auth.renewed) res.cookie(cookieName, token, cookieOptions);
    res.locals.auth = { ...auth, token };
    next();
  };
}

/** Usuario de la sesión: solo existe en rutas detrás de `requireAuth`. */
export function authOf(res: Response): Authenticated & { token: string } {
  return res.locals.auth as Authenticated & { token: string };
}

export function accountRoutes({
  accounts,
  privacy,
  appUrl,
  limits = defaultAuthLimits,
  limitStore,
  requireAuth,
  membershipsOf,
}: AccountRoutesDeps): Router {
  const router = Router();
  const loginDelay = createFailureDelay(limits.loginDelay, limitStore);
  const cookieOptions = sessionCookieOptions(appUrl);
  const cookieName = sessionCookieName(appUrl);
  const setSession = (res: Response, token: string) => res.cookie(cookieName, token, cookieOptions);
  const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });

  // Nada de lo que tiene sesión se guarda en cachés.
  router.use(['/auth', '/me'], (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.post(
    '/auth/register',
    rateLimit('registerPerIp', limits.registerPerIp, byIp),
    rateLimit('mailsPerAccount', limits.mailsPerAccount, byBodyEmail),
    async (req, res) => {
      const input = registerInputSchema.parse(req.body);
      await accounts.register(input);
      // Siempre igual: no revela si el mail ya tenía cuenta (el mail le avisa al dueño).
      res.sendStatus(202);
    },
  );

  router.post(
    '/auth/verify-email',
    rateLimit('linkPerIp', limits.linkPerIp, byIp),
    async (req, res) => {
      const input = verifyEmailInputSchema.parse(req.body);
      const { user, token } = await accounts.verifyEmail(input.token, meta(req));
      setSession(res, token);
      const body: Me = { user, businesses: await membershipsOf(user.id) };
      res.json(body);
    },
  );

  router.post(
    '/auth/resend-verification',
    requireAuth,
    rateLimit('resendPerUser', limits.resendPerUser, (_req, res) => authOf(res).user.id),
    async (_req, res) => {
      await accounts.resendVerification(authOf(res).user);
      res.sendStatus(204);
    },
  );

  router.post(
    '/auth/login',
    rateLimit('loginPerIp', limits.loginPerIp, byIp),
    rateLimit('loginPerAccountIp', limits.loginPerAccountIp, byBodyEmailAndIp),
    async (req, res) => {
      const input = loginInputSchema.parse(req.body);
      const wait = await loginDelay.delayFor(input.email);
      if (wait > 0) await sleep(wait);
      const { user, token } = await accounts.login(input, meta(req)).catch(async (err: unknown) => {
        if (err instanceof AppError && err.status === 401) await loginDelay.fail(input.email);
        throw err;
      });
      await loginDelay.reset(input.email);
      setSession(res, token);
      const body: Me = { user, businesses: await membershipsOf(user.id) };
      res.json(body);
    },
  );

  router.post('/auth/logout', async (req, res) => {
    const token = readCookie(req.headers.cookie, cookieName);
    if (token) await accounts.logout(token);
    res.clearCookie(cookieName, { ...cookieOptions, maxAge: undefined });
    res.sendStatus(204);
  });

  router.post(
    '/auth/forgot-password',
    rateLimit('loginPerIp', limits.loginPerIp, byIp),
    rateLimit('mailsPerAccount', limits.mailsPerAccount, byBodyEmail),
    async (req, res) => {
      const input = forgotPasswordInputSchema.parse(req.body);
      await accounts.forgotPassword(input);
      res.sendStatus(202);
    },
  );

  router.post(
    '/auth/reset-password',
    rateLimit('linkPerIp', limits.linkPerIp, byIp),
    async (req, res) => {
      const input = resetPasswordInputSchema.parse(req.body);
      await accounts.resetPassword(input);
      res.clearCookie(cookieName, { ...cookieOptions, maxAge: undefined });
      res.sendStatus(204);
    },
  );

  router.get('/me', requireAuth, async (_req, res) => {
    const { user } = authOf(res);
    const body: Me = { user, businesses: await membershipsOf(user.id) };
    res.json(body);
  });

  router.patch('/me', requireAuth, async (req, res) => {
    const changes = updateMeInputSchema.parse(req.body);
    const user = await accounts.updateMe(authOf(res).user.id, changes);
    const body: Me = { user, businesses: await membershipsOf(user.id) };
    res.json(body);
  });

  router.get('/me/export', requireAuth, async (_req, res) => {
    const data = await privacy.exportData(authOf(res).user.id);
    res.attachment('turnok-mis-datos.json').json(data);
  });

  // Pide la contraseña: mismo límite que el login, contra probar contraseñas con una sesión robada.
  router.delete(
    '/me',
    requireAuth,
    rateLimit('loginPerIp', limits.loginPerIp, byIp),
    async (req, res) => {
      const { password } = deleteMeInputSchema.parse(req.body);
      await privacy.deleteAccount(authOf(res).user.id, password);
      res.clearCookie(cookieName, { ...cookieOptions, maxAge: undefined });
      res.sendStatus(204);
    },
  );

  return router;
}
