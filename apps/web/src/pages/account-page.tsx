import {
  nameSchema,
  phoneSchema,
  type Membership,
  type UpdateMeInput,
  type User,
} from '@turnok/shared';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Flex,
  Form,
  Input,
  Layout,
  Modal,
  Spin,
  Typography,
} from 'antd';
import { Link, Navigate, useNavigate } from 'react-router';
import {
  useDeleteAccount,
  useLogout,
  useMe,
  useResendVerification,
  useUpdateMe,
} from '../api/accounts.ts';
import { ApiError, showFieldErrors } from '../api/client.ts';
import { zodRule } from '../forms.ts';
import { useState } from 'react';

export function AccountPage() {
  const me = useMe();

  if (me.isPending) {
    return (
      <Flex align="center" justify="center" style={{ minHeight: '100vh' }}>
        <Spin />
      </Flex>
    );
  }
  if (me.isError) {
    return <Alert type="error" showIcon title={me.error.message} style={{ margin: 16 }} />;
  }
  if (!me.data) return <Navigate to="/entrar?next=/cuenta" replace />;
  return <Account user={me.data.user} businesses={me.data.businesses} />;
}

function Account({ user, businesses }: { user: User; businesses: Membership[] }) {
  const [form] = Form.useForm<UpdateMeInput>();
  const update = useUpdateMe();
  const resend = useResendVerification();
  const logout = useLogout();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const onFinish = (values: UpdateMeInput) => {
    update.mutate(values, {
      onSuccess: () => void message.success('Datos guardados'),
      onError: (error) => {
        if (!showFieldErrors(form, error)) void message.error(error.message);
      },
    });
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content style={{ padding: 16 }}>
        <Flex vertical gap="middle" style={{ maxWidth: 560, margin: '0 auto' }}>
          <Flex justify="space-between" align="center">
            <Link to="/">
              <Typography.Title level={3} style={{ margin: 0 }}>
                turnOK
              </Typography.Title>
            </Link>
            <Button onClick={() => void navigate('/mis-turnos')}>Mis turnos</Button>
            <Button
              loading={logout.isPending}
              onClick={async () => {
                // Con la promesa (no los callbacks de mutate, que no corren si la pantalla se
                // desmonta): primero se sale de /cuenta y recién después se olvida la sesión.
                await logout.mutateAsync();
                await navigate('/');
                logout.forget();
              }}
            >
              Salir
            </Button>
          </Flex>

          {!user.emailVerified && (
            <Alert
              type="warning"
              showIcon
              title="Confirmá tu mail"
              description={`Te mandamos un enlace a ${user.email}. Lo necesitás para reservar turnos o crear tu negocio.`}
              action={
                <Button
                  size="small"
                  loading={resend.isPending}
                  disabled={resend.isSuccess}
                  onClick={() =>
                    resend.mutate(undefined, {
                      onSuccess: () => void message.success('Te mandamos otro mail'),
                      onError: (error) => void message.error(error.message),
                    })
                  }
                >
                  {resend.isSuccess ? 'Enviado' : 'Reenviar'}
                </Button>
              }
            />
          )}

          <Card title="Mis negocios" extra={<Link to="/negocios/nuevo">Crear un negocio</Link>}>
            {businesses.length === 0 ? (
              <Typography.Text type="secondary">
                Todavía no tenés negocios. Creá el tuyo o aceptá una invitación.
              </Typography.Text>
            ) : (
              <Flex vertical gap="small">
                {businesses.map((b) => (
                  <Link key={b.businessId} to={`/panel/${b.businessId}`}>
                    {b.name} · {b.role === 'ADMIN' ? 'Administrador' : 'Empleado'}
                  </Link>
                ))}
              </Flex>
            )}
          </Card>

          <Card title="Mi cuenta">
            <Descriptions
              column={1}
              items={[
                { key: 'email', label: 'Mail', children: user.email },
                {
                  key: 'verified',
                  label: 'Estado',
                  children: user.emailVerified ? 'Mail confirmado' : 'Falta confirmar el mail',
                },
              ]}
              style={{ marginBottom: 16 }}
            />
            <Form
              form={form}
              layout="vertical"
              initialValues={{ name: user.name, phone: user.phone ?? '' }}
              onFinish={onFinish}
              requiredMark={false}
            >
              <Form.Item name="name" label="Nombre" rules={[zodRule(nameSchema)]}>
                <Input autoComplete="name" />
              </Form.Item>
              <Form.Item name="phone" label="Teléfono (opcional)" rules={[zodRule(phoneSchema)]}>
                <Input type="tel" autoComplete="tel" />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={update.isPending}>
                Guardar
              </Button>
            </Form>
          </Card>

          <PrivacyCard />
        </Flex>
      </Layout.Content>
    </Layout>
  );
}

/** Derechos sobre los datos (🔐 Seguridad › Privacidad): descargarlos y borrar la cuenta. */
function PrivacyCard() {
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ password: string }>();
  const remove = useDeleteAccount();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const onDelete = async ({ password }: { password: string }) => {
    try {
      await remove.mutateAsync(password);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'FORBIDDEN') {
        form.setFields([{ name: 'password', errors: [error.message] }]);
      } else {
        void message.error(error instanceof Error ? error.message : 'No se pudo borrar la cuenta');
        setOpen(false);
      }
      return;
    }
    void message.success('Borramos tu cuenta');
    await navigate('/');
    remove.forget();
  };

  return (
    <Card title="Mis datos">
      <Flex vertical gap="middle" align="start">
        <Typography.Text>
          Podés descargar todo lo que turnOK guarda de vos: tu cuenta, tus turnos y tus fichas en
          cada negocio.
        </Typography.Text>
        <Button href="/api/v1/me/export" download>
          Descargar mis datos
        </Button>
        <Typography.Text>
          Si borrás la cuenta, los negocios conservan tus turnos pasados sin tu nombre ni tus datos
          de contacto, y tus comprobantes se borran. Antes tenés que cancelar los turnos que tengas
          por venir.
        </Typography.Text>
        <Button danger onClick={() => setOpen(true)}>
          Borrar mi cuenta
        </Button>
      </Flex>
      <Modal
        title="Borrar mi cuenta"
        open={open}
        okText="Borrar para siempre"
        okButtonProps={{ danger: true, loading: remove.isPending }}
        cancelText="Cancelar"
        onOk={() => form.submit()}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={onDelete} requiredMark={false}>
          <Form.Item
            name="password"
            label="Escribí tu contraseña para confirmar"
            rules={[{ required: true, message: 'Escribí tu contraseña' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
