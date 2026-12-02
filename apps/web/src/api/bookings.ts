import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  agendaBookingSchema,
  availabilitySchema,
  bookingSchema,
  createdBookingSchema,
  customerSchema,
  publicBusinessSchema,
  type AgendaBooking,
  type CreateBookingInput,
  type RescheduleInput,
  type StaffBookingInput,
} from '@turnok/shared';
import { z } from 'zod';
import { apiRequest } from './client.ts';

const page = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), nextCursor: z.string().nullable() });
const agendaSchema = z.object({
  data: z.array(agendaBookingSchema),
  date: z.string(),
  serverTime: z.string(),
});
const reassignResultSchema = z.object({ moved: z.number(), failed: z.array(agendaBookingSchema) });

export function usePublicBusiness(slug: string) {
  return useQuery({
    queryKey: ['public-business', slug],
    queryFn: () => apiRequest(`/public/businesses/${slug}`, { schema: publicBusinessSchema }),
    retry: false,
  });
}

/** Horarios libres de un servicio entre dos fechas locales (`YYYY-MM-DD`). */
export function useAvailability(
  slug: string,
  params: {
    serviceId?: string | undefined;
    resourceId?: string | undefined;
    from: string;
    to: string;
  },
) {
  const { serviceId, resourceId, from, to } = params;
  return useQuery({
    queryKey: ['availability', slug, serviceId, resourceId, from, to],
    enabled: serviceId !== undefined,
    queryFn: () => {
      const query = new URLSearchParams({ serviceId: serviceId ?? '', from, to });
      if (resourceId) query.set('resourceId', resourceId);
      return apiRequest(`/public/businesses/${slug}/availability?${query.toString()}`, {
        schema: availabilitySchema,
      });
    },
  });
}

/** Reservar: la clave de idempotencia es una por intento y se reusa si se reintenta. */
export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateBookingInput;
      idempotencyKey: string;
    }) =>
      apiRequest('/bookings', {
        method: 'POST',
        body: input,
        headers: { 'Idempotency-Key': idempotencyKey },
        schema: createdBookingSchema,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['availability'] }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
  });
}

export function useMyBookings(scope: 'UPCOMING' | 'PAST') {
  return useQuery({
    queryKey: ['my-bookings', scope],
    queryFn: () =>
      apiRequest(`/me/bookings?scope=${scope}&limit=50`, { schema: page(bookingSchema) }),
  });
}

export function useMyBookingActions() {
  const queryClient = useQueryClient();
  const done = () => queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
  return {
    cancel: useMutation({
      mutationFn: (id: string) =>
        apiRequest(`/me/bookings/${id}/cancel`, {
          method: 'POST',
          body: {},
          schema: bookingSchema,
        }),
      onSuccess: done,
    }),
    reschedule: useMutation({
      mutationFn: ({ id, input }: { id: string; input: RescheduleInput }) =>
        apiRequest(`/me/bookings/${id}/reschedule`, {
          method: 'POST',
          body: input,
          schema: bookingSchema,
        }),
      onSuccess: done,
    }),
  };
}

/** El token del comprobante viaja en una cabecera, no en la URL de la API (ver 🔐 Seguridad). */
export const bookingTokenHeader = (token: string) => ({ 'X-Booking-Token': token });

export function useBookingByToken(token: string) {
  return useQuery({
    queryKey: ['booking-token', token],
    queryFn: () =>
      apiRequest('/public/booking', { schema: bookingSchema, headers: bookingTokenHeader(token) }),
    enabled: token !== '',
    retry: false,
  });
}

export function useCancelByToken(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest('/public/booking/cancel', {
        method: 'POST',
        body: {},
        schema: bookingSchema,
        headers: bookingTokenHeader(token),
      }),
    onSuccess: (booking) => queryClient.setQueryData(['booking-token', token], booking),
  });
}

/**
 * Agenda de un día. Consulta cada 45 s (solo con la pestaña visible, D22) pidiendo solo lo que
 * cambió desde la última vez (`since`) y lo mezcla con lo que ya tenía.
 */
export function useAgenda(businessId: string, date: string, resourceId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ['agenda', businessId, date, resourceId] as const;
  return useQuery({
    queryKey,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const previous = queryClient.getQueryData<z.infer<typeof agendaSchema>>(queryKey);
      const query = new URLSearchParams({ date });
      if (resourceId) query.set('resourceId', resourceId);
      if (previous) query.set('since', previous.serverTime);
      const fresh = await apiRequest(`/businesses/${businessId}/bookings?${query.toString()}`, {
        schema: agendaSchema,
      });
      if (!previous) return fresh;
      const byId = new Map<string, AgendaBooking>(previous.data.map((b) => [b.id, b]));
      for (const booking of fresh.data) byId.set(booking.id, booking);
      const data = [...byId.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      return { ...fresh, data };
    },
  });
}

export function useAgendaActions(businessId: string) {
  const queryClient = useQueryClient();
  const base = `/businesses/${businessId}/bookings`;
  // Lo cambiado vuelve en la próxima consulta con `since`; se fuerza para verlo ya.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['agenda', businessId] });
  const useAction = (name: 'cancel' | 'complete' | 'no-show') =>
    useMutation({
      mutationFn: (id: string) =>
        apiRequest(`${base}/${id}/${name}`, {
          method: 'POST',
          body: {},
          schema: agendaBookingSchema,
        }),
      onSuccess: refresh,
    });
  return {
    cancel: useAction('cancel'),
    complete: useAction('complete'),
    noShow: useAction('no-show'),
    notes: useMutation({
      mutationFn: ({ id, internalNotes }: { id: string; internalNotes: string | null }) =>
        apiRequest(`${base}/${id}/notes`, {
          method: 'PATCH',
          body: { internalNotes },
          schema: agendaBookingSchema,
        }),
      onSuccess: refresh,
    }),
    create: useMutation({
      mutationFn: (input: StaffBookingInput) =>
        apiRequest(base, { method: 'POST', body: input, schema: agendaBookingSchema }),
      onSuccess: refresh,
    }),
    reschedule: useMutation({
      mutationFn: ({ id, input }: { id: string; input: RescheduleInput }) =>
        apiRequest(`${base}/${id}/reschedule`, {
          method: 'POST',
          body: input,
          schema: agendaBookingSchema,
        }),
      onSuccess: refresh,
    }),
    /** Pasa los turnos futuros de un recurso a otro; devuelve los que no se pudieron mover. */
    reassign: useMutation({
      mutationFn: (input: { fromResourceId: string; toResourceId: string }) =>
        apiRequest(`${base}/reassign`, {
          method: 'POST',
          body: input,
          schema: reassignResultSchema,
        }),
      onSuccess: refresh,
    }),
  };
}

export function useCustomers(businessId: string, query: string) {
  return useQuery({
    queryKey: ['customers', businessId, query],
    queryFn: () =>
      apiRequest(
        `/businesses/${businessId}/customers?limit=50${query ? `&query=${encodeURIComponent(query)}` : ''}`,
        { schema: page(customerSchema) },
      ),
  });
}

export function useCustomerActions(businessId: string) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['customers', businessId] });
  return {
    setBlocked: useMutation({
      mutationFn: ({ id, blocked }: { id: string; blocked: boolean }) =>
        apiRequest(`/businesses/${businessId}/customers/${id}/${blocked ? 'block' : 'unblock'}`, {
          method: 'POST',
        }),
      onSuccess: refresh,
    }),
    setNotes: useMutation({
      mutationFn: ({ id, notes }: { id: string; notes: string | null }) =>
        apiRequest(`/businesses/${businessId}/customers/${id}`, {
          method: 'PATCH',
          body: { notes },
        }),
      onSuccess: refresh,
    }),
  };
}
