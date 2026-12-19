import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Minus, Plus, Star, Truck } from 'lucide-react';
import { ehAtacado, precoPorQtd, qtdMinimaAtacado } from '../../../services/produtoService';
import { formatEstoque } from '../../../utils/formatEstoque';
import { produtoGaleria, produtoImagemUrl } from '../../../utils/imageUrl';
import { moeda, produtosRelacionados, useLoja } from '../comum';
import { Avaliacoes } from './Avaliacoes';

/**
 * Página de produto do tema Pop: cartaz de rua com adesivos, contornos
 * grossos e preço em destaque.
 */
export function ProdutoPagina() {
  const loja = useLoja();
  const {
    produtoDetalhe: produto, qtdDetalhe, setQtdDetalhe, adicionarDoDetalhe,
    fecharDetalhe, abrirDetalhe, precoComPromoProduto, detalhesProduto, especificacoesProduto,
    abaDetalheProduto, setAbaDetalheProduto, config,
    freteCep, setFreteCep, simularFrete, simulandoFrete, freteSimulado,
  } = loja;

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
    ...(especificacoes.length > 0 ? [{ id: 'especificacoes', titulo: 'Ficha', conteudo: '' }] : []),
  ];
  const abaAtiva = abas.find((a) => a.id === abaDetalheProduto) ?? abas[0];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-24 pt-6 md:px-8">
      <button onClick={fecharDetalhe} className="inline-flex -rotate-1 items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-card px-4 py-1.5 text-[10px] font-black uppercase text-ecom-text shadow-[2px_2px_0_0_var(--color-ecom-text)]">
        <ArrowLeft size={13} strokeWidth={3} /> Voltar
      </button>

      <div className="mt-7 grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="relative">
          <div className="rotate-[-0.6deg] overflow-hidden rounded-[1.8rem] border-2 border-ecom-text bg-ecom-card shadow-[6px_6px_0_0_var(--color-ecom-text)]">
            <div className="relative aspect-[4/5] overflow-hidden border-b-2 border-ecom-text bg-ecom-surface">
              {fotos[fotoAtiva] ? (
                <img src={fotos[fotoAtiva]} alt={produto.nome} className="h-full w-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black uppercase tracking-widest text-ecom-muted">Sem foto</span>
              )}
              {fotos.length > 1 && (
                <>
                  <button onClick={() => setFotoAtiva((i) => (i - 1 + fotos.length) % fotos.length)} aria-label="Foto anterior" className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text">
                    <ChevronLeft size={15} strokeWidth={3} />
                  </button>
                  <button onClick={() => setFotoAtiva((i) => (i + 1) % fotos.length)} aria-label="Próxima foto" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text">
                    <ChevronRight size={15} strokeWidth={3} />
                  </button>
                </>
              )}
              {temPromo && (
                <span className="absolute left-3 top-3 -rotate-3 rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 py-1 text-[11px] font-black uppercase text-ecom-secondary-foreground">
                  Promo
                </span>
              )}
              {produto.vendidoAGranel && (
                <span className="absolute right-3 top-3 rotate-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-2.5 py-1 text-[9px] font-black uppercase">A granel</span>
              )}
              {esgotado && <span className="absolute inset-0 flex items-center justify-center bg-white/60 text-xs font-black uppercase tracking-[0.3em]">Esgotado</span>}
            </div>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                {produto.marca?.nome && <p className="truncate text-[9px] font-black uppercase tracking-[0.2em] text-ecom-muted">{produto.marca.nome}</p>}
                <p className="truncate text-xs font-black uppercase">{produto.nome}</p>
              </div>
              <span className="flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-secondary text-ecom-secondary-foreground">
                <Star size={15} fill="currentColor" />
              </span>
            </div>
          </div>
          {fotos.length > 1 && (
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {fotos.map((foto, i) => (
                <button
                  key={`${foto}-${i}`}
                  onClick={() => setFotoAtiva(i)}
                  aria-label={`Ver foto ${i + 1}`}
                  className={`h-16 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-transform ${i === fotoAtiva ? 'border-ecom-text' : 'border-transparent opacity-60 hover:opacity-100'}`}
                >
                  <img src={foto} alt={`${produto.nome} ${i + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="inline-block rotate-1 rounded-full border-2 border-ecom-text bg-ecom-bg px-3 py-1 text-[9px] font-black uppercase tracking-wider">
            {ehAtacadoAgora ? 'Preço de atacado' : temPromo ? 'Oferta do dia' : 'Novo na loja'}
          </span>
          <h1 className="mt-4 font-heading text-4xl font-black uppercase leading-[0.95] tracking-tight text-ecom-text md:text-6xl">{produto.nome}</h1>
          {(produto.embalagem || produto.unidadeVenda) && (
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ecom-muted">
              {produto.embalagem} {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
            </p>
          )}
          {produto.descricao && (
            <p className="mt-4 max-w-prose whitespace-pre-line text-sm font-medium leading-relaxed text-ecom-muted">{produto.descricao}</p>
          )}

          {detalhes.filter((d) => d.exibicao === 'chip').length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {detalhes.filter((d) => d.exibicao === 'chip').map((d, i) => (
                <span key={i} className="rounded-full border-2 border-ecom-text bg-ecom-card px-2.5 py-1 text-[9px] font-black uppercase">
                  {d.titulo}: {d.conteudo}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 rounded-[1.4rem] border-2 border-ecom-text bg-ecom-card p-5 shadow-[4px_4px_0_0_var(--color-ecom-text)]">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                {temPromo && <p className="text-xs font-semibold text-ecom-muted line-through">{moeda(precoSemPromo)}</p>}
                <p className="text-4xl font-black leading-none text-ecom-text">{moeda(precoUnitario)}</p>
                <p className="mt-1 text-[9px] font-black uppercase tracking-wider text-ecom-muted">
                  {ehAtacadoAgora ? `${qtdMinimaAtacado(produto)}+ un. no atacado` : 'por unidade'}
                </p>
              </div>
              <div className="rounded-full bg-ecom-strong px-4 py-2 text-right text-ecom-strong-foreground">
                <span className="block text-[8px] font-black uppercase tracking-wider opacity-70">Total</span>
                <span className="text-lg font-black leading-none">{moeda(precoUnitario * qtdDetalhe)}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <div className="flex flex-1 items-center justify-between rounded-full border-2 border-ecom-text bg-ecom-bg px-2 py-1.5">
              <button onClick={() => setQtdDetalhe(Math.max(1, qtdDetalhe - 1))} disabled={esgotado} className="flex h-8 w-8 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground disabled:opacity-30" aria-label="Diminuir"><Minus size={15} strokeWidth={3} /></button>
              <span className="text-base font-black">{qtdDetalhe}</span>
              <button onClick={() => setQtdDetalhe(Math.min(Math.max(1, produto.estoque), qtdDetalhe + 1))} disabled={esgotado} className="flex h-8 w-8 items-center justify-center rounded-full bg-ecom-secondary text-ecom-secondary-foreground disabled:opacity-30" aria-label="Aumentar"><Plus size={15} strokeWidth={3} /></button>
            </div>
            {!esgotado && <span className="text-[9px] font-black uppercase text-ecom-muted">{formatEstoque(produto.estoque)} em estoque</span>}
          </div>

          <button
            onClick={adicionarDoDetalhe}
            disabled={esgotado}
            className={`mt-4 w-full rounded-full border-2 border-ecom-text py-4 text-xs font-black uppercase tracking-[0.18em] transition-transform ${esgotado ? 'cursor-not-allowed bg-ecom-fill text-ecom-muted' : 'bg-ecom-secondary text-ecom-secondary-foreground shadow-[4px_4px_0_0_var(--color-ecom-text)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none'}`}
          >
            {esgotado ? 'Produto esgotado' : `Quero ${qtdDetalhe} ${produto.unidadeVenda?.toLowerCase() || (qtdDetalhe === 1 ? 'item' : 'itens')}`}
          </button>

          {config.freteAtivo && (
            <div className="mt-5 rounded-2xl border-2 border-dashed border-ecom-text/40 p-4">
              <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-ecom-text"><Truck size={14} /> Calcular entrega</p>
              <div className="mt-3 flex gap-2">
                <input
                  value={freteCep}
                  onChange={(e) => setFreteCep(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); simularFrete(freteCep); } }}
                  placeholder="Seu CEP"
                  className="w-full rounded-full border-2 border-ecom-text bg-ecom-bg px-4 py-2 text-sm font-semibold outline-none placeholder:text-ecom-muted"
                />
                <button onClick={() => simularFrete(freteCep)} disabled={simulandoFrete} className="rounded-full border-2 border-ecom-text bg-ecom-strong px-4 text-[10px] font-black uppercase text-ecom-strong-foreground disabled:opacity-40">
                  {simulandoFrete ? <Loader2 size={14} className="animate-spin" /> : 'OK'}
                </button>
              </div>
              {freteSimulado && (
                <div className="mt-3 text-xs font-semibold text-ecom-text">
                  <div className="flex justify-between">
                    <span>{freteSimulado.disponivel ? 'Disponível' : 'Indisponível'}</span>
                    {freteSimulado.disponivel && <span>{moeda((freteSimulado.valorFrete ?? 0) + (produto.valorFrete ?? 0) * qtdDetalhe)}</span>}
                  </div>
                  {freteSimulado.distanciaKm !== undefined && <p className="mt-0.5 font-medium text-ecom-muted">~{freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>}
                  <p className="mt-0.5 font-medium text-ecom-muted">{freteSimulado.mensagem}</p>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 space-y-4">
            {textos.map((d, i) => (
              <div key={i} className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4">
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-ecom-muted">{d.titulo}</p>
                <p className="mt-1 whitespace-pre-line text-sm font-medium leading-relaxed">{d.conteudo}</p>
              </div>
            ))}

            {abas.length > 0 && abaAtiva && (
              <div className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4">
                <div className="flex flex-wrap gap-2">
                  {abas.map((a) => (
                    <button key={a.id} onClick={() => setAbaDetalheProduto(a.id)} className={`rounded-full border-2 border-ecom-text px-3 py-1 text-[9px] font-black uppercase ${abaAtiva.id === a.id ? 'bg-ecom-strong text-ecom-strong-foreground' : 'bg-ecom-bg text-ecom-text'}`}>
                      {a.titulo}
                    </button>
                  ))}
                </div>
                <div className="mt-4">
                  {abaAtiva.id === 'especificacoes' ? (
                    <dl className="divide-y-2 divide-dashed divide-ecom-border">
                      {especificacoes.map((item) => (
                        <div key={item.rotulo} className="flex justify-between gap-4 py-2.5 text-sm">
                          <dt className="font-semibold text-ecom-muted">{item.rotulo}</dt>
                          <dd className="text-right font-black">{item.valor}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="whitespace-pre-line text-sm font-medium leading-relaxed">{abaAtiva.conteudo}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Avaliacoes produtoId={produto.id} />

      {relacionados.length > 0 && (
        <section className="mt-14 border-t-2 border-ecom-text pt-8">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text">Você também pode gostar</h2>
            <span className="mb-1.5 h-1.5 w-16 -rotate-3 rounded-full bg-ecom-secondary" />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {relacionados.map((p) => (
              <button key={p.id} onClick={() => abrirDetalhe(p)} className="group flex flex-col overflow-hidden rounded-2xl border-2 border-ecom-text bg-ecom-card text-left shadow-[3px_3px_0_0_var(--color-ecom-text)] transition-transform hover:-translate-y-0.5">
                <div className="aspect-[3/4] overflow-hidden border-b-2 border-ecom-text bg-ecom-surface">
                  {produtoImagemUrl(p) ? (
                    <img src={produtoImagemUrl(p)} alt={p.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[8px] font-black uppercase text-ecom-muted">Sem foto</span>
                  )}
                </div>
                <div className="p-3">
                  <p className="truncate text-[10px] font-black uppercase text-ecom-text">{p.nome}</p>
                  <p className="mt-1 text-xs font-black">{moeda(p.precoVarejo)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
