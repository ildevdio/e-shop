import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Relatorios';

export interface VendasPeriodo {
  agrupamento: string;
  totalPedidos: number;
  /** Faturamento: soma de Pedido.ValorFinal (itens + frete − descontos). */
  valorTotalGeral: number;
  /** Ticket médio: média de Pedido.ValorFinal. */
  ticketMedioGeral: number;
  dados: {
    periodo: string;
    totalPedidos: number;
    /** Igual a valorFinal — nome preservado por compatibilidade de contrato. */
    valorTotal: number;
    valorFinal: number;
    ticketMedio: number;
  }[];
}

export interface TopProduto {
  produtoId: number;
  produtoNome: string;
  quantidadeVendida: number;
  valorTotal: number;
  numPedidos: number;
  percentual: number;
}

export interface ClienteTop {
  clienteId: number;
  clienteNome: string;
  cpfCnpj: string;
  totalPedidos: number;
  valorTotal: number;
  ticketMedio: number;
  ultimoPedido: string;
}

export interface DesempenhoVendedor {
  vendedorId: number;
  vendedorNome: string;
  totalPedidos: number;
  valorTotal: number;
  ticketMedio: number;
  numClientes: number;
}

export interface EstoqueMargem {
  produtoId: number;
  produtoNome: string;
  categoria: string;
  marca: string;
  estoqueAtual: number;
  quantidadeVendida: number;
  receitaTotal: number;
  precoVarejo: number;
  /** Custo de aquisição cadastrado no produto. */
  precoCusto: number;
  /** Preço de varejo - custo (margem unitária em R$). */
  margemValor: number;
  /** Margem sobre o preço de varejo, em %. */
  margemPercentual: number;
  giroEstoque: number;
}

export interface VendasPorPagamento {
  meioPagamento: string;
  totalPedidos: number;
  valorTotal: number;
  percentual: number;
  ticketMedio: number;
}

export interface Dre {
  totalPedidos: number;
  receitaBruta: number;
  descontos: number;
  acrescimos: number;
  frete: number;
  receitaLiquida: number;
  cmv: number;
  lucroBruto: number;
  margemPercentual: number;
}

export interface DespesaTitulo {
  tituloId: number;
  descricao: string;
  cliente: string | null;
  valor: number;
  dataPagamento: string | null;
}

export interface ResultadoLiquido {
  dataInicio: string | null;
  dataFim: string | null;
  totalPedidos: number;
  receitaLiquida: number;
  cmv: number;
  lucroBruto: number;
  margemBruta: number;
  despesasPagas: number;
  resultadoLiquido: number;
  margemLiquida: number;
  recebimentosTitulos: number;
  despesas: DespesaTitulo[];
}

export interface FaixaAging {
  faixa: string;
  valor: number;
  quantidade: number;
}

export interface ClienteAging {
  clienteId: number | null;
  clienteNome: string;
  cpfCnpj: string | null;
  telefone: string | null;
  bloqueadoFinanceiro: boolean;
  valorAberto: number;
  valorVencido: number;
  titulos: number;
  maiorAtraso: number;
}

export interface TituloAging {
  parcelaId: number;
  tituloId: number;
  clienteId: number | null;
  clienteNome: string;
  cpfCnpj: string | null;
  telefone: string | null;
  bloqueadoFinanceiro: boolean;
  descricao: string;
  valorAberto: number;
  dataVencimento: string;
  diasAtraso: number;
  faixa: string;
}

export interface AgingRecebiveis {
  dataReferencia: string;
  totalAberto: number;
  totalVencido: number;
  titulosEmAberto: number;
  clientesEmAberto: number;
  faixas: FaixaAging[];
  clientes: ClienteAging[];
  dados: TituloAging[];
}

export interface ClienteRetencao {
  clienteId: number;
  clienteNome: string;
  cpfCnpj: string;
  primeiraCompra: string;
  ultimaCompra: string;
  totalPedidos: number;
  valorTotal: number;
  ticketMedio: number;
  diasSemComprar: number;
  situacao: 'Novo' | 'Recorrente' | 'Reativado' | 'Inativo';
  comprouNoPeriodo: boolean;
  comprouNoPeriodoAnterior: boolean;
  valorNoPeriodo: number;
}

export interface RetencaoClientes {
  dataInicio: string;
  dataFim: string;
  diasInatividade: number;
  clientesComCompra: number;
  clientesAtivos: number;
  novos: number;
  recorrentes: number;
  reativados: number;
  inativos: number;
  taxaRetencao: number;
  ltvMedio: number;
  ticketMedio: number;
  frequenciaMedia: number;
  dados: ClienteRetencao[];
}

export const relatorioService = {
  // Erros de API sobem para a página: mostrar lista vazia no lugar de um erro
  // faria a tela mentir ("Nenhum dado encontrado" quando na verdade a consulta falhou).
  getVendasPeriodo: async (params: { dataInicio?: string; dataFim?: string; agrupamento?: string }): Promise<VendasPeriodo> => {
    const response = await axios.get(`${API_URL}/vendas-periodo`, { params });
    return response.data;
  },

  getTopProdutos: async (params: { dataInicio?: string; dataFim?: string; limite?: number }): Promise<TopProduto[]> => {
    const response = await axios.get(`${API_URL}/top-produtos`, { params });
    return response.data?.dados ?? [];
  },

  getClientesTop: async (params: { dataInicio?: string; dataFim?: string; limite?: number }): Promise<ClienteTop[]> => {
    const response = await axios.get(`${API_URL}/clientes-top`, { params });
    return response.data?.dados ?? [];
  },

  getDesempenhoVendedor: async (params: { dataInicio?: string; dataFim?: string }): Promise<DesempenhoVendedor[]> => {
    const response = await axios.get(`${API_URL}/desempenho-vendedor`, { params });
    return response.data?.dados ?? [];
  },

  getEstoqueMargem: async (params: { dataInicio?: string; dataFim?: string; limite?: number }): Promise<EstoqueMargem[]> => {
    const response = await axios.get(`${API_URL}/estoque-margem`, { params });
    return response.data?.dados ?? [];
  },

  getVendasPorPagamento: async (params: { dataInicio?: string; dataFim?: string }): Promise<VendasPorPagamento[]> => {
    const response = await axios.get(`${API_URL}/vendas-por-pagamento`, { params });
    return response.data?.dados ?? [];
  },

  getDre: async (params: { dataInicio?: string; dataFim?: string }): Promise<Dre> => {
    const response = await axios.get(`${API_URL}/dre`, { params });
    return response.data;
  },

  getResultadoLiquido: async (params: { dataInicio?: string; dataFim?: string }): Promise<ResultadoLiquido> => {
    const response = await axios.get(`${API_URL}/resultado-liquido`, { params });
    return response.data;
  },

  getAgingRecebiveis: async (params: { dataReferencia?: string }): Promise<AgingRecebiveis> => {
    const response = await axios.get(`${API_URL}/aging-recebiveis`, { params });
    return response.data;
  },

  getRetencaoClientes: async (params: { dataInicio?: string; dataFim?: string; diasInatividade?: number }): Promise<RetencaoClientes> => {
    const response = await axios.get(`${API_URL}/retencao-clientes`, { params });
    return response.data;
  },
};
