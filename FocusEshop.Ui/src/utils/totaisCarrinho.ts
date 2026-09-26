import type { Cotacao } from '../services/pedidoService';

export interface TotaisCarrinho {
  subtotal: number;
  embalagem: number;
  frete: number;
  desconto: number;
  total: number;
  /** `true` enquanto os números são uma estimativa local, não a cobrança. */
  provisorio: boolean;
}

export interface EntradaTotais {
  /** Cotação do servidor. Ausente enquanto ela não chega, ou se a chamada falhou. */
  cotacao: Cotacao | null;
  /** Soma dos preços de tabela do carrinho, para o período de espera. */
  valorTotalCarrinho: number;
  totalTaxaEmbalagem: number;
  freteTotal: number;
  carregandoCotacao: boolean;
}

/**
 * Totais da tela do carrinho e do fechamento.
 *
 * Quando existe cotação do servidor, os números mostrados são exatamente os que
 * serão cobrados — preço de promoção, frete da faixa correta, cupom e tudo mais.
 * Isso não é vaidade: a vitrine somava por conta própria e era justamente essa
 * soma local que podia exibir um total menor que o cobrado.
 *
 * Sem cotação (ainda não chegou, ou falhou), a soma local aparece como
 * provisória. `provisorio` é o que a tela usa para marcar esses números como
 * estimativa, e não como fechamento.
 */
export function calcularTotais({
  cotacao,
  valorTotalCarrinho,
  totalTaxaEmbalagem,
  freteTotal,
  carregandoCotacao,
}: EntradaTotais): TotaisCarrinho {
  if (cotacao) {
    return {
      subtotal: cotacao.subtotal,
      embalagem: cotacao.taxaEmbalagem,
      frete: cotacao.valorFrete,
      desconto: cotacao.desconto,
      total: cotacao.valorFinal,
      provisorio: false,
    };
  }

  return {
    subtotal: valorTotalCarrinho,
    embalagem: totalTaxaEmbalagem,
    frete: freteTotal,
    desconto: 0,
    total: valorTotalCarrinho + freteTotal,
    provisorio: carregandoCotacao,
  };
}

/**
 * Rótulo do tipo de rota na simulação de frete.
 *
 * "Ida e volta" quase nunca custa exatamente o dobro da ida: a faixa pode ter
 * preço próprio. Por isso a tela diz o valor, e não "2×".
 */
export function rotuloTipoRota(tipoRota: 'Ida' | 'IdaEVolta'): string {
  return tipoRota === 'IdaEVolta' ? 'Ida e volta' : 'Só ida';
}
