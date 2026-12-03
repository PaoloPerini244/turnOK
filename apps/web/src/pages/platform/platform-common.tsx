import { Alert, Card, Col, Flex, Row, Spin, Statistic } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client.ts';

export function Loading() {
  return (
    <Flex align="center" justify="center" style={{ minHeight: 200 }}>
      <Spin />
    </Flex>
  );
}

/** Error de una lectura del panel; sin segundo factor, cómo activarlo. */
export function PlatformError({ error }: { error: Error }) {
  return error instanceof ApiError && error.code === 'MFA_REQUIRED' ? (
    <Alert
      type="warning"
      showIcon
      title="Activá el segundo factor para entrar al panel"
      description={<Link to="/cuenta">Ir a Mi cuenta</Link>}
    />
  ) : (
    <Alert type="error" showIcon title={error.message} />
  );
}

/** Tarjeta con números en fila (dos por renglón en el teléfono, cuatro en la compu). */
export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title} size="small">
      <Row gutter={[16, 16]}>{children}</Row>
    </Card>
  );
}

export function Stat({ title, value }: { title: string; value: number | string }) {
  return (
    <Col xs={12} md={6}>
      <Statistic title={title} value={value} />
    </Col>
  );
}
