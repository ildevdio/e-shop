import type { InputHTMLAttributes } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { CartaoInline } from '../cartaoInline';
import { moeda, useLoja } from '../comum';

/**
 * Fechamento de venda do Luxury: uma folha editorial, sem caixas.
 *
 * O formulário é do tema; a decisão comercial (cotação, cupom, frete, troco,
 * cartão e criação do pedido) continua centralizada no contrato da vitrine.
 */

function Campo({ rotulo, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  return (
    <label className="block">
      <span className="block text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{rotulo}</span>
      <input
        {...props}
        className={`mt-1.5 w-full border-b border-ecom-text/25 bg-transparent py-2.5 text-sm text-ecom-text outline-none transition-colors placeholder:text-ecom-muted/60 focus:border-ecom-text ${className}`}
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
    <div className="mt-4 flex items-start justify-between gap-4 border-y border-ecom-text/15 py-3 text-xs">
      <div className="min-w-0">
        <p className="uppercase tracking-[0.16em] text-ecom-text">
          {freteBloqueado ? 'Frete não calculado' : ok ? 'Entrega disponível' : 'Frete indisponível'}
        </p>
        <p className="mt-1 text-ecom-muted">
          {cotacao?.regiaoFreteNome
            ? `Região ${cotacao.regiaoFreteNome}`
            : cotacao?.distanciaKm
              ? `~${cotacao.distanciaKm.toLocaleString('pt-BR')} km`
              : cotacao?.mensagemFrete ?? 'Confira o CEP informado.'}
        </p>
      </div>
      <span className="shrink-0 font-heading text-base text-ecom-text">
        {carregandoCotacao ? '…' : freteBloqueado ? '—' : moeda(cotacao?.valorFrete ?? 0)}
      </span>
    </div>
  );
}

function TituloBloco({ numero, children }: { numero: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-4 border-b border-ecom-text/20 pb-2">
      <span className="font-heading text-sm text-ecom-muted">{numero}</span>
      <h2 className="text-[9px] uppercase tracking-[0.34em] text-ecom-text">{children}</h2>
    </div>
  );
}

export function CheckoutPagina() {
  const loja = useLoja();
  const { checkout } = loja;
  const { solicitante, setSolicitante } = checkout;

  if (checkout.pedidoCriado) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-28 text-center md:px-10">
        <p className="text-[8px] uppercase tracking-[0.4em] text-ecom-muted">Pedido</p>
        <h1 className="mt-4 font-heading text-4xl text-ecom-text md:text-5xl">Recebido com sucesso</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ecom-muted">
          Sua solicitação foi registrada. A loja entra em contato para confirmar os detalhes.
        </p>
        <button
          onClick={checkout.concluirPedido}
          className="mt-10 inline-flex items-center gap-3 border border-ecom-text px-8 py-4 text-[9px] uppercase tracking-[0.3em] text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground"
        >
          Voltar à coleção <ArrowRight size={13} />
        </button>
      </div>
    );
  }

  if (loja.produtosCarrinho.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-6 py-28 text-center md:px-10">
        <h1 className="font-heading text-4xl text-ecom-text">Sua sacola está vazia</h1>
        <p className="mt-3 text-sm text-ecom-muted">Escolha uma peça antes de finalizar.</p>
        <button onClick={() => loja.setVista('catalogo')} className="mt-8 border border-ecom-text px-8 py-4 text-[9px] uppercase tracking-[0.3em] hover:bg-ecom-strong hover:text-ecom-strong-foreground">
          Ver coleção
        </button>
      </div>
    );
  }

  const totais = checkout.totais;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-28 pt-10 md:px-10">
      <div className="flex items-center justify-between border-b border-ecom-text/20 pb-4 text-[8px] uppercase tracking-[0.34em] text-ecom-muted">
        <button onClick={checkout.voltarParaSacola} className="inline-flex items-center gap-2 transition-colors hover:text-ecom-text">
          <ArrowLeft size={12} /> Voltar à sacola
        </button>
        <span>Fechamento · {loja.totalItensCarrinho} {loja.totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
      </div>

      <h1 className="mt-10 font-heading text-4xl text-ecom-text md:text-5xl">Finalizar pedido</h1>

      <div className="mt-12 grid gap-16 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-12">
          <section>
            <TituloBloco numero="01">Seus dados</TituloBloco>
            <div className="mt-5 grid gap-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Campo rotulo="Nome completo *" value={solicitante.nome} onChange={(e) => setSolicitante({ ...solicitante, nome: e.target.value })} placeholder="Seu nome" />
              </div>
              <Campo rotulo="CPF / CNPJ *" value={solicitante.cpfCnpj} onChange={(e) => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} placeholder="000.000.000-00" />
              <Campo rotulo="Telefone" value={solicitante.telefone} onChange={(e) => setSolicitante({ ...solicitante, telefone: e.target.value })} placeholder="(81) 99999-9999" />
            </div>
          </section>

          <section>
            <TituloBloco numero="02">Recebimento</TituloBloco>
            <div className="mt-5 flex gap-8">
              {(['Entrega', 'Retirada'] as const).map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => checkout.setTipoEntrega(tipo)}
                  className={`pb-1 text-[9px] uppercase tracking-[0.28em] transition-colors ${
                    checkout.tipoEntrega === tipo
                      ? 'border-b border-ecom-text text-ecom-text'
                      : 'border-b border-transparent text-ecom-muted hover:text-ecom-text'
                  }`}
                >
                  {tipo}
                </button>
              ))}
            </div>

            {checkout.tipoEntrega === 'Entrega' && (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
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
                  {checkout.buscandoCEP && <Loader2 size={14} className="absolute right-2 top-9 animate-spin text-ecom-muted" />}
                </div>
                <Campo rotulo="Bairro *" value={solicitante.bairro} onChange={(e) => setSolicitante({ ...solicitante, bairro: e.target.value })} placeholder="Bairro" />
                <Campo rotulo="Cidade *" value={solicitante.cidade} onChange={(e) => setSolicitante({ ...solicitante, cidade: e.target.value })} placeholder="Cidade" />
                <Campo rotulo="UF" value={solicitante.estado} onChange={(e) => setSolicitante({ ...solicitante, estado: e.target.value })} placeholder="PE" maxLength={2} />
                {checkout.erroCEP && <p className="sm:col-span-2 text-xs text-red-600">{checkout.erroCEP}</p>}
                <div className="sm:col-span-2"><StatusEntrega /></div>
              </div>
            )}

            {checkout.tipoEntrega === 'Retirada' && (
              <p className="mt-4 text-xs text-ecom-muted">
                Retirada na loja: {loja.config.endereco || 'confirme o endereço com a loja'}.
              </p>
            )}
          </section>

          <section>
            <TituloBloco numero="03">Pagamento</TituloBloco>
            <label className="mt-5 block">
              <span className="block text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Forma de pagamento</span>
              <select
                value={checkout.pagamento}
                onChange={(e) => checkout.setPagamento(e.target.value)}
                className="mt-1.5 w-full border-b border-ecom-text/25 bg-transparent py-2.5 text-sm text-ecom-text outline-none focus:border-ecom-text"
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
                O vencimento do boleto é definido após a análise e a confirmação do pedido.
              </p>
            )}

            {checkout.pagamento === 'Dinheiro' && (
              <div className="mt-4 border-y border-ecom-text/15 py-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-ecom-text">
                  <input type="checkbox" checked={checkout.precisaTroco} onChange={(e) => checkout.setPrecisaTroco(e.target.checked)} className="h-4 w-4" />
                  Vou pagar com troco
                </label>
                {checkout.precisaTroco && (
                  <div className="mt-4">
                    <Campo rotulo="Com quanto vai pagar?" value={checkout.valorEntregue} onChange={(e) => checkout.setValorEntregue(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" />
                    {checkout.cotacao?.troco != null && <p className="mt-2 text-sm text-ecom-text">Levamos {moeda(checkout.cotacao.troco)} de troco</p>}
                    {checkout.cotacao?.trocoErro && <p className="mt-2 text-xs text-red-600">{checkout.cotacao.trocoErro}</p>}
                  </div>
                )}
              </div>
            )}

            <CartaoInline className="mt-5 border-ecom-text/20 bg-transparent" classeCampo="rounded-none border-x-0 border-t-0 bg-transparent px-0" />
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-ecom-text/20 p-6 md:p-7">
            <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Resumo</p>

            <ul className="mt-5 space-y-3 border-b border-ecom-text/15 pb-5">
              {loja.produtosCarrinho.map(({ produto, quantidade }) => (
                <li key={produto.id} className="flex items-baseline justify-between gap-4 text-xs">
                  <span className="min-w-0 truncate text-ecom-muted">{quantidade}× {produto.nome}</span>
                  <span className="shrink-0 text-ecom-text">{moeda(loja.precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5">
              {checkout.cupomAplicado ? (
                <div className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-[0.2em] text-ecom-text">
                  <span className="truncate">Cupom {checkout.cupomAplicado}</span>
                  <button onClick={checkout.removerCupom} className="shrink-0 underline underline-offset-4">Remover</button>
                </div>
              ) : (
                <div className="flex items-center gap-3 border-b border-ecom-text/30 pb-1.5">
                  <input
                    value={checkout.codigoCupom}
                    onChange={(e) => { checkout.setCodigoCupom(e.target.value.toUpperCase()); if (!e.target.value) checkout.removerCupom(); }}
                    placeholder="Código do cupom"
                    aria-label="Código do cupom"
                    className="w-full min-w-0 bg-transparent font-mono text-xs uppercase text-ecom-text outline-none placeholder:text-ecom-muted/60"
                  />
                  <button
                    onClick={checkout.aplicarCupom}
                    disabled={!checkout.codigoCupom.trim() || checkout.aplicandoCupom}
                    className="shrink-0 text-[8px] uppercase tracking-[0.24em] text-ecom-text disabled:opacity-40"
                  >
                    {checkout.aplicandoCupom ? '...' : 'Aplicar'}
                  </button>
                </div>
              )}
              {checkout.erroCupom && <p className="mt-2 text-xs text-red-600">{checkout.erroCupom}</p>}
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Subtotal</dt><dd className="text-ecom-text">{moeda(totais.subtotal)}</dd></div>
              {totais.embalagem > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Embalagem</dt><dd className="text-ecom-text">{moeda(totais.embalagem)}</dd></div>}
              {totais.frete > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Frete</dt><dd className="text-ecom-text">{moeda(totais.frete)}</dd></div>}
              {totais.desconto > 0 && <div className="flex justify-between gap-4"><dt className="text-ecom-muted">Desconto</dt><dd className="text-ecom-text">-{moeda(totais.desconto)}</dd></div>}
              <div className="flex items-baseline justify-between gap-4 border-t border-ecom-text/20 pt-5">
                <dt className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Total</dt>
                <dd className="font-heading text-2xl text-ecom-text">{moeda(checkout.valorTotalComFrete)}</dd>
              </div>
            </dl>

            {totais.provisorio && <p className="mt-2 text-[8px] uppercase tracking-[0.24em] text-ecom-muted">Calculando frete…</p>}
            {checkout.erroCotacao && <p className="mt-2 text-xs text-amber-700">{checkout.erroCotacao}</p>}
            {checkout.cotacao?.avisos?.map((aviso, i) => (
              <p key={i} className="mt-2 text-xs text-amber-700">{aviso}</p>
            ))}

            <button
              onClick={checkout.finalizarPedido}
              disabled={!checkout.podeFinalizar}
              className={`mt-6 flex w-full items-center justify-center gap-3 py-4 text-[9px] uppercase tracking-[0.3em] transition-opacity ${
                checkout.podeFinalizar ? 'bg-ecom-strong text-ecom-strong-foreground hover:opacity-85' : 'cursor-not-allowed bg-ecom-fill text-ecom-muted'
              }`}
            >
              {checkout.enviando ? 'Enviando...' : checkout.freteBloqueado ? 'Informe um CEP válido' : 'Confirmar pedido'}
              {!checkout.enviando && <ArrowRight size={13} />}
            </button>
            <button onClick={checkout.voltarParaSacola} className="mt-4 w-full text-center text-[8px] uppercase tracking-[0.28em] text-ecom-muted underline underline-offset-4 hover:text-ecom-text">
              Revisar sacola
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
