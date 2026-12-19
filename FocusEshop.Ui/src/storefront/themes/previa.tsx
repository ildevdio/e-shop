import { useMemo, useState, type ReactNode } from 'react';
import { precoPorQtd, type Categoria, type Marca, type Produto } from '../../services/produtoService';
import type { ConfiguracaoSistema } from '../../store/sistemaStore';
import { ordemDaSecao, secoesHomeAtivas, valorDaSecao } from '../home';
import type { StorefrontConfig } from '../types';
import { LojaProvider, type CategoriaComProdutos, type LojaApi } from './comum';

/**
 * Loja de mentira para a pré-visualização do editor.
 *
 * Os componentes do tema são os mesmos da vitrine real; o que muda é a
 * origem dos dados. Assim o lojista vê exatamente o desenho que vai publicar.
 */
export function LojaPrevia({
  config,
  storefront,
  categorias,
  produtos,
  marcas: marcasDaLoja,
  children,
}: {
  config: ConfiguracaoSistema;
  storefront: StorefrontConfig;
  categorias: Categoria[];
  produtos: Produto[];
  marcas?: Marca[];
  children: ReactNode;
}) {
  const [carrinho, setCarrinho] = useState<Map<number, number>>(new Map());

  const loja = useMemo<LojaApi>(() => {
    const porCategoria: CategoriaComProdutos[] = categorias
      .map((categoria) => ({
        categoria,
        grupos: [{ marca: null, subCategoria: null, produtos: produtos.filter((p) => p.categoria?.id === categoria.id) }],
      }))
      .filter((item) => item.grupos[0].produtos.length > 0);

    const semCategoria = produtos.filter((p) => !p.categoria);
    if (semCategoria.length > 0) {
      porCategoria.push({
        categoria: { ...(categorias[0] ?? {}), id: -1, nome: 'Diversos' } as Categoria,
        grupos: [{ marca: null, subCategoria: null, produtos: semCategoria }],
      });
    }

    const marcas: Marca[] = marcasDaLoja && marcasDaLoja.length > 0
      ? marcasDaLoja
      : [...new Map(produtos.filter((p) => p.marca).map((p) => [p.marca!.id, p.marca!] as const)).values()];

    const secoes = secoesHomeAtivas(storefront);
    const produtosDoCarrinho = [...carrinho.entries()]
      .map(([id, quantidade]) => ({ produto: produtos.find((p) => p.id === id), quantidade }))
      .filter((i): i is { produto: Produto; quantidade: number } => Boolean(i.produto));
    const totalItens = [...carrinho.values()].reduce((a, b) => a + b, 0);
    const total = produtosDoCarrinho.reduce((acc, i) => acc + precoPorQtd(i.produto, i.quantidade) * i.quantidade, 0);
    const semAcao = () => {};

    return {
      config,
      storefront,
      secaoVisivel: (tipo) => !secoes || secoes.includes(tipo),
      valorSecao: (tipo, chave, padrao) => valorDaSecao(storefront, tipo, chave, padrao),
      ordemSecao: (tipo, padrao = 0) => ordemDaSecao(secoes, tipo, padrao),
      secoesOrdenadas: secoes,

      categorias: porCategoria,
      categoriasFiltradas: porCategoria,
      departamentos: [],
      marcas,
      promocoes: [],
      promoPorProduto: {},
      bannersCarrossel: [],
      bannersSecao: [],
      produtosDestaque: produtos.slice(0, 12),
      produtosPromo: produtos.slice(2, 6),
      destaquesExibidos: produtos.slice(0, 8),
      carregando: false,

      filtro: '',
      setFiltro: semAcao,
      sugestoes: [],
      buscarECatalogo: semAcao,
      categoriaFiltrada: null,
      departamentoFiltrado: null,
      marcaFiltradaId: null,
      aplicarFiltroCategoria: semAcao,
      aplicarFiltroDepartamento: semAcao,
      aplicarFiltroMarca: semAcao,
      qtdFiltrosAtivos: 0,
      nomeDepartamento: () => '',

      produtoDetalhe: null,
      fecharDetalhe: semAcao,
      qtdDetalhe: 1,
      setQtdDetalhe: semAcao,
      adicionarDoDetalhe: semAcao,
      abaDetalheProduto: '',
      setAbaDetalheProduto: semAcao,
      precoComPromoProduto: (produto, quantidade) => precoPorQtd(produto, quantidade),
      detalhesProduto: () => [],
      especificacoesProduto: () => [],
      freteCep: '',
      setFreteCep: semAcao,
      simularFrete: semAcao,
      simulandoFrete: false,
      freteSimulado: null,

      mascararDocumento: (valor) => valor,
      cpfAcesso: '',
      setCpfAcesso: semAcao,
      acessarConta: semAcao,
      sairConta: semAcao,
      acessado: false,
      buscandoAcesso: false,
      erroAcesso: '',
      clienteAcesso: null,
      pedidosAcesso: [],
      pedidoAberto: null,
      setPedidoAberto: semAcao,

      vista: 'catalogo',
      setVista: semAcao,
      abrirDetalhe: semAcao,
      abrirConta: semAcao,
      abrirFiltros: semAcao,
      abrirMenu: semAcao,
      aoClicarBanner: semAcao,
      carrosselRef: { current: null },
      rolarCarrossel: semAcao,

      carrinho,
      produtosCarrinho: produtosDoCarrinho,
      qtdNoCarrinho: (id) => carrinho.get(id) ?? 0,
      setQtdCarrinho: (id, quantidade) => setCarrinho((prev) => {
        const proxima = new Map(prev);
        if (quantidade <= 0) proxima.delete(id);
        else proxima.set(id, quantidade);
        return proxima;
      }),
      totalItensCarrinho: totalItens,
      valorTotalCarrinho: total,
      pesoTotalCarrinho: produtosDoCarrinho.reduce((acc, i) => acc + (i.produto.pesoUnidade ?? 0) * i.quantidade, 0),
      abrirCarrinho: semAcao,
      carrinhoDrawerAberto: false,
      fecharCarrinho: semAcao,
      finalizarCompra: semAcao,
      irParaCheckout: semAcao,
      checkout: {
        solicitante: { nome: '', telefone: '', cpfCnpj: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '' },
        setSolicitante: semAcao,
        tipoEntrega: 'Entrega',
        setTipoEntrega: semAcao,
        tipoRota: 'Ida',
        pagamento: '',
        setPagamento: semAcao,
        cartaoOferecido: false,
        precisaTroco: false,
        setPrecisaTroco: semAcao,
        valorEntregue: '',
        setValorEntregue: semAcao,
        codigoCupom: '',
        setCodigoCupom: semAcao,
        aplicarCupom: semAcao,
        removerCupom: semAcao,
        aplicandoCupom: false,
        erroCupom: '',
        cupomAplicado: '',
        cotacao: null,
        carregandoCotacao: false,
        erroCotacao: '',
        freteBloqueado: false,
        totais: { subtotal: total, embalagem: 0, frete: 0, desconto: 0, total, provisorio: false },
        valorTotalComFrete: total,
        podeFinalizar: false,
        finalizarPedido: semAcao,
        enviando: false,
        buscarCEP: semAcao,
        buscandoCEP: false,
        erroCEP: null,
        limparErroCEP: semAcao,
        montandoCartaoInline: false,
        cobrandoCartao: false,
        erroCartao: null,
        pedidoCriado: false,
        concluirPedido: semAcao,
        voltarParaSacola: semAcao,
      },
    };
  }, [config, storefront, categorias, produtos, marcasDaLoja, carrinho]);

  return <LojaProvider loja={loja}>{children}</LojaProvider>;
}
