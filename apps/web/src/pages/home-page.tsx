import { useQuery } from '@tanstack/react-query';
import { Badge, Card, Flex, Layout, Typography } from 'antd';
import { fetchHealthReady } from '../api/health.ts';

export function HomePage() {
  const health = useQuery({ queryKey: ['health', 'ready'], queryFn: fetchHealthReady, retry: 1 });

  const status = health.isPending
    ? { status: 'processing' as const, text: 'Consultando la API…' }
    : health.isSuccess
      ? { status: 'success' as const, text: 'API y base de datos funcionando' }
      : { status: 'error' as const, text: 'La API o la base no responden' };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content>
        <Flex
          vertical
          align="center"
          justify="center"
          gap="large"
          style={{ minHeight: '100vh', padding: 16 }}
        >
          <Typography.Title>turnOK</Typography.Title>
          <Typography.Paragraph type="secondary">
            Turnos online para cualquier negocio. En construcción.
          </Typography.Paragraph>
          <Card size="small">
            <Badge status={status.status} text={status.text} />
          </Card>
        </Flex>
      </Layout.Content>
    </Layout>
  );
}
