import { emailSchema, type LoginInput } from '@turnok/shared';
import { Alert, Button, Form, Input } from 'antd';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useLogin } from '../api/accounts.ts';
import { AuthCard } from '../components/auth-card.tsx';
import { zodRule } from '../forms.ts';

/** Solo rutas internas (evita redirigir a otro sitio con `?next=`). */
function safeNext(next: string | null) {
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/cuenta';
}

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const onFinish = (values: LoginInput) => {
    login.mutate(values, { onSuccess: () => void navigate(safeNext(params.get('next'))) });
  };

  return (
    <AuthCard
      title="Entrar"
      footer={
        <>
          ¿No tenés cuenta? <Link to="/registro">Creá una</Link>
        </>
      }
    >
      <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item name="email" label="Mail" rules={[zodRule(emailSchema)]}>
          <Input type="email" autoComplete="email" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Contraseña"
          rules={[{ required: true, message: 'Ingresá tu contraseña' }]}
          extra={<Link to="/recuperar-clave">¿Olvidaste tu contraseña?</Link>}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        {login.error && (
          <Form.Item>
            <Alert type="error" showIcon title={login.error.message} />
          </Form.Item>
        )}
        <Button type="primary" htmlType="submit" block loading={login.isPending}>
          Entrar
        </Button>
      </Form>
    </AuthCard>
  );
}
