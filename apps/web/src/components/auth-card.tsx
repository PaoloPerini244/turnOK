import { Card, Flex, Layout, Typography } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface AuthCardProps {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Tarjeta centrada para las pantallas de cuenta (entrar, registrarse, recuperar). */
export function AuthCard({ title, children, footer }: AuthCardProps) {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content>
        <Flex
          vertical
          align="center"
          justify="center"
          gap="middle"
          style={{ minHeight: '100vh', padding: 16 }}
        >
          <Link to="/" aria-label="Ir al inicio">
            <Typography.Title level={3} style={{ margin: 0 }}>
              turnOK
            </Typography.Title>
          </Link>
          <Card title={title} style={{ width: '100%', maxWidth: 420 }}>
            {children}
          </Card>
          {footer && <Typography.Text type="secondary">{footer}</Typography.Text>}
        </Flex>
      </Layout.Content>
    </Layout>
  );
}
