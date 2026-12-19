import { useState, type ReactNode } from 'react';
import { CalendarDays, ChevronRight, KeyRound, Loader2, LogOut, Mail, MapPin, Minus, Phone, Plus, ShoppingBag, Star, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { STATUS_PEDIDO_LABEL } from '../../../constants/statusPedido';
import { moeda, PaineisTemaProvider, useLoja } from '../comum';

interface PainelProps {
  aberto: boolean;
  onFechar: () => void;
}

/** Dono do estado dos painéis do tema Pop. */
export function Paineis({ children }: { children: ReactNode }) {
  const [contaAberta, setContaAberta] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  return (
    <PaineisTemaProvider value={{ abrirConta: () => setContaAberta(true), abrirFiltros: () => setFiltrosAbertos(true) }}>
      {children}
      <ContaPainel aberto={contaAberta} onFechar={() => setContaAberta(false)} />
      <FiltrosPainel aberto={filtrosAbertos} onFechar={() => setFiltrosAbertos(false)} />
    </PaineisTemaProvider>
  );
}

/** Conta do cliente no Pop: adesivos, contornos grossos e blocos arredondados. */
export function ContaPainel({ aberto, onFechar }: PainelProps) {
  const {
    acessado, cpfAcesso, setCpfAcesso, mascararDocumento, acessarConta, sairConta,
    buscandoAcesso, erroAcesso, clienteAcesso, pedidosAcesso, pedidoAberto, setPedidoAberto,
  } = useLoja();

  if (!aberto) return null;

  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  const endereco = clienteAcesso
    ? [clienteAcesso.logradouro, clienteAcesso.numero, clienteAcesso.bairro, clienteAcesso.cidade, clienteAcesso.estado].filter(Boolean).join(', ')
    : '';

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l-2 border-ecom-text bg-ecom-bg">
        <header className="flex items-center justify-between border-b-2 border-ecom-text bg-ecom-secondary px-5 py-4 text-ecom-secondary-foreground">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 -rotate-6 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text"><Star size={16} fill="currentColor" /></span>
            <div>
              <p className="text-[8px] font-black uppercase tracking-[0.28em] opacity-70">Sua área</p>
              <h2 className="font-heading text-2xl font-black uppercase leading-none">Minha conta</h2>
            </div>
          </div>
          <button onClick={onFechar} aria-label="Fechar conta" className="rounded-full border-2 border-ecom-text bg-ecom-bg p-1.5 text-ecom-text"><X size={18} strokeWidth={3} /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {!acessado ? (
            <div>
              <div className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[4px_4px_0_0_var(--color-ecom-text)]">
                <p className="text-sm font-semibold text-ecom-text">
                  Entre com seu CPF ou CNPJ para ver seus dados e pedidos.
                </p>
                <input
                  value={cpfAcesso}
                  onChange={(e) => setCpfAcesso(mascararDocumento(e.target.value))}
                  onKeyDown={(e) => { if (e.key === 'Enter') acessarConta(); }}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  className="mt-4 w-full rounded-full border-2 border-ecom-text bg-ecom-bg px-4 py-3 text-base font-bold text-ecom-text outline-none placeholder:text-ecom-muted"
                />
                {erroAcesso && <p className="mt-3 rounded-xl border-2 border-red-500 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{erroAcesso}</p>}
                <button
                  onClick={acessarConta}
                  disabled={buscandoAcesso}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border-2 border-ecom-strong bg-ecom-strong py-3.5 text-[11px] font-black uppercase tracking-wider text-ecom-strong-foreground shadow-[3px_3px_0_0_var(--color-ecom-secondary)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-50"
                >
                  {buscandoAcesso ? <><Loader2 size={14} className="animate-spin" /> Consultando</> : <><KeyRound size={14} /> Acessar</>}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[4px_4px_0_0_var(--color-ecom-text)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg font-black uppercase leading-tight text-ecom-text">
                      {clienteAcesso?.nomeFantasia || clienteAcesso?.razaoSocialNome || 'Conta do cliente'}
                    </p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-ecom-muted">{clienteAcesso?.cpfCnpj || cpfAcesso}</p>
                  </div>
                  <button onClick={sairConta} className="flex shrink-0 items-center gap-1 rounded-full border-2 border-ecom-text bg-ecom-bg px-2.5 py-1 text-[9px] font-black uppercase text-ecom-text">
                    <LogOut size={11} /> Sair
                  </button>
                </div>
                {(clienteAcesso?.telefone || clienteAcesso?.email) && (
                  <div className="mt-3 space-y-1 text-xs font-semibold text-ecom-muted">
                    {clienteAcesso?.telefone && <p className="flex items-center gap-2"><Phone size={12} /> {clienteAcesso.telefone}</p>}
                    {clienteAcesso?.email && <p className="flex items-center gap-2 truncate"><Mail size={12} /> {clienteAcesso.email}</p>}
                  </div>
                )}
                {endereco && <p className="mt-2 flex items-start gap-2 text-xs font-semibold text-ecom-muted"><MapPin size={12} className="mt-0.5 shrink-0" /> {endereco}</p>}
              </div>

              <p className="mt-6 text-[10px] font-black uppercase tracking-[0.2em] text-ecom-text">
                Meus pedidos <span className="ml-1 rounded-full bg-ecom-secondary px-2 py-0.5 text-[9px] text-ecom-secondary-foreground">{pedidosAcesso.length}</span>
              </p>
              {pedidosAcesso.length === 0 ? (
                <p className="mt-3 rounded-2xl border-2 border-dashed border-ecom-text/30 px-5 py-8 text-center text-xs font-semibold text-ecom-muted">Nenhum pedido encontrado.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {pedidosAcesso.map((p) => (
                    <div key={p.id} className="overflow-hidden rounded-2xl border-2 border-ecom-text bg-ecom-card">
                      <button onClick={() => setPedidoAberto(pedidoAberto === p.id ? null : p.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                        <div className="min-w-0">
                          <p className="text-xs font-black uppercase text-ecom-text">Pedido #{p.id}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-[9px] font-bold uppercase text-ecom-muted"><CalendarDays size={10} /> {data(p.dataCriacao)} · {p.tipoEntrega}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full border border-ecom-text px-2 py-0.5 text-[8px] font-black uppercase">{STATUS_PEDIDO_LABEL[p.status] ?? p.status}</span>
                          <ChevronRight size={14} className={`transition-transform ${pedidoAberto === p.id ? 'rotate-90' : ''}`} />
                        </div>
                      </button>
                      {pedidoAberto === p.id && (
                        <div className="border-t-2 border-dashed border-ecom-border px-4 py-3">
                          {p.itens.map((i) => (
                            <div key={i.id} className="flex justify-between gap-3 py-0.5 text-xs font-semibold">
                              <span className="truncate text-ecom-muted">{i.quantidade}x {i.produto?.nome ?? `Produto #${i.produtoId}`}</span>
                              <span className="shrink-0">{moeda((i.precoUnitario || 0) * i.quantidade)}</span>
                            </div>
                          ))}
                          {p.pagamento && <p className="mt-2 text-[10px] font-semibold text-ecom-muted">Pagamento: {p.pagamento}</p>}
                          <div className="mt-2 flex justify-between border-t border-ecom-border pt-2 text-xs font-black">
                            <span className="text-ecom-muted">Total</span>
                            <span>{moeda(p.valorFinal || p.valorTotal)}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Sacola lateral do Pop: adesivos, contornos e sombra deslocada. */
export function CarrinhoDrawer() {
  const {
    carrinhoDrawerAberto, fecharCarrinho, produtosCarrinho, setQtdCarrinho,
    precoComPromoProduto, valorTotalCarrinho, totalItensCarrinho, pesoTotalCarrinho, finalizarCompra,
  } = useLoja();

  if (!carrinhoDrawerAberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={fecharCarrinho} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l-2 border-ecom-text bg-ecom-bg">
        <header className="flex items-center justify-between border-b-2 border-ecom-text bg-ecom-secondary px-5 py-4 text-ecom-secondary-foreground">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 -rotate-6 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text"><ShoppingBag size={16} /></span>
            <h2 className="font-heading text-2xl font-black uppercase leading-none">Sua sacola <span className="text-base">({totalItensCarrinho})</span></h2>
          </div>
          <button onClick={fecharCarrinho} aria-label="Fechar sacola" className="rounded-full border-2 border-ecom-text bg-ecom-bg p-1.5 text-ecom-text"><X size={18} strokeWidth={3} /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {produtosCarrinho.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-ecom-text/30 px-5 py-14 text-center">
              <ShoppingBag size={26} className="mx-auto text-ecom-muted" />
              <p className="mt-3 font-heading text-xl font-black uppercase text-ecom-text">Sacola vazia</p>
              <p className="mt-1 text-xs font-semibold text-ecom-muted">Dê uma olhada no catálogo.</p>
              <button onClick={fecharCarrinho} className="mt-5 rounded-full border-2 border-ecom-text bg-ecom-bg px-5 py-2 text-[10px] font-black uppercase">Ver produtos</button>
            </div>
          ) : (
            <div className="space-y-3">
              {produtosCarrinho.map(({ produto, quantidade }) => (
                <div key={produto.id} className="flex gap-3 rounded-2xl border-2 border-ecom-text bg-ecom-card p-3 shadow-[3px_3px_0_0_var(--color-ecom-text)]">
                  <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-ecom-border bg-ecom-surface">
                    {produtoImagemUrl(produto) ? (
                      <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-[7px] font-black uppercase text-ecom-muted">Sem foto</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {produto.marca?.nome && <p className="truncate text-[8px] font-black uppercase tracking-[0.18em] text-ecom-muted">{produto.marca.nome}</p>}
                    <p className="truncate text-xs font-black uppercase text-ecom-text">{produto.nome}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-1.5 py-0.5">
                        <button onClick={() => setQtdCarrinho(produto.id, quantidade - 1)} aria-label="Diminuir" className="flex h-5 w-5 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground"><Minus size={10} strokeWidth={3} /></button>
                        <span className="text-[11px] font-black">{quantidade}</span>
                        <button onClick={() => setQtdCarrinho(produto.id, quantidade + 1)} aria-label="Aumentar" className="flex h-5 w-5 items-center justify-center rounded-full bg-ecom-secondary text-ecom-secondary-foreground"><Plus size={10} strokeWidth={3} /></button>
                      </div>
                      <span className="text-xs font-black">{moeda(precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {produtosCarrinho.length > 0 && (
          <footer className="border-t-2 border-ecom-text p-4">
            <div className="flex items-center justify-between text-[9px] font-black uppercase text-ecom-muted">
              <span>Peso</span>
              <span>{pesoTotalCarrinho.toFixed(2)} kg</span>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-full bg-ecom-strong px-4 py-2 text-ecom-strong-foreground">
              <span className="text-[9px] font-black uppercase">Total</span>
              <span className="text-lg font-black leading-none">{moeda(valorTotalCarrinho)}</span>
            </div>
            <button onClick={finalizarCompra} className="mt-3 w-full rounded-full border-2 border-ecom-text bg-ecom-secondary py-3.5 text-[11px] font-black uppercase tracking-wider text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
              Finalizar pedido
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

/** Filtros do Pop: adesivos de departamento e marca com contorno grosso. */
export function FiltrosPainel({ aberto, onFechar }: PainelProps) {
  const {
    departamentos, marcas, departamentoFiltrado, marcaFiltradaId,
    aplicarFiltroDepartamento, aplicarFiltroMarca, aplicarFiltroCategoria, qtdFiltrosAtivos,
  } = useLoja();

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l-2 border-ecom-text bg-ecom-bg">
        <header className="flex items-center justify-between border-b-2 border-ecom-text bg-ecom-secondary px-5 py-4 text-ecom-secondary-foreground">
          <h2 className="-rotate-1 font-heading text-2xl font-black uppercase">Categorias</h2>
          <button onClick={onFechar} aria-label="Fechar filtros" className="rounded-full border-2 border-ecom-text bg-ecom-bg p-1.5 text-ecom-text"><X size={18} strokeWidth={3} /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-ecom-text">Departamentos</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {departamentos.filter((d) => d.id !== 0).map((d, i) => (
              <button
                key={d.id}
                onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)}
                className={`rounded-full border-2 border-ecom-text px-3.5 py-1.5 text-[10px] font-black uppercase shadow-[2px_2px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none ${departamentoFiltrado === d.id ? 'bg-ecom-strong text-ecom-strong-foreground' : i % 3 === 1 ? 'bg-ecom-secondary text-ecom-secondary-foreground' : 'bg-ecom-card text-ecom-text'}`}
              >
                {d.nome}
              </button>
            ))}
          </div>

          {marcas.length > 0 && (
            <>
              <p className="mt-8 text-[10px] font-black uppercase tracking-[0.2em] text-ecom-text">Marcas</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {marcas.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)}
                    className={`rounded-full border-2 border-ecom-text px-3.5 py-1.5 text-[10px] font-black uppercase transition-colors ${marcaFiltradaId === m.id ? 'bg-ecom-strong text-ecom-strong-foreground' : 'bg-ecom-card text-ecom-text'}`}
                  >
                    {m.nome}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <footer className="flex gap-2 border-t-2 border-ecom-text p-4">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className="flex-1 rounded-full border-2 border-ecom-text bg-ecom-bg py-2.5 text-[10px] font-black uppercase"
          >
            Limpar
          </button>
          <button onClick={onFechar} className="flex-1 rounded-full border-2 border-ecom-text bg-ecom-secondary py-2.5 text-[10px] font-black uppercase text-ecom-secondary-foreground shadow-[2px_2px_0_0_var(--color-ecom-text)]">
            Ver {qtdFiltrosAtivos > 0 ? `(${qtdFiltrosAtivos})` : 'tudo'}
          </button>
        </footer>
      </aside>
    </div>
  );
}
