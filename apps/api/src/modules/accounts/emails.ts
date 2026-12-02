import type { Mail } from '../notifications/mail.ts';

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => htmlEntities[char] ?? char);

const IGNORE_FOOTER = 'Si no fuiste vos, ignorá este mail.';

function layout(
  title: string,
  paragraphs: string[],
  link: { href: string; label: string },
  footer = IGNORE_FOOTER,
) {
  const body = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
  return `<!doctype html>
<html lang="es"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
<h1 style="font-size:20px">${escapeHtml(title)}</h1>
${body}
<p><a href="${escapeHtml(link.href)}" style="display:inline-block;padding:10px 16px;background:#1677ff;color:#fff;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>
<p style="color:#888;font-size:12px">${escapeHtml(footer)}</p>
</body></html>`;
}

export function verifyEmailMail(to: string, name: string, link: string): Mail {
  const lines = [
    `Hola, ${name}.`,
    'Confirmá tu mail para poder reservar turnos y crear tu negocio.',
  ];
  return {
    to,
    subject: 'Confirmá tu mail en turnOK',
    text: `${lines.join('\n\n')}\n\nAbrí este enlace (vence en 24 horas):\n${link}\n\nSi no fuiste vos, ignorá este mail.`,
    html: layout('Confirmá tu mail', [...lines, 'El enlace vence en 24 horas.'], {
      href: link,
      label: 'Confirmar mail',
    }),
  };
}

export function resetPasswordMail(to: string, name: string, link: string): Mail {
  const lines = [`Hola, ${name}.`, 'Pediste cambiar tu contraseña de turnOK.'];
  return {
    to,
    subject: 'Cambiá tu contraseña de turnOK',
    text: `${lines.join('\n\n')}\n\nAbrí este enlace (vence en 15 minutos y sirve una sola vez):\n${link}\n\nSi no fuiste vos, ignorá este mail: tu contraseña sigue igual.`,
    html: layout(
      'Cambiá tu contraseña',
      [...lines, 'El enlace vence en 15 minutos y sirve una sola vez.'],
      {
        href: link,
        label: 'Elegir una contraseña nueva',
      },
    ),
  };
}

/** Alguien intentó crear otra cuenta con este mail (la API responde igual que a uno nuevo). */
export function alreadyRegisteredMail(
  to: string,
  name: string,
  links: { login: string; reset: string },
): Mail {
  const lines = [
    `Hola, ${name}.`,
    'Alguien intentó crear una cuenta de turnOK con este mail, pero ya tenés una.',
    `Si fuiste vos, entrá con tu contraseña. Si no la recordás, podés elegir otra: ${links.reset}`,
  ];
  return {
    to,
    subject: 'Ya tenés cuenta en turnOK',
    text: `${lines.join('\n\n')}\n\nPara entrar:\n${links.login}\n\nSi no fuiste vos, ignorá este mail: tu cuenta sigue igual.`,
    html: layout('Ya tenés cuenta', lines, { href: links.login, label: 'Entrar' }),
  };
}

export type SecurityEvent =
  | { kind: 'new_login'; at: Date; device: string; ip: string }
  | { kind: 'mfa_enabled' }
  | { kind: 'mfa_disabled' }
  | { kind: 'recovery_code_used'; left: number }
  | { kind: 'recovery_codes_regenerated' };

const NOT_YOU =
  'Si no fuiste vos, cambiá tu contraseña ya mismo desde «¿Olvidaste tu contraseña?» y revisá el segundo factor en Mi cuenta.';

function securityText(event: SecurityEvent): { subject: string; title: string; lines: string[] } {
  switch (event.kind) {
    case 'new_login':
      return {
        subject: 'Nuevo inicio de sesión en turnOK',
        title: 'Entraron a tu cuenta desde un lugar nuevo',
        lines: [
          'Se inició sesión en tu cuenta desde un dispositivo o una red que no habíamos visto.',
          `Cuándo: ${event.at.toISOString().replace('T', ' ').slice(0, 16)} (UTC)`,
          `Dispositivo: ${event.device}`,
          `IP: ${event.ip}`,
        ],
      };
    case 'mfa_enabled':
      return {
        subject: 'Activaste el segundo factor en turnOK',
        title: 'Segundo factor activado',
        lines: [
          'Desde ahora, para entrar te vamos a pedir el código de tu app autenticadora.',
          'Cerramos las demás sesiones abiertas de tu cuenta.',
        ],
      };
    case 'mfa_disabled':
      return {
        subject: 'Desactivaste el segundo factor en turnOK',
        title: 'Segundo factor desactivado',
        lines: ['Para entrar ya no se pide el código de la app autenticadora.'],
      };
    case 'recovery_code_used':
      return {
        subject: 'Se usó un código de recuperación de turnOK',
        title: 'Se usó un código de recuperación',
        lines: [
          'Alguien entró a tu cuenta con uno de tus códigos de recuperación (ya no sirve más).',
          `Te quedan ${event.left}. Si te quedan pocos, generá códigos nuevos en Mi cuenta.`,
        ],
      };
    case 'recovery_codes_regenerated':
      return {
        subject: 'Generaste códigos de recuperación nuevos en turnOK',
        title: 'Códigos de recuperación nuevos',
        lines: ['Los códigos anteriores ya no sirven.'],
      };
  }
}

/** Avisos de seguridad de la cuenta: siempre se mandan (no se pueden apagar). */
export function securityMail(
  to: string,
  name: string,
  event: SecurityEvent,
  links: { account: string },
): Mail {
  const { subject, title, lines } = securityText(event);
  const all = [`Hola, ${name}.`, ...lines];
  return {
    to,
    subject,
    text: `${all.join('\n\n')}\n\n${NOT_YOU}\n\nTu cuenta:\n${links.account}`,
    html: layout(title, all, { href: links.account, label: 'Ir a Mi cuenta' }, NOT_YOU),
  };
}
