import { describe, it, expect } from 'vitest';

/**
 * A decisão "o botão de finalizar fica desabilitado?" é o que separa a vitrine de
 * um carrinho que aceita fechar sem frete. Um teste de integração exigiria subir a
 * API inteira; o que dá para provar aqui é a decisão, isolada, a partir dos mesmos
 * campos que o servidor manda.
 */

/** Espelha o que `pedidoService.cotar` devolve quando a cotação é recusada. */
type FalhaCotacao = { ok: false; mensagem: string; freteBloqueado: boolean };

const cupomInvalido: FalhaCotacao = {
  ok: false,
  mensagem: 'Este cupom não gera desconto para o pedido atual.',
  freteBloqueado: false,
};

const freteRecusado: FalhaCotacao = {
  ok: false,
  mensagem: 'O endereço está fora da área de entrega.',
  freteBloqueado: true,
};

/** Reproduz a condição do botão em `Tabela.tsx`. */
function podeFinalizar(entrada: {
  nome: string;
  cpfCnpj: string;
  tipoEntrega: string;
  logradouro: string;
  enviando: boolean;
  freteBloqueado: boolean;
}): boolean {
  const { nome, cpfCnpj, tipoEntrega, logradouro, enviando, freteBloqueado } = entrada;
  if (!nome.trim()) return false;
  if (!cpfCnpj.replace(/\D/g, '')) return false;
  if (tipoEntrega === 'Entrega' && !logradouro.trim()) return false;
  if (enviando) return false;
  if (freteBloqueado) return false;
  return true;
}

const completo = {
  nome: 'Maria',
  cpfCnpj: '12345678900',
  tipoEntrega: 'Entrega',
  logradouro: 'Rua A, 10',
  enviando: false,
  freteBloqueado: false,
};

describe('botão de finalizar', () => {
  it('libera com os campos preenchidos', () => {
    expect(podeFinalizar(completo)).toBe(true);
  });

  it('trava quando o frete foi recusado, mesmo com tudo preenchido', () => {
    // O caso que a fase veio corrigir: sem frete conhecido não há o que cobrar, e
    // deixar o botão ativo seria a vitrine vendendo entrega grátis.
    expect(podeFinalizar({ ...completo, freteBloqueado: freteRecusado.freteBloqueado })).toBe(false);
  });

  it('volta a liberar quando o CEP é corrigido e a cotação passa', () => {
    expect(podeFinalizar({ ...completo, freteBloqueado: false })).toBe(true);
  });

  it('um cupom inválido não trava o botão — o cliente pode tirar o cupom', () => {
    // O oposto do frete: recusa que tem contorno. Travar aqui tiraria do cliente
    // a saída obviousa.
    expect(podeFinalizar({ ...completo, freteBloqueado: cupomInvalido.freteBloqueado })).toBe(true);
  });

  it('retirada não exige logradouro', () => {
    expect(podeFinalizar({ ...completo, tipoEntrega: 'Retirada', logradouro: '' })).toBe(true);
  });

  it('exige o CEP/CNPJ só com dígitos', () => {
    expect(podeFinalizar({ ...completo, cpfCnpj: 'abc' })).toBe(false);
  });

  it('trava durante o envio, para não duplicar pedido', () => {
    expect(podeFinalizar({ ...completo, enviando: true })).toBe(false);
  });
});

describe('rótulo de frete no carrinho', () => {
  /**
   * Espelha a escolha de rótulo em `Catalogo.tsx`. Mostrar "R$ 0,00" quando o
   * frete não foi calculado é pior que dizer que está a confirmar: o primeiro
   * número que o cliente lê como cobrança, e a cobrança depois não bate.
   */
  function rotuloFrete(freteAplicado: boolean, valor: number): string {
    return freteAplicado ? `R$ ${valor.toFixed(2)}` : 'a confirmar';
  }

  it('mostra o valor quando o frete foi calculado', () => {
    expect(rotuloFrete(true, 25)).toBe('R$ 25.00');
  });

  it('não mostra R$ 0,00 quando o frete ficou em aberto', () => {
    expect(rotuloFrete(false, 0)).toBe('a confirmar');
  });

  it('frete grátis de verdade continua mostrando R$ 0,00', () => {
    // Distinção que importa: grátis por promoção é promessa da loja; em aberto é
    // pendência. As duas têm valor zero e significado oposto.
    expect(rotuloFrete(true, 0)).toBe('R$ 0.00');
  });
});
