import { useState, type ReactNode } from 'react';
import { ChevronRight, Loader2, Minus, Plus, X } from 'lucide-react';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { STATUS_PEDIDO_LABEL } from '../../../constants/statusPedido';
import { moeda, PaineisTemaProvider, useLoja } from '../comum';

interface PainelProps {
  aberto: boolean;
  onFechar: () => void;
}

function Rotulo({ children }: { children: ReactNode }) {
  return <span className="text-[8px] uppercase tracking-[0.32em] text-ecom-muted">{children}</span>;
}

/** Dono do estado dos painéis do tema Luxury. */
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

/** Conta do cliente no Luxury: ficha editorial, fios finos e índices. */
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
      <div className="absolute inset-0 bg-black/35" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-ecom-text/20 bg-ecom-bg">
        <header className="flex items-start justify-between border-b border-ecom-text/15 px-6 py-5">
          <div>
            <Rotulo>Área do cliente</Rotulo>
            <h2 className="mt-2 font-heading text-2xl font-normal text-ecom-text">Minha conta</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar conta" className="text-ecom-muted hover:text-ecom-text"><X size={18} strokeWidth={1.4} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-7">
          {!acessado ? (
            <div>
              <p className="text-xs leading-relaxed text-ecom-muted">
                Informe seu CPF ou CNPJ para consultar seus dados e pedidos.
              </p>
              <div className="mt-8 flex items-center gap-3 border-b border-ecom-text pb-2">
                <input
                  value={cpfAcesso}
                  onChange={(e) => setCpfAcesso(mascararDocumento(e.target.value))}
                  onKeyDown={(e) => { if (e.key === 'Enter') acessarConta(); }}
                  inputMode="numeric"
                  placeholder="CPF OU CNPJ"
                  className="w-full bg-transparent text-sm uppercase tracking-[0.2em] text-ecom-text outline-none placeholder:text-ecom-muted"
                />
                {buscandoAcesso && <Loader2 size={14} className="animate-spin text-ecom-muted" />}
              </div>
              {erroAcesso && <p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-red-600">{erroAcesso}</p>}
              <button
                onClick={acessarConta}
                disabled={buscandoAcesso}
                className="mt-6 w-full border border-ecom-strong bg-ecom-strong py-3.5 text-[9px] uppercase tracking-[0.34em] text-ecom-strong-foreground transition-opacity hover:opacity-85 disabled:opacity-50"
              >
                Acessar
              </button>
            </div>
          ) : (
            <div>
              <div className="border border-ecom-text/15 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg font-normal text-ecom-text">
                      {clienteAcesso?.nomeFantasia || clienteAcesso?.razaoSocialNome || 'Conta do cliente'}
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-[0.22em] text-ecom-muted">{clienteAcesso?.cpfCnpj || cpfAcesso}</p>
                  </div>
                  <button onClick={sairConta} className="shrink-0 text-[8px] uppercase tracking-[0.26em] text-ecom-muted underline underline-offset-4 hover:text-ecom-text">
                    Sair
                  </button>
                </div>
                {clienteAcesso?.telefone && <p className="mt-4 text-[10px] uppercase tracking-[0.16em] text-ecom-muted">{clienteAcesso.telefone}</p>}
                {clienteAcesso?.email && <p className="mt-1 truncate text-[10px] tracking-[0.06em] text-ecom-muted">{clienteAcesso.email}</p>}
                {endereco && <p className="mt-3 text-[10px] leading-relaxed text-ecom-muted">{endereco}</p>}
              </div>

              <div className="mt-8 flex items-baseline justify-between border-b border-ecom-text/15 pb-2">
                <Rotulo>Pedidos</Rotulo>
                <span className="text-[9px] tracking-[0.2em] text-ecom-muted">{String(pedidosAcesso.length).padStart(2, '0')}</span>
              </div>
              {pedidosAcesso.length === 0 ? (
                <p className="py-10 text-center text-[10px] uppercase tracking-[0.22em] text-ecom-muted">Nenhum pedido</p>
              ) : (
                <ul>
                  {pedidosAcesso.map((p, idx) => (
                    <li key={p.id} className="border-b border-ecom-text/10">
                      <button onClick={() => setPedidoAberto(pedidoAberto === p.id ? null : p.id)} className="flex w-full items-center justify-between gap-3 py-4 text-left">
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-ecom-text">
                            {String(idx + 1).padStart(2, '0')} · Pedido #{p.id}
                          </p>
                          <p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-ecom-muted">{data(p.dataCriacao)} · {p.tipoEntrega}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-[8px] uppercase tracking-[0.16em] text-ecom-muted">{STATUS_PEDIDO_LABEL[p.status] ?? p.status}</span>
                          <ChevronRight size={12} className={`text-ecom-muted transition-transform ${pedidoAberto === p.id ? 'rotate-90' : ''}`} />
                        </div>
                      </button>
                      {pedidoAberto === p.id && (
                        <div className="pb-4">
                          {p.itens.map((i) => (
                            <div key={i.id} className="flex justify-between gap-3 py-0.5 text-[10px] tracking-[0.04em]">
                              <span className="truncate text-ecom-muted">{i.quantidade}x {i.produto?.nome ?? `Produto #${i.produtoId}`}</span>
                              <span className="shrink-0 text-ecom-text">{moeda((i.precoUnitario || 0) * i.quantidade)}</span>
                            </div>
                          ))}
                          {p.pagamento && <p className="mt-2 text-[9px] uppercase tracking-[0.14em] text-ecom-muted">Pagamento: {p.pagamento}</p>}
                          <div className="mt-3 flex justify-between border-t border-ecom-text/10 pt-2 text-[10px] uppercase tracking-[0.16em]">
                            <span className="text-ecom-muted">Total</span>
                            <span className="text-ecom-text">{moeda(p.valorFinal || p.valorTotal)}</span>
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

/** Sacola lateral do Luxury: linhas indexadas, fios e tipografia mínima. */
export function CarrinhoDrawer() {
  const {
    carrinhoDrawerAberto, fecharCarrinho, produtosCarrinho, setQtdCarrinho,
    precoComPromoProduto, valorTotalCarrinho, totalItensCarrinho, pesoTotalCarrinho, finalizarCompra,
  } = useLoja();

  if (!carrinhoDrawerAberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/35" onClick={fecharCarrinho} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-ecom-text/20 bg-ecom-bg">
        <header className="flex items-start justify-between border-b border-ecom-text/15 px-6 py-5">
          <div>
            <Rotulo>Sacola</Rotulo>
            <h2 className="mt-2 font-heading text-2xl font-normal text-ecom-text">
              {String(totalItensCarrinho).padStart(2, '0')} {totalItensCarrinho === 1 ? 'peça' : 'peças'}
            </h2>
          </div>
          <button onClick={fecharCarrinho} aria-label="Fechar sacola" className="text-ecom-muted hover:text-ecom-text"><X size={18} strokeWidth={1.4} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6">
          {produtosCarrinho.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-[10px] uppercase tracking-[0.3em] text-ecom-text">Sacola vazia</p>
              <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-ecom-muted">Explore as coleções.</p>
              <button onClick={fecharCarrinho} className="mt-6 text-[8px] uppercase tracking-[0.3em] text-ecom-text underline underline-offset-4">Ver catálogo</button>
            </div>
          ) : (
            <ul>
              {produtosCarrinho.map(({ produto, quantidade }, idx) => (
                <li key={produto.id} className="border-b border-ecom-text/10 py-5">
                  <div className="flex gap-4">
                    <div className="h-24 shrink-0 overflow-hidden bg-ecom-surface" style={{ width: '4.5rem' }}>
                      {produtoImagemUrl(produto) ? (
                        <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[7px] uppercase tracking-widest text-ecom-muted">Sem foto</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-[10px] uppercase tracking-[0.18em] text-ecom-text">{produto.nome}</p>
                        <span className="shrink-0 text-[8px] tracking-[0.2em] text-ecom-muted">{String(idx + 1).padStart(2, '0')}</span>
                      </div>
                      <p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-ecom-muted">{produto.marca?.nome}</p>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-4 text-[11px] text-ecom-text">
                          <button onClick={() => setQtdCarrinho(produto.id, quantidade - 1)} aria-label="Diminuir"><Minus size={10} /></button>
                          <span>{String(quantidade).padStart(2, '0')}</span>
                          <button onClick={() => setQtdCarrinho(produto.id, quantidade + 1)} aria-label="Aumentar"><Plus size={10} /></button>
                        </div>
                        <span className="text-[11px] text-ecom-text">{moeda(precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {produtosCarrinho.length > 0 && (
          <footer className="border-t border-ecom-text/15 px-6 py-5">
            <div className="flex items-center justify-between text-[8px] uppercase tracking-[0.26em] text-ecom-muted">
              <span>Peso</span>
              <span>{pesoTotalCarrinho.toFixed(2)} kg</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[8px] uppercase tracking-[0.26em] text-ecom-muted">
              <span>Subtotal</span>
              <span className="text-[13px] tracking-[0.06em] text-ecom-text">{moeda(valorTotalCarrinho)}</span>
            </div>
            <button onClick={finalizarCompra} className="mt-4 w-full bg-ecom-strong py-4 text-[8px] uppercase tracking-[0.34em] text-ecom-strong-foreground hover:opacity-85">
              Finalizar pedido
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

/** Filtros do Luxury: índice de coleções em linhas de fio fino. */
export function FiltrosPainel({ aberto, onFechar }: PainelProps) {
  const {
    departamentos, marcas, departamentoFiltrado, marcaFiltradaId,
    aplicarFiltroDepartamento, aplicarFiltroMarca, aplicarFiltroCategoria, qtdFiltrosAtivos,
  } = useLoja();

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/35" onClick={onFechar} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l border-ecom-text/20 bg-ecom-bg">
        <header className="flex items-start justify-between border-b border-ecom-text/15 px-6 py-5">
          <div>
            <Rotulo>Navegar</Rotulo>
            <h2 className="mt-2 font-heading text-2xl font-normal text-ecom-text">Coleções</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar filtros" className="text-ecom-muted hover:text-ecom-text"><X size={18} strokeWidth={1.4} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <Rotulo>Departamentos</Rotulo>
          <ul className="mt-3">
            {departamentos.filter((d) => d.id !== 0).map((d, i) => (
              <li key={d.id} className="border-b border-ecom-text/10">
                <button
                  onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)}
                  className="flex w-full items-baseline justify-between py-3 text-left"
                >
                  <span className="flex items-baseline gap-3">
                    <span className="text-[8px] tracking-[0.2em] text-ecom-muted">{String(i + 1).padStart(2, '0')}</span>
                    <span className={`text-[10px] uppercase tracking-[0.22em] ${departamentoFiltrado === d.id ? 'text-ecom-text underline underline-offset-4' : 'text-ecom-muted'}`}>{d.nome}</span>
                  </span>
                  {departamentoFiltrado === d.id && <span className="h-1 w-1 rounded-full bg-ecom-text" />}
                </button>
              </li>
            ))}
          </ul>

          {marcas.length > 0 && (
            <>
              <div className="mt-8"><Rotulo>Marcas</Rotulo></div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                {marcas.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)}
                    className={`text-[9px] uppercase tracking-[0.2em] transition-colors ${marcaFiltradaId === m.id ? 'text-ecom-text underline underline-offset-4' : 'text-ecom-muted hover:text-ecom-text'}`}
                  >
                    {m.nome}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-ecom-text/15 px-6 py-4">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted underline underline-offset-4 hover:text-ecom-text"
          >
            Limpar
          </button>
          <button onClick={onFechar} className="text-[8px] uppercase tracking-[0.3em] text-ecom-text">
            Ver resultados{qtdFiltrosAtivos > 0 ? ` [${qtdFiltrosAtivos}]` : ''}
          </button>
        </footer>
      </aside>
    </div>
  );
}
