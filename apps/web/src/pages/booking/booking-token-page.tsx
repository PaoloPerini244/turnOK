import { Alert, App, Button, Card, Flex, Popconfirm, Result, Spin, Tag, Typography } from 'antd';
import { Link, useSearchParams } from 'react-router';
import { bookingTokenHeader, useBookingByToken, useCancelByToken } from '../../api/bookings.ts';
import { downloadFile } from '../../api/client.ts';
import { statusLabels, whenLabel } from './format.ts';
import { ReceiptUpload } from './receipt-upload.tsx';
import { AppShell } from '../../components/app-shell.tsx';

/**
 * `/turnos/ver?token=`: ver, cancelar, agregar al calendario o subir el comprobante desde el mail,
 * sin cuenta.
 */
export function BookingTokenPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const booking = useBookingByToken(token);
  const cancel = useCancelByToken(token);
  const { message } = App.useApp();

  if (!token || booking.isError) {
    return (
      <AppShell>
        <Result
          status="404"
          title="Este enlace ya no sirve"
          subTitle="Cada mail nuevo del turno trae un enlace nuevo: buscá el último que te mandamos."
          extra={<Link to="/">Ir al inicio</Link>}
        />
      </AppShell>
    );
  }
  if (booking.isPending) {
    return (
      <AppShell>
        <Spin style={{ display: 'block', margin: '48px auto' }} />
      </AppShell>
    );
  }

  const b = booking.data;
  const status = statusLabels[b.status];
  const active = b.status === 'CONFIRMED' || b.status === 'PENDING_PAYMENT';
  const late = new Date() > new Date(b.cancelDeadline);

  return (
    <AppShell maxWidth={560}>
      <Flex vertical gap="middle">
        <Card title={b.business.name} extra={<Tag color={status.color}>{status.text}</Tag>}>
          <Flex vertical gap="small">
            <Typography.Text strong>
              {b.serviceName} con {b.resourceName}
            </Typography.Text>
            <Typography.Text>{whenLabel(b.startsAt)}</Typography.Text>
            {b.business.address && (
              <Typography.Text type="secondary">{b.business.address}</Typography.Text>
            )}
            {b.status === 'PENDING_PAYMENT' && <ReceiptUpload booking={b} token={token} />}
            {b.receipt?.status === 'REJECTED' && b.receipt.rejectReason && (
              <Alert
                type="warning"
                showIcon
                title="El negocio rechazó el comprobante"
                description={b.receipt.rejectReason}
              />
            )}
            {cancel.isError && <Alert type="error" showIcon title={cancel.error.message} />}
            {active && (
              <Flex gap="small" wrap>
                <Button
                  onClick={() =>
                    void downloadFile(
                      '/public/booking/calendar.ics',
                      'turno.ics',
                      bookingTokenHeader(token),
                    ).catch((error: Error) => void message.error(error.message))
                  }
                >
                  Agregar al calendario
                </Button>
                <Popconfirm
                  title="¿Cancelar el turno?"
                  description={
                    late ? 'Ya pasó el plazo del negocio: queda registrada como tardía.' : undefined
                  }
                  okText="Cancelar turno"
                  cancelText="Volver"
                  onConfirm={() => cancel.mutate()}
                >
                  <Button danger loading={cancel.isPending}>
                    Cancelar
                  </Button>
                </Popconfirm>
              </Flex>
            )}
          </Flex>
        </Card>
        <Link to={`/${b.business.slug}`}>Sacar otro turno en {b.business.name}</Link>
      </Flex>
    </AppShell>
  );
}
