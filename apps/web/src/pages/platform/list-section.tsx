import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { Button, Flex, Input, Table, type TableColumnsType } from 'antd';
import type { ReactNode } from 'react';
import { PlatformError } from './platform-common.tsx';

interface Page<T> {
  data: T[];
  nextCursor: string | null;
}

/** Lista del panel: búsqueda (o filtros propios), tabla y «Cargar más» (paginación por cursor). */
export function ListSection<T extends { id: string }>({
  list,
  columns,
  placeholder = 'Buscar',
  onSearch,
  toolbar,
}: {
  list: UseInfiniteQueryResult<InfiniteData<Page<T>>>;
  columns: TableColumnsType<T>;
  placeholder?: string;
  onSearch?: (query: string) => void;
  toolbar?: ReactNode;
}) {
  const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <Flex vertical gap="middle">
      {toolbar}
      {onSearch && (
        <Input.Search
          placeholder={placeholder}
          aria-label={placeholder}
          allowClear
          maxLength={100}
          onSearch={(value) => onSearch(value.trim())}
          style={{ maxWidth: 360 }}
        />
      )}
      {list.isError ? (
        <PlatformError error={list.error} />
      ) : (
        <Table<T>
          rowKey="id"
          size="small"
          loading={list.isPending}
          dataSource={rows}
          columns={columns}
          pagination={false}
          scroll={{ x: true }}
        />
      )}
      {list.hasNextPage && (
        <Button
          onClick={() => void list.fetchNextPage()}
          loading={list.isFetchingNextPage}
          style={{ alignSelf: 'center' }}
        >
          Cargar más
        </Button>
      )}
    </Flex>
  );
}
