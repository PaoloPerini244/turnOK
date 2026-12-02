import { CalendarOutlined, FileDoneOutlined, ShopOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, Col, Flex, Row, Typography, theme } from 'antd';
import { useNavigate } from 'react-router';
import { useMe } from '../api/accounts.ts';
import { fetchHealthReady } from '../api/health.ts';
import { AppShell } from '../components/app-shell.tsx';

const features = [
  {
    icon: <ShopOutlined />,
    title: 'Tu página de reservas',
    text: 'Cada negocio tiene su enlace, con servicios, horarios y quién atiende.',
  },
  {
    icon: <CalendarOutlined />,
    title: 'Agenda sin superposiciones',
    text: 'Los turnos se reservan por horario libre y llegan con recordatorio por mail.',
  },
  {
    icon: <FileDoneOutlined />,
    title: 'Cobro con comprobante',
    text: 'El cliente sube la transferencia y el negocio la aprueba desde el panel.',
  },
];

export function HomePage() {
  const me = useMe();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const health = useQuery({ queryKey: ['health', 'ready'], queryFn: fetchHealthReady, retry: 1 });

  const status = health.isPending
    ? { status: 'processing' as const, text: 'Consultando la API…' }
    : health.isSuccess
      ? { status: 'success' as const, text: 'API y base de datos funcionando' }
      : { status: 'error' as const, text: 'La API o la base no responden' };

  return (
    <AppShell>
      <Flex vertical gap={48} style={{ paddingBlock: 32 }}>
        <Flex vertical align="center" gap="middle" style={{ textAlign: 'center' }}>
          <Typography.Title style={{ margin: 0 }}>
            Turnos online para cualquier negocio
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ maxWidth: 560, margin: 0 }}>
            Peluquerías, consultorios, talleres: tus clientes eligen el servicio y el horario, y vos
            ves todo en tu agenda.
          </Typography.Paragraph>
          <Flex gap="small" wrap justify="center">
            {me.data ? (
              <Button type="primary" onClick={() => void navigate('/cuenta')}>
                Mi cuenta
              </Button>
            ) : (
              <>
                <Button type="primary" onClick={() => void navigate('/registro')}>
                  Crear cuenta
                </Button>
                <Button onClick={() => void navigate('/entrar')}>Entrar</Button>
              </>
            )}
          </Flex>
        </Flex>
        <Row gutter={[16, 16]}>
          {features.map((f) => (
            <Col key={f.title} xs={24} md={8}>
              <Card style={{ height: '100%' }}>
                <Flex vertical gap="small">
                  <span style={{ color: token.colorPrimary, fontSize: 24 }}>{f.icon}</span>
                  <Typography.Title level={4} style={{ margin: 0 }}>
                    {f.title}
                  </Typography.Title>
                  <Typography.Text type="secondary">{f.text}</Typography.Text>
                </Flex>
              </Card>
            </Col>
          ))}
        </Row>
        <Flex justify="center">
          <Badge status={status.status} text={status.text} />
        </Flex>
      </Flex>
    </AppShell>
  );
}
