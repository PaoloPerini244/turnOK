import {
  forgotPasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
  resetPasswordInputSchema,
  updateMeInputSchema,
  verifyEmailInputSchema,
  type Me,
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
import { byBodyEmail, byIp, rateLimit, type RateLimitRule } from '../../http/rate-limit.ts';
import { SESSION_TTL_MS, type AccountsService, type Authenticated } from './service.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Límites de 🔗 API › Límites de pedidos. */
export const defaultAuthLimits = {
  loginPerIp: { limit: 5, windowMs: MINUTE },
  loginPerAccount: { limit: 10, windowMs: HOUR },
  registerPerIp: { limit: 5, windowMs: HOUR },
  linkPerIp: { limit: 10, windowMs: MINUTE },
  resendPerUser: { limit: 3, windowMs: HOUR },
} satisfies Record<string, RateLimitRule>;
export type AuthLimits = typeof defaultAuthLimits;

const COOKIE = 'sid';

export interface AccountRoutesDeps {
  accounts: AccountsService;
  appUrl: string;
  limits?: AuthLimits | undefined;
}

/** Usuario de la sesión: solo existe en rutas detrás de `requireAuth`. */
export function authOf(res: Response): Authenticated & { token: string } {
  return res.locals.auth as Authenticated & { token: string };
}

export function accountRoutes({
  accounts,
  appUrl,
  limits = defaultAuthLimits,
}: AccountRoutesDeps): Router {
  const router = Router();
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: new URL(appUrl).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
  const setSession = (res: Response, token: string) => res.cookie(COOKIE, token, cookieOptions);
  const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });

  const requireAuth: RequestHandler = async (req, res, next) => {
    const token = readCookie(req.headers.cookie, COOKIE);
    const auth = token ? await accounts.authenticate(token) : null;
    if (!token || !auth) throw new AppError(401, 'UNAUTHENTICATED', 'Tenés que iniciar sesión');
    if (auth.renewed) setSession(res, token);
    res.locals.auth = { ...auth, token };
    next();
  };

  // Nada de lo que tiene sesión se guarda en cachés.
  router.use(['/auth', '/me'], (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.post('/auth/register', rateLimit(limits.registerPerIp, byIp), async (req, res) => {
    const input = registerInputSchema.parse(req.body);
    const { user, token } = await accounts.register(input, meta(req));
    setSession(res, token);
    const body: Me = { user };
    res.status(201).json(body);
  });

  router.post('/auth/verify-email', rateLimit(limits.linkPerIp, byIp), async (req, res) => {
    const { token } = verifyEmailInputSchema.parse(req.body);
    await accounts.verifyEmail(token);
    res.sendStatus(204);
  });

  router.post(
    '/auth/resend-verification',
    requireAuth,
    rateLimit(limits.resendPerUser, (_req, res) => authOf(res).user.id),
    async (_req, res) => {
      await accounts.resendVerification(authOf(res).user);
      res.sendStatus(204);
    },
  );

  router.post(
    '/auth/login',
    rateLimit(limits.loginPerIp, byIp),
    rateLimit(limits.loginPerAccount, byBodyEmail),
    async (req, res) => {
      const input = loginInputSchema.parse(req.body);
      const { user, token } = await accounts.login(input, meta(req));
      setSession(res, token);
      const body: Me = { user };
      res.json(body);
    },
  );

  router.post('/auth/logout', async (req, res) => {
    const token = readCookie(req.headers.cookie, COOKIE);
    if (token) await accounts.logout(token);
    res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined });
    res.sendStatus(204);
  });

  router.post(
    '/auth/forgot-password',
    rateLimit(limits.loginPerIp, byIp),
    rateLimit(limits.loginPerAccount, byBodyEmail),
    async (req, res) => {
      const input = forgotPasswordInputSchema.parse(req.body);
      await accounts.forgotPassword(input);
      res.sendStatus(202);
    },
  );

  router.post('/auth/reset-password', rateLimit(limits.linkPerIp, byIp), async (req, res) => {
    const input = resetPasswordInputSchema.parse(req.body);
    await accounts.resetPassword(input);
    res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined });
    res.sendStatus(204);
  });

  router.get('/me', requireAuth, (_req, res) => {
    const body: Me = { user: authOf(res).user };
    res.json(body);
  });

  router.patch('/me', requireAuth, async (req, res) => {
    const changes = updateMeInputSchema.parse(req.body);
    const body: Me = { user: await accounts.updateMe(authOf(res).user.id, changes) };
    res.json(body);
  });

  return router;
}
