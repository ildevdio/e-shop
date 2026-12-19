import type { InputHTMLAttributes } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { CartaoInline } from '../cartaoInline';
import { moeda, useLoja } from '../comum';

/**
 * Fechamento de venda do Classic: uma ficha de pedido em papel e tinta.
 *
 * Toda a regra (cotação, cupom, frete, troco, cartão e criação do pedido)
 * vem do contrato `checkout`; aqui muda só a composição.
 */

function Campo({ rotulo, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[8px] uppercase tracking-[0.28em] text-ecom-muted">{rotulo}</span>
      <input
        {...props}
        className={`w-full border border-ecom-border bg-ecom-card px-3 py-3 text-sm text-ecom-text outline-none transition-colors placeholder:text-ecom-muted/70 focus:border-ecom-text ${className}`}
      />
    </label>
  );
}

function StatusEntrega() {
  const { config, checkout } = useLoja();
  if (!config.freteAtivo || checkout.tipoEntrega === 'Retirada') return null;
  const { cotacao, carregandoCotacao, freteBloqueado } = checkout;
  if (!cotacao && !freteBloqueado) return null;
  const ok = Boolean(cotacao?.freteAplicado);
  return (
    <div className={`mt-3 flex items-center justify-between gap-3 border px-4 py-3 text-xs ${
      freteBloqueado ? 'border-red-300 bg-red-50 text-red-800' : ok ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-800'
    }`}>
      <div className="min-w-0">
        <p className="font-semibold">
          {freteBloqueado ? 'Não conseguimos calcular o frete' : ok ? 'Frete para o seu endereço' : 'Frete indisponível para este CEP'}
        </p>
        <p className="mt-0.5 opacity-80">
          {cotacao?.regiaoFreteNome
            ? `Região ${cotacao.regiaoFreteNome}`
            : cotacao?.distanciaKm
              ? `~${cotacao.distanciaKm.toLocaleString('pt-BR')} km`
              : cotacao?.mensagemFrete ?? 'Confira o CEP informado.'}
        </p>
        {cotacao?.promocaoFreteId && <p className="mt-0.5 opacity-80">Frete reduzido por “{cotacao.promocaoFreteTitulo}”</p>}
      </div>
      <span className="shrink-0 font-black">
        {carregandoCotacao ? '…' : freteBloqueado ? '—' : moeda(cotacao?.valorFrete ?? 0)}
      </span>
    </div>
  );
}

export function CheckoutPagina() {
  const loja = useLoja();
  const { checkout } = loja;
  const { solicitante, setSolicitante } = checkout;

  if (checkout.pedidoCriado) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-24 text-center md:px-8">
        <span className="mx-auto flex h-16 w-16 items-center justify-center border border-ecom-text text-ecom-text">
          <Check size={28} />
        </span>
        <h1 className="mt-6 font-heading text-4xl text-ecom-text">Pedido enviado</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ecom-muted">
          Recebemos seu pedido com sucesso. Em breve entraremos em contato para confirmar.
        </p>
        <button onClick={checkout.concluirPedido} className="mt-8 inline-flex items-center gap-2 border border-ecom-text px-7 py-3.5 text-[10px] uppercase tracking-[0.26em] text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground">
          Voltar ao catálogo <ArrowRight size={14} />
        </button>
      </div>
    );
  }

  if (loja.produtosCarrinho.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-24 text-center md:px-8">
        <h1 className="font-heading text-4xl text-ecom-text">Sua sacola está vazia</h1>
        <p className="mt-3 text-sm text-ecom-muted">Escolha produtos antes de fechar o pedido.</p>
        <button onClick={() => loja.setVista('catalogo')} className="mt-8 border border-ecom-text px-7 py-3.5 text-[10px] uppercase tracking-[0.26em] hover:bg-ecom-strong hover:text-ecom-strong-foreground">
          Ver produtos
        </button>
      </div>
    );
  }

  const totais = checkout.totais;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-24 pt-8 md:px-8">
      <button onClick={checkout.voltarParaSacola} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.28em] text-ecom-muted transition-colors hover:text-ecom-text">
        <ArrowLeft size={13} /> Voltar à sacola
      </button>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3 border-b border-ecom-border pb-5">
        <div>
          <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Fechamento</p>
          <h1 className="mt-2 font-heading text-4xl text-ecom-text">Finalizar pedido</h1>
        </div>
        <span className="text-[9px] uppercase tracking-[0.24em] text-ecom-muted">{loja.totalItensCarrinho} {loja.totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-10">
          <section>
            <h2 className="border-b border-ecom-border pb-2 text-[9px] uppercase tracking-[0.3em] text-ecom-text">01 · Seus dados</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo rotulo="Nome completo *" value={solicitante.nome} onChange={(e) => setSolicitante({ ...solicitante, nome: e.target.value })} placeholder="Seu nome" />
              </div>
              <Campo rotulo="CPF / CNPJ *" value={solicitante.cpfCnpj} onChange={(e) => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} placeholder="000.000.000-00" />
              <Campo rotulo="Telefone" value={solicitante.telefone} onChange={(e) => setSolicitante({ ...solicitante, telefone: e.target.value })} placeholder="(81) 99999-9999" />
            </div>
          </section>

          <section>
            <h2 className="border-b border-ecom-border pb-2 text-[9px] uppercase tracking-[0.3em] text-ecom-text">02 · Recebimento</h2>
            <div className="mt-4 flex gap-3">
              {(['Entrega', 'Retirada'] as const).map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => checkout.setTipoEntrega(tipo)}
                  className={`flex-1 border py-3 text-[10px] uppercase tracking-[0.2em] transition-colors ${
                    checkout.tipoEntrega === tipo
                      ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground'
                      : 'border-ecom-border bg-ecom-card text-ecom-muted hover:border-ecom-text hover:text-ecom-text'
                  }`}
                >
                  {tipo}
                </button>
              ))}
            </div>

            {checkout.tipoEntrega === 'Entrega' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Campo rotulo="Endereço *" value={solicitante.logradouro} onChange={(e) => setSolicitante({ ...solicitante, logradouro: e.target.value })} placeholder="Rua, avenida..." />
                </div>
                <Campo rotulo="Número *" value={solicitante.numero} onChange={(e) => setSolicitante({ ...solicitante, numero: e.target.value })} placeholder="Nº" />
                <Campo rotulo="Complemento" value={solicitante.complemento} onChange={(e) => setSolicitante({ ...solicitante, complemento: e.target.value })} placeholder="Apto, bloco..." />
                <div className="relative">
                  <Campo
                    rotulo="CEP *"
                    value={solicitante.cep}
                    onChange={(e) => { setSolicitante({ ...solicitante, cep: e.target.value }); checkout.limparErroCEP(); }}
                    onBlur={checkout.buscarCEP}
                    placeholder="00000-000"
                    className={checkout.erroCEP ? 'border-red-400' : ''}
                  />
                  {checkout.buscandoCEP && <Loader2 size={15} className="absolute right-3 top-9 animate-spin text-ecom-text" />}
                </div>
                <Campo rotulo="Bairro *" value={solicitante.bairro} onChange={(e) => setSolicitante({ ...solicitante, bairro: e.target.value })} placeholder="Bairro" />
                <Campo rotulo="Cidade *" value={solicitante.cidade} onChange={(e) => setSolicitante({ ...solicitante, cidade: e.target.value })} placeholder="Cidade" />
                <Campo rotulo="UF" value={solicitante.estado} onChange={(e) => setSolicitante({ ...solicitante, estado: e.target.value })} placeholder="PE" maxLength={2} />
                {checkout.erroCEP && <p className="sm:col-span-2 text-xs text-red-600">{checkout.erroCEP}</p>}
                <div className="sm:col-span-2"><StatusEntrega /></div>
              </div>
            )}

            {checkout.tipoEntrega === 'Retirada' && (
              <p className="mt-3 border border-ecom-border bg-ecom-surface px-4 py-3 text-xs text-ecom-muted">
                Retirada na loja: {loja.config.endereco || 'confirme o endereço com a loja'}.
              </p>
            )}
          </section>

          <section>
            <h2 className="border-b border-ecom-border pb-2 text-[9px] uppercase tracking-[0.3em] text-ecom-text">03 · Pagamento</h2>
            <label className="mt-4 block">
              <span className="mb-1 block text-[8px] uppercase tracking-[0.28em] text-ecom-muted">Forma de pagamento</span>
              <select
                value={checkout.pagamento}
                onChange={(e) => checkout.setPagamento(e.target.value)}
                className="w-full border border-ecom-border bg-ecom-card px-3 py-3 text-sm text-ecom-text outline-none focus:border-ecom-text"
              >
                <option value="">Selecione na entrega/retirada</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="PIX">PIX</option>
                <option value="Boleto">Boleto</option>
                {checkout.cartaoOferecido && (
                  <>
                    <option value="Cartão de Crédito">Cartão de Crédito</option>
                    <option value="Cartão de Débito">Cartão de Débito</option>
                  </>
                )}
              </select>
            </label>

            {checkout.pagamento === 'Boleto' && (
              <p className="mt-2 text-xs leading-relaxed text-ecom-muted">
                O vencimento é definido após a análise e a confirmação do pedido pela equipe.
              </p>
            )}

            {checkout.pagamento === 'Dinheiro' && (
              <div className="mt-3 border border-ecom-border bg-ecom-card p-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-ecom-text">
                  <input type="checkbox" checked={checkout.precisaTroco} onChange={(e) => checkout.setPrecisaTroco(e.target.checked)} className="h-4 w-4" />
                  Vou pagar com troco
                </label>
                {checkout.precisaTroco && (
                  <div className="mt-3">
                    <Campo rotulo="Com quanto vai pagar?" value={checkout.valorEntregue} onChange={(e) => checkout.setValorEntregue(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" />
                    {checkout.cotacao?.troco != null && <p className="mt-2 text-sm font-semibold text-ecom-strong">Levamos {moeda(checkout.cotacao.troco)} de troco</p>}
                    {checkout.cotacao?.trocoErro && <p className="mt-2 text-sm text-red-600">{checkout.cotacao.trocoErro}</p>}
                  </div>
                )}
              </div>
            )}

            <CartaoInline className="mt-4" classeCampo="rounded-none" />
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-ecom-border bg-ecom-card p-6">
            <h2 className="font-heading text-2xl text-ecom-text">Resumo</h2>

            <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1 text-xs">
              {loja.produtosCarrinho.map(({ produto, quantidade }) => (
                <li key={produto.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-ecom-text">{quantidade}× {produto.nome}</span>
                  <span className="shrink-0 font-semibold text-ecom-text">{moeda(loja.precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-ecom-border pt-4">
              {checkout.cupomAplicado ? (
                <div className="flex items-center justify-between gap-2 border border-ecom-border px-3 py-2 text-[10px] uppercase tracking-[0.1em] text-ecom-text">
                  <span className="truncate">Cupom {checkout.cupomAplicado}</span>
                  <button onClick={checkout.removerCupom} className="shrink-0 underline underline-offset-2">Remover</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={checkout.codigoCupom}
                    onChange={(e) => { checkout.setCodigoCupom(e.target.value.toUpperCase()); if (!e.target.value) checkout.removerCupom(); }}
                    placeholder="Cupom"
                    aria-label="Código do cupom"
                    className="min-w-0 flex-1 border border-ecom-border bg-ecom-bg px-3 py-2 font-mono text-xs uppercase outline-none focus:border-ecom-text"
                  />
                  <button
                    onClick={checkout.aplicarCupom}
                    disabled={!checkout.codigoCupom.trim() || checkout.aplicandoCupom}
                    className="shrink-0 bg-ecom-strong px-4 py-2 text-[9px] uppercase tracking-[0.18em] text-ecom-strong-foreground disabled:opacity-40"
                  >
                    {checkout.aplicandoCupom ? '...' : 'Aplicar'}
                  </button>
                </div>
              )}
              {checkout.erroCupom && <p className="mt-2 text-xs text-red-600">{checkout.erroCupom}</p>}
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-ecom-border pt-4 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Subtotal</dt><dd className="text-ecom-text">{moeda(totais.subtotal)}</dd></div>
              {totais.embalagem > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Embalagem</dt><dd className="text-ecom-text">{moeda(totais.embalagem)}</dd></div>}
              {totais.frete > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Frete{checkout.tipoRota === 'IdaEVolta' ? ' (ida e volta)' : ''}</dt><dd className="text-ecom-text">{moeda(totais.frete)}</dd></div>}
              {totais.desconto > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Desconto</dt><dd className="text-emerald-700">-{moeda(totais.desconto)}</dd></div>}
              <div className="flex items-baseline justify-between gap-4 border-t border-ecom-border pt-4">
                <dt className="text-[9px] uppercase tracking-[0.24em] text-ecom-muted">Total</dt>
                <dd className="font-heading text-2xl text-ecom-text">{moeda(checkout.valorTotalComFrete)}</dd>
              </div>
            </dl>

            {totais.provisorio && <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-ecom-muted">Calculando frete…</p>}
            {checkout.erroCotacao && <p className="mt-2 border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">{checkout.erroCotacao}</p>}
            {checkout.cotacao?.avisos?.map((aviso, i) => (
              <p key={i} className="mt-2 border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">{aviso}</p>
            ))}

            <button
              onClick={checkout.finalizarPedido}
              disabled={!checkout.podeFinalizar}
              className={`mt-5 flex w-full items-center justify-center gap-2 py-4 text-[10px] uppercase tracking-[0.28em] transition-colors ${
                checkout.podeFinalizar ? 'bg-ecom-strong text-ecom-strong-foreground hover:opacity-85' : 'cursor-not-allowed bg-ecom-fill text-ecom-muted'
              }`}
            >
              {checkout.enviando
                ? 'Enviando...'
                : checkout.freteBloqueado
                  ? 'Informe um CEP com entrega disponível'
                  : 'Confirmar pedido'}
              {!checkout.enviando && <ArrowRight size={14} />}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
