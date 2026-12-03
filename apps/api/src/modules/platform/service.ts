import { platformSummarySchema, type PlatformSummary } from '@turnok/shared';
import { sql, type Kysely } from 'kysely';
import type { Database } from '../../db/schema.ts';

export interface PlatformServiceDeps {
  db: Kysely<Database>;
}

export type PlatformService = ReturnType<typeof createPlatformService>;

/**
 * Lecturas de toda la plataforma (solo lectura). Cada una deja `platform.view` en
 * `platform_audit_log` en la misma transacción: si no se puede auditar, no se muestra.
 */
export function createPlatformService({ db }: PlatformServiceDeps) {
  return {
    async summary(actorUserId: string): Promise<PlatformSummary> {
      return db.transaction().execute(async (trx) => {
        await trx
          .insertInto('platform_audit_log')
          .values({
            actor_user_id: actorUserId,
            action: 'platform.view',
            data: JSON.stringify({ section: 'summary' }),
          })
          .execute();
        const { rows } = await sql<{
          summary: unknown;
        }>`select platform.summary() as summary`.execute(trx);
        return platformSummarySchema.parse(rows[0]?.summary);
      });
    },
  };
}
