import type { Kysely } from 'kysely';
import type { Database } from '../../db/schema.ts';

export interface FutureBooking {
  id: string;
  startsAt: string;
}

/**
 * Turnos futuros activos de un recurso, servicio o empleado: con alguno, no se puede archivar
 * (`409 HAS_FUTURE_BOOKINGS`). Los turnos llegan con el Hito 3; hasta entonces no hay ninguno.
 */
export function findFutureBookings(
  ...args: [trx: Kysely<Database>, filter: { resourceId?: string; serviceId?: string }]
): Promise<FutureBooking[]> {
  void args;
  return Promise.resolve([]);
}
