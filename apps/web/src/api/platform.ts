import { useQuery } from '@tanstack/react-query';
import { platformSummarySchema } from '@turnok/shared';
import { apiRequest } from './client.ts';

/** Resumen de toda la plataforma (solo `PLATFORM_ADMINS` con segundo factor). */
export function usePlatformSummary() {
  return useQuery({
    queryKey: ['platform', 'summary'],
    queryFn: () => apiRequest('/platform/summary', { schema: platformSummarySchema }),
    retry: false,
  });
}
