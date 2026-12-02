import type { Booking, Slot } from '@turnok/shared';
import {
  App,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { useMe } from '../../api/accounts.ts';
import { useMyBookingActions, useMyBookings } from '../../api/bookings.ts';
import { ownReceiptUrl } from '../../api/payments.ts';
import { PersonShell } from '../../components/app-shell.tsx';
import { dateOf, statusOf, todayIn, whenLabel } from './format.ts';
import { ReceiptUpload } from './receipt-upload.tsx';
import { SlotPicker } from './slot-picker.tsx';

/** Mis turnos en todos los negocios: próximos y pasados, cancelar y reprogramar. */
export function MyBookingsPage() {
  const me = useMe();
  const [scope, setScope] = useState<'UPCOMING' | 'PAST'>('UPCOMING');
  const bookings = useMyBookings(scope);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);

  if (me.isPending) return <Spin style={{ display: 'block', margin: '48px auto' }} />;
  if (!me.data) return <Navigate to="/entrar?next=/mis-turnos" replace />;

  return (
    <PersonShell>
      <Flex vertical gap="middle">
        <Typography.Title level={2} style={{ margin: 0 }}>
          Mis turnos
        </Typography.Title>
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
          <Row gutter={[16, 16]}>
            {bookings.data.data.map((booking) => (
              <Col key={booking.id} xs={24} md={12} xl={8}>
                <BookingCard
                  booking={booking}
                  upcoming={scope === 'UPCOMING'}
                  onReschedule={() => setRescheduling(booking)}
                />
              </Col>
            ))}
          </Row>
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
    </PersonShell>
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

  const openReceipt = async () => {
    // Se abre la pestaña antes de pedir la URL para que el navegador no la bloquee.
    const tab = window.open('', '_blank');
    try {
      const { url } = await ownReceiptUrl(booking.id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (error) {
      tab?.close();
      void message.error((error as Error).message);
    }
  };
  const { cancel } = useMyBookingActions();
  const status = statusOf(booking);
  const late = new Date() > new Date(booking.cancelDeadline);

  return (
    <Card
      title={booking.business.name}
      extra={<Tag color={status.color}>{status.text}</Tag>}
      size="small"
      style={{ height: '100%' }}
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
        {booking.receipt && booking.receipt.status !== 'REJECTED' && (
          <Button onClick={() => void openReceipt()} style={{ alignSelf: 'flex-start' }}>
            Ver mi comprobante
          </Button>
        )}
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
