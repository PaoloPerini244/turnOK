/**
 * Demo pública (🚀 Deploy › Demo pública): usuarios de prueba que se muestran en el login y en el
 * README. Los carga `pnpm db:seed` y se reinician cada noche. Sus mails no salen (van al log).
 */
export const demoSlug = 'peluqueria-demo';
export const demoPassword = 'waver-demo-2026';
export const demoUsers = [
  {
    role: 'Administradora',
    email: 'admin@demo.waver',
    name: 'Laura (administradora)',
    legacyEmail: 'admin@demo.turnok',
  },
  {
    role: 'Empleada',
    email: 'empleado@demo.waver',
    name: 'Ana (empleada)',
    legacyEmail: 'empleado@demo.turnok',
  },
] as const;
/** Quien reservó los turnos de ejemplo: un cliente sin cuenta (reserva sin entrar). */
export const demoCustomer = {
  name: 'Carlos Gómez',
  email: 'carlos@example.com',
  phone: '+54 11 5555-0102',
} as const;
/** Cuenta del cliente de la demo de antes (hasta el Hito 31): el seed la borra. */
export const legacyDemoCustomerEmail = 'cliente@demo.turnok';
