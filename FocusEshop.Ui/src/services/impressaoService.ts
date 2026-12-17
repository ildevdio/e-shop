import axios from 'axios';
import { authHeaders } from './tenantSetup';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api/Impressao';

/** Expedição é a etiqueta da caixa; Produto é a etiqueta do item; Postal é a etiqueta de postagem. */
export type TipoEtiqueta = 'Expedicao' | 'Produto' | 'Postal';

export type SituacaoImpressao =
  | 'tipoInvalido'
  | 'modeloInvalido'
  | 'geometriaInvalida'
  | 'enderecoIncompleto'
  | 'pedidoSemItens'
  | 'semItens'
  | 'produtoInexistente'
  | 'itemInexistente'
  | 'motivoObrigatorio'
  | 'jaImpresso'
  | 'cancelado'
  | 'statusInvalido'
  | 'jaProcessando'
  | 'duplicado'
  | 'conflito';

export type StatusImpressao = 'Pendente' | 'Processando' | 'Impresso' | 'Erro' | 'Cancelado';

export const STATUS_IMPRESSAO: StatusImpressao[] = [
  'Pendente',
  'Processando',
  'Impresso',
  'Erro',
  'Cancelado',
];

/** Um trabalho da fila, como o servidor o resume. */
export interface TrabalhoImpressao {
  id: number;
  tipo: TipoEtiqueta;
  status: StatusImpressao;
  pedidoId: number;
  itemPedidoId: number;
  etiquetaModeloId: number;
  modeloNome: string | null;
  tentativas: number;
  impressora: string | null;
  erro: string | null;
  reimpressao: boolean;
  reimpressaoDeJobId: number | null;
  reimpressaoMotivo: string | null;
  solicitadoPorUsuarioId: number | null;
  solicitadoEm: string | null;
  iniciadoEm: string | null;
  concluidoEm: string | null;
  canal: string | null;
}

/** Resumo da etiqueta, com a conta já feita pelo servidor. */
export interface DimensaoEtiqueta {
  modeloId: number;
  nome: string;
  tipo: TipoEtiqueta;
  larguraMm: number;
  alturaMm: number;
  margemMm: number;
  dpi: number;
  pontosLargura: number;
  pontosAltura: number;
  pontosMargem: number;
  caracteresPorLinha: number;
  linhasPorEtiqueta: number;
}

export interface ModeloEtiqueta {
  id: number;
  nome: string;
  tipo: TipoEtiqueta;
  empresaId: number;
  doCatalogoComum: boolean;
  ativo: boolean;
  padrao: boolean;
  dimensao: DimensaoEtiqueta;
}

export interface LinhaEtiqueta {
  papel: 'Titulo' | 'Destaque' | 'Corpo' | 'CodigoBarras' | 'Separador';
  texto: string;
}

/**
 * Conteúdo da etiqueta, como o servidor montou.
 *
 * `simbolosCodigoBarras` é a sequência de larguras em módulos, calculada pelo
 * servidor. A interface **desenha** esses módulos; ela não calcula o Code 128.
 * Se ela calculasse, haveria duas implementações do algoritmo no projeto e a
 * errada seria a que o conferente estaria olhando na hora de bipar.
 */
export interface ConteudoEtiqueta {
  codigoBarras: string | null;
  codigoBarrasCodificavel: boolean;
  simbolosCodigoBarras: number[] | null;
  problemas: number;
  alturaEmLinhas: number;
  linhasPorEtiqueta: number;
  estouraFolga: boolean;
  avisos: string[];
  linhas: LinhaEtiqueta[];
}

export interface DetalheEtiqueta {
  trabalho: TrabalhoImpressao;
  modelo: DimensaoEtiqueta;
  contexto: {
    nomeEmpresa: string;
    telefone: string;
    corPrincipal: string | null;
    corCodigoBarras: string | null;
    dataHora: string;
  };
  conteudo: ConteudoEtiqueta;
}

export interface RespostaEmissao {
  pedidoId: number;
  tipo: TipoEtiqueta;
  modelo: DimensaoEtiqueta;
  conteudo: Omit<ConteudoEtiqueta, 'estouraFolga' | 'tipo'>;
  trabalhos: TrabalhoImpressao[];
}

export interface FilaImpressao {
  totais: Record<string, number>;
  trabalhos: TrabalhoImpressao[];
}

export interface ItemOfensivo {
  id: number;
  produtoId: number;
}

/**
 * Erro de impressão com o sinal estruturado que o servidor devolveu.
 *
 * A tela precisa mostrar a mensagem original e reagir ao caso: "produto não
 * existe no cadastro" e "geometria do modelo é inutilizável" pedem ações
 * diferentes, e um `alert` com a mensagem sozinha obriga o operador a adivinhar.
 */
export class ErroImpressao extends Error {
  readonly situacao: SituacaoImpressao;
  readonly itens: ItemOfensivo[];
  readonly dimensao: DimensaoEtiqueta | null;

  constructor(
    mensagem: string,
    situacao: SituacaoImpressao,
    itens: ItemOfensivo[] = [],
    dimensao: DimensaoEtiqueta | null = null
  ) {
    super(mensagem);
    this.name = 'ErroImpressao';
    this.situacao = situacao;
    this.itens = itens;
    this.dimensao = dimensao;
  }
}

function extrair(erro: unknown): ErroImpressao {
  if (erro instanceof ErroImpressao) return erro;

  const resposta = axios.isAxiosError(erro) ? erro.response : undefined;
  const dados = resposta?.data as
    | {
        message?: string;
        situacao?: SituacaoImpressao;
        itens?: ItemOfensivo[];
        dimensao?: DimensaoEtiqueta;
      }
    | undefined;

  // 409 sem `situacao` nomeada é a corrida de concorrência tratada no
  // middleware; 409 com `situacao` é o índice único ou o token de concorrência.
  return new ErroImpressao(
    dados?.message ?? 'Não foi possível falar com o servidor. Tente de novo.',
    dados?.situacao ?? 'conflito',
    dados?.itens ?? [],
    dados?.dimensao ?? null
  );
}

export const impressaoService = {
  /** Geometrias disponíveis, com a geometria já calculada. */
  getModelos: async (): Promise<ModeloEtiqueta[]> => {
    try {
      const response = await axios.get(`${API_URL}/modelos`);
      return Array.isArray(response.data) ? response.data : [];
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /**
   * Emite etiquetas: uma por item, ou uma de expedição por pedido.
   *
   * Idempotente no servidor por desenho - chamar duas vezes não duplica papel.
   */
  emitir: async (
    pedidoId: number,
    tipo: TipoEtiqueta = 'Produto',
    modeloId?: number | null,
    itemIds?: number[]
  ): Promise<RespostaEmissao> => {
    try {
      const response = await axios.post(`${API_URL}/etiquetas`, {
        pedidoId,
        tipo,
        modeloId: modeloId ?? null,
        itemIds: itemIds && itemIds.length > 0 ? itemIds : null,
      });
      return response.data as RespostaEmissao;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /**
   * Reimpressão. O motivo é obrigatório: as duas etiquetas do mesmo item são
   * indistinguíveis no papel, e sem o motivo ninguém consegue dizer depois qual
   * das duas foi colada na caixa.
   */
  reimprimir: async (id: number, motivo: string): Promise<TrabalhoImpressao> => {
    try {
      const response = await axios.post(`${API_URL}/${id}/reimprimir`, { motivo });
      return response.data as TrabalhoImpressao;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  getFila: async (filtros: {
    status?: string;
    pedidoId?: number;
    modeloId?: number;
    take?: number;
  } = {}): Promise<FilaImpressao> => {
    try {
      const response = await axios.get(API_URL, { params: filtros });
      // Normaliza: um `totais: null` derrubaria o `Object.entries` e a fila
      // inteira viraria tela branca, sem nenhuma mensagem de erro.
      return {
        totais: response.data?.totais ?? {},
        trabalhos: Array.isArray(response.data?.trabalhos) ? response.data.trabalhos : [],
      };
    } catch (erro) {
      throw extrair(erro);
    }
  },

  getDoPedido: async (pedidoId: number): Promise<TrabalhoImpressao[]> => {
    try {
      const response = await axios.get(`${API_URL}/pedido/${pedidoId}`);
      return Array.isArray(response.data) ? response.data : [];
    } catch (erro) {
      throw extrair(erro);
    }
  },

  get: async (id: number): Promise<TrabalhoImpressao> => {
    try {
      const response = await axios.get(`${API_URL}/${id}`);
      return response.data as TrabalhoImpressao;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /** Conteúdo e geometria, com o código de barras já medido. */
  getConteudo: async (id: number): Promise<DetalheEtiqueta> => {
    try {
      const response = await axios.get(`${API_URL}/${id}/conteudo`);
      return response.data as DetalheEtiqueta;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  /**
   * HTML da etiqueta, pronto para o `srcdoc` de um `iframe`.
   *
   * Vai por `fetch` e não por axios porque a resposta é `text/html` e precisa
   * chegar como texto, e porque o cabeçalho de autorização é montado aqui: o
   * `iframe` não carregaria token nenhum. O CSS `@page { size: }` que define o
   * tamanho do papel mora no documento do servidor - é ele, e não a tela, que
   * manda nas medidas.
   */
  htmlDaEtiqueta: async (id: number): Promise<string> => {
    const resposta = await fetch(`${API_URL}/${id}/html`, { headers: authHeaders() });

    if (!resposta.ok) {
      let mensagem = `Não foi possível gerar a etiqueta (${resposta.status}).`;
      let situacao: SituacaoImpressao = 'conflito';
      let dimensao: DimensaoEtiqueta | null = null;
      try {
        const corpo = await resposta.json();
        if (corpo?.message) mensagem = corpo.message;
        if (corpo?.situacao) situacao = corpo.situacao;
        if (corpo?.dimensao) dimensao = corpo.dimensao;
      } catch {
        // Resposta sem JSON (o erro de infraestrutura do próprio servidor).
        // A mensagem genérica acima é o que resta, e é honesta.
      }
      throw new ErroImpressao(mensagem, situacao, [], dimensao);
    }

    return resposta.text();
  },

  /**
   * Declara ao servidor que a etiqueta saiu.
   *
   * Isto é uma declaração do operador, não uma leitura da impressora: o
   * sistema não tem como saber se o papel saiu do rolo. O registro guarda o
   * canal - "Tela" - e a interface deixa isso explícito na tela.
   */
  confirmarImpressao: async (id: number): Promise<TrabalhoImpressao> => {
    try {
      const response = await axios.post(`${API_URL}/${id}/confirmar-impressao`);
      return response.data as TrabalhoImpressao;
    } catch (erro) {
      throw extrair(erro);
    }
  },

  cancelar: async (id: number): Promise<TrabalhoImpressao> => {
    try {
      const response = await axios.post(`${API_URL}/${id}/cancelar`);
      return response.data as TrabalhoImpressao;
    } catch (erro) {
      throw extrair(erro);
    }
  },
};
