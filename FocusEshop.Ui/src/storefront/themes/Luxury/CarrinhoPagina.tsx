import { ArrowLeft, ArrowRight } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade, PrecoUnidade } from '../../components/Vitrine';
import { useResumoCarrinho } from '../carrinhoComum';
import { moeda, useLoja } from '../comum';

/**
 * Sacola do Luxury: editorial, silenciosa e com muito respiro.
 *
 * Nada aqui recalcula preço: as linhas vêm prontas do contrato da vitrine e
 * o checkout segue no fluxo compartilhado.
 */
export function CarrinhoPagina() {
  const { setQtdCarrinho, irParaCheckout, setVista, abrirDetalhe } = useLoja();
  const resumo = useResumoCarrinho();

  if (resumo.itens.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-28 text-center md:px-10">
        <p className="text-[8px] uppercase tracking-[0.4em] text-ecom-muted">Sacola</p>
        <h1 className="mt-4 font-heading text-4xl text-ecom-text md:text-5xl">Nada selecionado ainda</h1>
        <p className="mt-4 text-sm text-ecom-muted">Sua sacola está vazia. Explore a coleção com calma.</p>
        <button
          onClick={() => setVista('catalogo')}
          className="mt-10 inline-flex items-center gap-3 border border-ecom-text px-8 py-4 text-[9px] uppercase tracking-[0.3em] text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground"
        >
          <ArrowLeft size={13} /> Ver coleção
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-28 pt-10 md:px-10">
      <div className="flex items-center justify-between border-b border-ecom-text/20 pb-4 text-[8px] uppercase tracking-[0.34em] text-ecom-muted">
        <button onClick={() => setVista('catalogo')} className="inline-flex items-center gap-2 transition-colors hover:text-ecom-text">
          <ArrowLeft size={12} /> Continuar comprando
        </button>
        <span>{resumo.totalItens} {resumo.totalItens === 1 ? 'item' : 'itens'}</span>
      </div>

      <h1 className="mt-10 font-heading text-4xl text-ecom-text md:text-5xl">Sua seleção</h1>

      <div className="mt-10 grid gap-14 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="divide-y divide-ecom-text/15 border-y border-ecom-text/15">
          {resumo.itens.map(({ produto, quantidade, precoUnitario, total }) => (
            <article key={produto.id} className="flex gap-6 py-7">
              <button
                onClick={() => abrirDetalhe(produto)}
                aria-label={`Ver ${produto.nome}`}
                className="aspect-[4/5] w-24 shrink-0 overflow-hidden bg-ecom-surface"
              >
                {produtoImagemUrl(produto) ? (
                  <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-[7px] uppercase tracking-[0.2em] text-ecom-muted">Sem foto</span>
                )}
              </button>

              <div className="flex min-w-0 flex-1 flex-col">
                {produto.marca?.nome && (
                  <p className="truncate text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{produto.marca.nome}</p>
                )}
                <button onClick={() => abrirDetalhe(produto)} className="mt-1 block max-w-full text-left">
                  <h2 className="truncate font-heading text-xl text-ecom-text">{produto.nome}</h2>
                </button>
                <p className="mt-1 truncate text-[9px] uppercase tracking-[0.2em] text-ecom-muted">
                  {produto.embalagem && `${produto.embalagem} `}
                  {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
                </p>

                <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-5">
                  <div>
                    <p className="mb-1.5 text-[8px] uppercase tracking-[0.28em] text-ecom-muted">Quantidade</p>
                    <CampoQuantidade
                      valor={quantidade}
                      max={produto.estoque}
                      onChange={(q) => setQtdCarrinho(produto.id, q)}
                      aoRemover={() => setQtdCarrinho(produto.id, 0)}
                    />
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] text-ecom-muted"><PrecoUnidade preco={precoUnitario} produto={produto} /> cada</p>
                    <p className="mt-1 font-heading text-lg text-ecom-text">{moeda(total)}</p>
                    <button
                      onClick={() => setQtdCarrinho(produto.id, 0)}
                      className="mt-1 text-[8px] uppercase tracking-[0.24em] text-ecom-muted underline underline-offset-4 hover:text-ecom-text"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-ecom-text/20 p-6 md:p-7">
            <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Resumo</p>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ecom-muted">Subtotal</dt>
                <dd className="text-ecom-text">{moeda(resumo.subtotal)}</dd>
              </div>
              {resumo.embalagem > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Embalagem</dt>
                  <dd className="text-ecom-text">{moeda(resumo.embalagem)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-ecom-muted">Frete</dt>
                <dd className="text-ecom-muted">No checkout</dd>
              </div>
              {resumo.peso > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Peso</dt>
                  <dd className="text-ecom-text">{resumo.peso.toFixed(2)} kg</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4 border-t border-ecom-text/20 pt-5">
                <dt className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Total</dt>
                <dd className="font-heading text-2xl text-ecom-text">{moeda(resumo.total)}</dd>
              </div>
            </dl>

            <button
              onClick={irParaCheckout}
              className="mt-6 flex w-full items-center justify-center gap-3 bg-ecom-strong py-4 text-[9px] uppercase tracking-[0.3em] text-ecom-strong-foreground transition-opacity hover:opacity-85"
            >
              Finalizar compra <ArrowRight size={13} />
            </button>
            <button
              onClick={() => setVista('catalogo')}
              className="mt-4 w-full text-center text-[8px] uppercase tracking-[0.28em] text-ecom-muted underline underline-offset-4 hover:text-ecom-text"
            >
              Continuar comprando
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
