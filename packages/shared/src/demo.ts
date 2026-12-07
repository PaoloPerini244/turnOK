/**
 * Demo pública (🚀 Deploy › Demo pública): usuarios de prueba que se muestran en el login y en el
 * README. Los carga `pnpm db:seed` y se reinician cada noche. Sus mails no salen (van al log).
 */
export const demoSlug = 'peluqueria-demo';
export const demoPassword = 'turnok-demo-2026';
export const demoUsers = [
  { role: 'Administradora', email: 'admin@demo.turnok', name: 'Laura (administradora)' },
  { role: 'Empleada', email: 'empleado@demo.turnok', name: 'Ana (empleada)' },
] as const;
/** Quien reservó los turnos de ejemplo: no se ofrece en el login (el cliente reserva sin entrar). */
export const demoCustomer = { email: 'cliente@demo.turnok', name: 'Carlos (cliente)' } as const;
