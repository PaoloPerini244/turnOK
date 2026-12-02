import { emailSchema } from '@turnok/shared';
import { describe, expect, it } from 'vitest';
import { zodRule } from './forms.ts';

type Validator = (rule: unknown, value: unknown) => Promise<void>;
const validate = (value: unknown) =>
  (zodRule(emailSchema) as { validator: Validator }).validator({}, value);

describe('zodRule', () => {
  it('acepta un valor válido', async () => {
    await expect(validate(' Ana@Example.com ')).resolves.toBeUndefined();
  });

  it('rechaza con el mensaje del esquema', async () => {
    await expect(validate('no-es-mail')).rejects.toThrow('Ingresá un mail válido');
  });

  it('trata un campo vacío como texto vacío', async () => {
    await expect(validate(undefined)).rejects.toThrow();
  });
});
