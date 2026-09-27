import axios from 'axios';
import { type Pedido } from './pedidoService';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Pedidos';

export type { Pedido };

/**
 * Desfechos do bip, distinguidos pelo servidor.
 *
 * A tela não lê a mensagem para decidir o que fazer — a mensagem é para o olho
 * do operador. O que decide é `situacao`, e os quatro casos precisam ficar
 * separados: "código não é deste pedido" e "código duplicado" mandam o operador
 * procurar produtos diferentes, e tratá-los como um "não encontrado" só ituia
 * a busca.
 */
export type SituacaoConferencia =
  | 'conferido'
  | 'ambiguo'
  | 'jaConferido'
  | 'foraDoPedido'
  | 'codigoVazio'
  | 'statusInvalido'
  | 'itensPendentes'
  | 'conflito';

export interface ItemAmbiguo {
  id: number;
  nome: string | null;
}

export interface ItemPendenteConferencia {
  id: number;
  nome: string;
  codigoBarras: string | null;
  quantidade: number;
}

export type ResultadoConferirPorCodigo =
  | { situacao: 'conferido'; itemId: number; nome: string | null; quantidade: number; codigoBarras: string | null }
  | { situacao: 'ambiguo'; codigo: string; itens: ItemAmbiguo[] }
  | { situacao: 'jaConferido'; codigo: string; itemId: number }
  | { situacao: 'foraDoPedido' | 'codigoVazio' | 'statusInvalido'; codigo: string };

export type ResultadoConcluir =
  | { ok: true }
  | { ok: false; itensPendentes: number; itens: ItemPendenteConferencia[] };

/**
 * Erro de conferência com o sinal estruturado que o servidor devolveu.
 *
 * A tela precisa mostrar a mensagem original ("código ambíguo: 2 itens…") e,
 * ao mesmo tempo, reagir ao caso. Uma classe carrega as duas coisas sem a tela
 * precisar adivinhar.
 */
export class ErroConferencia extends Error {
  readonly situacao: SituacaoConferencia;
  readonly itens: ItemAmbiguo[] | ItemPendenteConferencia[];

  constructor(mensagem: string, situacao: SituacaoConferencia, itens: ItemAmbiguo[] | ItemPendenteConferencia[] = []) {
    super(mensagem);
    this.name = 'ErroConferencia';
    this.situacao = situacao;
    this.itens = itens;
  }
}

function extrair(erro: unknown): ErroConferencia {
  if (erro instanceof ErroConferencia) return erro;

  const resposta = axios.isAxiosError(erro) ? erro.response : undefined;
  const dados = resposta?.data as
    | { message?: string; situacao?: SituacaoConferencia; itens?: ItemAmbiguo[] | ItemPendenteConferencia[] }
    | undefined;

  // 409 sem `situacao` é a corrida de concorrência tratada no middleware.
  const situacao = dados?.situacao ?? 'conflito';

  return new ErroConferencia(
    dados?.message ?? 'Não foi possível falar com o servidor. Tente de novo.',
    situacao,
    dados?.itens ?? []
  );
}

export const conferenciaService = {
  /**
   * Pedidos na esteira de conferência.
   *
   * Antes isto devolvia `[]` quando a chamada falhava, e a tela mostrava
   * "nenhum pedido para conferir" — um servidor fora do ar e uma esteira
   * vazia eram a mesma coisa, e o operador achava que não tinha trabalho.
   * Agora o erro sobe e a tela tem um estado de erro de verdade.
   */
  getPedidosEmConferencia: async (): Promise<Pedido[]> => {
    try {
      const response = await axios.get(`${API_URL}/em-conferencia`);
      return Array.isArray(response.data) ? response.data : [];
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /** Conferência manual de um item (o clique na lista). */
  conferirItem: async (pedidoId: number, itemId: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${pedidoId}/itens/${itemId}/conferir`);
      return true;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /**
   * Conferência por bip. O leitor é um teclado: o código chega como string e o
   * servidor decide a qual item ele pertence.
   */
  conferirPorCodigo: async (pedidoId: number, codigo: string): Promise<ResultadoConferirPorCodigo> => {
    try {
      const response = await axios.post(`${API_URL}/${pedidoId}/conferir-codigo`, { codigo });
      return response.data as ResultadoConferirPorCodigo;
    } catch (erro) {
      const falha = extrair(erro);
      // O servidor já nomeia o desfecho; se não nomeou, é a corrida.
      if (falha.situacao === 'conflito') throw falha;
      return { situacao: falha.situacao, codigo: codigo.trim() } as ResultadoConferirPorCodigo;
    }
  },

  /**
   * Concluir a conferência. O servidor recusa enquanto houver item sem conferir e
   * devolve a lista do que falta, então a tela não precisa deduzir nada.
   */
  concluirConferencia: async (pedidoId: number): Promise<ResultadoConcluir> => {
    try {
      await axios.put(`${API_URL}/${pedidoId}/concluir-conferencia`);
      return { ok: true };
    } catch (erro) {
      const falha = extrair(erro);
      if (falha.situacao === 'itensPendentes') {
        return { ok: false, itensPendentes: falha.itens.length, itens: falha.itens as ItemPendenteConferencia[] };
      }
      throw falha;
    }
  },
};
