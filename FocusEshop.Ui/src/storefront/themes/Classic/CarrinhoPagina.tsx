import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade, PrecoUnidade } from '../../components/Vitrine';
import { useResumoCarrinho } from '../carrinhoComum';
import { moeda, useLoja } from '../comum';

/**
 * Sacola do Classic: ficha de boutique em papel e tinta.
 *
 * Só a apresentação é do tema. Quantidade, promoção, atacado e taxa de
 * embalagem chegam calculados pelo contrato da vitrine; o checkout continua
 * no fluxo compartilhado.
 */
export function CarrinhoPagina() {
  const { setQtdCarrinho, irParaCheckout, setVista, abrirDetalhe } = useLoja();
  const resumo = useResumoCarrinho();

  if (resumo.itens.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-24 text-center md:px-8">
        <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Sacola</p>
        <h1 className="mt-3 font-heading text-4xl text-ecom-text">Sua sacola está vazia</h1>
        <p className="mt-3 text-sm text-ecom-muted">Explore a coleção e escolha suas peças.</p>
        <button onClick={() => setVista('catalogo')} className="mt-8 inline-flex items-center gap-2 border border-ecom-text px-7 py-3.5 text-[10px] uppercase tracking-[0.26em] text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground">
          <ArrowLeft size={14} /> Ver produtos
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-24 pt-8 md:px-8">
      <button onClick={() => setVista('catalogo')} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.28em] text-ecom-muted transition-colors hover:text-ecom-text">
        <ArrowLeft size={13} /> Continuar comprando
      </button>

      <div className="mt-8 border-b border-ecom-border pb-5">
        <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Seleção</p>
        <h1 className="mt-2 font-heading text-4xl text-ecom-text">
          Sua sacola <span className="text-xl text-ecom-muted">({resumo.totalItens})</span>
        </h1>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="divide-y divide-ecom-border border-y border-ecom-border">
          {resumo.itens.map(({ produto, quantidade, precoUnitario, total }) => (
            <article key={produto.id} className="flex gap-5 py-6">
              <button
                onClick={() => abrirDetalhe(produto)}
                aria-label={`Ver ${produto.nome}`}
                className="aspect-[4/5] w-20 shrink-0 overflow-hidden bg-ecom-surface"
              >
                {produtoImagemUrl(produto) ? (
                  <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-[8px] uppercase tracking-widest text-ecom-muted">Sem foto</span>
                )}
              </button>

              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {produto.marca?.nome && (
                      <p className="truncate text-[8px] uppercase tracking-[0.28em] text-ecom-muted">{produto.marca.nome}</p>
                    )}
                    <button onClick={() => abrirDetalhe(produto)} className="mt-1 block max-w-full text-left">
                      <h2 className="truncate font-heading text-lg text-ecom-text">{produto.nome}</h2>
                    </button>
                    <p className="mt-1 truncate text-[10px] uppercase tracking-[0.14em] text-ecom-muted">
                      {produto.embalagem && `${produto.embalagem} `}
                      {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
                    </p>
                  </div>
                  <button
                    onClick={() => setQtdCarrinho(produto.id, 0)}
                    aria-label={`Remover ${produto.nome}`}
                    className="shrink-0 p-1 text-ecom-muted transition-colors hover:text-red-600"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
                  <CampoQuantidade
                    valor={quantidade}
                    max={produto.estoque}
                    onChange={(q) => setQtdCarrinho(produto.id, q)}
                    aoRemover={() => setQtdCarrinho(produto.id, 0)}
                  />
                  <div className="text-right">
                    <p className="text-[10px] text-ecom-muted"><PrecoUnidade preco={precoUnitario} produto={produto} /> cada</p>
                    <p className="font-heading text-lg text-ecom-text">{moeda(total)}</p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-ecom-border bg-ecom-card p-6">
            <h2 className="font-heading text-2xl text-ecom-text">Resumo do pedido</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ecom-muted">Subtotal</dt>
                <dd className="text-ecom-text">{moeda(resumo.subtotal)}</dd>
              </div>
              {resumo.embalagem > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Taxa de embalagem</dt>
                  <dd className="text-ecom-text">{moeda(resumo.embalagem)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ecom-muted">Frete</dt>
                <dd className="text-ecom-muted">No checkout</dd>
              </div>
              {resumo.peso > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Peso estimado</dt>
                  <dd className="text-ecom-text">{resumo.peso.toFixed(2)} kg</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4 border-t border-ecom-border pt-4">
                <dt className="text-[9px] uppercase tracking-[0.24em] text-ecom-muted">Total</dt>
                <dd className="font-heading text-2xl text-ecom-text">{moeda(resumo.total)}</dd>
              </div>
            </dl>
            <button onClick={irParaCheckout} className="mt-6 flex w-full items-center justify-center gap-2 bg-ecom-strong px-6 py-4 text-[10px] uppercase tracking-[0.28em] text-ecom-strong-foreground transition-opacity hover:opacity-85">
              Ir para o checkout <ArrowRight size={14} />
            </button>
            <p className="mt-3 text-center text-[9px] uppercase tracking-[0.18em] text-ecom-muted">
              Endereço, frete e pagamento no checkout
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
