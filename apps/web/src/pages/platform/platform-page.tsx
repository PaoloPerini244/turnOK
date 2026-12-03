import type { PlatformSummary } from '@turnok/shared';
import { Alert, Card, Col, Flex, Row, Spin, Statistic, Typography } from 'antd';
import { lazy, Suspense, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { useMe } from '../../api/accounts.ts';
import { ApiError } from '../../api/client.ts';
import { usePlatformSummary } from '../../api/platform.ts';
import { PersonShell } from '../../components/app-shell.tsx';
import { NotFoundPage } from '../not-found-page.tsx';

const TrendChart = lazy(() => import('./trend-chart.tsx'));

const loading = (
  <Flex align="center" justify="center" style={{ minHeight: 200 }}>
    <Spin />
  </Flex>
);

/**
 * Panel de la plataforma (solo lectura, `PLATFORM_ADMINS`). Para el resto es una página que no
 * existe, igual que la API.
 */
export function PlatformPage() {
  const me = useMe();
  if (me.isPending) return loading;
  if (!me.data) return <Navigate to="/entrar?next=/plataforma" replace />;
  if (!me.data.platformAdmin) return <NotFoundPage />;
  return (
    <PersonShell>
      <Summary />
    </PersonShell>
  );
}

function Summary() {
  const summary = usePlatformSummary();
  return (
    <Flex vertical gap="middle">
      <Typography.Title level={2} style={{ margin: 0 }}>
        Plataforma
      </Typography.Title>
      <Typography.Text type="secondary">
        Resumen de todos los negocios, solo para mirar. Cada consulta queda en la auditoría.
      </Typography.Text>
      {summary.isPending && loading}
      {summary.isError &&
        (summary.error instanceof ApiError && summary.error.code === 'MFA_REQUIRED' ? (
          <Alert
            type="warning"
            showIcon
            title="Activá el segundo factor para entrar al panel"
            description={<Link to="/cuenta">Ir a Mi cuenta</Link>}
          />
        ) : (
          <Alert type="error" showIcon title={summary.error.message} />
        ))}
      {summary.data && <SummaryView data={summary.data} />}
    </Flex>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title} size="small">
      <Row gutter={[16, 16]}>{children}</Row>
    </Card>
  );
}

function Stat({ title, value }: { title: string; value: number }) {
  return (
    <Col xs={12} md={6}>
      <Statistic title={title} value={value} />
    </Col>
  );
}

function SummaryView({ data }: { data: PlatformSummary }) {
  const { businesses, users, bookings, jobs7 } = data;
  return (
    <>
      <Block title="Negocios">
        <Stat title="Activos" value={businesses.active} />
        <Stat title="Nuevos (7 días)" value={businesses.new7} />
        <Stat title="Nuevos (30 días)" value={businesses.new30} />
        <Stat title="Con turnos (30 días)" value={businesses.withBookings30} />
      </Block>
      <Block title="Personas">
        <Stat title="Cuentas" value={users.total} />
        <Stat title="Nuevas (7 días)" value={users.new7} />
        <Stat title="Mail confirmado" value={users.verified} />
        <Stat title="Con segundo factor" value={users.mfa} />
      </Block>
      <Block title="Turnos (30 días)">
        <Stat title="Creados" value={bookings.created30} />
        <Stat title="Cancelados" value={bookings.cancelled30} />
        <Stat title="Ausentes" value={bookings.noShow30} />
        <Stat title="Próximos" value={bookings.upcoming} />
      </Block>
      <Block title="Pendientes y cola (7 días)">
        <Stat title="Comprobantes por revisar" value={data.receiptsPending} />
        <Stat title="Trabajos hechos" value={jobs7.completed} />
        <Stat title="Trabajos fallidos" value={jobs7.failed} />
        <Stat title="Trabajos en espera" value={jobs7.pending} />
      </Block>
      <Card title="Turnos por día (30 días)" size="small">
        <Suspense fallback={loading}>
          <TrendChart trend={data.trend} />
        </Suspense>
      </Card>
      <Typography.Text type="secondary">
        Actualizado: {new Date(data.generatedAt).toLocaleString('es-AR')}
      </Typography.Text>
    </>
  );
}
