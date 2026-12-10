import { useQuery } from '@tanstack/react-query';
import { Button, Flex, Typography } from 'antd';
import { useNavigate } from 'react-router';
import { useMe } from '../api/accounts.ts';
import { fetchHealthReady } from '../api/health.ts';
import { AppShell } from '../components/app-shell.tsx';
import { homePath } from '../forms.ts';

export function HomePage() {
  const me = useMe();
  const navigate = useNavigate();
  // Sin mostrar nada: despierta la API (Render duerme sin uso) mientras se lee la portada.
  useQuery({ queryKey: ['health', 'ready'], queryFn: fetchHealthReady, retry: 1 });

  return (
    <AppShell centered>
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
              <Button type="primary" onClick={() => void navigate(homePath(me.data))}>
                {homePath(me.data) === '/cuenta' ? 'Mi cuenta' : 'Ir a mi negocio'}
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
      </Flex>
    </AppShell>
  );
}
