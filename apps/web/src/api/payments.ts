import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  auditEntrySchema,
  receiptSchema,
  receiptUploadSchema,
  type ReceiptStatus,
} from '@turnok/shared';
import { z } from 'zod';
import { apiRequest } from './client.ts';

/** El cliente sube el comprobante: pide la URL, sube directo al almacenamiento y confirma. */
export function useUploadReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ bookingId, file }: { bookingId: string; file: File }) => {
      const upload = await apiRequest(`/me/bookings/${bookingId}/receipt/upload-url`, {
        method: 'POST',
        body: { contentType: file.type, sizeBytes: file.size },
        schema: receiptUploadSchema,
      });
      const res = await fetch(upload.uploadUrl, {
        method: 'PUT',
        headers: upload.headers,
        body: file,
      });
      if (!res.ok) throw new Error('No se pudo subir el comprobante. Probá de nuevo.');
      await apiRequest(`/me/bookings/${bookingId}/receipt`, {
        method: 'POST',
        body: { fileId: upload.fileId },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
  });
}

/** El cliente pide su comprobante: URL firmada de 5 minutos, en el momento de abrirla. */
export function ownReceiptUrl(bookingId: string) {
  return apiRequest(`/me/bookings/${bookingId}/receipt/file-url`, {
    schema: z.object({ url: z.string() }),
  });
}

export function useReceipts(businessId: string, status: ReceiptStatus) {
  return useQuery({
    queryKey: ['receipts', businessId, status],
    queryFn: () =>
      apiRequest(`/businesses/${businessId}/receipts?status=${status}`, {
        schema: z.object({ data: z.array(receiptSchema) }),
      }),
    refetchInterval: status === 'PENDING_REVIEW' ? 60_000 : false,
  });
}

export function useReceiptActions(businessId: string) {
  const queryClient = useQueryClient();
  const done = async () => {
    await queryClient.invalidateQueries({ queryKey: ['receipts', businessId] });
    await queryClient.invalidateQueries({ queryKey: ['agenda', businessId] });
  };
  const base = `/businesses/${businessId}/receipts`;
  return {
    approve: useMutation({
      mutationFn: (id: string) => apiRequest(`${base}/${id}/approve`, { method: 'POST' }),
      onSuccess: done,
    }),
    reject: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) =>
        apiRequest(`${base}/${id}/reject`, { method: 'POST', body: { reason } }),
      onSuccess: done,
    }),
    /** URL firmada de 5 minutos: se pide en el momento de abrirla. */
    fileUrl: (id: string) =>
      apiRequest(`${base}/${id}/file-url`, { schema: z.object({ url: z.string() }) }),
  };
}

export function useAuditLog(businessId: string, page: number) {
  return useQuery({
    queryKey: ['audit-log', businessId, page],
    queryFn: () =>
      apiRequest(`/businesses/${businessId}/audit-log?page=${page}`, {
        schema: z.object({ data: z.array(auditEntrySchema), page: z.number() }),
      }),
  });
}
