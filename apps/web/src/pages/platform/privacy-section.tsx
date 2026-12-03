import { Card, Flex, Table, Tag } from 'antd';
import { usePlatformPrivacy } from '../../api/platform.ts';
import { when } from './format.ts';
import { Block, Loading, PlatformError, Stat } from './platform-common.tsx';

/** Pedidos de exportación y borrados de cuenta (Ley 25.326). */
export default function PrivacySection() {
  const privacy = usePlatformPrivacy();
  if (privacy.isPending) return <Loading />;
  if (privacy.isError) return <PlatformError error={privacy.error} />;
  const { exports30, deletions30, recent } = privacy.data;
  return (
    <Flex vertical gap="middle">
      <Block title="Últimos 30 días">
        <Stat title="Exportaciones de datos" value={exports30} />
        <Stat title="Cuentas borradas" value={deletions30} />
      </Block>
      <Card title="Pedidos recientes" size="small">
        <Table
          rowKey="id"
          size="small"
          pagination={false}
          dataSource={recent}
          locale={{ emptyText: 'Nadie pidió sus datos ni borró su cuenta' }}
          columns={[
            {
              title: 'Qué',
              dataIndex: 'kind',
              render: (kind: string) =>
                kind === 'privacy.delete' ? (
                  <Tag color="red">Borró su cuenta</Tag>
                ) : (
                  <Tag color="blue">Exportó sus datos</Tag>
                ),
            },
            {
              title: 'Cuenta',
              dataIndex: 'email',
              render: (email: string | null) => email ?? 'Cuenta borrada',
            },
            { title: 'Cuándo', dataIndex: 'at', render: when },
          ]}
        />
      </Card>
    </Flex>
  );
}
