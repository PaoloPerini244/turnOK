import { demoPassword, demoUsers, emailSchema, type LoginInput } from '@turnok/shared';
import { Alert, Button, Flex, Form, Input } from 'antd';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useLogin } from '../api/accounts.ts';
import { AuthCard } from '../components/auth-card.tsx';
import { safeNext, zodRule } from '../forms.ts';

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form] = Form.useForm<LoginInput>();

  const onFinish = (values: LoginInput) => {
    login.mutate(values, { onSuccess: () => void navigate(safeNext(params.get('next'))) });
  };

  return (
    <AuthCard
      title="Entrar"
      footer={
        <>
          ¿No tenés cuenta? <Link to={`/registro${location.search}`}>Creá una</Link>
        </>
      }
    >
      {import.meta.env.VITE_DEMO === 'true' && (
        <Alert
          type="info"
          style={{ marginBottom: 16 }}
          title="Demo: entrá con un usuario de prueba"
          description={
            <Flex gap={8} wrap>
              {demoUsers.map((user) => (
                <Button
                  key={user.email}
                  size="small"
                  onClick={() => form.setFieldsValue({ email: user.email, password: demoPassword })}
                >
                  {user.role}
                </Button>
              ))}
            </Flex>
          }
        />
      )}
      <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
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
            <Alert
              type="error"
              showIcon
              title={login.error.message}
              description="¿Recién creaste la cuenta? Primero abrí el enlace que te mandamos por mail."
            />
          </Form.Item>
        )}
        <Button type="primary" htmlType="submit" block loading={login.isPending}>
          Entrar
        </Button>
      </Form>
    </AuthCard>
  );
}
