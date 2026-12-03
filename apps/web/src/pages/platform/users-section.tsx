import type { PlatformUserRow } from '@turnok/shared';
import { Flex, Tag } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { usePlatformUsers } from '../../api/platform.ts';
import { ListSection } from './list-section.tsx';
import { when } from './format.ts';

/** Todas las cuentas, de la más nueva a la más vieja; sin teléfono ni secretos. */
export default function UsersSection() {
  const [query, setQuery] = useState('');
  const list = usePlatformUsers(query);
  return (
    <ListSection<PlatformUserRow>
      list={list}
      placeholder="Buscar por mail o nombre"
      onSearch={setQuery}
      columns={[
        { title: 'Mail', dataIndex: 'email' },
        { title: 'Nombre', dataIndex: 'name' },
        {
          title: 'Estado',
          key: 'state',
          render: (_, u) => (
            <Flex gap={4} wrap>
              {u.verified ? <Tag color="green">Mail confirmado</Tag> : <Tag>Sin confirmar</Tag>}
              {u.mfa && <Tag color="blue">Segundo factor</Tag>}
              {u.mfaExempt && <Tag>Demo</Tag>}
            </Flex>
          ),
        },
        {
          title: 'Negocios',
          key: 'businesses',
          render: (_, u) =>
            u.businesses.length === 0 ? (
              '—'
            ) : (
              <Flex vertical gap={2}>
                {u.businesses.map((b) => (
                  <Link key={b.id} to={`/plataforma/negocios/${b.id}`}>
                    {b.name} {b.role === 'admin' ? '(administra)' : '(equipo)'}
                  </Link>
                ))}
              </Flex>
            ),
        },
        { title: 'Alta', dataIndex: 'createdAt', render: when },
        { title: 'Último acceso', dataIndex: 'lastSeenAt', render: when },
      ]}
    />
  );
}
