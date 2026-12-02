import type { Booking, Slot } from '@turnok/shared';
import {
  App,
  Button,
  Card,
  Empty,
  Flex,
  Layout,
  Modal,
  Popconfirm,
  Segmented,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useMe } from '../../api/accounts.ts';
import { useMyBookingActions, useMyBookings } from '../../api/bookings.ts';
import { dateOf, statusOf, todayIn, whenLabel } from './format.ts';
import { ReceiptUpload } from './receipt-upload.tsx';
import { SlotPicker } from './slot-picker.tsx';

/** Mis turnos en todos los negocios: próximos y pasados, cancelar y reprogramar. */
export function MyBookingsPage() {
  const me = useMe();
  const navigate = useNavigate();
  const [scope, setScope] = useState<'UPCOMING' | 'PAST'>('UPCOMING');
  const bookings = useMyBookings(scope);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);

  if (me.isPending) return <Spin style={{ display: 'block', margin: '48px auto' }} />;
  if (!me.data) return <Navigate to="/entrar?next=/mis-turnos" replace />;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content style={{ padding: 16 }}>
        <Flex vertical gap="middle" style={{ maxWidth: 720, margin: '0 auto' }}>
          <Flex justify="space-between" align="center" wrap gap="small">
            <Typography.Title level={2} style={{ margin: 0 }}>
              Mis turnos
            </Typography.Title>
            <Button onClick={() => void navigate('/cuenta')}>Mi cuenta</Button>
          </Flex>
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: 'UPCOMING', label: 'Próximos' },
              { value: 'PAST', label: 'Pasados' },
            ]}
          />
          {bookings.isPending ? (
            <Spin />
          ) : bookings.data?.data.length ? (
            bookings.data.data.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                upcoming={scope === 'UPCOMING'}
                onReschedule={() => setRescheduling(booking)}
              />
            ))
          ) : (
            <Empty
              description={
                scope === 'UPCOMING'
                  ? 'No tenés turnos por delante.'
                  : 'Todavía no hay turnos pasados.'
              }
            />
          )}
        </Flex>
        {rescheduling && (
          <RescheduleModal booking={rescheduling} onClose={() => setRescheduling(null)} />
        )}
      </Layout.Content>
    </Layout>
  );
}

function BookingCard({
  booking,
  upcoming,
  onReschedule,
}: {
  booking: Booking;
  upcoming: boolean;
  onReschedule: () => void;
}) {
  const { message } = App.useApp();
  const { cancel } = useMyBookingActions();
  const status = statusOf(booking);
  const late = new Date() > new Date(booking.cancelDeadline);

  return (
    <Card
      title={booking.business.name}
      extra={<Tag color={status.color}>{status.text}</Tag>}
      size="small"
    >
      <Flex vertical gap="small">
        <Typography.Text strong>
          {booking.serviceName} con {booking.resourceName}
        </Typography.Text>
        <Typography.Text>{whenLabel(booking.startsAt)}</Typography.Text>
        {booking.business.address && (
          <Typography.Text type="secondary">{booking.business.address}</Typography.Text>
        )}
        {booking.status === 'PENDING_PAYMENT' && <ReceiptUpload booking={booking} />}
        {booking.receipt?.status === 'REJECTED' && (
          <Typography.Text type="danger">
            El negocio rechazó el comprobante
            {booking.receipt.rejectReason ? `: ${booking.receipt.rejectReason}` : ''}.
          </Typography.Text>
        )}
        {upcoming && (
          <Flex gap="small" wrap>
            <Button href={`/api/v1/me/bookings/${booking.id}/calendar.ics`}>
              Agregar al calendario
            </Button>
            <Button onClick={onReschedule} disabled={late}>
              Reprogramar
            </Button>
            <Popconfirm
              title="¿Cancelar el turno?"
              description={
                late
                  ? 'Ya pasó el plazo del negocio: la cancelación queda registrada como tardía.'
                  : undefined
              }
              okText="Cancelar turno"
              cancelText="Volver"
              onConfirm={() =>
                cancel.mutate(booking.id, {
                  onSuccess: () => void message.success('Turno cancelado'),
                  onError: (error) => void message.error(error.message),
                })
              }
            >
              <Button danger loading={cancel.isPending}>
                Cancelar
              </Button>
            </Popconfirm>
          </Flex>
        )}
        {upcoming && late && (
          <Typography.Text type="secondary">
            Ya no se puede reprogramar: el plazo del negocio venció.
          </Typography.Text>
        )}
      </Flex>
    </Card>
  );
}

function RescheduleModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { message } = App.useApp();
  const { reschedule } = useMyBookingActions();
  const today = todayIn(booking.business.timezone);
  const [date, setDate] = useState(dateOf(booking.startsAt));
  const [slot, setSlot] = useState<Slot | null>(null);

  const save = () => {
    if (!slot) return;
    reschedule.mutate(
      {
        id: booking.id,
        input: {
          startsAt: slot.startsAt,
          resourceId: slot.resourceIds.includes(booking.resourceId)
            ? booking.resourceId
            : (slot.resourceIds[0] ?? booking.resourceId),
          version: booking.version,
        },
      },
      {
        onSuccess: () => {
          void message.success('Turno reprogramado');
          onClose();
        },
        onError: (error) => void message.error(error.message),
      },
    );
  };

  return (
    <Modal
      open
      title={`Reprogramar ${booking.serviceName}`}
      onCancel={onClose}
      onOk={save}
      okText="Guardar"
      cancelText="Volver"
      okButtonProps={{ disabled: !slot, loading: reschedule.isPending }}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        Ahora: {whenLabel(booking.startsAt)}
      </Typography.Paragraph>
      <SlotPicker
        slug={booking.business.slug}
        serviceId={booking.serviceId}
        date={date}
        minDate={today}
        onDateChange={(next) => {
          setDate(next);
          setSlot(null);
        }}
        selected={slot?.startsAt}
        onSelect={setSlot}
      />
    </Modal>
  );
}
