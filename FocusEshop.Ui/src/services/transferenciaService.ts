import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Transferencias';

/** Uma filial do mesmo grupo, para onde a transferência pode ir. */
export interface Filial {
  id: number;
  nomeEmpresa: string;
  slug: string;
  cidade: string | null;
}

export interface GrupoFiliais {
  /** A filial em uso. */
  atual: Filial;
  /** As irmãs. A filial em uso nunca aparece aqui. */
  filiais: Filial[];
}

/**
 * Produto de uma filial irmã, para escolher a linha que corresponde ao que está
 * saindo. Vem sem preço: a tela de transferência não lida com dinheiro, e o
 * servidor não manda dado comercial de outra filial.
 */
export interface ProdutoCandidato {
  id: number;
  nome: string;
  codigoErp: string;
  estoque: number;
}

/** Um item do pedido, como a tela de transferência precisa enxergá-lo. */
export interface ItemTransferivel {
  id: number;
  produtoId: number;
  quantidade: number;
  produto?: { id: number; nome: string; codigoERP?: string } | null;
}

/** Resumo do pedido, só com o que a transferência consulta e mostra. */
export interface PedidoTransferivel {
  id: number;
  status: string;
  valorFinal: number;
  tipoEntrega: string;
  solicitanteNome?: string | null;
  cpfCnpj?: string | null;
  itens: ItemTransferivel[];
}

/**
 * Status em que o pedido ainda pode trocar de filial, do lado do servidor.
 *
 * A lista é declarada aqui só para a tela avisar antes de o operador preencher
 * um formulário inútil. Quem decide é o serviço: se a lista aqui divergir da de
 * lá, o servidor recusa e a tela mostra a recusa.
 */
export const STATUS_TRANSFERIVEIS = ['Pendente', 'AguardandoConfirmacao', 'BloqueadoFinanceiro'];

export interface LinhaHistorico {
  id: number;
  tipo: string;
  empresaId: number;
  empresaNome: string;
  empresaDestinoId: number;
  empresaDestinoNome: string;
  dataHora: string;
  usuarioNome: string;
  motivo: string | null;
  resumo: string;
}

/**
 * Sucesso ou erro com mensagem legível.
 *
 * O erro importa aqui mais do que em operações de cadastro: quase toda recusa de
 * transferência é uma regra de negócio que o operador precisa ler e corrigir
 * ("o pedido já tem etiqueta emitida", "saldo insuficiente", "este código
 * existe em mais de um produto lá"). Um `alert` que some sozinho, ou um erro
 * genérico, transformaria uma recusa explicada em uma tentativa sem fim.
 */
export type Resultado<T> =
  | { ok: true; dados: T }
  | { ok: false; mensagem: string };

function mensagemDeErro(error: any, padrao: string): string {
  return error?.response?.data?.message || padrao;
}

export const transferenciaService = {
  /**
   * Filiais do mesmo grupo. Lista única para as duas abas, então a tela nunca
   * oferece um destino que o servidor vá recusar.
   */
  grupo: async (): Promise<Resultado<GrupoFiliais>> => {
    try {
      const response = await axios.get(`${API_URL}/filiais`);
      // A tela usa a filial em uso e a lista de irmãs sem conferir cada acesso:
      // as duas abas só aparecem quando existe ao menos uma irmã, e o nome do
      // cabeçalho é lido direto. Checar aqui é o que torna essa confiança real.
      // Um corpo inesperado (proxy, rota mudada) vira recusa legível em vez de
      // tela branca por `grupo.atual.nomeEmpresa` em `undefined`.
      const d = response.data as Partial<GrupoFiliais> | null;
      if (!d || !Array.isArray(d.filiais) || !d.atual) {
        return { ok: false, mensagem: 'O servidor não devolveu a lista de filiais.' };
      }
      return { ok: true, dados: d as GrupoFiliais };
    } catch (error) {
      return { ok: false, mensagem: mensagemDeErro(error, 'Não foi possível carregar as filiais.') };
    }
  },

  /**
   * Catálogo de uma filial irmã. É a única forma de a tela oferecer a escolha:
   * o filtro global do servidor esconde o catálogo das outras filiais, e
   * abrí-lo inteiro seria dar ao operador de uma loja o cadastro inteiro de
   * outra.
   */
  produtosDaFilial: async (filialId: number, busca: string): Promise<Resultado<ProdutoCandidato[]>> => {
    try {
      const response = await axios.get(`${API_URL}/filiais/${filialId}/produtos`, {
        params: busca.trim() ? { busca } : undefined,
      });
      return { ok: true, dados: Array.isArray(response.data) ? response.data : [] };
    } catch (error) {
      return { ok: false, mensagem: mensagemDeErro(error, 'Não foi possível carregar o catálogo da filial.') };
    }
  },

  /**
   * Transferência de estoque. `produtoDestinoId` vazio deixa o servidor criar a
   * linha no destino, clonando o produto de origem com saldo zero antes de
   * creditar a quantidade transferida.
   */
  transferirEstoque: async (dto: {
    empresaDestinoId: number;
    produtoId: number;
    produtoDestinoId: number | null;
    quantidade: number;
    observacao?: string;
  }): Promise<Resultado<{ mensagem: string; saldoOrigem: number; saldoDestino: number; produtoDestinoCriado: boolean }>> => {
    try {
      const response = await axios.post(`${API_URL}/estoque`, dto);
      return { ok: true, dados: response.data };
    } catch (error) {
      return { ok: false, mensagem: mensagemDeErro(error, 'Não foi possível transferir o estoque.') };
    }
  },

  /**
   * Transferência de pedido. `produtosPorItem` é o mapa item -> produto de
   * destino; vazio deixa o servidor casar por código quando o código é único
   * lá, e recusar pedindo a escolha quando não é.
   */
  transferirPedido: async (
    pedidoId: number,
    dto: {
      empresaDestinoId: number;
      motivo?: string;
      produtosPorItem?: Record<string, number>;
    }
  ): Promise<Resultado<{ mensagem: string; produtosCriadosNoDestino: string[] }>> => {
    try {
      const response = await axios.post(`${API_URL}/pedidos/${pedidoId}`, dto);
      return { ok: true, dados: response.data };
    } catch (error) {
      return { ok: false, mensagem: mensagemDeErro(error, 'Não foi possível transferir o pedido.') };
    }
  },

  historicoPedido: async (pedidoId: number): Promise<LinhaHistorico[]> => {
    try {
      const response = await axios.get(`${API_URL}/pedidos/${pedidoId}/historico`);
      return Array.isArray(response.data) ? response.data : [];
    } catch {
      return [];
    }
  },
};
