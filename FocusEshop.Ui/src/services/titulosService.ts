import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

export interface Parcela {
  id: number;
  numeroParcela: number;
  valor: number;
  valorPago: number | null;
  dataVencimento: string;
  dataPagamento: string | null;
  status: string; // Pendente, Pago, Atrasado, Cancelado
  observacao: string | null;
}

export interface Titulo {
  id: number;
  tipo: string; // Pagar | Receber
  descricao: string;
  numeroDocumento: string | null;
  valorTotal: number;
  valorPago: number;
  saldoDevedor: number;
  status: string; // Aberto, Parcial, Quitado, Vencido, Cancelado
  clienteId: number | null;
  clienteNome: string | null;
  dataEmissao: string;
  dataVencimento: string | null;
  observacao: string | null;
  parcelas: Parcela[];
}

export interface TituloListItem {
  id: number;
  tipo: string;
  descricao: string;
  numeroDocumento: string | null;
  clienteNome: string | null;
  valorTotal: number;
  saldoDevedor: number;
  status: string;
  dataVencimento: string | null;
  vencido: boolean;
}

export interface ListarTitulosQuery {
  tipo?: 'Pagar' | 'Receber';
  status?: string;
  clienteId?: number;
  vencimentoDe?: string;
  vencimentoAte?: string;
  busca?: string;
  pagina?: number;
  tamanhoPagina?: number;
}

export interface CriarTituloDto {
  tipo: 'Pagar' | 'Receber';
  descricao: string;
  numeroDocumento?: string;
  valorTotal: number;
  clienteId?: number;
  dataEmissao?: string;
  dataVencimento?: string;
  observacao?: string;
  parcelas?: CriarParcelaDto[];
}

export interface CriarParcelaDto {
  numeroParcela: number;
  valor: number;
  dataVencimento: string;
  observacao?: string;
}

export interface AtualizarTituloDto {
  descricao?: string;
  numeroDocumento?: string;
  valorTotal?: number;
  clienteId?: number;
  dataVencimento?: string;
  observacao?: string;
}

export interface BaixarParcelaDto {
  valorPago: number;
  dataPagamento?: string;
  observacao?: string;
}

export interface CriarSugestaoBloqueioDto {
  clienteId: number;
  motivo: string;
}

export interface AvaliarSugestaoBloqueioDto {
  status: 'Aprovada' | 'Rejeitada';
  observacaoAnalise?: string;
}

export interface SugestaoBloqueio {
  id: number;
  clienteId: number;
  clienteNome: string | null;
  clienteCpfCnpj: string | null;
  motivo: string;
  status: string; // Pendente, Aprovada, Rejeitada
  sugeridoPorUsuarioId: number;
  sugeridoPorNome: string | null;
  sugeridoEm: string;
  analisadoPorUsuarioId: number | null;
  analisadoPorNome: string | null;
  analisadoEm: string | null;
  observacaoAnalise: string | null;
  clienteBloqueado: boolean;
}

const T = `${API_URL}/Titulos`;
const S = `${API_URL}/SugestoesBloqueio`;

export const titulosService = {
  async listar(query: ListarTitulosQuery = {}) {
    const params = new URLSearchParams();
    if (query.tipo) params.set('tipo', query.tipo);
    if (query.status) params.set('status', query.status);
    if (query.clienteId != null) params.set('clienteId', String(query.clienteId));
    if (query.vencimentoDe) params.set('vencimentoDe', query.vencimentoDe);
    if (query.vencimentoAte) params.set('vencimentoAte', query.vencimentoAte);
    if (query.busca) params.set('busca', query.busca);
    params.set('pagina', String(query.pagina ?? 1));
    params.set('tamanhoPagina', String(query.tamanhoPagina ?? 50));
    const { data } = await axios.get<TituloListItem[]>(`${T}?${params}`);
    return data;
  },

  async obter(id: number) {
    const { data } = await axios.get<Titulo>(`${T}/${id}`);
    return data;
  },

  async criar(dto: CriarTituloDto, usuarioId: number) {
    const { data } = await axios.post<Titulo>(`${T}`, dto, { params: { usuarioId } });
    return data;
  },

  async atualizar(id: number, dto: AtualizarTituloDto) {
    await axios.put(`${T}/${id}`, dto);
  },

  async cancelar(id: number) {
    await axios.delete(`${T}/${id}`);
  },

  async baixarParcela(parcelaId: number, dto: BaixarParcelaDto, usuarioId: number) {
    await axios.post(`${T}/parcelas/${parcelaId}/baixar`, dto, { params: { usuarioId } });
  },

  async estornarParcela(parcelaId: number) {
    await axios.post(`${T}/parcelas/${parcelaId}/estornar`);
  },

  async atualizarVencidos() {
    await axios.post(`${T}/atualizar-vencidos`);
  },

  async listarSugestoes(status?: string) {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const { data } = await axios.get<SugestaoBloqueio[]>(`${S}?${params}`);
    return data;
  },

  async criarSugestao(dto: CriarSugestaoBloqueioDto, usuarioId: number) {
    const { data } = await axios.post<SugestaoBloqueio>(`${S}`, dto, { params: { usuarioId } });
    return data;
  },

  async avaliarSugestao(id: number, dto: AvaliarSugestaoBloqueioDto, usuarioId: number) {
    await axios.post(`${S}/${id}/avaliar`, dto, { params: { usuarioId } });
  },

  async gerarAutomaticas(diasVencimento: number, usuarioId: number) {
    const params = new URLSearchParams();
    params.set('diasVencimento', String(diasVencimento));
    params.set('usuarioId', String(usuarioId));
    const { data } = await axios.post<SugestaoBloqueio[]>(`${S}/gerar-automaticas`, null, { params });
    return data;
  },
};

export default titulosService;
