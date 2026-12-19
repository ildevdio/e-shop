import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Minus, Plus, Truck } from 'lucide-react';
import { ehAtacado, precoPorQtd, qtdMinimaAtacado } from '../../../services/produtoService';
import { formatEstoque } from '../../../utils/formatEstoque';
import { produtoGaleria, produtoImagemUrl } from '../../../utils/imageUrl';
import { moeda, produtosRelacionados, useLoja } from '../comum';
import { Avaliacoes } from './Avaliacoes';

/**
 * Página individual de produto do tema Classic: editorial, centrada na
 * imagem, com a ficha em coluna e tipografia serifada.
 */
export function ProdutoPagina() {
  const loja = useLoja();
  const {
    produtoDetalhe: produto, qtdDetalhe, setQtdDetalhe, adicionarDoDetalhe,
    fecharDetalhe, abrirDetalhe, precoComPromoProduto, detalhesProduto, especificacoesProduto,
    abaDetalheProduto, setAbaDetalheProduto, config,
    freteCep, setFreteCep, simularFrete, simulandoFrete, freteSimulado,
  } = loja;

  // O índice da galeria zera quando o cliente abre outro produto.
  const [fotoAtiva, setFotoAtiva] = useState(0);
  const produtoId = produto?.id;
  useEffect(() => { setFotoAtiva(0); }, [produtoId]);

  if (!produto) return null;

  const fotos = produtoGaleria(produto);
  const relacionados = produtosRelacionados(loja.categoriasFiltradas, produto, 4);
  const ehAtacadoAgora = ehAtacado(produto, qtdDetalhe);
  const precoUnitario = precoComPromoProduto(produto, qtdDetalhe);
  const precoSemPromo = precoPorQtd(produto, qtdDetalhe);
  const temPromo = precoUnitario < precoSemPromo;
  const esgotado = produto.estoque <= 0;

  const detalhes = detalhesProduto(produto);
  const textos = detalhes.filter((d) => d.exibicao === 'texto');
  const especificacoes = especificacoesProduto(produto);
  const abas = [
    ...detalhes.filter((d) => d.exibicao === 'aba').map((d, i) => ({ id: `aba-${i}`, titulo: d.titulo, conteudo: d.conteudo })),
    ...(especificacoes.length > 0 ? [{ id: 'especificacoes', titulo: 'Especificações', conteudo: '' }] : []),
  ];
  const abaAtiva = abas.find((a) => a.id === abaDetalheProduto) ?? abas[0];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-24 pt-8 md:px-8">
      <button onClick={fecharDetalhe} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.28em] text-ecom-muted hover:text-ecom-text">
        <ArrowLeft size={13} /> Voltar ao catálogo
      </button>

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative aspect-[4/5] overflow-hidden bg-ecom-surface">
            {fotos[fotoAtiva] ? (
              <img src={fotos[fotoAtiva]} alt={produto.nome} className="h-full w-full object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-[9px] uppercase tracking-[0.3em] text-ecom-muted">Sem foto</span>
            )}
            {fotos.length > 1 && (
              <>
                <button onClick={() => setFotoAtiva((i) => (i - 1 + fotos.length) % fotos.length)} aria-label="Foto anterior" className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/85 p-2 text-ecom-text backdrop-blur transition-colors hover:bg-white">
                  <ChevronLeft size={15} />
                </button>
                <button onClick={() => setFotoAtiva((i) => (i + 1) % fotos.length)} aria-label="Próxima foto" className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/85 p-2 text-ecom-text backdrop-blur transition-colors hover:bg-white">
                  <ChevronRight size={15} />
                </button>
              </>
            )}
            {esgotado && <span className="absolute inset-0 flex items-center justify-center bg-white/55 text-[9px] uppercase tracking-[0.34em]">Esgotado</span>}
          </div>
          {fotos.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {fotos.map((foto, i) => (
                <button
                  key={`${foto}-${i}`}
                  onClick={() => setFotoAtiva(i)}
                  aria-label={`Ver foto ${i + 1}`}
                  className={`h-20 w-16 shrink-0 overflow-hidden border transition-opacity ${i === fotoAtiva ? 'border-ecom-text' : 'border-transparent opacity-60 hover:opacity-100'}`}
                >
                  <img src={foto} alt={`${produto.nome} ${i + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {(produto.embalagem || produto.unidadeVenda) && (
            <p className="mt-4 text-center text-[9px] uppercase tracking-[0.24em] text-ecom-muted">
              {produto.embalagem} {produto.unidadeVenda && `· ${produto.unidadeVenda}`} {produto.vendidoAGranel && '· A granel'}
            </p>
          )}
        </div>

        <div>
          {produto.marca?.nome && <p className="text-[9px] uppercase tracking-[0.34em] text-ecom-muted">{produto.marca.nome}</p>}
          <h1 className="mt-3 font-heading text-3xl leading-tight text-ecom-text md:text-5xl">{produto.nome}</h1>

          {detalhes.filter((d) => d.exibicao === 'chip').length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {detalhes.filter((d) => d.exibicao === 'chip').map((d, i) => (
                <span key={i} className="border border-ecom-border px-3 py-1 text-[9px] uppercase tracking-[0.16em] text-ecom-muted">
                  {d.titulo}: <span className="text-ecom-text">{d.conteudo}</span>
                </span>
              ))}
            </div>
          )}

          {produto.descricao && (
            <p className="mt-5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ecom-muted">{produto.descricao}</p>
          )}

          <div className="mt-8 border-y border-ecom-border py-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                {temPromo && <p className="text-xs text-ecom-muted line-through">{moeda(precoSemPromo)}</p>}
                <p className="font-heading text-3xl text-ecom-text">{moeda(precoUnitario)}</p>
                <p className="mt-1 text-[8px] uppercase tracking-[0.24em] text-ecom-muted">
                  {ehAtacadoAgora ? `Preço de atacado · ${qtdMinimaAtacado(produto)}+ un.` : temPromo ? 'Preço promocional' : 'Preço unitário'}
                </p>
              </div>
              <p className="text-right text-[8px] uppercase tracking-[0.24em] text-ecom-muted">
                Total
                <span className="mt-1 block font-heading text-xl text-ecom-text">{moeda(precoUnitario * qtdDetalhe)}</span>
              </p>
            </div>
            {!esgotado && (
              <p className="mt-4 text-[9px] uppercase tracking-[0.2em] text-ecom-muted">
                Disponível: {formatEstoque(produto.estoque)} {produto.unidadeVenda?.toLowerCase()}
              </p>
            )}
          </div>

          <div className="mt-6">
            <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Quantidade</p>
            <div className="mt-2 flex items-center justify-between border border-ecom-border px-2 py-1.5">
              <button onClick={() => setQtdDetalhe(Math.max(1, qtdDetalhe - 1))} disabled={esgotado} className="px-3 py-2 disabled:opacity-30" aria-label="Diminuir"><Minus size={13} /></button>
              <span className="text-sm font-semibold">{qtdDetalhe}</span>
              <button onClick={() => setQtdDetalhe(Math.min(Math.max(1, produto.estoque), qtdDetalhe + 1))} disabled={esgotado} className="px-3 py-2 disabled:opacity-30" aria-label="Aumentar"><Plus size={13} /></button>
            </div>
          </div>

          <button
            onClick={adicionarDoDetalhe}
            disabled={esgotado}
            className={`mt-4 w-full py-4 text-[10px] uppercase tracking-[0.3em] transition-opacity ${esgotado ? 'cursor-not-allowed bg-ecom-fill text-ecom-muted' : 'bg-ecom-strong text-ecom-strong-foreground hover:opacity-85'}`}
          >
            {esgotado ? 'Produto esgotado' : `Adicionar ${qtdDetalhe} ${produto.unidadeVenda?.toLowerCase() || (qtdDetalhe === 1 ? 'item' : 'itens')}`}
          </button>

          {config.freteAtivo && (
            <div className="mt-8 border border-ecom-border p-4">
              <p className="flex items-center gap-2 text-[8px] uppercase tracking-[0.26em] text-ecom-text"><Truck size={13} /> Calcular entrega</p>
              <div className="mt-3 flex items-center gap-2 border-b border-ecom-text/30 pb-1.5">
                <input
                  value={freteCep}
                  onChange={(e) => setFreteCep(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); simularFrete(freteCep); } }}
                  placeholder="CEP de entrega"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-ecom-muted"
                />
                <button onClick={() => simularFrete(freteCep)} disabled={simulandoFrete} className="text-[9px] uppercase tracking-[0.22em] text-ecom-text disabled:opacity-40">
                  {simulandoFrete ? <Loader2 size={14} className="animate-spin" /> : 'Calcular'}
                </button>
              </div>
              {freteSimulado && (
                <div className={`mt-3 text-xs ${freteSimulado.disponivel ? 'text-ecom-text' : 'text-amber-700'}`}>
                  <div className="flex justify-between font-semibold">
                    <span>{freteSimulado.disponivel ? 'Entrega disponível' : 'Entrega indisponível'}</span>
                    {freteSimulado.disponivel && <span>{moeda((freteSimulado.valorFrete ?? 0) + (produto.valorFrete ?? 0) * qtdDetalhe)}</span>}
                  </div>
                  {freteSimulado.distanciaKm !== undefined && <p className="mt-1 text-ecom-muted">~{freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>}
                  <p className="mt-1 text-ecom-muted">{freteSimulado.mensagem}</p>
                </div>
              )}
            </div>
          )}

          <div className="mt-10">
            {textos.map((d, i) => (
              <div key={i} className="mb-5">
                <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{d.titulo}</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ecom-text">{d.conteudo}</p>
              </div>
            ))}

            {abas.length > 0 && abaAtiva && (
              <>
                <div className="flex gap-6 overflow-x-auto border-b border-ecom-border">
                  {abas.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setAbaDetalheProduto(a.id)}
                      className={`shrink-0 border-b pb-2 text-[9px] uppercase tracking-[0.22em] transition-colors ${abaAtiva.id === a.id ? 'border-ecom-text text-ecom-text' : 'border-transparent text-ecom-muted hover:text-ecom-text'}`}
                    >
                      {a.titulo}
                    </button>
                  ))}
                </div>
                <div className="pt-5">
                  {abaAtiva.id === 'especificacoes' ? (
                    <dl className="divide-y divide-ecom-border">
                      {especificacoes.map((item) => (
                        <div key={item.rotulo} className="flex justify-between gap-6 py-3 text-sm">
                          <dt className="text-ecom-muted">{item.rotulo}</dt>
                          <dd className="text-right font-medium text-ecom-text">{item.valor}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="whitespace-pre-line text-sm leading-relaxed text-ecom-text">{abaAtiva.conteudo}</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <Avaliacoes produtoId={produto.id} />

      {relacionados.length > 0 && (
        <section className="mt-16 border-t border-ecom-border pt-10">
          <div className="flex items-baseline justify-between">
            <h2 className="font-heading text-2xl text-ecom-text">Você também pode gostar</h2>
            <span className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Recomendações</span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {relacionados.map((p) => (
              <button key={p.id} onClick={() => abrirDetalhe(p)} className="group text-center">
                <div className="aspect-[4/5] overflow-hidden bg-ecom-surface">
                  {produtoImagemUrl(p) ? (
                    <img src={produtoImagemUrl(p)} alt={p.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Sem foto</span>
                  )}
                </div>
                <p className="mt-3 font-heading text-sm text-ecom-text">{p.nome}</p>
                <p className="mt-1 text-xs text-ecom-muted">{moeda(p.precoVarejo)}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
