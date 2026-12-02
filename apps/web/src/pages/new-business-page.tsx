import { createBusinessInputSchema, slugSchema, type CreateBusinessInput } from '@turnok/shared';
import { App, Button, Form, Input, Select } from 'antd';
import { Navigate, useNavigate } from 'react-router';
import { useMe } from '../api/accounts.ts';
import { useCreateBusiness } from '../api/businesses.ts';
import { showFieldErrors } from '../api/client.ts';
import { AuthCard } from '../components/auth-card.tsx';
import { zodRule } from '../forms.ts';
import { timezoneOptions } from './panel/timezones.ts';

export function NewBusinessPage() {
  const me = useMe();
  const [form] = Form.useForm<CreateBusinessInput>();
  const create = useCreateBusiness();
  const navigate = useNavigate();
  const { message } = App.useApp();

  if (me.isPending) return null;
  if (!me.data) return <Navigate to="/entrar?next=/negocios/nuevo" replace />;

  const onFinish = (values: CreateBusinessInput) => {
    create.mutate(values, {
      onSuccess: ({ business }) => void navigate(`/panel/${business.id}`),
      onError: (error) => {
        if (!showFieldErrors(form, error)) void message.error(error.message);
      },
    });
  };

  return (
    <AuthCard title="Crear tu negocio">
      {!me.data.user.emailVerified && (
        <p>Antes de crear un negocio, confirmá tu mail con el enlace que te mandamos.</p>
      )}
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={{ timezone: 'America/Argentina/Buenos_Aires' }}
        disabled={!me.data.user.emailVerified}
      >
        <Form.Item
          name="name"
          label="Nombre del negocio"
          rules={[zodRule(createBusinessInputSchema.shape.name)]}
        >
          <Input autoFocus maxLength={80} />
        </Form.Item>
        <Form.Item
          name="slug"
          label="Enlace"
          extra="Tus clientes reservan en turnok.com.ar/<enlace>. Se puede cambiar después."
          rules={[zodRule(slugSchema)]}
        >
          <Input addonBefore="turnok/" maxLength={40} />
        </Form.Item>
        <Form.Item name="timezone" label="Zona horaria">
          <Select showSearch options={timezoneOptions} />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={create.isPending}>
          Crear negocio
        </Button>
      </Form>
    </AuthCard>
  );
}
