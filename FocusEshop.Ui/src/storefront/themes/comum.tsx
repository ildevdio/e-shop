import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { avaliacaoService, RESUMO_VAZIO, type ResumoAvaliacoes } from '../../services/avaliacaoService';
import { uploadService } from '../../services/uploadService';
import type { ConfiguracaoSistema } from '../../store/sistemaStore';
import type { Categoria, Marca, Produto, SubCategoria } from '../../services/produtoService';
import type { PromocaoAtiva } from '../../services/promocaoService';
import type { Banner } from '../../services/bannerService';
import type { Departamento } from '../../services/departamentoService';
import type { Sugestao } from '../../components/SearchAutocomplete';
import type { Cliente } from '../../services/clienteService';
import type { Cotacao, Pedido } from '../../services/pedidoService';
import type { TotaisCarrinho } from '../../utils/totaisCarrinho';
import { ORDEM_LEGADA_HOME, ordemDaSecao, secoesHomeAtivas, valorDaSecao } from '../home';
import type { StorefrontConfig, StorefrontSectionType } from '../types';

/**
 * Contrato funcional entre a vitrine (Tabela) e os temas.
 *
 * Os temas são só apresentação: nenhum deles busca dados, calcula frete ou
 * mexe no carrinho por conta própria. Tudo o que a loja sabe fazer chega
 * por aqui, e cada tema decide como mostrar.
 */

export interface ProdutoAgrupado {
  marca: Marca | null;
  subCategoria: SubCategoria | null;
  produtos: Produto[];
}

export interface CategoriaComProdutos {
  categoria: Categoria;
  grupos: ProdutoAgrupado[];
}

export type VistaLoja = 'catalogo' | 'produto' | 'carrinho';

/** Dados do solicitante já preenchidos no checkout compartilhado. */
export interface SolicitanteCheckout {
  nome: string;
  telefone: string;
  cpfCnpj: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
}

/**
 * Estado e ações do fechamento de venda.
 *
 * A lógica (cotação do servidor, cupom, frete, cartão, criação do pedido)
 * continua em um único lugar; o tema só desenha o formulário.
 */
export interface CheckoutLojaApi {
  solicitante: SolicitanteCheckout;
  setSolicitante: (solicitante: SolicitanteCheckout) => void;
  tipoEntrega: 'Entrega' | 'Retirada';
  setTipoEntrega: (tipo: 'Entrega' | 'Retirada') => void;
  tipoRota: 'Ida' | 'IdaEVolta';
  pagamento: string;
  setPagamento: (pagamento: string) => void;
  cartaoOferecido: boolean;
  precisaTroco: boolean;
  setPrecisaTroco: (v: boolean) => void;
  valorEntregue: string;
  setValorEntregue: (v: string) => void;
  codigoCupom: string;
  setCodigoCupom: (v: string) => void;
  aplicarCupom: () => void;
  removerCupom: () => void;
  aplicandoCupom: boolean;
  erroCupom: string;
  cupomAplicado: string;
  cotacao: Cotacao | null;
  carregandoCotacao: boolean;
  erroCotacao: string;
  freteBloqueado: boolean;
  totais: TotaisCarrinho;
  valorTotalComFrete: number;
  podeFinalizar: boolean;
  finalizarPedido: () => void;
  enviando: boolean;
  buscarCEP: () => void;
  buscandoCEP: boolean;
  erroCEP: string | null;
  limparErroCEP: () => void;
  montandoCartaoInline: boolean;
  cobrandoCartao: boolean;
  erroCartao: string | null;
  pedidoCriado: boolean;
  concluirPedido: () => void;
  voltarParaSacola: () => void;
}

export interface LojaApi {
  config: ConfiguracaoSistema;

  /* Layout publicado pelo editor */
  storefront: StorefrontConfig | null;
  secaoVisivel: (tipo: StorefrontSectionType) => boolean;
  valorSecao: <T>(tipo: StorefrontSectionType, chave: string, padrao: T) => T;
  ordemSecao: (tipo: StorefrontSectionType, padrao?: number) => number;
  secoesOrdenadas: StorefrontSectionType[] | null;

  /* Catálogo */
  categorias: CategoriaComProdutos[];
  categoriasFiltradas: CategoriaComProdutos[];
  departamentos: Departamento[];
  marcas: Marca[];
  promocoes: PromocaoAtiva[];
  promoPorProduto: Record<number, PromocaoAtiva>;
  bannersCarrossel: Banner[];
  bannersSecao: Banner[];
  produtosDestaque: Produto[];
  produtosPromo: Produto[];
  destaquesExibidos: Produto[];
  carregando: boolean;

  /* Busca e filtros */
  filtro: string;
  setFiltro: (valor: string) => void;
  sugestoes: Sugestao[];
  buscarECatalogo: () => void;
  categoriaFiltrada: number | null;
  departamentoFiltrado: number | null;
  marcaFiltradaId: number | null;
  aplicarFiltroCategoria: (id: number | null) => void;
  aplicarFiltroDepartamento: (id: number | null) => void;
  aplicarFiltroMarca: (id: number | null) => void;
  qtdFiltrosAtivos: number;
  nomeDepartamento: (id: number | null | undefined) => string;

  /* Carrinho */
  carrinho: Map<number, number>;
  produtosCarrinho: Array<{ produto: Produto; quantidade: number }>;
  qtdNoCarrinho: (produtoId: number) => number;
  setQtdCarrinho: (produtoId: number, quantidade: number) => void;
  totalItensCarrinho: number;
  valorTotalCarrinho: number;
  pesoTotalCarrinho: number;
  abrirCarrinho: () => void;
  carrinhoDrawerAberto: boolean;
  fecharCarrinho: () => void;
  finalizarCompra: () => void;
  /** Sai da página de carrinho do tema e entra no checkout compartilhado. */
  irParaCheckout: () => void;
  /** Formulário de fechamento de venda, com a lógica compartilhada. */
  checkout: CheckoutLojaApi;

  /* Página do produto */
  produtoDetalhe: Produto | null;
  fecharDetalhe: () => void;
  qtdDetalhe: number;
  setQtdDetalhe: (quantidade: number) => void;
  adicionarDoDetalhe: () => void;
  abaDetalheProduto: string;
  setAbaDetalheProduto: (aba: string) => void;
  precoComPromoProduto: (produto: Produto, quantidade: number) => number;
  detalhesProduto: (produto: Produto) => Array<{ titulo: string; conteudo: string; exibicao: 'chip' | 'texto' | 'aba' }>;
  especificacoesProduto: (produto: Produto) => Array<{ rotulo: string; valor: string }>;
  freteCep: string;
  setFreteCep: (cep: string) => void;
  simularFrete: (cep: string) => void;
  simulandoFrete: boolean;
  freteSimulado: { disponivel: boolean; distanciaKm?: number; valorFrete?: number; valorIdaVolta?: number; mensagem: string } | null;

  /* Conta do cliente */
  mascararDocumento: (valor: string) => string;
  cpfAcesso: string;
  setCpfAcesso: (valor: string) => void;
  acessarConta: () => void;
  sairConta: () => void;
  acessado: boolean;
  buscandoAcesso: boolean;
  erroAcesso: string;
  clienteAcesso: Cliente | null;
  pedidosAcesso: Pedido[];
  pedidoAberto: number | null;
  setPedidoAberto: (id: number | null) => void;

  /* Navegação e painéis */
  vista: VistaLoja;
  setVista: (vista: VistaLoja) => void;
  abrirDetalhe: (produto: Produto) => void;
  abrirConta: () => void;
  abrirFiltros: () => void;
  abrirMenu: () => void;
  aoClicarBanner: (banner: Banner) => void;

  /* Carrossel de destaques */
  carrosselRef: RefObject<HTMLDivElement | null>;
  rolarCarrossel: (direcao: number) => void;
}

const LojaContexto = createContext<LojaApi | null>(null);

export function LojaProvider({ loja, children }: { loja: LojaApi; children: ReactNode }) {
  return <LojaContexto.Provider value={loja}>{children}</LojaContexto.Provider>;
}

export function useLoja(): LojaApi {
  const loja = useContext(LojaContexto);
  if (!loja) throw new Error('useLoja precisa estar dentro de <LojaProvider>');
  return loja;
}

/**
 * Gatilhos dos painéis do tema (conta, filtros).
 *
 * O estado mora no componente `Paineis` de cada tema, que envolve a vitrine
 * inteira: assim o cabeçalho e o rodapé abrem exatamente o mesmo painel, cada
 * tema com o seu desenho.
 */
export interface PaineisTemaApi {
  abrirConta: () => void;
  abrirFiltros: () => void;
}

const PaineisTemaContexto = createContext<PaineisTemaApi>({
  abrirConta: () => {},
  abrirFiltros: () => {},
});

export const PaineisTemaProvider = PaineisTemaContexto.Provider;

export function usePaineisTema(): PaineisTemaApi {
  return useContext(PaineisTemaContexto);
}

/**
 * Seções da home já resolvidas: a ordem publicada quando existe, senão a
 * ordem legada. Devolve também os helpers de visibilidade/valor para cada
 * tema não precisar repetir a mesma regra.
 */
export function useSecoesHome(): {
  tipos: StorefrontSectionType[];
  visivel: (tipo: StorefrontSectionType) => boolean;
  valor: <T>(tipo: StorefrontSectionType, chave: string, padrao: T) => T;
} {
  const { storefront } = useLoja();
  return useMemo(() => {
    const tipos = secoesHomeAtivas(storefront) ?? ORDEM_LEGADA_HOME;
    return {
      tipos,
      visivel: (tipo: StorefrontSectionType) => tipos.includes(tipo),
      valor: <T,>(tipo: StorefrontSectionType, chave: string, padrao: T): T =>
        valorDaSecao<T>(storefront, tipo, chave, padrao),
    };
  }, [storefront]);
}

/** Posição de uma seção, para composições que respeitam a ordem do editor. */
export function posicaoDaSecao(storefront: StorefrontConfig | null, tipo: StorefrontSectionType): number {
  return ordemDaSecao(secoesHomeAtivas(storefront), tipo, 0);
}

/** Avaliações de um produto: resumo, lista e recarga depois de enviar. */
export function useAvaliacoes(produtoId: number | undefined) {
  const [resumo, setResumo] = useState<ResumoAvaliacoes>(RESUMO_VAZIO);
  const [carregando, setCarregando] = useState(false);
  const recarregar = useCallback(async () => {
    if (!produtoId) return;
    setCarregando(true);
    setResumo(await avaliacaoService.listar(produtoId));
    setCarregando(false);
  }, [produtoId]);
  useEffect(() => { void recarregar(); }, [recarregar]);
  return { resumo, carregando, recarregar };
}

/**
 * Formulário de avaliação sem visual: cada tema desenha os campos como quiser.
 * As fotos passam pelo mesmo upload de imagens da loja.
 */
export function useFormularioAvaliacao(produtoId: number | undefined, aoEnviar?: () => void) {
  const [nome, setNome] = useState('');
  const [nota, setNota] = useState(5);
  const [comentario, setComentario] = useState('');
  const [fotos, setFotos] = useState<string[]>([]);
  const [enviandoFotos, setEnviandoFotos] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const adicionarFotos = async (arquivos: FileList | File[]) => {
    const lista = Array.from(arquivos).slice(0, Math.max(0, 6 - fotos.length));
    if (lista.length === 0) return;
    setEnviandoFotos(true);
    const urls: string[] = [];
    for (const arquivo of lista) {
      const url = await uploadService.uploadImagem(arquivo);
      if (url) urls.push(url);
    }
    setFotos((atuais) => [...atuais, ...urls].slice(0, 6));
    setEnviandoFotos(false);
  };

  const removerFoto = (indice: number) =>
    setFotos((atuais) => atuais.filter((_, i) => i !== indice));

  const enviar = async () => {
    if (!produtoId) return;
    if (nome.trim().length < 2) { setErro('Informe seu nome.'); return; }
    setErro('');
    setEnviando(true);
    const resposta = await avaliacaoService.criar(produtoId, {
      nome: nome.trim(),
      nota,
      comentario: comentario.trim() || undefined,
      fotos,
    });
    setEnviando(false);
    if (!resposta.ok) { setErro(resposta.mensagem ?? 'Não foi possível enviar.'); return; }
    setNome(''); setNota(5); setComentario(''); setFotos([]);
    aoEnviar?.();
  };

  return {
    nome, setNome, nota, setNota, comentario, setComentario,
    fotos, adicionarFotos, removerFoto, enviandoFotos, enviando, erro, enviar,
  };
}

/**
 * Produtos relacionados para a página de detalhe: mesma categoria primeiro,
 * depois o resto do catálogo, sem repetir e sem incluir o produto atual.
 */
export function produtosRelacionados(
  categorias: CategoriaComProdutos[],
  atual: Produto,
  limite = 4,
): Produto[] {
  const mesmaCategoria = categorias
    .filter((c) => c.categoria.id === atual.categoriaId)
    .flatMap((c) => c.grupos.flatMap((g) => g.produtos));
  const demais = categorias.flatMap((c) => c.grupos.flatMap((g) => g.produtos));
  const vistos = new Set<number>([atual.id]);
  const resultado: Produto[] = [];
  for (const produto of [...mesmaCategoria, ...demais]) {
    if (vistos.has(produto.id)) continue;
    vistos.add(produto.id);
    resultado.push(produto);
    if (resultado.length >= limite) break;
  }
  return resultado;
}

export function moeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function desconto(base: number, atual: number): number {
  if (!base || atual >= base) return 0;
  return Math.round((1 - atual / base) * 100);
}

/**
 * Peças que cada tema entrega. Nenhum tema é obrigado a usar o componente
 * de outro: a interface só garante que a vitrine tenha onde encaixar cada
 * bloco funcional.
 */
export interface TemaLoja {
  id: 'claro' | 'pop' | 'luxury' | 'natural';
  nome: string;
  Header: ComponentType;
  Hero: ComponentType;
  Ticker: ComponentType;
  Categorias: ComponentType;
  Destaques: ComponentType;
  Promocoes: ComponentType;
  Beneficios: ComponentType;
  Catalogo: ComponentType;
  Rodape: ComponentType;
  BarraCarrinho: ComponentType;
  /** Opcional: tema que usa checkout em página pode não ter sacola lateral. */
  CarrinhoDrawer?: ComponentType;
  /** Página de carrinho do tema. */
  CarrinhoPagina?: ComponentType;
  /** Fechamento de venda do tema, sobre a lógica compartilhada do checkout. */
  CheckoutPagina?: ComponentType;
  ProdutoPagina: ComponentType;
  /** Marcas/produtores da loja. Opcional: só desenha quem tem vitrine pra isso. */
  Marcas?: ComponentType;
  /** Envolve a vitrine e desenha os painéis de conta e filtros do tema. */
  Paineis: ComponentType<{ children: ReactNode }>;
}

/** Casca do tema: navegação própria, conteúdo e barra de compra fixa. */
export function MolduraTema({ tema, children }: { tema: TemaLoja; children: ReactNode }) {
  return (
    <tema.Paineis>
      <div className="sf-tema flex min-h-screen flex-col">
        <tema.Header />
        <main className="flex flex-1 flex-col">{children}</main>
        <tema.BarraCarrinho />
        {tema.CarrinhoDrawer && <tema.CarrinhoDrawer />}
      </div>
    </tema.Paineis>
  );
}

/**
 * Renderiza a home de um tema na ordem publicada pelo editor.
 *
 * A ordem e a visibilidade são funcionalidade compartilhada; o desenho de
 * cada bloco é inteiramente do tema.
 */
export function HomeDoTema({ tema }: { tema: TemaLoja }) {
  const { secoesOrdenadas } = useLoja();
  const tipos = secoesOrdenadas ?? ORDEM_LEGADA_HOME;
  const blocos: Partial<Record<StorefrontSectionType, ReactNode>> = {
    hero: <tema.Hero />,
    ticker: <tema.Ticker />,
    categories: <tema.Categorias />,
    featured_products: <tema.Destaques />,
    promo_banner: <tema.Promocoes />,
    brands: tema.Marcas ? <tema.Marcas /> : null,
    benefits: <tema.Beneficios />,
    product_grid: <tema.Catalogo />,
    footer: <tema.Rodape />,
  };
  return (
    <MolduraTema tema={tema}>
      {tipos.map((tipo, i) => (
        <div key={`${tipo}-${i}`} className="sf-bloco" style={{ order: i }}>
          {blocos[tipo] ?? null}
        </div>
      ))}
    </MolduraTema>
  );
}
