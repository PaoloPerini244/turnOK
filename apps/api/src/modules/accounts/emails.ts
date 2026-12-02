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

function layout(title: string, paragraphs: string[], link: { href: string; label: string }) {
  const body = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
  return `<!doctype html>
<html lang="es"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
<h1 style="font-size:20px">${escapeHtml(title)}</h1>
${body}
<p><a href="${escapeHtml(link.href)}" style="display:inline-block;padding:10px 16px;background:#1677ff;color:#fff;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>
<p style="color:#888;font-size:12px">Si no fuiste vos, ignorá este mail.</p>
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
