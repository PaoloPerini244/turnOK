import { errorResponseSchema, type ErrorCode } from '@turnok/shared';
import type { FormInstance } from 'antd';
import type { z } from 'zod';

/** Error de la API con su código y mensaje (ver 🔗 API › Reglas generales). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly details: unknown;

  constructor(status: number, code: ApiError['code'], message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  schema?: z.ZodType<T>;
  headers?: Record<string, string>;
}

export async function apiRequest<T = void>(
  path: string,
  { method = 'GET', body, schema, headers }: RequestOptions<T> = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No hay conexión con el servidor. Probá de nuevo.');
  }
  if (!res.ok) {
    const parsed = errorResponseSchema.safeParse(await res.json().catch(() => null));
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiError(res.status, code, message, details);
    }
    throw new ApiError(res.status, 'INTERNAL_ERROR', 'Algo salió mal. Probá de nuevo.');
  }
  if (!schema) return undefined as T;
  // 204 sin cuerpo: lo decide el esquema (por ejemplo, uno `optional()`).
  return schema.parse(res.status === 204 ? undefined : await res.json());
}

/** Baja un archivo de la API pasando cabeceras (un enlace común no puede mandarlas). */
export async function downloadFile(
  path: string,
  filename: string,
  headers: Record<string, string>,
) {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { headers });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No hay conexión con el servidor. Probá de nuevo.');
  }
  if (!res.ok) throw new ApiError(res.status, 'INTERNAL_ERROR', 'No se pudo bajar el archivo.');
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Errores por campo que manda la API (`VALIDATION_ERROR`), para mostrarlos en el formulario. */
export function fieldErrorsOf(error: unknown): { name: string; errors: string[] }[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return [];
  return (error.details as { path?: unknown[]; message?: string }[])
    .filter((d) => typeof d.path?.[0] === 'string' && d.message)
    .map((d) => ({ name: d.path?.[0] as string, errors: [d.message as string] }));
}

/** Muestra en el formulario los errores por campo de la API. Devuelve si había alguno. */
export function showFieldErrors<T>(form: FormInstance<T>, error: unknown): boolean {
  const fields = fieldErrorsOf(error);
  form.setFields(fields as Parameters<FormInstance<T>['setFields']>[0]);
  return fields.length > 0;
}

/** ¿El error es «tiene turnos futuros»? Ahí se ofrece reasignar en vez de mostrar el error. */
export const hasFutureBookings = (error: Error) =>
  error instanceof ApiError && error.code === 'HAS_FUTURE_BOOKINGS';
