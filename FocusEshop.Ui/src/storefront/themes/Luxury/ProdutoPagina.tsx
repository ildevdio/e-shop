import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus } from 'lucide-react';
import { ehAtacado, precoPorQtd, qtdMinimaAtacado } from '../../../services/produtoService';
import { formatEstoque } from '../../../utils/formatEstoque';
import { produtoGaleria, produtoImagemUrl } from '../../../utils/imageUrl';
import { moeda, produtosRelacionados, useLoja } from '../comum';
import { Avaliacoes } from './Avaliacoes';

/**
 * Página de produto do tema Luxury: ficha editorial em duas colunas, fios
 * finos, micro-rótulos e nenhum ruído visual.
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
    ...(especificacoes.length > 0 ? [{ id: 'especificacoes', titulo: 'Ficha técnica', conteudo: '' }] : []),
  ];
  const abaAtiva = abas.find((a) => a.id === abaDetalheProduto) ?? abas[0];

  return (
    <div className="mx-auto w-full max-w-[1500px] px-6 pb-24 pt-8 md:px-10">
      <div className="flex items-center justify-between border-b border-ecom-text/15 pb-4">
        <button onClick={fecharDetalhe} className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted hover:text-ecom-text">
          ← Voltar ao catálogo
        </button>
        <span className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Ficha {String(produto.id).padStart(3, '0')}</span>
      </div>

      <div className="grid gap-12 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative aspect-[3/4] overflow-hidden bg-ecom-surface">
            {fotos[fotoAtiva] ? (
              <img src={fotos[fotoAtiva]} alt={produto.nome} className="h-full w-full object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Sem foto</span>
            )}
            {fotos.length > 1 && (
              <>
                <button onClick={() => setFotoAtiva((i) => (i - 1 + fotos.length) % fotos.length)} aria-label="Foto anterior" className="absolute left-3 top-1/2 -translate-y-1/2 bg-ecom-bg/85 p-2 text-ecom-text backdrop-blur hover:bg-ecom-bg">
                  <ChevronLeft size={13} strokeWidth={1.4} />
                </button>
                <button onClick={() => setFotoAtiva((i) => (i + 1) % fotos.length)} aria-label="Próxima foto" className="absolute right-3 top-1/2 -translate-y-1/2 bg-ecom-bg/85 p-2 text-ecom-text backdrop-blur hover:bg-ecom-bg">
                  <ChevronRight size={13} strokeWidth={1.4} />
                </button>
              </>
            )}
            {esgotado && <span className="absolute inset-0 flex items-center justify-center bg-white/50 text-[8px] uppercase tracking-[0.34em]">Esgotado</span>}
          </div>
          {fotos.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {fotos.map((foto, i) => (
                <button
                  key={`${foto}-${i}`}
                  onClick={() => setFotoAtiva(i)}
                  aria-label={`Ver foto ${i + 1}`}
                  className={`h-16 w-12 shrink-0 overflow-hidden border transition-opacity ${i === fotoAtiva ? 'border-ecom-text' : 'border-transparent opacity-55 hover:opacity-100'}`}
                >
                  <img src={foto} alt={`${produto.nome} ${i + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between text-[8px] uppercase tracking-[0.26em] text-ecom-muted">
            <span>{produto.embalagem || produto.categoria?.nome}</span>
            <span>{produto.unidadeVenda} {produto.vendidoAGranel && '· a granel'}</span>
          </div>
        </div>

        <div>
          {produto.marca?.nome && <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">{produto.marca.nome}</p>}
          <h1 className="mt-4 font-heading text-4xl font-normal leading-[1.04] text-ecom-text md:text-5xl">{produto.nome}</h1>

          {detalhes.filter((d) => d.exibicao === 'chip').length > 0 && (
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
              {detalhes.filter((d) => d.exibicao === 'chip').map((d, i) => (
                <span key={i} className="text-[8px] uppercase tracking-[0.24em] text-ecom-muted">
                  {d.titulo} <span className="text-ecom-text">/ {d.conteudo}</span>
                </span>
              ))}
            </div>
          )}

          {produto.descricao && (
            <p className="mt-5 max-w-prose whitespace-pre-line text-xs leading-relaxed text-ecom-muted">{produto.descricao}</p>
          )}

          <div className="mt-8 border-y border-ecom-text/15 py-6">
            <div className="flex items-end justify-between gap-6">
              <div>
                {temPromo && <p className="text-[10px] text-ecom-muted line-through">{moeda(precoSemPromo)}</p>}
                <p className="text-2xl tracking-[0.04em] text-ecom-text">{moeda(precoUnitario)}</p>
                <p className="mt-1 text-[8px] uppercase tracking-[0.28em] text-ecom-muted">
                  {ehAtacadoAgora ? `Atacado · ${qtdMinimaAtacado(produto)}+ un.` : temPromo ? 'Preço promocional' : 'Preço unitário'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[8px] uppercase tracking-[0.28em] text-ecom-muted">Total</p>
                <p className="mt-1 text-lg text-ecom-text">{moeda(precoUnitario * qtdDetalhe)}</p>
              </div>
            </div>
            {!esgotado && (
              <p className="mt-4 text-[8px] uppercase tracking-[0.24em] text-ecom-muted">
                {formatEstoque(produto.estoque)} {produto.unidadeVenda?.toLowerCase()} disponíveis
              </p>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-b border-ecom-text/15 pb-4">
            <span className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Quantidade</span>
            <div className="flex items-center gap-5 text-sm text-ecom-text">
              <button onClick={() => setQtdDetalhe(Math.max(1, qtdDetalhe - 1))} disabled={esgotado} className="disabled:opacity-30" aria-label="Diminuir"><Minus size={12} /></button>
              <span>{String(qtdDetalhe).padStart(2, '0')}</span>
              <button onClick={() => setQtdDetalhe(Math.min(Math.max(1, produto.estoque), qtdDetalhe + 1))} disabled={esgotado} className="disabled:opacity-30" aria-label="Aumentar"><Plus size={12} /></button>
            </div>
          </div>

          <button
            onClick={adicionarDoDetalhe}
            disabled={esgotado}
            className={`mt-6 w-full py-4 text-[9px] uppercase tracking-[0.34em] transition-opacity ${esgotado ? 'cursor-not-allowed bg-ecom-fill text-ecom-muted' : 'bg-ecom-strong text-ecom-strong-foreground hover:opacity-85'}`}
          >
            {esgotado ? 'Produto esgotado' : `Adicionar à sacola · ${qtdDetalhe}`}
          </button>

          {config.freteAtivo && (
            <div className="mt-8">
              <div className="flex items-center justify-between border-b border-ecom-text/15 pb-2">
                <input
                  value={freteCep}
                  onChange={(e) => setFreteCep(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); simularFrete(freteCep); } }}
                  placeholder="CEP DE ENTREGA"
                  className="w-full bg-transparent text-[10px] uppercase tracking-[0.2em] outline-none placeholder:text-ecom-muted"
                />
                <button onClick={() => simularFrete(freteCep)} disabled={simulandoFrete} className="text-[8px] uppercase tracking-[0.3em] text-ecom-text disabled:opacity-40">
                  {simulandoFrete ? <Loader2 size={13} className="animate-spin" /> : 'Calcular'}
                </button>
              </div>
              {freteSimulado && (
                <div className="mt-3 text-[9px] uppercase tracking-[0.16em] text-ecom-muted">
                  <div className="flex justify-between text-ecom-text">
                    <span>{freteSimulado.disponivel ? 'Entrega disponível' : 'Entrega indisponível'}</span>
                    {freteSimulado.disponivel && <span>{moeda((freteSimulado.valorFrete ?? 0) + (produto.valorFrete ?? 0) * qtdDetalhe)}</span>}
                  </div>
                  {freteSimulado.distanciaKm !== undefined && <p className="mt-1">~{freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>}
                  <p className="mt-1">{freteSimulado.mensagem}</p>
                </div>
              )}
            </div>
          )}

          <div className="mt-10">
            {textos.map((d, i) => (
              <div key={i} className="border-t border-ecom-text/15 py-4">
                <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{d.titulo}</p>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ecom-text">{d.conteudo}</p>
              </div>
            ))}

            {abas.length > 0 && abaAtiva && (
              <div className="border-t border-ecom-text/15 pt-4">
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {abas.map((a) => (
                    <button key={a.id} onClick={() => setAbaDetalheProduto(a.id)} className={`text-[8px] uppercase tracking-[0.26em] transition-colors ${abaAtiva.id === a.id ? 'text-ecom-text underline underline-offset-4' : 'text-ecom-muted hover:text-ecom-text'}`}>
                      {a.titulo}
                    </button>
                  ))}
                </div>
                <div className="mt-5">
                  {abaAtiva.id === 'especificacoes' ? (
                    <dl>
                      {especificacoes.map((item) => (
                        <div key={item.rotulo} className="flex justify-between gap-6 border-b border-ecom-text/10 py-2.5 text-[10px] uppercase tracking-[0.14em]">
                          <dt className="text-ecom-muted">{item.rotulo}</dt>
                          <dd className="text-right text-ecom-text">{item.valor}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-ecom-text">{abaAtiva.conteudo}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Avaliacoes produtoId={produto.id} />

      {relacionados.length > 0 && (
        <section className="mt-16 border-t border-ecom-text/15 pt-10">
          <div className="flex items-baseline justify-between border-b border-ecom-text/10 pb-3">
            <h2 className="text-[10px] uppercase tracking-[0.4em] text-ecom-text">Você também pode gostar</h2>
            <span className="text-[8px] uppercase tracking-[0.28em] text-ecom-muted">Relacionados</span>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
            {relacionados.map((p, i) => (
              <button key={p.id} onClick={() => abrirDetalhe(p)} className="group text-left">
                <div className="aspect-[3/4] overflow-hidden bg-ecom-surface">
                  {produtoImagemUrl(p) ? (
                    <img src={produtoImagemUrl(p)} alt={p.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Sem foto</span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="truncate text-[10px] uppercase tracking-[0.14em] text-ecom-text">{p.nome}</p>
                  <span className="text-[8px] tracking-[0.2em] text-ecom-muted">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <p className="mt-1 text-[11px] text-ecom-muted">{moeda(p.precoVarejo)}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
