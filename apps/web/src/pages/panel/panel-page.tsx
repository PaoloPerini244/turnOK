import { Alert, Button, Flex, Layout, Menu, Spin, Typography } from 'antd';
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { useMe } from '../../api/accounts.ts';
import { useBusiness } from '../../api/businesses.ts';
import type { PanelContext } from './panel-context.ts';

const sections = [
  { key: 'agenda', label: 'Agenda', adminOnly: false },
  { key: 'comprobantes', label: 'Comprobantes', adminOnly: false },
  { key: 'clientes', label: 'Clientes', adminOnly: false },
  { key: '', label: 'Datos del negocio', adminOnly: false },
  { key: 'reglas', label: 'Reglas de reserva', adminOnly: false },
  { key: 'servicios', label: 'Servicios', adminOnly: false },
  { key: 'recursos', label: 'Recursos y horarios', adminOnly: false },
  { key: 'campos', label: 'Datos a pedir', adminOnly: false },
  { key: 'bloqueos', label: 'Bloqueos y feriados', adminOnly: false },
  { key: 'equipo', label: 'Equipo', adminOnly: true },
  { key: 'auditoria', label: 'Auditoría', adminOnly: true },
];

/** Panel del negocio: menú por sección y el contenido de la sección elegida. */
export function PanelPage() {
  const { businessId = '' } = useParams();
  const me = useMe();
  const business = useBusiness(businessId);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (me.isPending || business.isPending) {
    return (
      <Flex align="center" justify="center" style={{ minHeight: '100vh' }}>
        <Spin />
      </Flex>
    );
  }
  if (!me.data) return <Navigate to={`/entrar?next=/panel/${businessId}`} replace />;
  if (business.isError) {
    return (
      <Flex vertical gap="middle" style={{ maxWidth: 560, margin: '48px auto', padding: 16 }}>
        <Alert type="error" showIcon title={business.error.message} />
        <Link to="/cuenta">Volver a mi cuenta</Link>
      </Flex>
    );
  }

  const { role, resourceId } = business.data;
  const context: PanelContext = { businessId, role, resourceId, isAdmin: role === 'ADMIN' };
  const current = pathname.split('/')[3] ?? '';
  const items = sections
    .filter((s) => context.isAdmin || !s.adminOnly)
    .map((s) => ({ key: s.key, label: s.label }));

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header style={{ display: 'flex', alignItems: 'center', gap: 16, paddingInline: 16 }}>
        <Typography.Title level={4} style={{ margin: 0, color: '#fff', flex: 1 }} ellipsis>
          {business.data.business.name}
        </Typography.Title>
        <Button onClick={() => void navigate('/cuenta')}>Mi cuenta</Button>
      </Layout.Header>
      <Layout>
        <Layout.Sider breakpoint="md" collapsedWidth={0} width={220} theme="light">
          <Menu
            mode="inline"
            selectedKeys={[current]}
            items={items}
            onClick={({ key }) => void navigate(`/panel/${businessId}${key ? `/${key}` : ''}`)}
            style={{ height: '100%' }}
          />
        </Layout.Sider>
        <Layout.Content style={{ padding: 16 }}>
          <div style={{ maxWidth: 960 }}>
            <Outlet context={context} />
          </div>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
