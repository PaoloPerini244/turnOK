import type { AuditEntry } from '@turnok/shared';
import { Button, Flex, Table, Typography } from 'antd';
import { useState } from 'react';
import { useAuditLog } from '../../api/payments.ts';
import { whenLabel } from '../booking/format.ts';
import { usePanel } from './panel-context.ts';

const actionLabels: Record<string, string> = {
  'receipt.approved': 'Aprobó un comprobante',
  'receipt.rejected': 'Rechazó un comprobante',
};

/** Auditoría del negocio (solo se agrega): quién hizo qué y cuándo. */
export function AuditSection() {
  const { businessId } = usePanel();
  const [page, setPage] = useState(1);
  const log = useAuditLog(businessId, page);
  const rows = log.data?.data ?? [];

  return (
    <Flex vertical gap="middle">
      <Typography.Title level={3} style={{ margin: 0 }}>
        Auditoría
      </Typography.Title>
      <Table<AuditEntry>
        rowKey="id"
        loading={log.isPending}
        dataSource={rows}
        pagination={false}
        scroll={{ x: true }}
        locale={{ emptyText: 'Todavía no hay movimientos' }}
        columns={[
          { title: 'Cuándo', key: 'when', render: (_, e) => whenLabel(e.createdAt) },
          { title: 'Quién', key: 'who', render: (_, e) => e.actorName ?? '—' },
          { title: 'Qué', key: 'what', render: (_, e) => actionLabels[e.action] ?? e.action },
          {
            title: 'Detalle',
            key: 'detail',
            render: (_, e) => (typeof e.data.reason === 'string' ? e.data.reason : ''),
          },
        ]}
      />
      <Flex gap="small">
        <Button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
          Más nuevos
        </Button>
        <Button disabled={rows.length < 50} onClick={() => setPage((p) => p + 1)}>
          Más viejos
        </Button>
      </Flex>
    </Flex>
  );
}
