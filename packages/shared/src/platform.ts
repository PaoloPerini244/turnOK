import { z } from 'zod';

const count = z.number().int().nonnegative();

/** Un día del gráfico de tendencia (fecha de Argentina, `AAAA-MM-DD`). */
export const platformTrendDaySchema = z.object({
  day: z.string(),
  created: count,
  cancelled: count,
  noShow: count,
});
export type PlatformTrendDay = z.infer<typeof platformTrendDaySchema>;

/**
 * Respuesta de `GET /platform/summary`: solo conteos de toda la plataforma, sin datos personales
 * (ver 🔗 API › Plataforma).
 */
export const platformSummarySchema = z.object({
  businesses: z.object({
    active: count,
    archived: count,
    new7: count,
    new30: count,
    withBookings30: count,
  }),
  users: z.object({ total: count, new7: count, new30: count, verified: count, mfa: count }),
  bookings: z.object({
    created30: count,
    cancelled30: count,
    noShow30: count,
    upcoming: count,
  }),
  receiptsPending: count,
  jobs7: z.object({ completed: count, failed: count, pending: count }),
  trend: z.array(platformTrendDaySchema),
  generatedAt: z.string(),
});
export type PlatformSummary = z.infer<typeof platformSummarySchema>;

const isoDate = z.string();
const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Cursor de las listas de la plataforma: `alta ISO con microsegundos_id` (lo arma la base).
 */
const platformCursorSchema = z
  .string()
  .max(100)
  .refine((cursor) => {
    const [at = '', id = '', ...rest] = cursor.split('_');
    return (
      rest.length === 0 &&
      uuidLike.test(id) &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(at) &&
      !Number.isNaN(Date.parse(at))
    );
  }, 'El cursor de la página no es válido');

/** Query de `GET /platform/businesses` y `GET /platform/users`. */
export const platformListQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((q) => q || undefined),
  cursor: platformCursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PlatformListQuery = z.infer<typeof platformListQuerySchema>;

const memberRole = z.enum(['admin', 'staff']);

/** Fila de la lista de negocios: sin datos de sus clientes, solo conteos. */
export const platformBusinessRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  createdAt: isoDate,
  archived: z.boolean(),
  ownerEmail: z.string().nullable(),
  members: count,
  services: count,
  bookings30: count,
  lastActivityAt: isoDate.nullable(),
});
export type PlatformBusinessRow = z.infer<typeof platformBusinessRowSchema>;

/** Detalle de `GET /platform/businesses/:id`. */
export const platformBusinessSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  timezone: z.string(),
  currency: z.string(),
  createdAt: isoDate,
  archived: z.boolean(),
  lastActivityAt: isoDate.nullable(),
  members: z.array(
    z.object({ email: z.string(), role: memberRole, mfa: z.boolean(), archived: z.boolean() }),
  ),
  counts: z.object({
    services: count,
    resources: count,
    customers: count,
    bookingsTotal: count,
    bookings30: count,
    upcoming: count,
    receiptsPending: count,
    files: count,
    filesBytes: count,
  }),
});
export type PlatformBusiness = z.infer<typeof platformBusinessSchema>;

/** Fila de la lista de cuentas: sin teléfono ni secretos. */
export const platformUserRowSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  createdAt: isoDate,
  verified: z.boolean(),
  mfa: z.boolean(),
  mfaExempt: z.boolean(),
  lastSeenAt: isoDate.nullable(),
  businesses: z.array(z.object({ id: z.string(), name: z.string(), role: memberRole })),
});
export type PlatformUserRow = z.infer<typeof platformUserRowSchema>;

/** Página de una lista de la plataforma. */
export const platformPageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), nextCursor: z.string().nullable() });
