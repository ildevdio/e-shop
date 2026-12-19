import { alerta } from '../store/alertaStore';
import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Pedidos';

export interface Produto {
  id: number;
  nome: string;
  pesoUnidade: number;
  codigoERP: string;
}

export interface ItemPedido {
  id: number;
  pedidoId: number;
  produtoId: number;
  quantidade: number;
  precoUnitario: number;
  pesoUnitario: number;
  separado: boolean;
  separadoPorUsuarioId: number | null;
  status: string;
  /** Conferência: independente de `separado`, porque são etapas distintas. */
  conferido: boolean;
  conferidoPorUsuarioId: number | null;
  /** Snapshot do código de barras no momento do pedido. */
  codigoBarras: string | null;
  produto?: Produto;
  separadoPorUsuario?: { id: number; nome: string } | null;
  conferidoPorUsuario?: { id: number; nome: string } | null;
}

export interface Pedido {
  id: number;
  clienteId: number | null;
  cliente?: { id: number; razaoSocialNome: string; cpfCnpj: string; bairro: string; logradouro: string; numero: string; telefone: string; vendedorId?: number | null; vendedor?: { id: number; nome: string } | null; };
  solicitanteNome?: string;
  solicitanteTelefone?: string;
  cpfCnpj?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  enderecoConfere?: boolean;
  status: string;
  tipoEntrega: string;
  tipoRota: TipoRota;
  valorFrete: number;
  pagamento?: string;
  prazoPagamentoDias?: number | null;
  desconto: number;
  acrescimo: number;
  valorFinal: number;
  /**
   * Quanto o cliente vai entregar, ou entregou, em dinheiro. Nulo quando não há
   * troco declarado nem recebido.
   */
  valorRecebido?: number | null;
  /** Diferença entre o valor entregue e o total. Sempre do servidor. */
  troco: number;
  /**
   * Preenchido só quando o dinheiro entrou na gaveta. Enquanto for `null` o
   * valor é a declaração de quem pediu, e a conciliação do caixa não conta.
   */
  pagamentoRecebidoEm?: string | null;
  pagamentoRecebidoPorUsuarioId?: number | null;
  pesoTotal: number;
  valorTotal: number;
  dataCriacao: string;
  observacao?: string;
  liberadoFinanceiro?: boolean;
  /** Preenchido quando a conferência terminou: data e quem confers. */
  conferidoEm?: string | null;
  conferidoPorUsuarioId?: number | null;
  conferidoPorUsuario?: { id: number; nome: string } | null;
  /**
   * Etiquetas do fluxo: sobrepõem a configuração da empresa para este pedido.
   * `null`/ausente = herda a empresa (etiquetas: padrão permitido).
   */
  separacaoAtiva?: boolean | null;
  conferenciaAtiva?: boolean | null;
  emitirEtiquetas?: boolean | null;
  itens: ItemPedido[];
}

/** "Ida" cobra o frete uma vez; "IdaEVolta" dobra a faixa configurada. */
export type TipoRota = 'Ida' | 'IdaEVolta';

export interface ItemCotacao {
  produtoId: number;
  quantidade: number;
}

export interface ItemCotado {
  produtoId: number;
  produtoNome: string;
  quantidade: number;
  precoUnitarioBase: number;
  precoUnitario: number;
  descontoItem: number;
  totalItem: number;
  taxaEmbalagem: number;
  valorFreteProduto: number;
  promocaoId: number | null;
  promocaoTitulo: string | null;
}

/**
 * Totais calculados pelo servidor. A vitrine exibe estes valores em vez de somar
 * por conta própria: a soma local pode divergir da cobrança (e era exatamente o
 * que permitia exibir um total menor que o cobrado).
 */
export interface Cotacao {
  itens: ItemCotado[];
  subtotal: number;
  taxaEmbalagem: number;
  valorFrete: number;
  valorFreteBruto: number;
  freteAplicado: boolean;
  mensagemFrete: string | null;
  distanciaKm: number;
  tipoRota: TipoRota;
  /**
   * Promoção que zerou ou reduziu o frete. A tela mostra o motivo junto do
   * "R$ 0,00" — sem isso o cliente vê o frete sumir e acha que é erro.
   */
  promocaoFreteId: number | null;
  promocaoFreteTitulo: string | null;
  /**
   * UF do destino, quando a consulta de CEP conseguiu determiná-la. Vem junto do
   * preço por região, que é definido por UF e não por distância.
   */
  ufDestino: string | null;
  /**
   * Região que definiu o frete. Exibir o motivo importa: "R$ 25,00 para todo o
   * estado de SP" e "R$ 25,00 até 200 km" são promessas diferentes, e o cliente
   * que entendeu a primeira não deve concluir a segunda.
   */
  regiaoFreteId: number | null;
  regiaoFreteNome: string | null;
  desconto: number;
  cupomId: number | null;
  mensagemCupom: string | null;
  valorFinal: number;
  pesoTotal: number;
  /**
   * Troco para o valor informado em dinheiro, ou `null` quando não há valor
   * informado ou ele é inválido. A tela mostra este número e nunca uma conta
   * feita por ela: a prévia do troco e o troco gravado no pedido têm de sair
   * do mesmo cálculo, senão o cliente lê uma nota e o motorista leva outra.
   */
  troco: number | null;
  /**
   * Motivo de o troco não ter sido calculado. Vem separado de `erros` para não
   * derrubar o carrinho no meio da digitação: digitar "5" num total de 26,99
   * é o meio do caminho, não um pedido inválido.
   */
  trocoErro: string | null;
  avisos: string[];
}

export interface CotacaoDto {
  itens: ItemCotacao[];
  tipoEntrega?: string;
  tipoRota?: TipoRota;
  cep?: string;
  codigoCupom?: string;
  cpfCnpj?: string;
  /**
   * Só para a prévia do troco. Não entra em nenhum cálculo de preço: quem
   * devolve o número é o servidor, em `troco`.
   */
  valorRecebido?: number;
  pagamento?: string;
}

/**
 * Sucesso ou erro com mensagem legível, para a tela poder reagir a cada caso.
 *
 * Na falha, `freteBloqueado` diz se a recusa veio do frete. A distinção importa
 * porque um cupom inválido se resolve tirando o cupom, enquanto frete bloqueado
 * não tem contorno pelo cliente: o botão de finalizar precisa ficar desabilitado
 * num caso e continuar ativo no outro. Ler isso do texto da mensagem seria frágil
 * — bastaria o servidor trocar uma palavra e o carrinho perderia a saída.
 */
export type ResultadoCotacao =
  | { ok: true; cotacao: Cotacao }
  | { ok: false; mensagem: string; freteBloqueado: boolean };

export interface CriarPedidoDto {
  clienteId: number;
  valorTotal: number;
  pesoTotal: number;
  observacao?: string;
  tipoEntrega: string;
  tipoRota?: TipoRota;
  pagamento?: string;
  prazoPagamentoDias?: number;
  desconto: number;
  acrescimo: number;
  itens: { produtoId: number; quantidade: number; precoUnitario: number; pesoUnitario: number }[];
  /** Quanto o cliente entregou em dinheiro. O troco é do servidor. */
  valorRecebido?: number;
}

/**
 * Pedido da vitrine. Não leva preço, total, desconto nem frete: esses valores são
 * recalculados pelo servidor a partir do catálogo no momento da criação.
 */
export interface SolicitacaoCatalogoDto {
  solicitanteNome: string;
  solicitanteTelefone: string;
  cpfCnpj: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  tipoEntrega: string;
  tipoRota?: TipoRota;
  pagamento?: string;
  prazoPagamentoDias?: number;
  itens: { produtoId: number; quantidade: number }[];
  codigoCupom?: string;
  /**
   * Quanto o cliente pretende entregar em dinheiro, para o pedido sair avisado
   * de que precisa de troco. Entra por rota anônima e por isso é declaração, não
   * prova: quem confirma o dinheiro é o balcão ou o motorista.
   */
  valorRecebido?: number;
}

export const pedidoService = {
  getPedidos: async (): Promise<Pedido[]> => {
    try {
      const response = await axios.get(API_URL);
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Erro ao buscar pedidos', error);
      return [];
    }
  },

  getPedidosPorCpf: async (cpfCnpj: string): Promise<Pedido[]> => {
    try {
      const response = await axios.get(`${API_URL}/por-cpf`, { params: { cpfCnpj } });
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Erro ao buscar pedidos do cliente', error);
      return [];
    }
  },

  getPedido: async (id: number): Promise<Pedido | null> => {
    try {
      const response = await axios.get(`${API_URL}/${id}`);
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar pedido', error);
      return null;
    }
  },

  criarPedido: async (dto: CriarPedidoDto): Promise<Pedido | null> => {
    try {
      const response = await axios.post(API_URL, dto);
      return response.data;
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'Erro ao criar pedido';
      alerta(msg);
      console.error('Erro ao criar pedido', error);
      return null;
    }
  },

  solicitarCatalogo: async (dto: SolicitacaoCatalogoDto): Promise<Pedido | null> => {
    try {
      const response = await axios.post(`${API_URL}/solicitacao-catalogo`, dto);
      return response.data;
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'Erro ao solicitar pedido do catálogo';
      alerta(msg);
      console.error('Erro ao solicitar pedido do catálogo', error);
      return null;
    }
  },

  /**
   * Totais oficiais do pedido. Só para exibição: a cobrança usa exatamente o
   * que o servidor calculou, então não há como a vitrine mostrar um número
   * diferente do que será cobrado.
   */
  cotar: async (dto: CotacaoDto): Promise<ResultadoCotacao> => {
    try {
      const response = await axios.post(`${API_URL}/cotacao`, dto);
      return { ok: true, cotacao: response.data as Cotacao };
    } catch (error: any) {
      const mensagem = error?.response?.data?.message || 'Não foi possível calcular o total do pedido.';
      console.error('Erro ao cotar pedido', error);
      return { ok: false, mensagem, freteBloqueado: error?.response?.data?.freteBloqueado === true };
    }
  },

  /**
   * Registra o dinheiro que entrou na gaveta, na entrega ou no balcão.
   *
   * Devolve o resultado em vez de só `true`/`false` porque a recusa aqui é o
   * caso normal: o motorista digita um valor abaixo do total e precisa ler o
   * motivo no mesmo lugar. Um `alert` Some do celular na hora da chuva e a
   * entrega fica parada esperando o motivo que ninguém viu.
   */
  receberPagamento: async (
    id: number,
    valorRecebido: number
  ): Promise<{ ok: true; pedido: Pedido } | { ok: false; mensagem: string }> => {
    try {
      const response = await axios.put(`${API_URL}/${id}/receber-pagamento`, { valorRecebido });
      return { ok: true, pedido: response.data as Pedido };
    } catch (error: any) {
      const mensagem = error?.response?.data?.message || 'Não foi possível registrar o pagamento.';
      console.error('Erro ao registrar pagamento', error);
      return { ok: false, mensagem };
    }
  },

  iniciarSeparacao: async (id: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/separar`);
      return true;
    } catch (error) {
      console.error('Erro ao iniciar separação', error);
      return false;
    }
  },

  concluirSeparacao: async (id: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/concluir-separacao`);
      return true;
    } catch (error) {
      console.error('Erro ao concluir separação', error);
      return false;
    }
  },

  iniciarConferencia: async (id: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/iniciar-conferencia`);
      return true;
    } catch (error) {
      console.error('Erro ao iniciar conferência', error);
      return false;
    }
  },

  //(concluir-conferencia fica em conferenciaService: devolve a lista do que
  // falta conferido, e esta cópia só dizia "false" para o operador ficar sem
  // saber o porquê.)

  atualizarPedido: async (id: number, dto: {
    tipoEntrega?: string;
    pagamento?: string;
    prazoPagamentoDias?: number;
    cep?: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    cidade?: string;
    estado?: string;
    desconto?: number;
    acrescimo?: number;
    valorTotal?: number;
    observacao?: string;
    /**
     * Enviado só quando o operador mexeu no campo. Sem o sinalizador, `null`
     * significaria "não mexe" e "limpa" ao mesmo tempo, e o valor errado nunca
     * poderia ser apagado.
     */
    valorRecebido?: number | null;
    informarValorRecebido?: boolean;
    itens?: { id: number; quantidade?: number; precoUnitario?: number }[];
  }): Promise<Pedido | null> => {
    try {
      const response = await axios.put(`${API_URL}/${id}`, dto);
      return response.data;
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'Erro ao atualizar pedido';
      alerta(msg);
      return null;
    }
  },

  confirmarPedido: async (id: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/confirmar-pedido`);
      return true;
    } catch (error) {
      console.error('Erro ao confirmar pedido', error);
      return false;
    }
  },

  confirmarRetirada: async (id: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/confirmar-retirada`);
      return true;
    } catch (error) {
      console.error('Erro ao confirmar retirada', error);
      return false;
    }
  },

  excluirPedido: async (id: number): Promise<boolean> => {
    try {
      await axios.delete(`${API_URL}/${id}`);
      return true;
    } catch (error) {
      console.error('Erro ao excluir pedido', error);
      return false;
    }
  },

  vincularCliente: async (pedidoId: number, clienteId: number): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${pedidoId}/vincular-cliente`, { clienteId });
      return true;
    } catch (error) {
      console.error('Erro ao vincular cliente ao pedido', error);
      return false;
    }
  },

  liberarPedido: async (id: number, observacao?: string): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/liberar-financeiro`, observacao ? { observacao } : undefined);
      return true;
    } catch (error) {
      console.error('Erro ao liberar pedido', error);
      return false;
    }
  },

  buscarPedidos: async (params: {
    busca?: string;
    status?: string;
    tipoEntrega?: string;
    dataInicio?: string;
    dataFim?: string;
    pagina?: number;
    tamanhoPagina?: number;
  }): Promise<{ total: number; pagina: number; tamanhoPagina: number; dados: Pedido[] }> => {
    try {
      const response = await axios.get(`${API_URL}/buscar`, { params });
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar pedidos', error);
      return { total: 0, pagina: 1, tamanhoPagina: params.tamanhoPagina ?? 50, dados: [] };
    }
  },

  separarItem: async (pedidoId: number, itemId: number, usuarioId: number): Promise<{ separado: boolean } | null> => {
    try {
      const response = await axios.put(`${API_URL}/${pedidoId}/itens/${itemId}/separar`, { usuarioId });
      return response.data;
    } catch (error) {
      console.error('Erro ao separar item', error);
      return null;
    }
  },

  /**
   * Etiquetas do fluxo do pedido. Nulo em um campo limpa a sobreposição e o
   * pedido volta a seguir a configuração da empresa.
   */
  atualizarEtiquetasFluxo: async (id: number, dto: {
    separacaoAtiva?: boolean | null;
    conferenciaAtiva?: boolean | null;
    emitirEtiquetas?: boolean | null;
  }): Promise<boolean> => {
    try {
      await axios.put(`${API_URL}/${id}/etiquetas-fluxo`, dto);
      return true;
    } catch (error) {
      console.error('Erro ao atualizar etiquetas do fluxo', error);
      return false;
    }
  },
};
