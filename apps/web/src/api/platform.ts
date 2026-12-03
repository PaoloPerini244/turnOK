import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  platformBusinessRowSchema,
  platformBusinessSchema,
  platformPageSchema,
  platformSummarySchema,
  platformUserRowSchema,
} from '@turnok/shared';
import type { z } from 'zod';
import { apiRequest } from './client.ts';

/** Resumen de toda la plataforma (solo `PLATFORM_ADMINS` con segundo factor). */
export function usePlatformSummary() {
  return useQuery({
    queryKey: ['platform', 'summary'],
    queryFn: () => apiRequest('/platform/summary', { schema: platformSummarySchema }),
    retry: false,
  });
}

/** Lista paginada por cursor («Cargar más»), con búsqueda. */
function usePlatformList<T extends z.ZodType>(path: string, item: T, query: string) {
  return useInfiniteQuery({
    queryKey: ['platform', path, query],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: '20' });
      if (query) params.set('query', query);
      if (pageParam) params.set('cursor', pageParam);
      return apiRequest(`/platform/${path}?${params.toString()}`, {
        schema: platformPageSchema(item),
      });
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
}

export const usePlatformBusinesses = (query: string) =>
  usePlatformList('businesses', platformBusinessRowSchema, query);

export const usePlatformUsers = (query: string) =>
  usePlatformList('users', platformUserRowSchema, query);

export function usePlatformBusiness(id: string) {
  return useQuery({
    queryKey: ['platform', 'business', id],
    queryFn: () => apiRequest(`/platform/businesses/${id}`, { schema: platformBusinessSchema }),
    retry: false,
  });
}
