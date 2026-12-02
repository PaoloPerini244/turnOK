import { totpCodeSchema, type MfaDisableInput } from '@turnok/shared';
import { Alert, Button, Card, Flex, Form, Input, Modal, QRCode, Typography } from 'antd';
import { useState } from 'react';
import {
  useMfaDisable,
  useMfaEnable,
  useMfaSetup,
  useMfaStatus,
  useRegenerateRecoveryCodes,
} from '../api/accounts.ts';
import { fieldErrorsOf, showFieldErrors } from '../api/client.ts';
import { zodRule } from '../forms.ts';

/** Campo del código de 6 dígitos de la app autenticadora. */
function CodeField() {
  return (
    <Form.Item name="code" label="Código de la app" rules={[zodRule(totpCodeSchema)]}>
      <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
    </Form.Item>
  );
}

/** Los códigos de recuperación se ven una sola vez: copiar, bajar y confirmar. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = codes.join('\n');
  const download = () => {
    const url = URL.createObjectURL(new Blob([`${text}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'turnok-codigos-de-recuperacion.txt';
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Flex vertical gap="middle">
      <Alert
        type="warning"
        showIcon
        title="Guardá estos códigos ahora: no se vuelven a mostrar"
        description="Cada uno sirve una vez para entrar si perdés el celular. Guardalos en tu gestor de contraseñas o en un lugar seguro."
      />
      <Typography.Paragraph copyable={{ text }} style={{ marginBottom: 0 }}>
        <pre aria-label="Códigos de recuperación" style={{ margin: 0 }}>
          {text}
        </pre>
      </Typography.Paragraph>
      <Flex gap="small" wrap>
        <Button onClick={download}>Bajar como archivo</Button>
        <Button type="primary" onClick={onDone}>
          Ya los guardé
        </Button>
      </Flex>
    </Flex>
  );
}

/** Activar: contraseña, escanear el QR y confirmar con el primer código. */
function EnableFlow({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const setup = useMfaSetup();
  const enable = useMfaEnable();
  const [passwordForm] = Form.useForm<{ password: string }>();
  const [codeForm] = Form.useForm<{ code: string }>();

  if (!setup.data) {
    return (
      <Form
        form={passwordForm}
        layout="vertical"
        requiredMark={false}
        onFinish={({ password }) =>
          setup.mutate(password, { onError: (error) => showFieldErrors(passwordForm, error) })
        }
      >
        <Form.Item
          name="password"
          label="Tu contraseña"
          rules={[{ required: true, message: 'Ingresá tu contraseña' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={setup.isPending}>
          Empezar
        </Button>
      </Form>
    );
  }

  return (
    <Flex vertical gap="middle">
      <Typography.Text>
        1. Escaneá el código con tu app autenticadora (Google Authenticator, 1Password, Authy…).
      </Typography.Text>
      {/* Decorativo para lectores de pantalla: la misma clave va abajo en texto. */}
      <div aria-hidden="true">
        <QRCode value={setup.data.uri} bgColor="#fff" color="#000" marginSize={2} />
      </div>
      <Typography.Text>
        ¿No podés escanear? Cargá esta clave a mano:{' '}
        <Typography.Text code copyable>
          {setup.data.secret}
        </Typography.Text>
      </Typography.Text>
      <Typography.Text>2. Escribí el código de 6 dígitos que muestra la app.</Typography.Text>
      <Form
        form={codeForm}
        layout="vertical"
        requiredMark={false}
        onFinish={({ code }) =>
          enable.mutate(code, {
            onSuccess: (data) => onCodes(data.recoveryCodes),
            onError: (error) => showFieldErrors(codeForm, error),
          })
        }
      >
        <CodeField />
        {enable.error && fieldErrorsOf(enable.error).length === 0 && (
          <Form.Item>
            <Alert type="error" showIcon title={enable.error.message} />
          </Form.Item>
        )}
        <Button type="primary" htmlType="submit" loading={enable.isPending}>
          Activar
        </Button>
      </Form>
    </Flex>
  );
}

/** Segundo factor en Mi cuenta: activar, códigos de recuperación y desactivar. */
export function MfaCard() {
  const status = useMfaStatus();
  const [enabling, setEnabling] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const regenerate = useRegenerateRecoveryCodes();
  const disable = useMfaDisable();
  const [regenerateForm] = Form.useForm<{ code: string }>();
  const [disableForm] = Form.useForm<MfaDisableInput>();

  const showCodes = (next: string[]) => {
    setEnabling(false);
    setRegenerating(false);
    setCodes(next);
  };

  return (
    <Card title="Segundo factor" id="seguridad">
      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : !status.data ? (
        status.error ? (
          <Alert type="error" showIcon title={status.error.message} />
        ) : null
      ) : status.data.enabled ? (
        <Flex vertical gap="middle" align="start">
          <Typography.Text>
            Activado: para entrar te pedimos el código de tu app. Te quedan{' '}
            {status.data.recoveryCodesLeft} códigos de recuperación.
          </Typography.Text>
          <Flex gap="small" wrap>
            <Button onClick={() => setRegenerating(true)}>Generar códigos nuevos</Button>
            {!status.data.required && (
              <Button danger onClick={() => setDisabling(true)}>
                Desactivar
              </Button>
            )}
          </Flex>
        </Flex>
      ) : enabling ? (
        <EnableFlow onCodes={showCodes} />
      ) : (
        <Flex vertical gap="middle" align="start">
          {status.data.required && (
            <Alert
              type="warning"
              showIcon
              title="Administrás un negocio: activá el segundo factor para entrar al panel"
            />
          )}
          <Typography.Text>
            Además de la contraseña, te pedimos un código de una app en tu celular. Si alguien
            consigue tu contraseña, igual no puede entrar.
          </Typography.Text>
          <Button type="primary" onClick={() => setEnabling(true)}>
            Activar el segundo factor
          </Button>
        </Flex>
      )}

      <Modal
        title="Generar códigos de recuperación nuevos"
        open={regenerating}
        onCancel={() => setRegenerating(false)}
        okText="Generar"
        okButtonProps={{ htmlType: 'submit', loading: regenerate.isPending }}
        destroyOnHidden
        modalRender={(dom) => (
          <Form
            form={regenerateForm}
            layout="vertical"
            requiredMark={false}
            clearOnDestroy
            onFinish={({ code }) =>
              regenerate.mutate(code, {
                onSuccess: (data) => showCodes(data.recoveryCodes),
                onError: (error) => showFieldErrors(regenerateForm, error),
              })
            }
          >
            {dom}
          </Form>
        )}
      >
        <Typography.Paragraph>Los códigos que tenés ahora dejan de servir.</Typography.Paragraph>
        <CodeField />
      </Modal>

      <Modal
        title="Desactivar el segundo factor"
        open={disabling}
        onCancel={() => setDisabling(false)}
        okText="Desactivar"
        okButtonProps={{ danger: true, htmlType: 'submit', loading: disable.isPending }}
        destroyOnHidden
        modalRender={(dom) => (
          <Form
            form={disableForm}
            layout="vertical"
            requiredMark={false}
            clearOnDestroy
            onFinish={(values) =>
              disable.mutate(values, {
                onSuccess: () => setDisabling(false),
                onError: (error) => showFieldErrors(disableForm, error),
              })
            }
          >
            {dom}
          </Form>
        )}
      >
        <Form.Item
          name="password"
          label="Tu contraseña"
          rules={[{ required: true, message: 'Ingresá tu contraseña' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <CodeField />
        {disable.error && fieldErrorsOf(disable.error).length === 0 && (
          <Alert type="error" showIcon title={disable.error.message} />
        )}
      </Modal>
    </Card>
  );
}
