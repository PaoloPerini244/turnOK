import {
  auditQuerySchema,
  confirmReceiptInputSchema,
  receiptsQuerySchema,
  receiptUploadInputSchema,
  rejectReceiptInputSchema,
} from '@turnok/shared';
import { Router, type RequestHandler } from 'express';
import { idParam } from '../../http/params.ts';
import { authOf } from '../accounts/routes.ts';
import { memberOf } from '../businesses/policies.ts';
import type { PaymentsService } from './service.ts';

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
};

/** El cliente sube el comprobante de su turno (`/me/bookings/:id/receipt`). */
export function receiptRoutes({
  payments,
  requireAuth,
}: {
  payments: PaymentsService;
  requireAuth: RequestHandler;
}): Router {
  const router = Router();
  router.post('/me/bookings/:id/receipt/upload-url', noStore, requireAuth, async (req, res) => {
    const input = receiptUploadInputSchema.parse(req.body);
    res
      .status(201)
      .json(await payments.createReceiptUpload(authOf(res).user.id, idParam(req, 'id'), input));
  });
  router.get('/me/bookings/:id/receipt/file-url', noStore, requireAuth, async (req, res) => {
    res.json(await payments.ownReceiptUrl(authOf(res).user.id, idParam(req, 'id')));
  });
  router.post('/me/bookings/:id/receipt', noStore, requireAuth, async (req, res) => {
    const input = confirmReceiptInputSchema.parse(req.body);
    await payments.confirmReceipt(authOf(res).user.id, idParam(req, 'id'), input);
    res.status(204).end();
  });
  return router;
}

/** Revisión de comprobantes y auditoría, bajo `/businesses/:businessId`. */
export function businessPaymentRoutes(payments: PaymentsService): Router {
  const router = Router({ mergeParams: true });
  router.get('/receipts', async (req, res) => {
    const { status } = receiptsQuerySchema.parse(req.query);
    res.json({ data: await payments.list(memberOf(res), status) });
  });
  router.get('/receipts/:id/file-url', async (req, res) => {
    res.json(await payments.fileUrl(memberOf(res), idParam(req, 'id')));
  });
  router.post('/receipts/:id/approve', async (req, res) => {
    await payments.review(memberOf(res), idParam(req, 'id'), { approve: true });
    res.status(204).end();
  });
  router.post('/receipts/:id/reject', async (req, res) => {
    const { reason } = rejectReceiptInputSchema.parse(req.body);
    await payments.review(memberOf(res), idParam(req, 'id'), { approve: false, reason });
    res.status(204).end();
  });
  router.get('/audit-log', async (req, res) => {
    const { page } = auditQuerySchema.parse(req.query);
    res.json(await payments.auditLog(memberOf(res), page));
  });
  return router;
}
