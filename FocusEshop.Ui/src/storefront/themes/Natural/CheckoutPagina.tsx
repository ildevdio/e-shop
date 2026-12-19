import type { InputHTMLAttributes } from 'react';
import {
  ArrowLeft, ArrowRight, Check, Leaf, Loader2, ShieldCheck, Truck,
} from 'lucide-react';
import { CartaoInline } from '../cartaoInline';
import { moeda, useLoja } from '../comum';
import {
  botaoNatural, Container, DivisorBotanico, Folha, Rotulo, useAjustesLoja,
} from './pecas';

/**
 * Fechamento de venda do Natural: um caderno de pedido.
 *
 * A regra comercial não mora aqui: cotação do servidor, cupom, frete, troco,
 * cartão e criação do pedido chegam pelo contrato `checkout` da vitrine. O
 * tema decide apenas como cada campo aparece.
 */

function Campo({ rotulo, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  return (
    <label className="block">
      <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-muted">{rotulo}</span>
      <input
        {...props}
        className={`mt-1.5 w-full rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-sm text-ecom-text outline-none transition-colors placeholder:text-ecom-muted/70 focus:border-ecom-strong ${className}`}
      />
    </label>
  );
}

function TituloBloco({ numero, titulo }: { numero: string; titulo: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ecom-strong font-heading text-xs text-ecom-strong-foreground">{numero}</span>
      <h2 className="font-heading text-xl text-ecom-text sm:text-2xl">{titulo}</h2>
      <span className="h-px flex-1 bg-ecom-border" />
    </div>
  );
}

function StatusEntrega() {
  const { config, checkout } = useLoja();
  if (!config.freteAtivo || checkout.tipoEntrega === 'Retirada') return null;
  const { cotacao, carregandoCotacao, freteBloqueado } = checkout;
  if (!cotacao && !freteBloqueado) return null;

  const ok = Boolean(cotacao?.freteAplicado);
  const tom = freteBloqueado
    ? 'border-red-200 bg-red-50 text-red-800'
    : ok
      ? 'border-ecom-strong/25 bg-ecom-surface text-ecom-text'
      : 'border-amber-200 bg-amber-50 text-amber-800';

  return (
    <div className={`mt-3 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${tom}`}>
      <div className="min-w-0">
        <p className="font-semibold">
          {freteBloqueado
            ? 'Não conseguimos calcular o frete'
            : ok
              ? 'Entrega para o seu endereço'
              : 'Frete indisponível para este CEP'}
        </p>
        <p className="mt-0.5 opacity-80">
          {cotacao?.regiaoFreteNome
            ? `Região ${cotacao.regiaoFreteNome}`
            : cotacao?.distanciaKm
              ? `~${cotacao.distanciaKm.toLocaleString('pt-BR')} km`
              : cotacao?.mensagemFrete ?? (freteBloqueado ? 'Confira o CEP ou fale com a loja.' : 'Informe o CEP para calcular.')}
        </p>
        {cotacao?.promocaoFreteId && (
          <p className="mt-0.5 opacity-80">Frete reduzido por “{cotacao.promocaoFreteTitulo}”</p>
        )}
      </div>
      <span className="shrink-0 text-sm font-bold">
        {carregandoCotacao ? '…' : freteBloqueado ? '—' : moeda(cotacao?.valorFrete ?? 0)}
      </span>
    </div>
  );
}

export function CheckoutPagina() {
  const loja = useLoja();
  const { checkout } = loja;
  const { buttonStyle } = useAjustesLoja();
  const { solicitante, setSolicitante } = checkout;

  if (checkout.pedidoCriado) {
    return (
      <div className="natural-paper flex-1">
        <Container className="flex flex-col items-center py-24 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground">
            <Check size={34} />
          </span>
          <h1 className="mt-6 font-heading text-4xl text-ecom-text">Pedido enviado!</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ecom-muted">
            Recebemos seu pedido com sucesso. Em breve a loja entra em contato para confirmar.
          </p>
          <button onClick={checkout.concluirPedido} className={`mt-8 ${botaoNatural(buttonStyle)}`}>
            Voltar à loja <ArrowRight size={14} />
          </button>
        </Container>
      </div>
    );
  }

  if (loja.produtosCarrinho.length === 0) {
    return (
      <div className="natural-paper flex-1">
        <Container className="flex flex-col items-center gap-4 py-24 text-center">
          <Folha size={76} className="text-ecom-strong/30" />
          <h1 className="font-heading text-3xl text-ecom-text">Sua sacola está vazia</h1>
          <p className="max-w-sm text-sm text-ecom-muted">Escolha produtos na despensa antes de finalizar o pedido.</p>
          <button onClick={() => loja.setVista('catalogo')} className={botaoNatural(buttonStyle)}>
            Ver produtos
          </button>
        </Container>
      </div>
    );
  }

  const totais = checkout.totais;
  const valorEntregueNumero = Number(checkout.valorEntregue.replace(',', '.'));

  return (
    <div className="natural-paper flex-1">
      <Container className="pb-24 pt-6">
        <button
          onClick={checkout.voltarParaSacola}
          className="inline-flex items-center gap-2 rounded-full border border-ecom-border bg-ecom-card px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-text hover:border-ecom-strong"
        >
          <ArrowLeft size={12} /> Voltar à sacola
        </button>

        <div className="mt-6 text-center">
          <Rotulo>Último passo</Rotulo>
          <h1 className="mt-2 font-heading text-3xl text-ecom-text sm:text-4xl">Finalizar pedido</h1>
          <DivisorBotanico className="mt-3" />
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-8">
            <section>
              <TituloBloco numero="1" titulo="Quem recebe" />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Campo rotulo="Nome completo *" value={solicitante.nome} onChange={(e) => setSolicitante({ ...solicitante, nome: e.target.value })} placeholder="Seu nome" />
                </div>
                <Campo rotulo="CPF / CNPJ *" value={solicitante.cpfCnpj} onChange={(e) => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} placeholder="000.000.000-00" />
                <Campo rotulo="Telefone" value={solicitante.telefone} onChange={(e) => setSolicitante({ ...solicitante, telefone: e.target.value })} placeholder="(81) 99999-9999" />
              </div>
            </section>

            <section>
              <TituloBloco numero="2" titulo="Como receber" />
              <div className="mt-4 flex gap-2">
                {(['Entrega', 'Retirada'] as const).map((tipo) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => checkout.setTipoEntrega(tipo)}
                    className={`flex-1 rounded-full border px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                      checkout.tipoEntrega === tipo
                        ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground'
                        : 'border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong'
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
                    {checkout.buscandoCEP && <Loader2 size={15} className="absolute right-4 top-9 animate-spin text-ecom-strong" />}
                  </div>
                  <Campo rotulo="Bairro *" value={solicitante.bairro} onChange={(e) => setSolicitante({ ...solicitante, bairro: e.target.value })} placeholder="Bairro" />
                  <Campo rotulo="Cidade *" value={solicitante.cidade} onChange={(e) => setSolicitante({ ...solicitante, cidade: e.target.value })} placeholder="Cidade" />
                  <Campo rotulo="UF" value={solicitante.estado} onChange={(e) => setSolicitante({ ...solicitante, estado: e.target.value })} placeholder="PE" maxLength={2} />
                  {checkout.erroCEP && <p className="sm:col-span-2 text-xs text-red-600">{checkout.erroCEP}</p>}
                  <div className="sm:col-span-2"><StatusEntrega /></div>
                </div>
              )}

              {checkout.tipoEntrega === 'Retirada' && (
                <p className="mt-3 flex items-center gap-2 rounded-xl border border-ecom-border bg-ecom-surface px-4 py-3 text-xs text-ecom-muted">
                  <Leaf size={13} className="text-ecom-strong" /> Você retira na loja: {loja.config.endereco || 'confirme o endereço com a loja'}.
                </p>
              )}
            </section>

            <section>
              <TituloBloco numero="3" titulo="Como pagar" />
              <div className="mt-4">
                <label className="block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-muted">Forma de pagamento</span>
                  <select
                    value={checkout.pagamento}
                    onChange={(e) => checkout.setPagamento(e.target.value)}
                    className="mt-1.5 w-full appearance-none rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-sm text-ecom-text outline-none focus:border-ecom-strong"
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
                    O vencimento do boleto é definido após a análise e a confirmação do pedido pela equipe.
                  </p>
                )}

                {checkout.pagamento === 'Dinheiro' && (
                  <div className="mt-3 rounded-xl border border-ecom-border bg-ecom-card p-4">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-ecom-text">
                      <input
                        type="checkbox"
                        checked={checkout.precisaTroco}
                        onChange={(e) => checkout.setPrecisaTroco(e.target.checked)}
                        className="h-4 w-4 accent-[var(--color-ecom-strong)]"
                      />
                      Vou pagar com troco
                    </label>
                    {checkout.precisaTroco && (
                      <div className="mt-3">
                        <Campo rotulo="Com quanto vai pagar?" value={checkout.valorEntregue} onChange={(e) => checkout.setValorEntregue(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" />
                        {checkout.cotacao?.troco != null && (
                          <p className="mt-2 text-sm font-semibold text-ecom-strong">Levamos {moeda(checkout.cotacao.troco)} de troco</p>
                        )}
                        {checkout.cotacao?.trocoErro && <p className="mt-2 text-sm text-red-600">{checkout.cotacao.trocoErro}</p>}
                        {checkout.precisaTroco && !Number.isFinite(valorEntregueNumero) && checkout.valorEntregue.trim() !== '' && (
                          <p className="mt-2 text-xs text-red-600">Informe um valor válido para o troco.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <CartaoInline className="mt-4" />
              </div>
            </section>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[calc(var(--sf-radius,10px)+8px)] border border-ecom-border bg-ecom-card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-2xl text-ecom-text">Seu pedido</h2>
                <Folha size={26} className="text-ecom-strong/60" />
              </div>

              <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
                {loja.produtosCarrinho.map(({ produto, quantidade }) => (
                  <li key={produto.id} className="flex items-center gap-3 text-xs">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ecom-surface font-semibold text-ecom-strong">
                      {quantidade}×
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ecom-text">{produto.nome}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-ecom-text">
                      {moeda(loja.precoComPromoProduto(produto, quantidade) * quantidade)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-ecom-border pt-4">
                {checkout.cupomAplicado ? (
                  <div className="flex items-center justify-between gap-2 rounded-full bg-ecom-surface px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-ecom-strong">
                    <span className="truncate">Cupom {checkout.cupomAplicado}</span>
                    <button onClick={checkout.removerCupom} className="shrink-0 underline underline-offset-2">Remover</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={checkout.codigoCupom}
                      onChange={(e) => { checkout.setCodigoCupom(e.target.value.toUpperCase()); if (!e.target.value) checkout.removerCupom(); }}
                      placeholder="Código do cupom"
                      aria-label="Código do cupom"
                      className="min-w-0 flex-1 rounded-full border border-ecom-border bg-ecom-bg px-4 py-2.5 font-mono text-xs uppercase text-ecom-text outline-none focus:border-ecom-strong"
                    />
                    <button
                      onClick={checkout.aplicarCupom}
                      disabled={!checkout.codigoCupom.trim() || checkout.aplicandoCupom}
                      className="shrink-0 rounded-full bg-ecom-strong px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ecom-strong-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {checkout.aplicandoCupom ? '...' : 'Aplicar'}
                    </button>
                  </div>
                )}
                {checkout.erroCupom && <p className="mt-2 text-xs text-red-600">{checkout.erroCupom}</p>}
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-ecom-border pt-4 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Subtotal</dt><dd className="tabular-nums text-ecom-text">{moeda(totais.subtotal)}</dd></div>
                {totais.embalagem > 0 && (
                  <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Taxa de embalagem</dt><dd className="tabular-nums text-ecom-text">{moeda(totais.embalagem)}</dd></div>
                )}
                {totais.frete > 0 && (
                  <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Frete{checkout.tipoRota === 'IdaEVolta' ? ' (ida e volta)' : ''}</dt><dd className="tabular-nums text-ecom-text">{moeda(totais.frete)}</dd></div>
                )}
                {totais.desconto > 0 && (
                  <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Desconto</dt><dd className="tabular-nums text-ecom-strong">-{moeda(totais.desconto)}</dd></div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t border-ecom-border pt-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ecom-muted">Total</dt>
                  <dd className="font-body text-2xl font-bold tabular-nums text-ecom-text">{moeda(checkout.valorTotalComFrete)}</dd>
                </div>
              </dl>

              {totais.provisorio && <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-ecom-muted">Calculando frete…</p>}
              {checkout.erroCotacao && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{checkout.erroCotacao}</p>}
              {checkout.cotacao?.avisos?.map((aviso, i) => (
                <p key={i} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{aviso}</p>
              ))}

              <button
                onClick={checkout.finalizarPedido}
                disabled={!checkout.podeFinalizar}
                className={`mt-5 w-full ${botaoNatural(buttonStyle)}`}
              >
                {checkout.enviando
                  ? 'Enviando...'
                  : checkout.freteBloqueado
                    ? 'Informe um CEP com entrega disponível'
                    : 'Confirmar pedido'}
                {!checkout.enviando && <ArrowRight size={14} />}
              </button>

              <div className="mt-4 space-y-2 text-[10px] text-ecom-muted">
                <p className="flex items-center gap-2"><ShieldCheck size={13} className="text-ecom-strong" /> Compra segura pela loja</p>
                <p className="flex items-center gap-2"><Truck size={13} className="text-ecom-strong" /> Entrega ou retirada combinada com a loja</p>
              </div>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
