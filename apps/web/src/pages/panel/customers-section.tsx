import type { Customer } from '@turnok/shared';
import { App, Button, Flex, Input, Popconfirm, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useCustomerActions, useCustomers } from '../../api/bookings.ts';
import { usePanel } from './panel-context.ts';

/** Fichas de clientes del negocio: buscar, ausencias, notas y bloquear la reserva online. */
export function CustomersSection() {
  const { businessId, isAdmin } = usePanel();
  const { message } = App.useApp();
  const [query, setQuery] = useState('');
  const customers = useCustomers(businessId, query);
  const { setBlocked } = useCustomerActions(businessId);

  const toggle = (customer: Customer) =>
    setBlocked.mutate(
      { id: customer.id, blocked: !customer.blocked },
      {
        onSuccess: () =>
          void message.success(customer.blocked ? 'Cliente desbloqueado' : 'Cliente bloqueado'),
        onError: (error) => void message.error(error.message),
      },
    );

  return (
    <Flex vertical gap="middle">
      <Typography.Title level={3} style={{ margin: 0 }}>
        Clientes
      </Typography.Title>
      <Input.Search
        placeholder="Buscar por nombre, mail o teléfono"
        allowClear
        onSearch={setQuery}
        style={{ maxWidth: 360 }}
        aria-label="Buscar clientes"
      />
      <Table<Customer>
        rowKey="id"
        loading={customers.isPending}
        dataSource={customers.data?.data ?? []}
        pagination={false}
        scroll={{ x: true }}
        columns={[
          {
            title: 'Nombre',
            dataIndex: 'name',
            render: (name: string, c) => (
              <Flex gap="small" wrap>
                {name}
                {!c.hasAccount && <Tag>Sin cuenta</Tag>}
                {c.blocked && <Tag color="red">Bloqueado</Tag>}
              </Flex>
            ),
          },
          {
            title: 'Contacto',
            render: (_, c) => [c.phone, c.email].filter(Boolean).join(' · ') || '—',
          },
          { title: 'Ausencias', dataIndex: 'noShowCount', width: 110 },
          ...(isAdmin
            ? [
                {
                  title: '',
                  key: 'actions',
                  render: (_: unknown, c: Customer) => (
                    <Popconfirm
                      title={c.blocked ? '¿Desbloquear?' : '¿Bloquear la reserva online?'}
                      description={
                        c.blocked
                          ? undefined
                          : 'No va a poder reservar desde la página del negocio.'
                      }
                      okText={c.blocked ? 'Desbloquear' : 'Bloquear'}
                      cancelText="Volver"
                      onConfirm={() => toggle(c)}
                    >
                      <Button size="small" danger={!c.blocked}>
                        {c.blocked ? 'Desbloquear' : 'Bloquear'}
                      </Button>
                    </Popconfirm>
                  ),
                },
              ]
            : []),
        ]}
      />
    </Flex>
  );
}
