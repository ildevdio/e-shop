import { useMemo } from 'react';
import type { Produto } from '../../services/produtoService';
import { useLoja } from './comum';

/**
 * Números da sacola para as páginas de carrinho de todos os temas.
 *
 * O cálculo comercial continua sendo o da vitrine (`valorTotalCarrinho`, já
 * com promoção, atacado e taxa de embalagem). Aqui só separamos o que o
 * cliente precisa ler: itens, subtotal, embalagem e total. Nenhum tema
 * recalcula preço por conta própria.
 */
export interface ItemCarrinhoResumo {
  produto: Produto;
  quantidade: number;
  precoUnitario: number;
  total: number;
}

export interface ResumoCarrinho {
  itens: ItemCarrinhoResumo[];
  subtotal: number;
  embalagem: number;
  total: number;
  totalItens: number;
  peso: number;
}

export function useResumoCarrinho(): ResumoCarrinho {
  const {
    produtosCarrinho, precoComPromoProduto, valorTotalCarrinho,
    totalItensCarrinho, pesoTotalCarrinho,
  } = useLoja();

  return useMemo(() => {
    const itens: ItemCarrinhoResumo[] = produtosCarrinho.map(({ produto, quantidade }) => {
      const precoUnitario = precoComPromoProduto(produto, quantidade);
      return { produto, quantidade, precoUnitario, total: precoUnitario * quantidade };
    });
    const subtotal = itens.reduce((soma, item) => soma + item.total, 0);
    // O total da vitrine já inclui a taxa de embalagem; a diferença é a taxa.
    const embalagem = Math.max(0, valorTotalCarrinho - subtotal);
    return {
      itens,
      subtotal,
      embalagem,
      total: valorTotalCarrinho,
      totalItens: totalItensCarrinho,
      peso: pesoTotalCarrinho,
    };
  }, [produtosCarrinho, precoComPromoProduto, valorTotalCarrinho, totalItensCarrinho, pesoTotalCarrinho]);
}
