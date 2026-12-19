import { ArrowLeft, ArrowRight, Leaf, ShieldCheck, Truck, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade, PrecoUnidade } from '../../components/Vitrine';
import { useResumoCarrinho } from '../carrinhoComum';
import { moeda, useLoja } from '../comum';
import {
  botaoNatural, Container, Folha, Rotulo, useAjustesLoja,
} from './pecas';

/**
 * Sacola do Natural: a cesta de papel do empório.
 *
 * Mostra o que o cliente escolheu e o que a vitrine calculou (promoção,
 * atacado e embalagem). O frete, o pagamento e a finalização continuam no
 * checkout compartilhado - aqui não existe regra comercial paralela.
 */
export function CarrinhoPagina() {
  const { setQtdCarrinho, irParaCheckout, setVista, abrirDetalhe } = useLoja();
  const resumo = useResumoCarrinho();
  const { buttonStyle } = useAjustesLoja();

  if (resumo.itens.length === 0) {
    return (
      <div className="natural-paper flex-1">
        <Container className="flex flex-col items-center gap-4 py-24 text-center">
          <Folha size={80} className="text-ecom-strong/30" />
          <h1 className="font-heading text-3xl text-ecom-text">Sua sacola está vazia</h1>
          <p className="max-w-sm text-sm leading-relaxed text-ecom-muted">
            Passeie pela despensa e escolha seus favoritos. A gente separa tudo com cuidado.
          </p>
          <button onClick={() => setVista('catalogo')} className={`mt-2 ${botaoNatural(buttonStyle)}`}>
            <ArrowLeft size={14} /> Ver produtos
          </button>
        </Container>
      </div>
    );
  }

  return (
    <div className="natural-paper flex-1">
      <Container className="pb-24 pt-8">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-muted">
          <button onClick={() => setVista('catalogo')} className="inline-flex items-center gap-1.5 rounded-full border border-ecom-border bg-ecom-card px-3 py-1.5 text-ecom-text hover:border-ecom-strong">
            <ArrowLeft size={12} /> Continuar comprando
          </button>
          <span>/</span>
          <span>Sacola</span>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-b border-ecom-border pb-5">
          <div>
            <Rotulo>Sua seleção</Rotulo>
            <h1 className="mt-2 flex items-baseline gap-3 font-heading text-3xl text-ecom-text sm:text-4xl">
              Sua sacola
              <span className="font-body text-sm font-medium text-ecom-muted">({resumo.totalItens})</span>
            </h1>
          </div>
          <Folha size={38} className="hidden text-ecom-strong/60 sm:block" />
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-3">
            {resumo.itens.map(({ produto, quantidade, precoUnitario, total }) => (
              <article key={produto.id} className="flex gap-4 rounded-[var(--sf-radius,10px)] border border-ecom-border bg-ecom-card p-3 sm:p-4">
                <button
                  onClick={() => abrirDetalhe(produto)}
                  aria-label={`Ver ${produto.nome}`}
                  className="h-24 w-20 shrink-0 overflow-hidden rounded-b-lg rounded-t-[38px] bg-ecom-surface sm:h-28 sm:w-24"
                >
                  {produtoImagemUrl(produto) ? (
                    <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-ecom-strong/40"><Leaf size={20} /></span>
                  )}
                </button>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {produto.marca?.nome && (
                        <p className="flex items-center gap-1.5 truncate text-[9px] font-semibold uppercase tracking-[0.16em] text-ecom-muted">
                          <Leaf size={9} /> {produto.marca.nome}
                        </p>
                      )}
                      <button onClick={() => abrirDetalhe(produto)} className="mt-0.5 block max-w-full text-left">
                        <h2 className="truncate font-heading text-base text-ecom-text sm:text-lg">{produto.nome}</h2>
                      </button>
                      <p className="mt-0.5 truncate text-[10px] text-ecom-muted">
                        {produto.embalagem && `${produto.embalagem} `}
                        {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
                      </p>
                    </div>
                    <button
                      onClick={() => setQtdCarrinho(produto.id, 0)}
                      aria-label={`Remover ${produto.nome}`}
                      className="rounded-full p-1.5 text-ecom-muted transition-colors hover:bg-ecom-surface hover:text-red-600"
                    >
                      <X size={15} />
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
                      <p className="text-[10px] text-ecom-muted">
                        <PrecoUnidade preco={precoUnitario} produto={produto} /> cada
                      </p>
                      <p className="font-body text-base font-bold tabular-nums text-ecom-text">{moeda(total)}</p>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[calc(var(--sf-radius,10px)+8px)] border border-ecom-border bg-ecom-card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-2xl text-ecom-text">Resumo</h2>
                <Folha size={26} className="text-ecom-strong/60" />
              </div>

              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Subtotal</dt>
                  <dd className="tabular-nums text-ecom-text">{moeda(resumo.subtotal)}</dd>
                </div>
                {resumo.embalagem > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-ecom-muted">Taxa de embalagem</dt>
                    <dd className="tabular-nums text-ecom-text">{moeda(resumo.embalagem)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-ecom-muted">Frete</dt>
                  <dd className="text-ecom-muted">Calculado no checkout</dd>
                </div>
                {resumo.peso > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-ecom-muted">Peso estimado</dt>
                    <dd className="tabular-nums text-ecom-text">{resumo.peso.toFixed(2)} kg</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t border-ecom-border pt-4">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ecom-muted">Total</dt>
                  <dd className="font-body text-2xl font-bold tabular-nums text-ecom-text">{moeda(resumo.total)}</dd>
                </div>
              </dl>

              <button onClick={irParaCheckout} className={`mt-5 w-full ${botaoNatural(buttonStyle)}`}>
                Ir para o checkout <ArrowRight size={14} />
              </button>
              <button
                onClick={() => setVista('catalogo')}
                className="mt-3 w-full text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-muted hover:text-ecom-strong"
              >
                Continuar comprando
              </button>

              <div className="mt-5 space-y-2 border-t border-ecom-border pt-4 text-[10px] text-ecom-muted">
                <p className="flex items-center gap-2"><ShieldCheck size={13} className="text-ecom-strong" /> Compra segura pela loja</p>
                <p className="flex items-center gap-2"><Truck size={13} className="text-ecom-strong" /> Entrega combinada no checkout</p>
              </div>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
