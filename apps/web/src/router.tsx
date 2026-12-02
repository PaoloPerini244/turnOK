import { createBrowserRouter } from 'react-router';
import { AccountPage } from './pages/account-page.tsx';
import { ForgotPasswordPage } from './pages/forgot-password-page.tsx';
import { HomePage } from './pages/home-page.tsx';
import { LoginPage } from './pages/login-page.tsx';
import { NotFoundPage } from './pages/not-found-page.tsx';
import { RegisterPage } from './pages/register-page.tsx';
import { ResetPasswordPage } from './pages/reset-password-page.tsx';
import { VerifyEmailPage } from './pages/verify-email-page.tsx';

// Las rutas de los enlaces de mail (/verificar-mail, /restablecer-clave) las arma la API.
export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/registro', element: <RegisterPage /> },
  { path: '/entrar', element: <LoginPage /> },
  { path: '/recuperar-clave', element: <ForgotPasswordPage /> },
  { path: '/restablecer-clave', element: <ResetPasswordPage /> },
  { path: '/verificar-mail', element: <VerifyEmailPage /> },
  { path: '/cuenta', element: <AccountPage /> },
  { path: '*', element: <NotFoundPage /> },
]);
