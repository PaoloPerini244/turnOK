import { emailSchema, nameSchema, passwordSchema, type RegisterInput } from '@turnok/shared';
import { Alert, App, Button, Form, Input } from 'antd';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useRegister } from '../api/accounts.ts';
import { fieldErrorsOf, showFieldErrors } from '../api/client.ts';
import { AuthCard } from '../components/auth-card.tsx';
import { safeNext, zodRule } from '../forms.ts';

export function RegisterPage() {
  const [form] = Form.useForm<RegisterInput>();
  const register = useRegister();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [params] = useSearchParams();

  const onFinish = (values: RegisterInput) => {
    register.mutate(values, {
      onSuccess: () => {
        void message.success('Cuenta creada. Te mandamos un mail para confirmarlo.');
        // Si venía de reservar, vuelve a la página del negocio con lo que eligió.
        void navigate(safeNext(params.get('next')));
      },
      onError: (error) => showFieldErrors(form, error),
    });
  };
  const generalError = register.error && fieldErrorsOf(register.error).length === 0;

  return (
    <AuthCard
      title="Crear cuenta"
      footer={
        <>
          ¿Ya tenés cuenta? <Link to={`/entrar${location.search}`}>Entrá</Link>
        </>
      }
    >
      <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item name="name" label="Nombre" rules={[zodRule(nameSchema)]}>
          <Input autoComplete="name" />
        </Form.Item>
        <Form.Item name="email" label="Mail" rules={[zodRule(emailSchema)]}>
          <Input type="email" autoComplete="email" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Contraseña"
          extra="10 caracteres o más. Una frase larga es más segura y fácil de recordar."
          rules={[zodRule(passwordSchema)]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        {generalError && (
          <Form.Item>
            <Alert type="error" showIcon title={register.error.message} />
          </Form.Item>
        )}
        <Button type="primary" htmlType="submit" block loading={register.isPending}>
          Crear cuenta
        </Button>
      </Form>
    </AuthCard>
  );
}
