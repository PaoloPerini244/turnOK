import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { createMemoryMailSender, skipDemoMails } from './mail.ts';

describe('skipDemoMails', () => {
  it('no manda los mails a direcciones de la demo, sí los demás', async () => {
    const memory = createMemoryMailSender();
    const sender = skipDemoMails(memory, pino({ level: 'silent' }));
    const mail = { subject: 'Hola', text: 'hola', html: '<p>hola</p>' };
    await sender.send({ ...mail, to: 'Cliente@Demo.Turnok' });
    await sender.send({ ...mail, to: 'persona@example.com' });
    expect(memory.sent.map((sent) => sent.to)).toEqual(['persona@example.com']);
  });
});
