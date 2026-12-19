import { useState } from 'react';
import { ArrowLeft, ChevronDown, Leaf, Loader2, Package, Sprout, Truck } from 'lucide-react';
import { ehAtacado, precoPorQtd, qtdMinimaAtacado } from '../../../services/produtoService';
import { formatEstoque } from '../../../utils/formatEstoque';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade, PrecoUnidade } from '../../components/Vitrine';
import { moeda, useLoja } from '../comum';
import {
  botaoNatural, Container, Folha, GradeProdutos, Rotulo, useAjustesLoja,
} from './pecas';

/**
 * Página do produto do Natural: foto em arco, ficha em papel e a mesma regra
 * comercial da vitrine (atacado por quantidade, promoção, frete simulado).
 */
export function ProdutoPagina() {
  const loja = useLoja();
  const {
    produtoDetalhe: produto, qtdDetalhe, setQtdDetalhe, adicionarDoDetalhe,
    fecharDetalhe, precoComPromoProduto, detalhesProduto, especificacoesProduto,
    abaDetalheProduto, setAbaDetalheProduto, config,
    freteCep, setFreteCep, simularFrete, simulandoFrete, freteSimulado,
    categorias,
  } = loja;
  const { buttonStyle } = useAjustesLoja();
  const [imagemAtiva, setImagemAtiva] = useState(0);

  if (!produto) return null;

  const imagens = [produtoImagemUrl(produto)].filter(Boolean);
  const imagem = imagens[Math.min(imagemAtiva, Math.max(0, imagens.length - 1))] ?? '';

  const ehAtacadoAgora = ehAtacado(produto, qtdDetalhe);
  const precoUnitario = precoComPromoProduto(produto, qtdDetalhe);
  const precoSemPromo = precoPorQtd(produto, qtdDetalhe);
  const temPromo = precoUnitario < precoSemPromo;
  const esgotado = produto.estoque <= 0;

  const detalhes = detalhesProduto(produto);
  const chips = detalhes.filter((d) => d.exibicao === 'chip');
  const textos = detalhes.filter((d) => d.exibicao === 'texto');
  const especificacoes = especificacoesProduto(produto);
  const abas = [
    ...detalhes.filter((d) => d.exibicao === 'aba').map((d, i) => ({ id: `aba-${i}`, titulo: d.titulo, conteudo: d.conteudo })),
    ...(especificacoes.length > 0 ? [{ id: 'especificacoes', titulo: 'Especificações', conteudo: '' }] : []),
  ];

  // Produtos relacionados: mesma categoria primeiro, sempre com dados reais.
  const todos = categorias.flatMap((c) => c.grupos.flatMap((g) => g.produtos));
  const mesmaCategoria = todos.filter((p) => p.id !== produto.id && p.categoriaId === produto.categoriaId);
  const relacionados = (mesmaCategoria.length > 0 ? mesmaCategoria : todos.filter((p) => p.id !== produto.id)).slice(0, 4);

  return (
    <div className="natural-paper flex-1">
      <Container className="pb-20 pt-6">
        <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-ecom-muted">
          <button onClick={fecharDetalhe} className="inline-flex items-center gap-1.5 rounded-full border border-ecom-border bg-ecom-card px-3 py-1.5 text-ecom-text hover:border-ecom-strong">
            <ArrowLeft size={12} /> Voltar à loja
          </button>
          {produto.categoria?.nome && <span className="hidden sm:inline">· {produto.categoria.nome}</span>}
          <span className="hidden truncate sm:inline">· {produto.nome}</span>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div
              className="relative overflow-hidden rounded-b-[var(--sf-radius,10px)] rounded-t-[90px] border border-ecom-border bg-ecom-surface sm:rounded-t-[150px]"
              style={{ aspectRatio: 'var(--sf-product-aspect, 4 / 5)' }}
            >
              {imagem ? (
                <img src={imagem} alt={produto.nome} className="h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ecom-strong/50">
                  <Folha size={64} />
                  <span className="text-[9px] uppercase tracking-[0.3em]">Sem foto</span>
                </span>
              )}
              {esgotado && (
                <span className="absolute inset-0 flex items-center justify-center bg-white/55 text-[10px] uppercase tracking-[0.34em] text-ecom-text">
                  Esgotado
                </span>
              )}
              <span className="absolute right-4 top-16 flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-full border border-ecom-strong/20 bg-ecom-bg/95 text-center text-ecom-strong sm:right-6 sm:top-24">
                <Leaf size={16} />
                <span className="text-[7px] font-semibold uppercase tracking-[0.16em]">Natural</span>
              </span>
            </div>

            {imagens.length > 1 && (
              <div className="mt-3 flex gap-2">
                {imagens.map((src, i) => (
                  <button
                    key={i}
                    onClick={() => setImagemAtiva(i)}
                    aria-label={`Imagem ${i + 1}`}
                    className={`h-16 w-16 overflow-hidden rounded-lg border ${i === imagemAtiva ? 'border-ecom-strong' : 'border-ecom-border opacity-70'}`}
                  >
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {(produto.embalagem || produto.unidadeVenda || produto.vendidoAGranel) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9px] uppercase tracking-[0.2em] text-ecom-muted">
                {produto.embalagem && <span className="inline-flex items-center gap-1.5"><Package size={12} /> {produto.embalagem}</span>}
                {produto.unidadeVenda && <span>Vendido por {produto.unidadeVenda}</span>}
                {produto.vendidoAGranel && <span className="inline-flex items-center gap-1.5"><Sprout size={12} /> A granel</span>}
              </div>
            )}
          </div>

          <div>
            {produto.marca?.nome && <Rotulo>{produto.marca.nome}</Rotulo>}
            <h1 className="mt-2 font-heading text-3xl leading-[1.08] text-ecom-text sm:text-4xl lg:text-5xl">{produto.nome}</h1>

            {chips.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {chips.map((d, i) => (
                  <span key={i} className="rounded-full border border-ecom-border bg-ecom-card px-3 py-1 text-[9px] uppercase tracking-[0.14em] text-ecom-muted">
                    {d.titulo}: <span className="text-ecom-text">{d.conteudo}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 rounded-[var(--sf-radius,10px)] border border-ecom-border bg-ecom-card p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  {temPromo && (
                    <p className="text-xs text-ecom-muted line-through"><PrecoUnidade preco={precoSemPromo} produto={produto} /></p>
                  )}
                  <p className="font-body text-3xl font-bold leading-none tracking-tight text-ecom-text tabular-nums sm:text-4xl">
                    <PrecoUnidade preco={precoUnitario} produto={produto} />
                  </p>
                  <p className="mt-1.5 text-[9px] uppercase tracking-[0.2em] text-ecom-muted">
                    {ehAtacadoAgora
                      ? `Preço de atacado · ${qtdMinimaAtacado(produto)}+ un.`
                      : temPromo
                        ? 'Preço promocional'
                        : 'Preço unitário'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] uppercase tracking-[0.2em] text-ecom-muted">Total</p>
                  <p className="mt-1 font-body text-2xl font-bold tabular-nums text-ecom-text">{moeda(precoUnitario * qtdDetalhe)}</p>
                </div>
              </div>

              {!esgotado && (
                <p className="mt-4 flex items-center gap-1.5 border-t border-ecom-border pt-3 text-[10px] uppercase tracking-[0.16em] text-ecom-muted">
                  <Leaf size={12} className="text-ecom-strong" />
                  Disponível: {formatEstoque(produto.estoque)} {produto.unidadeVenda?.toLowerCase()}
                </p>
              )}
            </div>

            <div className="mt-5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-ecom-muted">Quantidade</p>
              <CampoQuantidade
                valor={qtdDetalhe}
                max={produto.estoque}
                onChange={setQtdDetalhe}
                grande
                className="mt-2 w-full justify-between"
              />
            </div>

            <button
              onClick={adicionarDoDetalhe}
              disabled={esgotado}
              className={`mt-4 w-full ${botaoNatural(buttonStyle)}`}
            >
              {esgotado
                ? 'Produto esgotado'
                : `Adicionar ${qtdDetalhe} ${produto.unidadeVenda?.toLowerCase() || (qtdDetalhe === 1 ? 'item' : 'itens')}`}
            </button>

            {config.freteAtivo && (
              <div className="mt-6 rounded-[var(--sf-radius,10px)] border border-ecom-border bg-ecom-surface/70 p-5">
                <p className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.24em] text-ecom-text">
                  <Truck size={14} /> Calcular entrega
                </p>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-ecom-border bg-ecom-card px-4 py-2.5 focus-within:border-ecom-strong">
                  <input
                    value={freteCep}
                    onChange={(e) => setFreteCep(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); simularFrete(freteCep); } }}
                    placeholder="CEP de entrega"
                    className="w-full bg-transparent text-sm outline-none placeholder:text-ecom-muted"
                  />
                  <button
                    onClick={() => simularFrete(freteCep)}
                    disabled={simulandoFrete}
                    className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.18em] text-ecom-strong disabled:opacity-40"
                  >
                    {simulandoFrete ? <Loader2 size={14} className="animate-spin" /> : 'Calcular'}
                  </button>
                </div>
                {freteSimulado && (
                  <div className={`mt-3 text-xs ${freteSimulado.disponivel ? 'text-ecom-text' : 'text-amber-700'}`}>
                    <div className="flex justify-between font-semibold">
                      <span>{freteSimulado.disponivel ? 'Entrega disponível' : 'Entrega indisponível'}</span>
                      {freteSimulado.disponivel && (
                        <span>{moeda((freteSimulado.valorFrete ?? 0) + (produto.valorFrete ?? 0) * qtdDetalhe)}</span>
                      )}
                    </div>
                    {freteSimulado.distanciaKm !== undefined && (
                      <p className="mt-1 text-ecom-muted">~{freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>
                    )}
                    <p className="mt-1 text-ecom-muted">{freteSimulado.mensagem}</p>
                  </div>
                )}
              </div>
            )}

            {textos.length > 0 && (
              <div className="mt-8 space-y-4">
                {textos.map((d, i) => (
                  <div key={i}>
                    <Rotulo>{d.titulo}</Rotulo>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ecom-text">{d.conteudo}</p>
                  </div>
                ))}
              </div>
            )}

            {abas.length > 0 && (
              <div className="mt-8 divide-y divide-ecom-border border-y border-ecom-border">
                {abas.map((a, i) => {
                  const aberta = abaDetalheProduto === a.id || (!abaDetalheProduto && i === 0);
                  return (
                    <div key={a.id}>
                      <button
                        onClick={() => setAbaDetalheProduto(aberta ? '' : a.id)}
                        aria-expanded={aberta}
                        className="flex w-full items-center justify-between gap-3 py-4 text-left"
                      >
                        <span className="font-heading text-lg text-ecom-text">{a.titulo}</span>
                        <ChevronDown size={15} className={`shrink-0 text-ecom-muted transition-transform ${aberta ? 'rotate-180' : ''}`} />
                      </button>
                      {aberta && (
                        <div className="pb-5">
                          {a.id === 'especificacoes' ? (
                            <dl className="divide-y divide-ecom-border/70">
                              {especificacoes.map((item) => (
                                <div key={item.rotulo} className="flex justify-between gap-6 py-2.5 text-sm">
                                  <dt className="text-ecom-muted">{item.rotulo}</dt>
                                  <dd className="text-right font-medium text-ecom-text">{item.valor}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : (
                            <p className="whitespace-pre-line text-sm leading-relaxed text-ecom-text">{a.conteudo}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {relacionados.length > 0 && (
          <div className="mt-16 border-t border-ecom-border pt-10">
            <div className="flex items-end justify-between gap-4">
              <div>
                <Rotulo>Combina com</Rotulo>
                <h2 className="mt-2 font-heading text-2xl text-ecom-text sm:text-3xl">Continue explorando</h2>
              </div>
              <Folha size={34} className="hidden text-ecom-strong/60 sm:block" />
            </div>
            <div className="mt-6">
              <GradeProdutos produtos={relacionados} colunas={4} />
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
