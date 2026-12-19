import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade, PrecoUnidade } from '../../components/Vitrine';
import { useResumoCarrinho } from '../carrinhoComum';
import { moeda, useLoja } from '../comum';

/**
 * Sacola do Pop: adesivo, contorno grosso e sombra deslocada.
 *
 * Os números continuam vindo do contrato da vitrine; o checkout é o mesmo
 * de todos os temas.
 */
export function CarrinhoPagina() {
  const { setQtdCarrinho, irParaCheckout, setVista, abrirDetalhe } = useLoja();
  const resumo = useResumoCarrinho();

  if (resumo.itens.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col items-center px-4 py-24 text-center md:px-8">
        <span className="inline-block -rotate-3 rounded-full border-2 border-ecom-text bg-ecom-secondary px-4 py-1.5 text-[10px] font-black uppercase tracking-wider text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)]">
          Sacola vazia
        </span>
        <h1 className="mt-6 font-heading text-4xl font-black uppercase leading-none text-ecom-text sm:text-5xl">
          Nada por aqui<br />ainda
        </h1>
        <p className="mt-4 max-w-sm text-sm font-medium text-ecom-muted">
          Dê uma volta pelo catálogo e volte com a sacola cheia.
        </p>
        <button
          onClick={() => setVista('catalogo')}
          className="mt-8 inline-flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-6 py-3 text-[11px] font-black uppercase text-ecom-text shadow-[3px_3px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          <ArrowLeft size={14} /> Ver produtos
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-24 pt-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block -rotate-2 rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 py-1 text-[9px] font-black uppercase tracking-wider text-ecom-secondary-foreground">
            Sua sacola
          </span>
          <h1 className="mt-3 font-heading text-4xl font-black uppercase leading-none text-ecom-text sm:text-5xl">
            Sacola <span className="text-ecom-muted">({resumo.totalItens})</span>
          </h1>
        </div>
        <button
          onClick={() => setVista('catalogo')}
          className="inline-flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-4 py-2 text-[10px] font-black uppercase text-ecom-text shadow-[3px_3px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          <ArrowLeft size={13} /> Continuar comprando
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          {resumo.itens.map(({ produto, quantidade, precoUnitario, total }) => (
            <article
              key={produto.id}
              className="flex gap-4 rounded-2xl border-2 border-ecom-text bg-ecom-card p-3 shadow-[4px_4px_0_0_var(--color-ecom-text)]"
            >
              <button
                onClick={() => abrirDetalhe(produto)}
                aria-label={`Ver ${produto.nome}`}
                className="aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-xl border-2 border-ecom-text bg-ecom-surface"
              >
                {produtoImagemUrl(produto) ? (
                  <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-[8px] font-black uppercase text-ecom-muted">Sem foto</span>
                )}
              </button>

              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {produto.marca?.nome && (
                      <p className="truncate text-[9px] font-black uppercase tracking-[0.18em] text-ecom-muted">{produto.marca.nome}</p>
                    )}
                    <button onClick={() => abrirDetalhe(produto)} className="mt-0.5 block max-w-full text-left">
                      <h2 className="truncate font-heading text-base font-black uppercase leading-tight text-ecom-text">{produto.nome}</h2>
                    </button>
                    <p className="mt-0.5 truncate text-[9px] font-bold uppercase tracking-wider text-ecom-muted">
                      {produto.embalagem && `${produto.embalagem} `}
                      {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
                    </p>
                  </div>
                  <button
                    onClick={() => setQtdCarrinho(produto.id, 0)}
                    aria-label={`Remover ${produto.nome}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ecom-text text-ecom-text transition-colors hover:bg-ecom-text hover:text-ecom-card"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
                  <CampoQuantidade
                    valor={quantidade}
                    max={produto.estoque}
                    onChange={(q) => setQtdCarrinho(produto.id, q)}
                    aoRemover={() => setQtdCarrinho(produto.id, 0)}
                  />
                  <div className="text-right">
                    <p className="text-[9px] font-bold uppercase text-ecom-muted">
                      <PrecoUnidade preco={precoUnitario} produto={produto} /> cada
                    </p>
                    <p className="text-lg font-black text-ecom-text">{moeda(total)}</p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-5 shadow-[6px_6px_0_0_var(--color-ecom-text)]">
            <h2 className="font-heading text-2xl font-black uppercase text-ecom-text">Resumo</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="font-bold uppercase text-ecom-muted">Subtotal</dt>
                <dd className="font-black text-ecom-text">{moeda(resumo.subtotal)}</dd>
              </div>
              {resumo.embalagem > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="font-bold uppercase text-ecom-muted">Embalagem</dt>
                  <dd className="font-black text-ecom-text">{moeda(resumo.embalagem)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="font-bold uppercase text-ecom-muted">Frete</dt>
                <dd className="font-bold text-ecom-muted">No checkout</dd>
              </div>
              {resumo.peso > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="font-bold uppercase text-ecom-muted">Peso</dt>
                  <dd className="font-black text-ecom-text">{resumo.peso.toFixed(2)} kg</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4 border-t-2 border-ecom-text pt-4">
                <dt className="text-[10px] font-black uppercase tracking-wider text-ecom-muted">Total</dt>
                <dd className="text-2xl font-black text-ecom-text">{moeda(resumo.total)}</dd>
              </div>
            </dl>

            <button
              onClick={irParaCheckout}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-secondary py-4 text-xs font-black uppercase text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              Fechar pedido <ArrowRight size={15} />
            </button>
            <button
              onClick={() => setVista('catalogo')}
              className="mt-3 w-full text-center text-[10px] font-black uppercase text-ecom-text underline underline-offset-4"
            >
              Continuar comprando
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
