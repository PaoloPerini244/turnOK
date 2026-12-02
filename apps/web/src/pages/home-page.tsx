import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, Flex, Layout, Typography } from 'antd';
import { Link } from 'react-router';
import { useMe } from '../api/accounts.ts';
import { fetchHealthReady } from '../api/health.ts';

export function HomePage() {
  const me = useMe();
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
          <Flex gap="small">
            {me.data ? (
              <Link to="/cuenta">
                <Button type="primary">Mi cuenta</Button>
              </Link>
            ) : (
              <>
                <Link to="/registro">
                  <Button type="primary">Crear cuenta</Button>
                </Link>
                <Link to="/entrar">
                  <Button>Entrar</Button>
                </Link>
              </>
            )}
          </Flex>
          <Card size="small">
            <Badge status={status.status} text={status.text} />
          </Card>
        </Flex>
      </Layout.Content>
    </Layout>
  );
}
