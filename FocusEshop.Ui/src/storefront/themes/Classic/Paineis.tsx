import { useState, type ReactNode } from 'react';
import { CalendarDays, Check, ChevronRight, KeyRound, Loader2, LogOut, Mail, MapPin, Minus, Phone, Plus, ShoppingBag, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { STATUS_PEDIDO_LABEL } from '../../../constants/statusPedido';
import { moeda, PaineisTemaProvider, useLoja } from '../comum';

interface PainelProps {
  aberto: boolean;
  onFechar: () => void;
}

/** Dono do estado dos painéis do tema: cabeçalho e rodapé abrem o mesmo. */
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

/** Conta do cliente no Classic: ficha limpa, documentos em destaque, pedidos em lista. */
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
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-ecom-bg shadow-2xl">
        <header className="flex items-center justify-between border-b border-ecom-border px-6 py-5">
          <div>
            <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Área do cliente</p>
            <h2 className="mt-1 font-heading text-2xl text-ecom-text">Minha conta</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar conta" className="text-ecom-muted hover:text-ecom-text"><X size={20} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-7">
          {!acessado ? (
            <div>
              <p className="text-sm leading-relaxed text-ecom-muted">
                Informe seu CPF ou CNPJ para consultar seus dados e acompanhar seus pedidos.
              </p>
              <label className="mt-8 block">
                <span className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">CPF ou CNPJ</span>
                <input
                  value={cpfAcesso}
                  onChange={(e) => setCpfAcesso(mascararDocumento(e.target.value))}
                  onKeyDown={(e) => { if (e.key === 'Enter') acessarConta(); }}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  className="mt-1 w-full border-b border-ecom-text/30 bg-transparent py-2.5 text-lg text-ecom-text outline-none placeholder:text-ecom-muted/60 focus:border-ecom-text"
                />
              </label>
              {erroAcesso && <p className="mt-3 text-xs text-red-600">{erroAcesso}</p>}
              <button
                onClick={acessarConta}
                disabled={buscandoAcesso}
                className="mt-6 flex w-full items-center justify-center gap-2 bg-ecom-strong py-3.5 text-[9px] uppercase tracking-[0.28em] text-ecom-strong-foreground transition-opacity hover:opacity-85 disabled:opacity-50"
              >
                {buscandoAcesso ? <><Loader2 size={13} className="animate-spin" /> Consultando</> : <><KeyRound size={13} /> Acessar</>}
              </button>
            </div>
          ) : (
            <div>
              <div className="border border-ecom-border bg-ecom-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg text-ecom-text">
                      {clienteAcesso?.nomeFantasia || clienteAcesso?.razaoSocialNome || 'Conta do cliente'}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-ecom-muted">{clienteAcesso?.cpfCnpj || cpfAcesso}</p>
                  </div>
                  <button onClick={sairConta} className="flex shrink-0 items-center gap-1.5 text-[9px] uppercase tracking-[0.18em] text-ecom-muted hover:text-ecom-text">
                    <LogOut size={12} /> Sair
                  </button>
                </div>
                {(clienteAcesso?.telefone || clienteAcesso?.email) && (
                  <div className="mt-4 space-y-1.5 text-xs text-ecom-muted">
                    {clienteAcesso?.telefone && <p className="flex items-center gap-2"><Phone size={12} /> {clienteAcesso.telefone}</p>}
                    {clienteAcesso?.email && <p className="flex items-center gap-2 truncate"><Mail size={12} /> {clienteAcesso.email}</p>}
                  </div>
                )}
                {endereco && <p className="mt-3 flex items-start gap-2 text-xs text-ecom-muted"><MapPin size={12} className="mt-0.5 shrink-0" /> {endereco}</p>}
              </div>

              <div className="mt-8 flex items-center justify-between">
                <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Meus pedidos</p>
                <span className="text-[10px] text-ecom-muted">{pedidosAcesso.length}</span>
              </div>
              {pedidosAcesso.length === 0 ? (
                <p className="mt-3 border border-dashed border-ecom-border px-5 py-8 text-center text-xs text-ecom-muted">Nenhum pedido encontrado.</p>
              ) : (
                <ul className="mt-2 divide-y divide-ecom-border border-y border-ecom-border">
                  {pedidosAcesso.map((p) => (
                    <li key={p.id}>
                      <button onClick={() => setPedidoAberto(pedidoAberto === p.id ? null : p.id)} className="flex w-full items-center justify-between gap-3 py-4 text-left">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-[0.14em] text-ecom-text">Pedido #{p.id}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-[10px] text-ecom-muted"><CalendarDays size={11} /> {data(p.dataCriacao)} · {p.tipoEntrega}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-[8px] uppercase tracking-[0.16em] text-ecom-muted">{STATUS_PEDIDO_LABEL[p.status] ?? p.status}</span>
                          <ChevronRight size={13} className={`text-ecom-muted transition-transform ${pedidoAberto === p.id ? 'rotate-90' : ''}`} />
                        </div>
                      </button>
                      {pedidoAberto === p.id && (
                        <div className="pb-4">
                          {p.itens.map((i) => (
                            <div key={i.id} className="flex justify-between gap-3 py-1 text-xs">
                              <span className="truncate text-ecom-muted">{i.quantidade}x {i.produto?.nome ?? `Produto #${i.produtoId}`}</span>
                              <span className="shrink-0 text-ecom-text">{moeda((i.precoUnitario || 0) * i.quantidade)}</span>
                            </div>
                          ))}
                          {p.pagamento && <p className="mt-2 text-[10px] text-ecom-muted">Pagamento: {p.pagamento}</p>}
                          <div className="mt-2 flex justify-between border-t border-ecom-border pt-2 text-xs">
                            <span className="text-ecom-muted">Total</span>
                            <span className="font-semibold text-ecom-text">{moeda(p.valorFinal || p.valorTotal)}</span>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Sacola lateral do Classic: linhas de fio fino e tipografia serifada. */
export function CarrinhoDrawer() {
  const {
    carrinhoDrawerAberto, fecharCarrinho, produtosCarrinho, setQtdCarrinho,
    precoComPromoProduto, valorTotalCarrinho, totalItensCarrinho, pesoTotalCarrinho, finalizarCompra,
  } = useLoja();

  if (!carrinhoDrawerAberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={fecharCarrinho} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-ecom-bg shadow-2xl">
        <header className="flex items-center justify-between border-b border-ecom-border px-6 py-5">
          <div>
            <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Seleção</p>
            <h2 className="mt-1 font-heading text-2xl text-ecom-text">Sua sacola <span className="text-base text-ecom-muted">({totalItensCarrinho})</span></h2>
          </div>
          <button onClick={fecharCarrinho} aria-label="Fechar sacola" className="text-ecom-muted hover:text-ecom-text"><X size={20} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6">
          {produtosCarrinho.length === 0 ? (
            <div className="py-20 text-center">
              <ShoppingBag size={26} strokeWidth={1.2} className="mx-auto text-ecom-muted" />
              <p className="mt-4 font-heading text-xl text-ecom-text">Sua sacola está vazia</p>
              <p className="mt-1 text-xs text-ecom-muted">Explore o catálogo e escolha suas peças.</p>
              <button onClick={fecharCarrinho} className="mt-6 border border-ecom-text px-6 py-3 text-[9px] uppercase tracking-[0.26em] hover:bg-ecom-strong hover:text-ecom-strong-foreground">Ver produtos</button>
            </div>
          ) : (
            <ul>
              {produtosCarrinho.map(({ produto, quantidade }) => (
                <li key={produto.id} className="flex gap-4 border-b border-ecom-border py-5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-ecom-surface">
                    {produtoImagemUrl(produto) ? (
                      <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-[7px] uppercase tracking-widest text-ecom-muted">Sem foto</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {produto.marca?.nome && <p className="text-[8px] uppercase tracking-[0.24em] text-ecom-muted">{produto.marca.nome}</p>}
                    <p className="truncate font-heading text-sm text-ecom-text">{produto.nome}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 border border-ecom-border px-2 py-1">
                        <button onClick={() => setQtdCarrinho(produto.id, quantidade - 1)} aria-label="Diminuir"><Minus size={11} /></button>
                        <span className="text-xs">{quantidade}</span>
                        <button onClick={() => setQtdCarrinho(produto.id, quantidade + 1)} aria-label="Aumentar"><Plus size={11} /></button>
                      </div>
                      <span className="text-sm text-ecom-text">{moeda(precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {produtosCarrinho.length > 0 && (
          <footer className="border-t border-ecom-border px-6 py-5">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.2em] text-ecom-muted">
              <span>Peso total</span>
              <span>{pesoTotalCarrinho.toFixed(2)} kg</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-[9px] uppercase tracking-[0.2em] text-ecom-muted">Subtotal</span>
              <span className="font-heading text-xl text-ecom-text">{moeda(valorTotalCarrinho)}</span>
            </div>
            <button onClick={finalizarCompra} className="mt-4 w-full bg-ecom-strong py-4 text-[9px] uppercase tracking-[0.3em] text-ecom-strong-foreground hover:opacity-90">
              Finalizar pedido
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

/** Filtros do Classic: lista de departamentos em fios e marcas em etiquetas. */
export function FiltrosPainel({ aberto, onFechar }: PainelProps) {
  const {
    departamentos, marcas, departamentoFiltrado, marcaFiltradaId,
    aplicarFiltroDepartamento, aplicarFiltroMarca, aplicarFiltroCategoria, qtdFiltrosAtivos,
  } = useLoja();

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col bg-ecom-bg shadow-2xl">
        <header className="flex items-center justify-between border-b border-ecom-border px-6 py-5">
          <div>
            <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Navegar</p>
            <h2 className="mt-1 font-heading text-2xl text-ecom-text">Categorias</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar filtros" className="text-ecom-muted hover:text-ecom-text"><X size={20} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Departamentos</p>
          <ul className="mt-2 divide-y divide-ecom-border">
            {departamentos.filter((d) => d.id !== 0).map((d) => (
              <li key={d.id}>
                <button
                  onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)}
                  className={`flex w-full items-center justify-between py-3 text-left text-sm ${departamentoFiltrado === d.id ? 'text-ecom-text' : 'text-ecom-muted hover:text-ecom-text'}`}
                >
                  {d.nome}
                  {departamentoFiltrado === d.id && <Check size={13} />}
                </button>
              </li>
            ))}
          </ul>

          {marcas.length > 0 && (
            <>
              <p className="mt-8 text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Marcas</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {marcas.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)}
                    className={`border px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] transition-colors ${marcaFiltradaId === m.id ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground' : 'border-ecom-border text-ecom-text hover:border-ecom-text'}`}
                  >
                    {m.nome}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <footer className="flex gap-2 border-t border-ecom-border p-5">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className="flex-1 border border-ecom-border py-3 text-[9px] uppercase tracking-[0.22em] text-ecom-text"
          >
            Limpar
          </button>
          <button onClick={onFechar} className="flex-1 bg-ecom-strong py-3 text-[9px] uppercase tracking-[0.22em] text-ecom-strong-foreground">
            Ver resultados{qtdFiltrosAtivos > 0 ? ` (${qtdFiltrosAtivos})` : ''}
          </button>
        </footer>
      </aside>
    </div>
  );
}
