import { Alert, Flex, Spin } from 'antd';
import { Link } from 'react-router';
import { ApiError } from '../../api/client.ts';

export function Loading() {
  return (
    <Flex align="center" justify="center" style={{ minHeight: 200 }}>
      <Spin />
    </Flex>
  );
}

/** Error de una lectura del panel; sin segundo factor, cómo activarlo. */
export function PlatformError({ error }: { error: Error }) {
  return error instanceof ApiError && error.code === 'MFA_REQUIRED' ? (
    <Alert
      type="warning"
      showIcon
      title="Activá el segundo factor para entrar al panel"
      description={<Link to="/cuenta">Ir a Mi cuenta</Link>}
    />
  ) : (
    <Alert type="error" showIcon title={error.message} />
  );
}
