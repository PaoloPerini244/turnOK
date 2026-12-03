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
