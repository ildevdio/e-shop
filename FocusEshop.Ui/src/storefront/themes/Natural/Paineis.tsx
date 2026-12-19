import { useState, type ReactNode } from 'react';
import {
  ArrowRight, CalendarDays, Check, ChevronDown, KeyRound, Leaf, Loader2, LogOut,
  Mail, MapPin, Phone, ShoppingBag, X,
} from 'lucide-react';
import { STATUS_PEDIDO_LABEL } from '../../../constants/statusPedido';
import { produtoImagemUrl } from '../../../utils/imageUrl';
import { CampoQuantidade } from '../../components/Vitrine';
import { moeda, PaineisTemaProvider, useLoja } from '../comum';
import { Folha } from './pecas';

interface PainelProps {
  aberto: boolean;
  onFechar: () => void;
}

/** Dono do estado dos painéis do tema: cabeçalho e rodapé abrem o mesmo. */
export function Paineis({ children }: { children: ReactNode }) {
  const [contaAberta, setContaAberta] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  return (
    <PaineisTemaProvider
      value={{ abrirConta: () => setContaAberta(true), abrirFiltros: () => setFiltrosAbertos(true) }}
    >
      {children}
      <ContaPainel aberto={contaAberta} onFechar={() => setContaAberta(false)} />
      <FiltrosPainel aberto={filtrosAbertos} onFechar={() => setFiltrosAbertos(false)} />
    </PaineisTemaProvider>
  );
}

/**
 * Conta do cliente no Natural: um caderno aberto sobre a mesa.
 *
 * No celular ocupa a tela inteira; no desktop, uma folha centralizada. Os
 * pedidos viram recibos com linha pontilhada, e a linha do tempo do pedido
 * só aparece quando o cliente abre o recibo.
 */
export function ContaPainel({ aberto, onFechar }: PainelProps) {
  const {
    acessado, cpfAcesso, setCpfAcesso, mascararDocumento, acessarConta, sairConta,
    buscandoAcesso, erroAcesso, clienteAcesso, pedidosAcesso, pedidoAberto, setPedidoAberto,
  } = useLoja();

  if (!aberto) return null;

  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  const endereco = clienteAcesso
    ? [clienteAcesso.logradouro, clienteAcesso.numero, clienteAcesso.bairro, clienteAcesso.cidade, clienteAcesso.estado]
        .filter(Boolean)
        .join(', ')
    : '';
  const inicial = (clienteAcesso?.nomeFantasia || clienteAcesso?.razaoSocialNome || 'C').charAt(0).toUpperCase();

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ecom-strong/35 backdrop-blur-[2px]" onClick={onFechar} />
      <div className="absolute inset-0 flex items-stretch justify-center sm:items-center sm:p-6">
        <div className="relative flex h-full w-full flex-col overflow-hidden bg-ecom-bg shadow-2xl sm:h-auto sm:max-h-[86vh] sm:max-w-lg sm:rounded-[26px] sm:border sm:border-ecom-border">
          <header className="flex items-start justify-between gap-4 border-b border-ecom-border px-6 py-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ecom-surface text-ecom-strong">
                <Folha size={22} />
              </span>
              <div>
                <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Área do cliente</p>
                <h2 className="mt-0.5 font-heading text-2xl text-ecom-text">Minha conta</h2>
              </div>
            </div>
            <button onClick={onFechar} aria-label="Fechar conta" className="rounded-full p-1.5 text-ecom-muted hover:bg-ecom-surface hover:text-ecom-text">
              <X size={19} />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {!acessado ? (
              <div className="flex h-full flex-col justify-center py-6">
                <h3 className="font-heading text-2xl leading-tight text-ecom-text">Que bom ter você por aqui.</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-ecom-muted">
                  Informe seu CPF ou CNPJ para consultar seus dados e acompanhar seus pedidos.
                </p>

                <label className="mt-8 block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.24em] text-ecom-muted">CPF ou CNPJ</span>
                  <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 focus-within:border-ecom-strong">
                    <KeyRound size={15} className="shrink-0 text-ecom-muted" />
                    <input
                      value={cpfAcesso}
                      onChange={(e) => setCpfAcesso(mascararDocumento(e.target.value))}
                      onKeyDown={(e) => { if (e.key === 'Enter') acessarConta(); }}
                      inputMode="numeric"
                      placeholder="000.000.000-00"
                      className="w-full bg-transparent text-base text-ecom-text outline-none placeholder:text-ecom-muted/60"
                    />
                  </span>
                </label>

                {erroAcesso && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{erroAcesso}</p>}

                <button
                  onClick={acessarConta}
                  disabled={buscandoAcesso}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ecom-strong py-3.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-ecom-strong-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {buscandoAcesso ? <><Loader2 size={14} className="animate-spin" /> Consultando</> : <><Leaf size={14} /> Entrar na minha conta</>}
                </button>
                <p className="mt-4 text-center text-[10px] leading-relaxed text-ecom-muted">
                  Seus dados são usados apenas para identificar seus pedidos nesta loja.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-start gap-4 rounded-2xl border border-ecom-border bg-ecom-card p-5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ecom-surface font-heading text-xl text-ecom-strong">
                    {inicial}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg text-ecom-text">
                      {clienteAcesso?.nomeFantasia || clienteAcesso?.razaoSocialNome || 'Conta do cliente'}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-ecom-muted">
                      {clienteAcesso?.cpfCnpj || cpfAcesso}
                    </p>
                    <div className="mt-3 space-y-1.5 text-xs text-ecom-muted">
                      {clienteAcesso?.telefone && <p className="flex items-center gap-2"><Phone size={12} /> {clienteAcesso.telefone}</p>}
                      {clienteAcesso?.email && <p className="flex items-center gap-2 truncate"><Mail size={12} /> {clienteAcesso.email}</p>}
                      {endereco && <p className="flex items-start gap-2"><MapPin size={12} className="mt-0.5 shrink-0" /> {endereco}</p>}
                    </div>
                  </div>
                  <button onClick={sairConta} className="ml-auto flex shrink-0 items-center gap-1.5 text-[9px] uppercase tracking-[0.16em] text-ecom-muted hover:text-ecom-text">
                    <LogOut size={12} /> Sair
                  </button>
                </div>

                <div className="mt-8 flex items-baseline justify-between border-b border-ecom-border pb-2">
                  <h3 className="font-heading text-xl text-ecom-text">Meus pedidos</h3>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-ecom-muted">{pedidosAcesso.length}</span>
                </div>

                {pedidosAcesso.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-ecom-border px-5 py-10 text-center">
                    <Folha size={34} className="text-ecom-strong/40" />
                    <p className="text-xs text-ecom-muted">Nenhum pedido encontrado por aqui ainda.</p>
                  </div>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {pedidosAcesso.map((p) => {
                      const abertoAgora = pedidoAberto === p.id;
                      return (
                        <li key={p.id} className="overflow-hidden rounded-2xl border border-ecom-border bg-ecom-card">
                          <button
                            onClick={() => setPedidoAberto(abertoAgora ? null : p.id)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                          >
                            <div className="min-w-0">
                              <p className="font-heading text-base text-ecom-text">Pedido #{p.id}</p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ecom-muted">
                                <CalendarDays size={11} /> {data(p.dataCriacao)} · {p.tipoEntrega}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="rounded-full bg-ecom-surface px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[0.12em] text-ecom-strong">
                                {STATUS_PEDIDO_LABEL[p.status] ?? p.status}
                              </span>
                              <ChevronDown size={14} className={`text-ecom-muted transition-transform ${abertoAgora ? 'rotate-180' : ''}`} />
                            </div>
                          </button>

                          {abertoAgora && (
                            <div className="border-t border-dashed border-ecom-border px-4 pb-4 pt-3">
                              {p.itens.map((i) => (
                                <div key={i.id} className="flex items-baseline justify-between gap-3 py-1 text-xs">
                                  <span className="min-w-0 truncate text-ecom-muted">{i.quantidade}x {i.produto?.nome ?? `Produto #${i.produtoId}`}</span>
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
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Sacola lateral do Natural: uma cesta de papel com as mesmas regras do
 * carrinho da vitrine (promoção por produto, atacado por quantidade, estoque).
 */
export function CarrinhoDrawer() {
  const {
    carrinhoDrawerAberto, fecharCarrinho, produtosCarrinho, setQtdCarrinho,
    precoComPromoProduto, valorTotalCarrinho, totalItensCarrinho, pesoTotalCarrinho, finalizarCompra,
  } = useLoja();

  if (!carrinhoDrawerAberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ecom-strong/35 backdrop-blur-[2px]" onClick={fecharCarrinho} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-ecom-bg shadow-2xl sm:rounded-l-[26px] sm:border-l sm:border-ecom-border">
        <header className="flex items-start justify-between gap-4 border-b border-ecom-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ecom-surface text-ecom-strong">
              <ShoppingBag size={19} />
            </span>
            <div>
              <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Sua seleção</p>
              <h2 className="mt-0.5 font-heading text-2xl text-ecom-text">
                Sacola <span className="text-base text-ecom-muted">({totalItensCarrinho})</span>
              </h2>
            </div>
          </div>
          <button onClick={fecharCarrinho} aria-label="Fechar sacola" className="rounded-full p-1.5 text-ecom-muted hover:bg-ecom-surface hover:text-ecom-text">
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6">
          {produtosCarrinho.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <Folha size={46} className="text-ecom-strong/35" />
              <p className="font-heading text-xl text-ecom-text">Sua sacola está vazia</p>
              <p className="max-w-[240px] text-xs leading-relaxed text-ecom-muted">
                Explore a despensa e escolha seus favoritos.
              </p>
              <button onClick={fecharCarrinho} className="mt-3 rounded-full border border-ecom-strong/30 px-6 py-2.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-strong hover:bg-ecom-strong hover:text-ecom-strong-foreground">
                Ver produtos
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-ecom-border">
              {produtosCarrinho.map(({ produto, quantidade }) => (
                <li key={produto.id} className="flex gap-4 py-5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-ecom-surface">
                    {produtoImagemUrl(produto) ? (
                      <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-ecom-strong/40"><Leaf size={18} /></span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {produto.marca?.nome && (
                      <p className="truncate text-[8px] font-semibold uppercase tracking-[0.2em] text-ecom-muted">{produto.marca.nome}</p>
                    )}
                    <p className="truncate font-heading text-sm text-ecom-text">{produto.nome}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <CampoQuantidade
                        valor={quantidade}
                        max={produto.estoque}
                        onChange={(q) => setQtdCarrinho(produto.id, q)}
                        aoRemover={() => setQtdCarrinho(produto.id, 0)}
                        className="bg-ecom-card"
                      />
                      <span className="shrink-0 text-sm font-semibold text-ecom-text">
                        {moeda(precoComPromoProduto(produto, quantidade) * quantidade)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {produtosCarrinho.length > 0 && (
          <footer className="border-t border-ecom-border px-6 py-5">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.18em] text-ecom-muted">
              <span>Peso estimado</span>
              <span>{pesoTotalCarrinho.toFixed(2)} kg</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-[9px] uppercase tracking-[0.18em] text-ecom-muted">Subtotal</span>
              <span className="font-heading text-2xl text-ecom-text">{moeda(valorTotalCarrinho)}</span>
            </div>
            <p className="mt-1 text-[10px] text-ecom-muted">Frete e forma de pagamento são definidos no checkout.</p>
            <button
              onClick={finalizarCompra}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-ecom-strong py-4 text-[10px] font-semibold uppercase tracking-[0.24em] text-ecom-strong-foreground transition-opacity hover:opacity-90"
            >
              Finalizar pedido <ArrowRight size={14} />
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

/**
 * Filtros do Natural: um índice botânico que entra pela esquerda.
 *
 * Departamentos viram uma lista de folhas e as marcas, sementes clicáveis.
 */
export function FiltrosPainel({ aberto, onFechar }: PainelProps) {
  const {
    departamentos, marcas, departamentoFiltrado, marcaFiltradaId,
    aplicarFiltroDepartamento, aplicarFiltroMarca, aplicarFiltroCategoria, qtdFiltrosAtivos,
  } = useLoja();

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ecom-strong/35 backdrop-blur-[2px]" onClick={onFechar} />
      <aside className="absolute inset-y-0 left-0 flex w-full max-w-sm flex-col bg-ecom-bg shadow-2xl sm:rounded-r-[26px] sm:border-r sm:border-ecom-border">
        <header className="flex items-start justify-between gap-4 border-b border-ecom-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ecom-surface text-ecom-strong">
              <Folha size={22} />
            </span>
            <div>
              <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Navegar</p>
              <h2 className="mt-0.5 font-heading text-2xl text-ecom-text">Categorias</h2>
            </div>
          </div>
          <button onClick={onFechar} aria-label="Fechar filtros" className="rounded-full p-1.5 text-ecom-muted hover:bg-ecom-surface hover:text-ecom-text">
            <X size={19} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <p className="text-[9px] font-semibold uppercase tracking-[0.26em] text-ecom-muted">Departamentos</p>
          <ul className="mt-3 space-y-1">
            {departamentos.filter((d) => d.id !== 0).map((d) => {
              const ativo = departamentoFiltrado === d.id;
              return (
                <li key={d.id}>
                  <button
                    onClick={() => aplicarFiltroDepartamento(ativo ? null : d.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${ativo ? 'bg-ecom-strong text-ecom-strong-foreground' : 'text-ecom-text hover:bg-ecom-surface'}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Leaf size={13} className={ativo ? 'text-white/80' : 'text-ecom-strong/70'} />
                      {d.nome}
                    </span>
                    {ativo && <Check size={14} />}
                  </button>
                </li>
              );
            })}
          </ul>

          {marcas.length > 0 && (
            <>
              <p className="mt-8 text-[9px] font-semibold uppercase tracking-[0.26em] text-ecom-muted">Marcas e produtores</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {marcas.map((m) => {
                  const ativo = marcaFiltradaId === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => aplicarFiltroMarca(ativo ? null : m.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors ${ativo ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground' : 'border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong'}`}
                    >
                      {m.cor && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.cor }} />}
                      {m.nome}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-8 rounded-2xl border border-ecom-border bg-ecom-card p-4">
            <p className="flex items-center gap-2 font-heading text-base text-ecom-text"><Leaf size={15} className="text-ecom-strong" /> Dica da casa</p>
            <p className="mt-1.5 text-xs leading-relaxed text-ecom-muted">
              Combine departamentos e marcas para encontrar exatamente o que procura.
            </p>
          </div>
        </div>

        <footer className="flex gap-2 border-t border-ecom-border p-5">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className="flex-1 rounded-full border border-ecom-border py-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-text hover:border-ecom-strong"
          >
            Limpar
          </button>
          <button onClick={onFechar} className="flex-1 rounded-full bg-ecom-strong py-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-strong-foreground hover:opacity-90">
            Ver resultados{qtdFiltrosAtivos > 0 ? ` (${qtdFiltrosAtivos})` : ''}
          </button>
        </footer>
      </aside>
    </div>
  );
}
