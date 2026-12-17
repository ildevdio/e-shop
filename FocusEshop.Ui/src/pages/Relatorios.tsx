import { useState, useEffect } from 'react';
import { BarChart3, TrendingUp, Users, ShoppingBag, Package, ArrowLeft, Loader2, Calendar, Download, FileText, FileSpreadsheet, CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSlug } from '../services/tenantSetup';
import { relatorioService, type VendasPeriodo, type TopProduto, type ClienteTop, type DesempenhoVendedor, type EstoqueMargem, type VendasPorPagamento } from '../services/relatorioService';
import { exportPdf, exportXlsx, type ExportSection, type ExportSheet } from '../utils/exportRelatorio';

type TabId = 'vendas' | 'produtos' | 'clientes' | 'vendedores' | 'estoque' | 'pagamentos';

function formatPreco(v: number) {
  return `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
}

function formatDataInput(d: Date) {
  return d.toISOString().split('T')[0];
}

function inicioMes() {
  const d = new Date();
  d.setDate(1);
  return formatDataInput(d);
}

export default function Relatorios() {
  const [tab, setTab] = useState<TabId>('vendas');
  const [dataInicio, setDataInicio] = useState(inicioMes);
  const [dataFim, setDataFim] = useState(formatDataInput(new Date()));
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const [vendas, setVendas] = useState<VendasPeriodo | null>(null);
  const [topProdutos, setTopProdutos] = useState<TopProduto[]>([]);
  const [clientesTop, setClientesTop] = useState<ClienteTop[]>([]);
  const [vendedores, setVendedores] = useState<DesempenhoVendedor[]>([]);
  const [estoque, setEstoque] = useState<EstoqueMargem[]>([]);
  const [vendasPorPagamento, setVendasPorPagamento] = useState<VendasPorPagamento[]>([]);

  const carregar = async () => {
    setCarregando(true);
    setErro('');
    const params = { dataInicio, dataFim };
    try {
      const [v, p, c, ve, es, vp] = await Promise.all([
        relatorioService.getVendasPeriodo({ ...params, agrupamento: 'diario' }),
        relatorioService.getTopProdutos({ ...params, limite: 20 }),
        relatorioService.getClientesTop({ ...params, limite: 20 }),
        relatorioService.getDesempenhoVendedor(params),
        relatorioService.getEstoqueMargem({ ...params, limite: 30 }),
        relatorioService.getVendasPorPagamento(params),
      ]);
      setVendas(v);
      setTopProdutos(p);
      setClientesTop(c);
      setVendedores(ve);
      setEstoque(es);
      setVendasPorPagamento(vp);
    } catch {
      setErro('Não foi possível carregar os relatórios. Verifique a conexão e tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => { carregar(); }, []);

  const secaoVendas = (): ExportSection => {
    const dados = vendas?.dados ?? [];
    return {
      title: `Vendas por Período (${dataInicio} a ${dataFim})`,
      headers: ['Período', 'Pedidos', 'Faturamento'],
      rows: dados.map(d => [d.periodo, d.totalPedidos, formatPreco(d.valorFinal)]),
      summary: [
        { label: 'Total de Pedidos', value: String(vendas?.totalPedidos ?? 0) },
        { label: 'Faturamento', value: formatPreco(vendas?.valorTotalGeral ?? 0) },
        { label: 'Ticket Médio', value: formatPreco(vendas?.ticketMedioGeral ?? 0) },
      ],
    };
  };

  const secaoProdutos = (): ExportSection => ({
    title: `Produtos Mais Vendidos (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Produto', 'Qtd Vendida', 'Valor Total', 'Pedidos', '% do Total'],
    rows: topProdutos.map((p, i) => [i + 1, p.produtoNome, p.quantidadeVendida, formatPreco(p.valorTotal), p.numPedidos, `${p.percentual}%`]),
  });

  const secaoClientes = (): ExportSection => ({
    title: `Clientes que Mais Compram (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Cliente', 'CPF/CNPJ', 'Pedidos', 'Faturamento', 'Ticket Médio'],
    rows: clientesTop.map((c, i) => [i + 1, c.clienteNome, c.cpfCnpj, c.totalPedidos, formatPreco(c.valorTotal), formatPreco(c.ticketMedio)]),
  });

  const secaoVendedores = (): ExportSection => ({
    title: `Desempenho por Vendedor (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Vendedor', 'Pedidos', 'Clientes', 'Faturamento', 'Ticket Médio'],
    rows: vendedores.map((v, i) => [i + 1, v.vendedorNome, v.totalPedidos, v.numClientes, formatPreco(v.valorTotal), formatPreco(v.ticketMedio)]),
  });

  const secaoEstoque = (): ExportSection => ({
    title: `Estoque e Giro de Produtos`,
    headers: ['Produto', 'Estoque', 'Vendido', 'Receita', 'Preço Varejo', 'Custo', 'Margem', 'Margem %', 'Giro'],
    rows: estoque.map(e => [e.produtoNome, e.estoqueAtual, e.quantidadeVendida, formatPreco(e.receitaTotal), formatPreco(e.precoVarejo), formatPreco(e.precoCusto ?? 0), formatPreco(e.margemValor ?? 0), `${e.margemPercentual ?? 0}%`, `${e.giroEstoque}x`]),
  });

  const secaoPagamentos = (): ExportSection => ({
    title: `Vendas por Meio de Pagamento (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Meio de Pagamento', 'Pedidos', 'Valor Total', '% do Total', 'Ticket Médio'],
    rows: vendasPorPagamento.map((p, i) => [i + 1, p.meioPagamento, p.totalPedidos, formatPreco(p.valorTotal), `${p.percentual}%`, formatPreco(p.ticketMedio)]),
    summary: [
      { label: 'Total de Pedidos', value: String(vendasPorPagamento.reduce((s, p) => s + p.totalPedidos, 0)) },
      { label: 'Faturamento Total', value: formatPreco(vendasPorPagamento.reduce((s, p) => s + p.valorTotal, 0)) },
    ],
  });

  const secoes: Record<TabId, () => ExportSection> = {
    vendas: secaoVendas,
    produtos: secaoProdutos,
    clientes: secaoClientes,
    vendedores: secaoVendedores,
    estoque: secaoEstoque,
    pagamentos: secaoPagamentos,
  };

  const nomeTab: Record<TabId, string> = {
    vendas: 'vendas',
    produtos: 'produtos',
    clientes: 'clientes',
    vendedores: 'vendedores',
    estoque: 'estoque',
    pagamentos: 'pagamentos',
  };

  const exportarAba = async (formato: 'pdf' | 'xlsx') => {
    const secao = secoes[tab]();
    const base = `relatorio-${nomeTab[tab]}-${dataInicio}_a_${dataFim}`;
    if (formato === 'pdf') {
      await exportPdf([secao], `${base}.pdf`);
    } else {
      await exportXlsx([{ name: secao.title, headers: secao.headers, rows: secao.rows }], `${base}.xlsx`);
    }
  };

  const exportarCompleto = async (formato: 'pdf' | 'xlsx') => {
    const base = `relatorio-completo-${dataInicio}_a_${dataFim}`;
    if (formato === 'pdf') {
      const secoesCompletas: ExportSection[] = (['vendas', 'produtos', 'clientes', 'vendedores', 'estoque', 'pagamentos'] as TabId[]).map(t => secoes[t]());
      await exportPdf(secoesCompletas, `${base}.pdf`);
    } else {
      const sheets: ExportSheet[] = (['vendas', 'produtos', 'clientes', 'vendedores', 'estoque', 'pagamentos'] as TabId[]).map(t => {
        const s = secoes[t]();
        return { name: nomeTab[t], headers: s.headers, rows: s.rows };
      });
      await exportXlsx(sheets, `${base}.xlsx`);
    }
  };

  const tabs: { id: TabId; label: string; icon: any }[] = [
    { id: 'vendas', label: 'Vendas', icon: BarChart3 },
    { id: 'produtos', label: 'Produtos', icon: ShoppingBag },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'vendedores', label: 'Vendedores', icon: TrendingUp },
    { id: 'estoque', label: 'Estoque', icon: Package },
    { id: 'pagamentos', label: 'Pagamentos', icon: CreditCard },
  ];

  const maxValor = vendas ? Math.max(...vendas.dados.map(d => d.valorFinal), 1) : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to={`/${getSlug()}`} className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-serif font-bold text-gray-900">Relatórios</h1>
          <p className="text-gray-500 mt-1">Métricas de vendas, produtos e clientes.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition-all ${tab === t.id ? 'bg-white shadow-sm text-black ring-1 ring-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-white/50'}`}>
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6">
        <div className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="bg-blue-50 rounded-xl p-4">
              <p className="text-xs text-blue-600 uppercase tracking-wider font-semibold">Total de Pedidos</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{vendas?.totalPedidos ?? 0}</p>
            </div>
            <div className="bg-green-50 rounded-xl p-4">
              <p className="text-xs text-green-600 uppercase tracking-wider font-semibold">Faturamento Total</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{formatPreco(vendas?.valorTotalGeral ?? 0)}</p>
            </div>
            <div className="bg-purple-50 rounded-xl p-4">
              <p className="text-xs text-purple-600 uppercase tracking-wider font-semibold">Ticket Médio</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{formatPreco(vendas?.ticketMedioGeral ?? 0)}</p>
            </div>
            <div className="bg-orange-50 rounded-xl p-4">
              <p className="text-xs text-orange-600 uppercase tracking-wider font-semibold">Produtos Vendidos</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{topProdutos.reduce((s, p) => s + p.quantidadeVendida, 0)}</p>
            </div>
            <div className="bg-indigo-50 rounded-xl p-4">
              <p className="text-xs text-indigo-600 uppercase tracking-wider font-semibold">Clientes Atendidos</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{clientesTop.length}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-gray-400" />
            <input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary" />
            <span className="text-gray-400">até</span>
            <input type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary" />
          </div>
          <button onClick={carregar} disabled={carregando}
            className="px-5 py-2 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 disabled:opacity-50">
            {carregando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Gerar Relatório
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400 uppercase tracking-wider">Exportar</span>
            <button onClick={() => exportarAba('pdf')} disabled={carregando}
              className="px-3.5 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors flex items-center gap-2 disabled:opacity-50">
              <FileText size={14} /> PDF (aba)
            </button>
            <button onClick={() => exportarAba('xlsx')} disabled={carregando}
              className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 disabled:opacity-50">
              <FileSpreadsheet size={14} /> XLSX (aba)
            </button>
            <div className="w-px h-6 bg-gray-200" />
            <button onClick={() => exportarCompleto('pdf')} disabled={carregando}
              className="px-3.5 py-2 bg-red-700 text-white rounded-xl text-sm font-medium hover:bg-red-800 transition-colors flex items-center gap-2 disabled:opacity-50">
              <FileText size={14} /> PDF completo
            </button>
            <button onClick={() => exportarCompleto('xlsx')} disabled={carregando}
              className="px-3.5 py-2 bg-emerald-700 text-white rounded-xl text-sm font-medium hover:bg-emerald-800 transition-colors flex items-center gap-2 disabled:opacity-50">
              <FileSpreadsheet size={14} /> XLSX completo
            </button>
          </div>
        </div>

        {erro ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-red-600">
            <p className="text-sm">{erro}</p>
            <button onClick={carregar} className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors">Tentar novamente</button>
          </div>
        ) : carregando ? (
          <div className="flex items-center justify-center py-20 text-gray-400">
            <Loader2 className="animate-spin mr-2" size={20} /> Carregando dados...
          </div>
        ) : (
          <>
            {tab === 'vendas' && vendas && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-gray-50 rounded-xl p-4">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Total de Pedidos</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{vendas.totalPedidos}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Faturamento</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{formatPreco(vendas.valorTotalGeral)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Ticket Médio</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{formatPreco(vendas.ticketMedioGeral)}</p>
                  </div>
                </div>

                {vendasPorPagamento.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Vendas por Meio de Pagamento</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-gray-200 text-gray-600 text-xs uppercase">
                            <th className="pb-2">Meio de Pagamento</th>
                            <th className="pb-2 text-right">Pedidos</th>
                            <th className="pb-2 text-right">Valor Total</th>
                            <th className="pb-2 text-right">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {vendasPorPagamento.map((p, i) => (
                            <tr key={i} className="border-b border-gray-100">
                              <td className="py-2 text-sm">{p.meioPagamento}</td>
                              <td className="py-2 text-sm text-right">{p.totalPedidos}</td>
                              <td className="py-2 text-sm text-right font-semibold">{formatPreco(p.valorTotal)}</td>
                              <td className="py-2 text-sm text-right text-gray-500">{p.percentual}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Vendas por Dia</h3>
                  <div className="space-y-2">
                    {vendas.dados.map((d, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-20 shrink-0">{d.periodo}</span>
                        <div className="flex-1 bg-gray-100 rounded-full h-6 overflow-hidden">
                          <div className="bg-gray-900 h-full rounded-full flex items-center px-3 transition-all" style={{ width: `${Math.max((d.valorFinal / maxValor) * 100, 8)}%` }}>
                            <span className="text-[10px] font-bold text-white whitespace-nowrap">{formatPreco(d.valorFinal)}</span>
                          </div>
                        </div>
                        <span className="text-xs text-gray-400 w-12 text-right">{d.totalPedidos}x</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'produtos' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Produtos Mais Vendidos</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="pb-2 font-semibold text-gray-600">#</th>
                        <th className="pb-2 font-semibold text-gray-600">Produto</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Qtd Vendida</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Valor Total</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Pedidos</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">% do Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProdutos.length === 0 ? (
                        <tr><td colSpan={6} className="py-8 text-center text-gray-400">Nenhum dado encontrado.</td></tr>
                      ) : topProdutos.map((p, i) => (
                        <tr key={p.produtoId} className="border-b border-gray-100">
                          <td className="py-3 text-gray-400">{i + 1}</td>
                          <td className="py-3 font-medium text-gray-900">{p.produtoNome}</td>
                          <td className="py-3 text-right">{p.quantidadeVendida}</td>
                          <td className="py-3 text-right font-semibold">{formatPreco(p.valorTotal)}</td>
                          <td className="py-3 text-right text-gray-500">{p.numPedidos}</td>
                          <td className="py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 bg-gray-100 rounded-full h-2 overflow-hidden">
                                <div className="bg-gray-900 h-full rounded-full" style={{ width: `${p.percentual}%` }} />
                              </div>
                              <span className="text-xs text-gray-500 w-10 text-right">{p.percentual}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'clientes' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Clientes que Mais Compram</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="pb-2 font-semibold text-gray-600">#</th>
                        <th className="pb-2 font-semibold text-gray-600">Cliente</th>
                        <th className="pb-2 font-semibold text-gray-600">CPF/CNPJ</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Pedidos</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Faturamento</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Ticket Médio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientesTop.length === 0 ? (
                        <tr><td colSpan={6} className="py-8 text-center text-gray-400">Nenhum dado encontrado.</td></tr>
                      ) : clientesTop.map((c, i) => (
                        <tr key={c.clienteId} className="border-b border-gray-100">
                          <td className="py-3 text-gray-400">{i + 1}</td>
                          <td className="py-3 font-medium text-gray-900">{c.clienteNome}</td>
                          <td className="py-3 text-gray-500">{c.cpfCnpj}</td>
                          <td className="py-3 text-right">{c.totalPedidos}</td>
                          <td className="py-3 text-right font-semibold">{formatPreco(c.valorTotal)}</td>
                          <td className="py-3 text-right text-gray-500">{formatPreco(c.ticketMedio)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'vendedores' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Desempenho por Vendedor</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="pb-2 font-semibold text-gray-600">#</th>
                        <th className="pb-2 font-semibold text-gray-600">Vendedor</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Pedidos</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Clientes</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Faturamento</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Ticket Médio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendedores.length === 0 ? (
                        <tr><td colSpan={6} className="py-8 text-center text-gray-400">Nenhum dado encontrado.</td></tr>
                      ) : vendedores.map((v, i) => (
                        <tr key={v.vendedorId} className="border-b border-gray-100">
                          <td className="py-3 text-gray-400">{i + 1}</td>
                          <td className="py-3 font-medium text-gray-900">{v.vendedorNome}</td>
                          <td className="py-3 text-right">{v.totalPedidos}</td>
                          <td className="py-3 text-right">{v.numClientes}</td>
                          <td className="py-3 text-right font-semibold">{formatPreco(v.valorTotal)}</td>
                          <td className="py-3 text-right text-gray-500">{formatPreco(v.ticketMedio)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'estoque' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Estoque e Giro de Produtos</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="pb-2 font-semibold text-gray-600">Produto</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Estoque</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Vendido</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Receita</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Preço Varejo</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Margem</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Giro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estoque.length === 0 ? (
                        <tr><td colSpan={7} className="py-8 text-center text-gray-400">Nenhum dado encontrado.</td></tr>
                      ) : estoque.map(e => (
                        <tr key={e.produtoId} className="border-b border-gray-100">
                          <td className="py-3 font-medium text-gray-900">{e.produtoNome}</td>
                          <td className="py-3 text-right">
                            <span className={`font-semibold ${e.estoqueAtual <= 0 ? 'text-red-600' : e.estoqueAtual <= 5 ? 'text-amber-600' : 'text-gray-900'}`}>
                              {e.estoqueAtual}
                            </span>
                          </td>
                          <td className="py-3 text-right">{e.quantidadeVendida}</td>
                          <td className="py-3 text-right font-semibold">{formatPreco(e.receitaTotal)}</td>
                          <td className="py-3 text-right text-gray-500">{formatPreco(e.precoVarejo)}</td>
                          <td className="py-3 text-right">
                            {(e.precoCusto ?? 0) > 0 ? (
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${(e.margemValor ?? 0) >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                {formatPreco(e.margemValor ?? 0)} · {e.margemPercentual ?? 0}%
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">sem custo</span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${e.giroEstoque >= 5 ? 'bg-emerald-100 text-emerald-700' : e.giroEstoque >= 2 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                              {e.giroEstoque}x
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'pagamentos' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Vendas por Meio de Pagamento</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="pb-2 font-semibold text-gray-600">#</th>
                        <th className="pb-2 font-semibold text-gray-600">Meio de Pagamento</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Pedidos</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Valor Total</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">% do Total</th>
                        <th className="pb-2 font-semibold text-gray-600 text-right">Ticket Médio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendasPorPagamento.length === 0 ? (
                        <tr><td colSpan={6} className="py-8 text-center text-gray-400">Nenhum dado encontrado.</td></tr>
                      ) : vendasPorPagamento.map((p, i) => (
                        <tr key={i} className="border-b border-gray-100">
                          <td className="py-3 text-gray-400">{i + 1}</td>
                          <td className="py-3 font-medium text-gray-900">{p.meioPagamento}</td>
                          <td className="py-3 text-right">{p.totalPedidos}</td>
                          <td className="py-3 text-right font-semibold">{formatPreco(p.valorTotal)}</td>
                          <td className="py-3 text-right text-gray-500">{p.percentual}%</td>
                          <td className="py-3 text-right text-gray-500">{formatPreco(p.ticketMedio)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}