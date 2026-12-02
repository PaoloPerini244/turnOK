import { Button, Result } from 'antd';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <Result
      status="404"
      title="Página no encontrada"
      subTitle="La dirección no existe o se movió."
      extra={
        <Link to="/">
          <Button type="primary">Ir al inicio</Button>
        </Link>
      }
    />
  );
}
