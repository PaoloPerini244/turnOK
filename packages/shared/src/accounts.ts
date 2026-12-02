import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'El mail es demasiado largo')
  .pipe(z.email('Ingresá un mail válido'));

export const passwordSchema = z
  .string()
  .min(10, 'La contraseña tiene que tener 10 caracteres o más')
  .max(128, 'La contraseña puede tener hasta 128 caracteres');

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Ingresá tu nombre')
  .max(80, 'El nombre puede tener hasta 80 caracteres');

export const phoneSchema = z
  .string()
  .trim()
  .max(30, 'El teléfono puede tener hasta 30 caracteres')
  .regex(/^[+\d\s()-]*$/, 'Usá solo números, espacios, +, - y paréntesis')
  .transform((value) => (value === '' ? null : value));

/** Token de un enlace de mail (aleatorio, en base64url). */
export const linkTokenSchema = z.string().min(20).max(200);

export const registerInputSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.input<typeof registerInputSchema>;

export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Ingresá tu contraseña').max(128),
});
export type LoginInput = z.input<typeof loginInputSchema>;

export const forgotPasswordInputSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.input<typeof forgotPasswordInputSchema>;

export const resetPasswordInputSchema = z.object({
  token: linkTokenSchema,
  password: passwordSchema,
});
export type ResetPasswordInput = z.input<typeof resetPasswordInputSchema>;

export const verifyEmailInputSchema = z.object({ token: linkTokenSchema });
export type VerifyEmailInput = z.input<typeof verifyEmailInputSchema>;

export const updateMeInputSchema = z
  .object({ name: nameSchema, phone: phoneSchema.nullable() })
  .partial();
export type UpdateMeInput = z.input<typeof updateMeInputSchema>;

/** Borrar la cuenta pide la contraseña de nuevo. */
export const deleteMeInputSchema = z.object({ password: z.string().min(1).max(200) });
export type DeleteMeInput = z.input<typeof deleteMeInputSchema>;

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
});
export type User = z.infer<typeof userSchema>;

export const memberRoleSchema = z.enum(['ADMIN', 'STAFF']);
export type MemberRole = z.infer<typeof memberRoleSchema>;

/** Negocio en el que la persona es miembro, con su rol. */
export const membershipSchema = z.object({
  businessId: z.string(),
  name: z.string(),
  slug: z.string(),
  role: memberRoleSchema,
});
export type Membership = z.infer<typeof membershipSchema>;

/** Respuesta de `GET /me` (y de registro y login): la persona y sus negocios. */
export const meSchema = z.object({ user: userSchema, businesses: z.array(membershipSchema) });
export type Me = z.infer<typeof meSchema>;
