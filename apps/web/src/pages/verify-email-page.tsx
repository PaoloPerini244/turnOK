import { Button, Result, Spin } from 'antd';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useVerifyEmail } from '../api/accounts.ts';
import { AuthCard } from '../components/auth-card.tsx';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const verify = useVerifyEmail();
  const { mutate } = verify;
  const sent = useRef(false);

  useEffect(() => {
    // Una sola vez aunque StrictMode monte dos veces: el enlace es de un solo uso.
    if (!token || sent.current) return;
    sent.current = true;
    mutate(token);
  }, [token, mutate]);

  // El enlace también abre la sesión acá, por si la ventana donde se creó la cuenta ya no está.
  const continueHere = (
    <Link to="/cuenta">
      <Button>Seguir acá</Button>
    </Link>
  );

  return (
    <AuthCard title="Confirmar mail">
      {verify.isSuccess ? (
        <Result
          status="success"
          title="¡Mail confirmado!"
          subTitle="Volvé a la ventana donde creaste la cuenta: ya sigue sola, aunque esté en otro dispositivo. Podés cerrar esta."
          extra={continueHere}
        />
      ) : verify.isError || !token ? (
        <Result
          status="error"
          title="No pudimos confirmar tu mail"
          subTitle={verify.error?.message ?? 'Falta el enlace. Abrí el que te mandamos por mail.'}
          extra={
            // Registrarse otra vez con el mismo mail manda un enlace nuevo (sin sesión no hay «Mi cuenta»).
            <Link to="/registro">
              <Button>Pedir otro enlace</Button>
            </Link>
          }
        />
      ) : (
        <Spin description="Confirmando…">
          <div style={{ minHeight: 120 }} />
        </Spin>
      )}
    </AuthCard>
  );
}
