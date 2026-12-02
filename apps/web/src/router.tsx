import { createBrowserRouter } from 'react-router';
import { AcceptInvitationPage } from './pages/accept-invitation-page.tsx';
import { AccountPage } from './pages/account-page.tsx';
import { ForgotPasswordPage } from './pages/forgot-password-page.tsx';
import { HomePage } from './pages/home-page.tsx';
import { LoginPage } from './pages/login-page.tsx';
import { NewBusinessPage } from './pages/new-business-page.tsx';
import { NotFoundPage } from './pages/not-found-page.tsx';
import { BusinessSection } from './pages/panel/business-section.tsx';
import { CustomFieldsSection } from './pages/panel/custom-fields-section.tsx';
import { PanelPage } from './pages/panel/panel-page.tsx';
import { ResourcesSection } from './pages/panel/resources-section.tsx';
import { ServicesSection } from './pages/panel/services-section.tsx';
import { SettingsSection } from './pages/panel/settings-section.tsx';
import { TeamSection } from './pages/panel/team-section.tsx';
import { TimeOffSection } from './pages/panel/time-off-section.tsx';
import { RegisterPage } from './pages/register-page.tsx';
import { ResetPasswordPage } from './pages/reset-password-page.tsx';
import { VerifyEmailPage } from './pages/verify-email-page.tsx';

// Las rutas de los enlaces de mail (/verificar-mail, /restablecer-clave, /invitacion) las arma la API.
export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/registro', element: <RegisterPage /> },
  { path: '/entrar', element: <LoginPage /> },
  { path: '/recuperar-clave', element: <ForgotPasswordPage /> },
  { path: '/restablecer-clave', element: <ResetPasswordPage /> },
  { path: '/verificar-mail', element: <VerifyEmailPage /> },
  { path: '/cuenta', element: <AccountPage /> },
  { path: '/negocios/nuevo', element: <NewBusinessPage /> },
  { path: '/invitacion', element: <AcceptInvitationPage /> },
  {
    path: '/panel/:businessId',
    element: <PanelPage />,
    children: [
      { index: true, element: <BusinessSection /> },
      { path: 'reglas', element: <SettingsSection /> },
      { path: 'servicios', element: <ServicesSection /> },
      { path: 'recursos', element: <ResourcesSection /> },
      { path: 'campos', element: <CustomFieldsSection /> },
      { path: 'bloqueos', element: <TimeOffSection /> },
      { path: 'equipo', element: <TeamSection /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
