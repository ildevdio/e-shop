import type { InputHTMLAttributes } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Star } from 'lucide-react';
import { CartaoInline } from '../cartaoInline';
import { moeda, useLoja } from '../comum';

/**
 * Fechamento de venda do Pop: bloco impresso, contorno grosso e adesivo.
 *
 * O formulário é só a cara do checkout - cotação, cupom, frete, troco e
 * cartão continuam vindo do contrato compartilhado.
 */

function Campo({ rotulo, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[9px] font-black uppercase tracking-wider text-ecom-muted">{rotulo}</span>
      <input
        {...props}
        className={`w-full rounded-xl border-2 border-ecom-text bg-ecom-card px-3 py-2.5 text-sm font-medium text-ecom-text outline-none transition-shadow placeholder:text-ecom-muted/70 focus:shadow-[3px_3px_0_0_var(--color-ecom-text)] ${className}`}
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
    <div className={`mt-3 flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-xs ${
      freteBloqueado ? 'border-red-400 bg-red-50 text-red-800' : ok ? 'border-ecom-strong bg-ecom-surface text-ecom-text' : 'border-amber-400 bg-amber-50 text-amber-800'
    }`}>
      <div className="min-w-0">
        <p className="font-black uppercase">{freteBloqueado ? 'Frete não calculado' : ok ? 'Entrega disponível' : 'Frete indisponível'}</p>
        <p className="mt-0.5 font-medium opacity-80">
          {cotacao?.regiaoFreteNome
            ? `Região ${cotacao.regiaoFreteNome}`
            : cotacao?.distanciaKm
              ? `~${cotacao.distanciaKm.toLocaleString('pt-BR')} km`
              : cotacao?.mensagemFrete ?? 'Confira o CEP.'}
        </p>
      </div>
      <span className="shrink-0 text-sm font-black">{carregandoCotacao ? '…' : freteBloqueado ? '—' : moeda(cotacao?.valorFrete ?? 0)}</span>
    </div>
  );
}

function TituloBloco({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="inline-block -rotate-1 rounded-full border-2 border-ecom-text bg-ecom-bg px-3 py-1 text-[10px] font-black uppercase tracking-wider text-ecom-text">
      {children}
    </h2>
  );
}

export function CheckoutPagina() {
  const loja = useLoja();
  const { checkout } = loja;
  const { solicitante, setSolicitante } = checkout;

  if (checkout.pedidoCriado) {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col items-center px-4 py-24 text-center md:px-8">
        <span className="inline-block rotate-2 rounded-full border-2 border-ecom-text bg-ecom-secondary px-5 py-2 text-xs font-black uppercase text-ecom-secondary-foreground shadow-[4px_4px_0_0_var(--color-ecom-text)]">
          Pedido enviado
        </span>
        <h1 className="mt-6 font-heading text-4xl font-black uppercase leading-none text-ecom-text sm:text-5xl">Tudo certo!</h1>
        <p className="mt-4 max-w-md text-sm font-medium text-ecom-muted">
          Recebemos seu pedido. A loja entra em contato para confirmar.
        </p>
        <button
          onClick={checkout.concluirPedido}
          className="mt-8 inline-flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-6 py-3 text-[11px] font-black uppercase text-ecom-text shadow-[3px_3px_0_0_var(--color-ecom-text)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          Voltar à loja <ArrowRight size={14} />
        </button>
      </div>
    );
  }

  if (loja.produtosCarrinho.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col items-center px-4 py-24 text-center md:px-8">
        <h1 className="font-heading text-4xl font-black uppercase text-ecom-text">Sacola vazia</h1>
        <p className="mt-3 text-sm font-medium text-ecom-muted">Escolha produtos antes de fechar o pedido.</p>
        <button onClick={() => loja.setVista('catalogo')} className="mt-8 rounded-full border-2 border-ecom-text bg-ecom-bg px-6 py-3 text-[11px] font-black uppercase shadow-[3px_3px_0_0_var(--color-ecom-text)]">
          Ver produtos
        </button>
      </div>
    );
  }

  const totais = checkout.totais;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-24 pt-8 md:px-8">
      <button onClick={checkout.voltarParaSacola} className="inline-flex items-center gap-2 text-[10px] font-black uppercase text-ecom-muted hover:text-ecom-text">
        <ArrowLeft size={13} /> Voltar à sacola
      </button>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-block -rotate-2 rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 py-1 text-[9px] font-black uppercase text-ecom-secondary-foreground">
            Último passo
          </span>
          <h1 className="mt-3 font-heading text-4xl font-black uppercase leading-none text-ecom-text sm:text-5xl">
            Fechar pedido
          </h1>
        </div>
        <span className="rounded-full border-2 border-ecom-text px-3 py-1 text-[9px] font-black uppercase text-ecom-text">
          {loja.totalItensCarrinho} {loja.totalItensCarrinho === 1 ? 'item' : 'itens'}
        </span>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-8">
          <section className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[4px_4px_0_0_var(--color-ecom-text)] sm:p-5">
            <TituloBloco>1 · Seus dados</TituloBloco>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Campo rotulo="Nome completo *" value={solicitante.nome} onChange={(e) => setSolicitante({ ...solicitante, nome: e.target.value })} placeholder="Seu nome" /></div>
              <Campo rotulo="CPF / CNPJ *" value={solicitante.cpfCnpj} onChange={(e) => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} placeholder="000.000.000-00" />
              <Campo rotulo="Telefone" value={solicitante.telefone} onChange={(e) => setSolicitante({ ...solicitante, telefone: e.target.value })} placeholder="(81) 99999-9999" />
            </div>
          </section>

          <section className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[4px_4px_0_0_var(--color-ecom-text)] sm:p-5">
            <TituloBloco>2 · Recebimento</TituloBloco>
            <div className="mt-4 flex gap-2">
              {(['Entrega', 'Retirada'] as const).map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => checkout.setTipoEntrega(tipo)}
                  className={`flex-1 rounded-full border-2 border-ecom-text py-2.5 text-[10px] font-black uppercase transition-all ${
                    checkout.tipoEntrega === tipo
                      ? 'bg-ecom-strong text-ecom-strong-foreground shadow-[2px_2px_0_0_var(--color-ecom-text)]'
                      : 'bg-ecom-bg text-ecom-text hover:bg-ecom-surface'
                  }`}
                >
                  {tipo}
                </button>
              ))}
            </div>

            {checkout.tipoEntrega === 'Entrega' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><Campo rotulo="Endereço *" value={solicitante.logradouro} onChange={(e) => setSolicitante({ ...solicitante, logradouro: e.target.value })} placeholder="Rua, avenida..." /></div>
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
                  {checkout.buscandoCEP && <Loader2 size={15} className="absolute right-3 top-9 animate-spin" />}
                </div>
                <Campo rotulo="Bairro *" value={solicitante.bairro} onChange={(e) => setSolicitante({ ...solicitante, bairro: e.target.value })} placeholder="Bairro" />
                <Campo rotulo="Cidade *" value={solicitante.cidade} onChange={(e) => setSolicitante({ ...solicitante, cidade: e.target.value })} placeholder="Cidade" />
                <Campo rotulo="UF" value={solicitante.estado} onChange={(e) => setSolicitante({ ...solicitante, estado: e.target.value })} placeholder="PE" maxLength={2} />
                {checkout.erroCEP && <p className="sm:col-span-2 text-xs font-bold text-red-600">{checkout.erroCEP}</p>}
                <div className="sm:col-span-2"><StatusEntrega /></div>
              </div>
            )}

            {checkout.tipoEntrega === 'Retirada' && (
              <p className="mt-3 rounded-xl border-2 border-ecom-text bg-ecom-surface px-4 py-3 text-xs font-bold text-ecom-text">
                Retirada na loja: {loja.config.endereco || 'confirme o endereço com a loja'}.
              </p>
            )}
          </section>

          <section className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[4px_4px_0_0_var(--color-ecom-text)] sm:p-5">
            <TituloBloco>3 · Pagamento</TituloBloco>
            <label className="mt-4 block">
              <span className="mb-1 block text-[9px] font-black uppercase tracking-wider text-ecom-muted">Forma de pagamento</span>
              <select
                value={checkout.pagamento}
                onChange={(e) => checkout.setPagamento(e.target.value)}
                className="w-full rounded-xl border-2 border-ecom-text bg-ecom-card px-3 py-2.5 text-sm font-medium text-ecom-text outline-none"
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
              <p className="mt-2 text-xs font-medium text-ecom-muted">
                O vencimento é definido após a análise e a confirmação do pedido.
              </p>
            )}

            {checkout.pagamento === 'Dinheiro' && (
              <div className="mt-3 rounded-xl border-2 border-ecom-text p-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ecom-text">
                  <input type="checkbox" checked={checkout.precisaTroco} onChange={(e) => checkout.setPrecisaTroco(e.target.checked)} className="h-4 w-4" />
                  Vou pagar com troco
                </label>
                {checkout.precisaTroco && (
                  <div className="mt-3">
                    <Campo rotulo="Com quanto vai pagar?" value={checkout.valorEntregue} onChange={(e) => checkout.setValorEntregue(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" />
                    {checkout.cotacao?.troco != null && <p className="mt-2 text-sm font-black text-ecom-strong">Levamos {moeda(checkout.cotacao.troco)} de troco</p>}
                    {checkout.cotacao?.trocoErro && <p className="mt-2 text-sm font-bold text-red-600">{checkout.cotacao.trocoErro}</p>}
                  </div>
                )}
              </div>
            )}

            <CartaoInline className="mt-4 border-2 border-ecom-text" classeCampo="rounded-xl" />
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-5 shadow-[6px_6px_0_0_var(--color-ecom-text)]">
            <h2 className="flex items-center gap-2 font-heading text-2xl font-black uppercase text-ecom-text">
              Resumo <Star size={16} fill="currentColor" className="text-ecom-secondary" />
            </h2>

            <ul className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {loja.produtosCarrinho.map(({ produto, quantidade }) => (
                <li key={produto.id} className="flex items-center justify-between gap-3 text-xs font-bold">
                  <span className="min-w-0 truncate text-ecom-text">{quantidade}× {produto.nome}</span>
                  <span className="shrink-0 text-ecom-text">{moeda(loja.precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t-2 border-ecom-text pt-4">
              {checkout.cupomAplicado ? (
                <div className="flex items-center justify-between gap-2 rounded-full border-2 border-ecom-text px-3 py-1.5 text-[10px] font-black uppercase">
                  <span className="truncate">Cupom {checkout.cupomAplicado}</span>
                  <button onClick={checkout.removerCupom} className="shrink-0 underline">Remover</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={checkout.codigoCupom}
                    onChange={(e) => { checkout.setCodigoCupom(e.target.value.toUpperCase()); if (!e.target.value) checkout.removerCupom(); }}
                    placeholder="CUPOM"
                    aria-label="Código do cupom"
                    className="min-w-0 flex-1 rounded-full border-2 border-ecom-text bg-ecom-bg px-4 py-2 font-mono text-xs uppercase outline-none"
                  />
                  <button
                    onClick={checkout.aplicarCupom}
                    disabled={!checkout.codigoCupom.trim() || checkout.aplicandoCupom}
                    className="shrink-0 rounded-full border-2 border-ecom-text bg-ecom-secondary px-4 py-2 text-[10px] font-black uppercase text-ecom-secondary-foreground disabled:opacity-40"
                  >
                    {checkout.aplicandoCupom ? '...' : 'Aplicar'}
                  </button>
                </div>
              )}
              {checkout.erroCupom && <p className="mt-2 text-xs font-bold text-red-600">{checkout.erroCupom}</p>}
            </div>

            <dl className="mt-4 space-y-2 border-t-2 border-ecom-text pt-4 text-sm">
              <div className="flex justify-between gap-4"><dt className="font-bold uppercase text-ecom-muted">Subtotal</dt><dd className="font-black text-ecom-text">{moeda(totais.subtotal)}</dd></div>
              {totais.embalagem > 0 && <div className="flex justify-between gap-4"><dt className="font-bold uppercase text-ecom-muted">Embalagem</dt><dd className="font-black text-ecom-text">{moeda(totais.embalagem)}</dd></div>}
              {totais.frete > 0 && <div className="flex justify-between gap-4"><dt className="font-bold uppercase text-ecom-muted">Frete</dt><dd className="font-black text-ecom-text">{moeda(totais.frete)}</dd></div>}
              {totais.desconto > 0 && <div className="flex justify-between gap-4"><dt className="font-bold uppercase text-ecom-muted">Desconto</dt><dd className="font-black text-ecom-strong">-{moeda(totais.desconto)}</dd></div>}
              <div className="flex items-baseline justify-between gap-4 border-t-2 border-ecom-text pt-3">
                <dt className="text-[10px] font-black uppercase text-ecom-muted">Total</dt>
                <dd className="text-2xl font-black text-ecom-text">{moeda(checkout.valorTotalComFrete)}</dd>
              </div>
            </dl>

            {totais.provisorio && <p className="mt-2 text-[10px] font-bold uppercase text-ecom-muted">Calculando frete…</p>}
            {checkout.erroCotacao && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{checkout.erroCotacao}</p>}
            {checkout.cotacao?.avisos?.map((aviso, i) => (
              <p key={i} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{aviso}</p>
            ))}

            <button
              onClick={checkout.finalizarPedido}
              disabled={!checkout.podeFinalizar}
              className={`mt-5 flex w-full items-center justify-center gap-2 rounded-full border-2 border-ecom-text py-4 text-xs font-black uppercase transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none ${
                checkout.podeFinalizar
                  ? 'bg-ecom-secondary text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)]'
                  : 'cursor-not-allowed bg-ecom-fill text-ecom-muted'
              }`}
            >
              {checkout.enviando ? 'Enviando...' : checkout.freteBloqueado ? 'Informe um CEP válido' : 'Confirmar pedido'}
              {!checkout.enviando && <ArrowRight size={15} />}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
