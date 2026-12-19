import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { legacyConfigToStorefrontConfig } from '../../adapter';
import { StorefrontThemeProvider } from '../../useStorefront';
import type { LojaApi } from '../comum';
import { HomeDoTema, LojaProvider, MolduraTema } from '../comum';
import { CarrinhoDrawer, ContaPainel, FiltrosPainel } from './Paineis';
import { CarrinhoPagina } from './CarrinhoPagina';
import { CheckoutPagina } from './CheckoutPagina';
import { temaNatural } from './index';

/**
 * Renderização do tema Natural com o contrato real da vitrine.
 *
 * Não é um teste de gosto visual: garante que o tema desenha dados reais da
 * loja (nome, categorias, produtos), que a página de produto usa os mesmos
 * campos comerciais dos outros temas e que nada quebra quando a loja não
 * tem banners, promoções ou marcas.
 */

const categoria = { id: 1, nome: 'Grãos e cereais', ordem: 1, departamentoId: 1, ativo: true };
const departamento = { id: 1, nome: 'Grãos e cereais', ordem: 1 };
const marca = { id: 1, nome: 'Sítio Boa Terra', imagemUrl: null, imagemContentType: null, cor: '#526B45' };

const produto = {
  id: 1,
  nome: 'Quinoa em grãos',
  pesoUnidade: 0.5,
  codigoERP: 'Q-01',
  departamentoId: 1,
  categoriaId: 1,
  subCategoriaId: null,
  marcaId: 1,
  departamento,
  categoria,
  subCategoria: null,
  marca,
  precoVarejo: 24.9,
  precoAtacado: 19.9,
  quantidadeMinimaAtacado: 5,
  vendidoAGranel: false,
  embalagem: '500g',
  unidadeVenda: 'un',
  imagemUrl: 'https://placehold.co/400x500',
  imagemContentType: null,
  ativo: true,
  destaque: true,
  estoque: 12,
  valorFrete: 0,
};

const produto2 = {
  ...produto,
  id: 2,
  nome: 'Aveia em flocos',
  codigoERP: 'A-02',
  precoVarejo: 12.5,
  precoAtacado: 0,
  estoque: 8,
};

const config = {
  nomeEmpresa: 'Raiz Viva',
  slogan: 'Da terra para o seu dia',
  endereco: 'Rua das Acácias, 10 — Recife',
  telefone: '(81) 98888-0000',
  freteAtivo: true,
  tipoEmpresa: 'naturais',
  logoUrl: '',
  tituloHero: 'Colheita da semana',
  subtextoHero: 'Grãos, chás e sementes escolhidos a dedo.',
  corPrincipal: '#526B45',
  corSecundaria: '#BD795B',
  designEcommerce: 'natural',
  fonte: 'classica',
} as any;

const checkoutBase = {
  solicitante: { nome: 'Ana', telefone: '(81) 98888-0000', cpfCnpj: '000.000.000-00', cep: '51021-040', logradouro: 'Rua das Acácias', numero: '10', complemento: '', bairro: 'Centro', cidade: 'Recife', estado: 'PE' },
  setSolicitante: () => {},
  tipoEntrega: 'Entrega' as const,
  setTipoEntrega: () => {},
  tipoRota: 'Ida' as const,
  pagamento: 'PIX',
  setPagamento: () => {},
  cartaoOferecido: false,
  precisaTroco: false,
  setPrecisaTroco: () => {},
  valorEntregue: '',
  setValorEntregue: () => {},
  codigoCupom: '',
  setCodigoCupom: () => {},
  aplicarCupom: () => {},
  removerCupom: () => {},
  aplicandoCupom: false,
  erroCupom: '',
  cupomAplicado: '',
  cotacao: null,
  carregandoCotacao: false,
  erroCotacao: '',
  freteBloqueado: false,
  totais: { subtotal: 49.8, embalagem: 2, frete: 10, desconto: 0, total: 61.8, provisorio: false },
  valorTotalComFrete: 61.8,
  podeFinalizar: true,
  finalizarPedido: () => {},
  enviando: false,
  buscarCEP: () => {},
  buscandoCEP: false,
  erroCEP: null,
  limparErroCEP: () => {},
  montandoCartaoInline: false,
  cobrandoCartao: false,
  erroCartao: null,
  pedidoCriado: false,
  concluirPedido: () => {},
  voltarParaSacola: () => {},
};

function lojaDeTeste(overrides: Record<string, unknown> = {}): LojaApi {
  const storefront = legacyConfigToStorefrontConfig(config);
  const categorias = [{ categoria, grupos: [{ marca, subCategoria: null, produtos: [produto, produto2] }] }];

  const loja = {
    config,
    storefront,
    secaoVisivel: () => true,
    valorSecao: (_tipo: string, _chave: string, padrao: unknown) => padrao,
    ordemSecao: () => 0,
    secoesOrdenadas: storefront.pages.home.sections.filter((s) => s.enabled).map((s) => s.type),
    categorias,
    categoriasFiltradas: categorias,
    departamentos: [departamento],
    marcas: [marca],
    promocoes: [],
    promoPorProduto: {},
    bannersCarrossel: [],
    bannersSecao: [],
    produtosDestaque: [produto],
    produtosPromo: [produto],
    destaquesExibidos: [produto],
    carregando: false,
    filtro: '',
    setFiltro: () => {},
    sugestoes: [],
    buscarECatalogo: () => {},
    categoriaFiltrada: null,
    departamentoFiltrado: null,
    marcaFiltradaId: null,
    aplicarFiltroCategoria: () => {},
    aplicarFiltroDepartamento: () => {},
    aplicarFiltroMarca: () => {},
    qtdFiltrosAtivos: 0,
    nomeDepartamento: () => 'Grãos e cereais',
    carrinho: new Map<number, number>(),
    produtosCarrinho: [],
    qtdNoCarrinho: () => 0,
    setQtdCarrinho: () => {},
    totalItensCarrinho: 0,
    valorTotalCarrinho: 0,
    pesoTotalCarrinho: 0,
    abrirCarrinho: () => {},
    carrinhoDrawerAberto: false,
    fecharCarrinho: () => {},
    finalizarCompra: () => {},
    irParaCheckout: () => {},
    checkout: checkoutBase,
    produtoDetalhe: null,
    fecharDetalhe: () => {},
    qtdDetalhe: 1,
    setQtdDetalhe: () => {},
    adicionarDoDetalhe: () => {},
    abaDetalheProduto: '',
    setAbaDetalheProduto: () => {},
    precoComPromoProduto: (p: typeof produto) => p.precoVarejo,
    detalhesProduto: () => [{ titulo: 'Ingredientes', conteudo: 'Quinoa integral.', exibicao: 'aba' }],
    especificacoesProduto: () => [{ rotulo: 'Origem', valor: 'Pernambuco' }],
    freteCep: '',
    setFreteCep: () => {},
    simularFrete: () => {},
    simulandoFrete: false,
    freteSimulado: null,
    mascararDocumento: (v: string) => v,
    cpfAcesso: '',
    setCpfAcesso: () => {},
    acessarConta: () => {},
    sairConta: () => {},
    acessado: false,
    buscandoAcesso: false,
    erroAcesso: '',
    clienteAcesso: null,
    pedidosAcesso: [],
    pedidoAberto: null,
    setPedidoAberto: () => {},
    vista: 'catalogo',
    setVista: () => {},
    abrirDetalhe: () => {},
    abrirConta: () => {},
    abrirFiltros: () => {},
    abrirMenu: () => {},
    aoClicarBanner: () => {},
    carrosselRef: { current: null },
    rolarCarrossel: () => {},
    ...overrides,
  };

  return loja as unknown as LojaApi;
}

function renderizar(children: React.ReactNode, loja: LojaApi) {
  return renderToStaticMarkup(
    <StorefrontThemeProvider themeId="natural">
      <LojaProvider loja={loja}>{children}</LojaProvider>
    </StorefrontThemeProvider>,
  );
}

describe('tema Natural', () => {
  it('registra a própria identidade e a própria variante de card', () => {
    expect(temaNatural.id).toBe('natural');
    expect(temaNatural.nome).toBe('Natural');
    expect(temaNatural.Paineis).toBeTypeOf('function');
    expect(temaNatural.CarrinhoDrawer).toBeTypeOf('function');
    expect(temaNatural.Marcas).toBeTypeOf('function');
  });

  it('desenha a home com os dados reais da loja', () => {
    const html = renderizar(<HomeDoTema tema={temaNatural} />, lojaDeTeste());

    expect(html).toContain('Raiz Viva');
    expect(html).toContain('Colheita da semana');
    expect(html).toContain('Grãos e cereais');
    expect(html).toContain('Quinoa em grãos');
    expect(html).toContain('Sítio Boa Terra');
    expect(html).toContain('Da terra para o seu dia');
    // Marcas e produtores usam a seção própria do tema.
    expect(html).toContain('Parceiros da despensa');
  });

  it('mostra a página de produto com quantidade, preço e especificações', () => {
    const html = renderizar(
      <MolduraTema tema={temaNatural}>
        <temaNatural.ProdutoPagina />
      </MolduraTema>,
      lojaDeTeste({ produtoDetalhe: produto, qtdDetalhe: 2 }),
    );

    expect(html).toContain('Quinoa em grãos');
    expect(html).toContain('Quantidade');
    expect(html).toContain('Disponível');
    expect(html).toContain('Ingredientes');
    expect(html).toContain('Especificações');
    expect(html).toContain('Continue explorando');
  });

  it('desenha a conta do cliente com o histórico de pedidos', () => {
    const html = renderizar(
      <ContaPainel aberto onFechar={() => {}} />,
      lojaDeTeste({
        acessado: true,
        clienteAcesso: {
          nomeFantasia: 'Mercadinho Raiz',
          cpfCnpj: '000.000.000-00',
          telefone: '(81) 98888-0000',
          email: 'cliente@raiz.com',
          logradouro: 'Rua das Acácias',
          numero: '10',
          bairro: 'Centro',
          cidade: 'Recife',
          estado: 'PE',
        },
        pedidosAcesso: [{
          id: 10,
          dataCriacao: '2026-12-01T10:00:00',
          tipoEntrega: 'Entrega',
          status: 'Concluido',
          itens: [{ id: 1, produtoId: 1, quantidade: 2, precoUnitario: 24.9, produto }],
          pagamento: 'Pix',
          valorFinal: 49.8,
          valorTotal: 49.8,
        }],
        pedidoAberto: 10,
      }),
    );

    expect(html).toContain('Mercadinho Raiz');
    expect(html).toContain('Pedido #10');
    expect(html).toContain('Quinoa em grãos');
    expect(html).toContain('49,80');
  });

  it('desenha os filtros de departamentos e marcas', () => {
    const html = renderizar(<FiltrosPainel aberto onFechar={() => {}} />, lojaDeTeste());

    expect(html).toContain('Grãos e cereais');
    expect(html).toContain('Sítio Boa Terra');
    expect(html).toContain('Ver resultados');
  });

  it('desenha a sacola lateral com as regras do carrinho', () => {
    const html = renderizar(
      <CarrinhoDrawer />,
      lojaDeTeste({
        carrinhoDrawerAberto: true,
        produtosCarrinho: [{ produto, quantidade: 2 }],
        totalItensCarrinho: 2,
        valorTotalCarrinho: 49.8,
        pesoTotalCarrinho: 1,
        precoComPromoProduto: (p: typeof produto) => p.precoVarejo,
      }),
    );

    expect(html).toContain('Quinoa em grãos');
    expect(html).toContain('Finalizar pedido');
    expect(html).toContain('49,80');
  });

  it('desenha a página de sacola com itens e resumo', () => {
    const html = renderizar(
      <CarrinhoPagina />,
      lojaDeTeste({
        produtosCarrinho: [{ produto, quantidade: 2 }],
        totalItensCarrinho: 2,
        valorTotalCarrinho: 51.8,
        pesoTotalCarrinho: 1,
        precoComPromoProduto: (p: typeof produto) => p.precoVarejo,
      }),
    );

    expect(html).toContain('Sua sacola');
    expect(html).toContain('Ir para o checkout');
    expect(html).toContain('Taxa de embalagem');
    expect(html).toContain('51,80');
  });

  it('desenha o checkout do tema com formulário e resumo', () => {
    const html = renderizar(
      <CheckoutPagina />,
      lojaDeTeste({
        produtosCarrinho: [{ produto, quantidade: 2 }],
        totalItensCarrinho: 2,
        valorTotalCarrinho: 51.8,
        precoComPromoProduto: (p: typeof produto) => p.precoVarejo,
      }),
    );

    expect(html).toContain('Finalizar pedido');
    expect(html).toContain('Quem recebe');
    expect(html).toContain('Como receber');
    expect(html).toContain('Como pagar');
    expect(html).toContain('Confirmar pedido');
    expect(html).toContain('61,80');
  });

  it('mostra a confirmação quando o pedido foi criado', () => {
    const html = renderizar(
      <CheckoutPagina />,
      lojaDeTeste({ checkout: { ...checkoutBase, pedidoCriado: true } }),
    );

    expect(html).toContain('Pedido enviado!');
    expect(html).toContain('Voltar à loja');
  });

  it('não quebra quando a loja não tem banners, marcas nem promoções', () => {
    const html = renderizar(
      <HomeDoTema tema={temaNatural} />,
      lojaDeTeste({ marcas: [], bannersCarrossel: [], produtosPromo: [], destaquesExibidos: [] }),
    );

    expect(html).toContain('Raiz Viva');
    expect(html).not.toContain('Parceiros da despensa');
  });
});
