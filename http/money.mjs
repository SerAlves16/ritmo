import { error } from './request.mjs';

// Os valores da API são cêntimos inteiros. Null representa uma tarifa não definida.
export function optionalCents(value) {
  if (value == null) return null;
  if (!Number.isInteger(value) || value < 0 || value > 100_000_000) {
    throw error(400, 'Introduz um valor válido entre 0 e 1 000 000 €.');
  }
  return value;
}
