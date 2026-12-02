import type { FormRule } from 'antd';
import type { z } from 'zod';

/** Regla de Form de antd a partir de un esquema Zod de `@turnok/shared`. */
export function zodRule(schema: z.ZodType): FormRule {
  return {
    validator: (_rule, value: unknown) => {
      const result = schema.safeParse(value ?? '');
      return result.success
        ? Promise.resolve()
        : Promise.reject(new Error(result.error.issues[0]?.message ?? 'Dato inválido'));
    },
  };
}

/** Solo rutas internas (evita redirigir a otro sitio con `?next=`). */
export function safeNext(next: string | null) {
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/cuenta';
}
