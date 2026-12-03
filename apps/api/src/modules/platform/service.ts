import {
  platformBusinessRowSchema,
  platformBusinessSchema,
  platformSummarySchema,
  platformUserRowSchema,
  type PlatformBusiness,
  type PlatformBusinessRow,
  type PlatformListQuery,
  type PlatformSummary,
  type PlatformUserRow,
} from '@turnok/shared';
import { sql, type Kysely, type Transaction } from 'kysely';
import { z } from 'zod';
import type { Database } from '../../db/schema.ts';

export interface PlatformServiceDeps {
  db: Kysely<Database>;
}

export type PlatformService = ReturnType<typeof createPlatformService>;

export interface PlatformPage<T> {
  data: T[];
  nextCursor: string | null;
}

const businessRows = z.array(platformBusinessRowSchema.extend({ cursor: z.string() }));
const userRows = z.array(platformUserRowSchema.extend({ cursor: z.string() }));

/** Página de `limit` filas: la función de la base trae una de más para saber si sigue. */
function toPage<T extends { cursor: string }>(
  rows: T[],
  limit: number,
): PlatformPage<Omit<T, 'cursor'>> {
  const data = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? (data.at(-1)?.cursor ?? null) : null;
  return {
    data: data.map((row) => {
      const { cursor, ...rest } = row;
      void cursor;
      return rest;
    }),
    nextCursor,
  };
}

function cursorArgs(cursor: string | undefined) {
  const [at, id] = cursor ? cursor.split('_') : [];
  return { at: at ?? null, id: id ?? null };
}

/**
 * Lecturas de toda la plataforma (solo lectura). Cada una deja `platform.view` en
 * `platform_audit_log` en la misma transacción: si no se puede auditar, no se muestra.
 */
export function createPlatformService({ db }: PlatformServiceDeps) {
  const audited = <T>(
    actorUserId: string,
    data: Record<string, unknown>,
    read: (trx: Transaction<Database>) => Promise<T>,
  ) =>
    db.transaction().execute(async (trx) => {
      await trx
        .insertInto('platform_audit_log')
        .values({ actor_user_id: actorUserId, action: 'platform.view', data: JSON.stringify(data) })
        .execute();
      return read(trx);
    });

  /** Lo que queda en la auditoría de una lista: la sección y los filtros. */
  const listAudit = (section: string, { query, cursor }: PlatformListQuery) => ({
    section,
    ...(query === undefined ? {} : { query }),
    ...(cursor === undefined ? {} : { cursor }),
  });

  return {
    async summary(actorUserId: string): Promise<PlatformSummary> {
      return audited(actorUserId, { section: 'summary' }, async (trx) => {
        const { rows } = await sql<{
          summary: unknown;
        }>`select platform.summary() as summary`.execute(trx);
        return platformSummarySchema.parse(rows[0]?.summary);
      });
    },

    async businesses(
      actorUserId: string,
      input: PlatformListQuery,
    ): Promise<PlatformPage<PlatformBusinessRow>> {
      return audited(actorUserId, listAudit('businesses', input), async (trx) => {
        const { at, id } = cursorArgs(input.cursor);
        const { rows } = await sql<{ page: unknown }>`
          select platform.businesses(${input.query ?? null}, ${at}::timestamptz, ${id}::uuid,
            ${input.limit + 1}) as page`.execute(trx);
        return toPage(businessRows.parse(rows[0]?.page), input.limit);
      });
    },

    /** Detalle de un negocio; `null` si no existe. */
    async business(actorUserId: string, businessId: string): Promise<PlatformBusiness | null> {
      return audited(actorUserId, { section: 'business', businessId }, async (trx) => {
        const { rows } = await sql<{
          business: unknown;
        }>`select platform.business(${businessId}::uuid) as business`.execute(trx);
        const business = rows[0]?.business;
        return business ? platformBusinessSchema.parse(business) : null;
      });
    },

    async users(
      actorUserId: string,
      input: PlatformListQuery,
    ): Promise<PlatformPage<PlatformUserRow>> {
      return audited(actorUserId, listAudit('users', input), async (trx) => {
        const { at, id } = cursorArgs(input.cursor);
        const { rows } = await sql<{ page: unknown }>`
          select platform.users(${input.query ?? null}, ${at}::timestamptz, ${id}::uuid,
            ${input.limit + 1}) as page`.execute(trx);
        return toPage(userRows.parse(rows[0]?.page), input.limit);
      });
    },
  };
}
