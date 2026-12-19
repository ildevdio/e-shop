import type { TemaLoja } from './comum';
import { temaClassic } from './Classic';
import { temaPop } from './Pop';
import { temaLuxury } from './Luxury';
import { temaNatural } from './Natural';

/**
 * Temas reconstruídos do zero. O Wild (naturais) continua no layout antigo:
 * ele segue resolvível para lojas antigas, e o Natural é a experiência nova
 * para quem vende produtos naturais.
 */
export const TEMAS_LOJA: Record<string, TemaLoja> = {
  claro: temaClassic,
  pop: temaPop,
  luxury: temaLuxury,
  natural: temaNatural,
};

export function temaPorId(id: string | undefined | null): TemaLoja | null {
  if (!id) return null;
  return TEMAS_LOJA[id] ?? null;
}
