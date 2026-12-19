import axios from 'axios';
import type { Produto } from './produtoService';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Promocoes';

export interface PromocaoProduto {
  id: number;
  promocaoId: number;
  produtoId: number;
  precoPromocional: number | null;
  produto?: Produto | null;
}

export type AplicacaoPromocao = 'produto' | 'frete';
export type TipoRegra = 'percentual' | 'valor' | 'frete_gratis' | 'valor_minimo' | 'distancia_maxima';
export type OperadorRegra = 'subtrai' | 'sobreposicao';

export interface PromocaoRegra {
  id?: number;
  promocaoId?: number;
  tipo: TipoRegra;
  operador: OperadorRegra;
  valor: number;
  ordem?: number;
}

export interface Promocao {
  id: number;
  empresaId: number;
  titulo: string;
  descricao: string | null;
  tipo: 'percentual' | 'valor';
  valor: number;
  dataInicio: string | null;
  dataFim: string | null;
  ativa: boolean;
  aplicacao: AplicacaoPromocao;
  produtos?: PromocaoProduto[];
  regras?: PromocaoRegra[];
}

export interface PromocaoProdutoAtiva {
  produtoId: number;
  precoPromocional: number | null;
}

export interface PromocaoAtiva {
  id: number;
  titulo: string;
  descricao: string | null;
  tipo: 'percentual' | 'valor';
  valor: number;
  dataInicio: string | null;
  dataFim: string | null;
  aplicacao: AplicacaoPromocao;
  produtos: PromocaoProdutoAtiva[];
}

export interface PromocaoProdutoDto {
  produtoId: number;
  precoPromocional: number | null;
}

export interface CriarPromocaoDto {
  titulo: string;
  descricao?: string;
  tipo: 'percentual' | 'valor';
  valor: number;
  dataInicio?: string | null;
  dataFim?: string | null;
  ativa: boolean;
  aplicacao?: AplicacaoPromocao;
  regras?: PromocaoRegra[];
  produtos: PromocaoProdutoDto[];
}

/**
 * Preço indicativo de um produto sob uma promoção.
 *
 * Apenas para exibição no catálogo. Quem cobra é o servidor, e o valor efetivo
 * vem em `POST /api/Pedidos/cotacao` — a vitrine usa a cotação no carrinho e no
 * fechamento, justamente para não divergir do que será cobrado.
 */
export function precoPromocional(
  preco: number,
  promo: PromocaoAtiva | undefined,
  precoPorProduto?: number | null
): number | null {
  if (!promo) return null;
  // Promoção de frete não muda o preço do produto; mexer aqui mostraria um
  // desconto que o cliente não recebe.
  if (promo.aplicacao && promo.aplicacao !== 'produto') return null;
  // Dinheiro é centavo: percentual sobre preço quebrado gera fração de centavo
  // (149,90 com 12% = 131,912) e ela vazaria para a tela e para o carrinho.
  const emCentavos = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  if (precoPorProduto != null) return emCentavos(Math.min(precoPorProduto, preco));
  if (promo.tipo === 'percentual') return emCentavos(preco * (1 - promo.valor / 100));
  return emCentavos(preco - promo.valor);
}

export function pctDesconto(precoOriginal: number, precoPromo: number): number {
  if (precoOriginal <= 0) return 0;
  return Math.round((1 - precoPromo / precoOriginal) * 100);
}

export const promocaoService = {
  getPromocoes: async (): Promise<Promocao[]> => {
    try {
      const response = await axios.get(API_URL);
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Erro ao buscar promoções', error);
      return [];
    }
  },

  getAtivas: async (): Promise<PromocaoAtiva[]> => {
    try {
      const response = await axios.get(`${API_URL}/ativas`);
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Erro ao buscar promoções ativas', error);
      return [];
    }
  },

  criarPromocao: async (dto: CriarPromocaoDto): Promise<Promocao | null> => {
    try {
      const response = await axios.post(API_URL, dto);
      return response.data;
    } catch (error) {
      console.error('Erro ao criar promoção', error);
      return null;
    }
  },

  atualizarPromocao: async (id: number, dto: CriarPromocaoDto): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}`, dto);
      return true;
    } catch (error) {
      console.error('Erro ao atualizar promoção', error);
      return false;
    }
  },

  deletarPromocao: async (id: number): Promise<boolean> => {
    try {
      await axios.delete(`${API_URL}/${id}`);
      return true;
    } catch (error) {
      console.error('Erro ao deletar promoção', error);
      return false;
    }
  },
};
