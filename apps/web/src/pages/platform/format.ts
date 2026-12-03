/** Fecha y hora en formato argentino, o una raya si no hay. */
export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
