import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  meSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type Me,
  type RegisterInput,
  type ResetPasswordInput,
  type UpdateMeInput,
} from '@turnok/shared';
import { ApiError, apiRequest } from './client.ts';

const meKey = ['me'] as const;

/** Usuario de la sesión, o `null` si no inició sesión. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async (): Promise<Me | null> => {
      try {
        return await apiRequest('/me', { schema: meSchema });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

/** Mutación que deja la sesión al día al terminar. */
function useSessionMutation<Input, Output>(fn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      if (data && typeof data === 'object' && 'user' in data) {
        queryClient.setQueryData(meKey, data);
      } else {
        void queryClient.invalidateQueries({ queryKey: meKey });
      }
    },
  });
}

export const useRegister = () =>
  useSessionMutation((input: RegisterInput) =>
    apiRequest('/auth/register', { method: 'POST', body: input, schema: meSchema }),
  );

export const useLogin = () =>
  useSessionMutation((input: LoginInput) =>
    apiRequest('/auth/login', { method: 'POST', body: input, schema: meSchema }),
  );

/**
 * Deja la app sin sesión. Se llama después de navegar fuera de la pantalla protegida: si no, esa
 * pantalla ve la sesión vacía y manda a «Entrar» antes.
 */
function useForgetSession() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.setQueryData(meKey, null);
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== meKey[0] });
  };
}

/** Cierra la sesión; quien la usa navega y después llama a `forget`. */
export function useLogout() {
  const forget = useForgetSession();
  const mutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
  });
  return { ...mutation, forget };
}

/** Borra la cuenta (pide la contraseña); como `useLogout`, después de navegar va `forget`. */
export function useDeleteAccount() {
  const forget = useForgetSession();
  const mutation = useMutation({
    mutationFn: (password: string) => apiRequest('/me', { method: 'DELETE', body: { password } }),
  });
  return { ...mutation, forget };
}

export const useVerifyEmail = () =>
  useSessionMutation((token: string) =>
    apiRequest('/auth/verify-email', { method: 'POST', body: { token } }),
  );

export const useResendVerification = () =>
  useMutation({
    mutationFn: () => apiRequest('/auth/resend-verification', { method: 'POST' }),
  });

export const useForgotPassword = () =>
  useMutation({
    mutationFn: (input: ForgotPasswordInput) =>
      apiRequest('/auth/forgot-password', { method: 'POST', body: input }),
  });

export const useResetPassword = () =>
  useSessionMutation((input: ResetPasswordInput) =>
    apiRequest('/auth/reset-password', { method: 'POST', body: input }),
  );

export const useUpdateMe = () =>
  useSessionMutation((input: UpdateMeInput) =>
    apiRequest('/me', { method: 'PATCH', body: input, schema: meSchema }),
  );
