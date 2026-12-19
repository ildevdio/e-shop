import { useState, useEffect, useRef } from 'react';
import {
  BarChart3, TrendingUp, TrendingDown, Package, ArrowLeft, Loader2,
  Calendar, Download, FileText, FileSpreadsheet, CreditCard, Info,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSlug } from '../services/tenantSetup';
import {
  relatorioService, type VendasPeriodo, type TopProduto, type ClienteTop, type DesempenhoVendedor,
  type EstoqueMargem, type VendasPorPagamento, type Dre, type ResultadoLiquido,
  type AgingRecebiveis, type RetencaoClientes, type DespesaTitulo, type ClienteAging,
  type TituloAging, type ClienteRetencao,
} from '../services/relatorioService';
import { exportPdf, exportXlsx, type ExportSection, type ExportSheet } from '../utils/exportRelatorio';
import TabelaRelatorio, { type ColunaRelatorio } from '../components/TabelaRelatorio';
import { GraficoLinha, GraficoRosca } from '../components/GraficosRelatorio';
import { alerta } from '../store/alertaStore';

/** Tipos de dado que as telas consomem (uma consulta por fonte, com cache). */
type Fonte = 'vendas' | 'produtos' | 'clientes' | 'vendedores' | 'estoque' | 'pagamentos' | 'dre'
  | 'resultado' | 'aging' | 'retencao';
type RelatorioId =
  | 'vendas-periodo' | 'meios-pagamento' | 'vendedores' | 'clientes' | 'retencao-clientes'
  | 'produtos-top' | 'abc' | 'estoque-data'
  | 'dre' | 'apuracao' | 'resultado-liquido' | 'aging-recebiveis';
type Agrupamento = 'diario' | 'semanal' | 'mensal';

interface CategoriaRelatorios {
  id: string;
  label: string;
  icon: typeof BarChart3;
  relatorios: { id: RelatorioId; label: string; descricao: string }[];
}

const CATEGORIAS: CategoriaRelatorios[] = [
  {
    id: 'vendas', label: 'Vendas', icon: BarChart3,
    relatorios: [
      { id: 'vendas-periodo', label: 'Vendas por período', descricao: 'Faturamento, pedidos e ticket médio no intervalo.' },
      { id: 'meios-pagamento', label: 'Meios de pagamento', descricao: 'Participação de cada forma de pagamento.' },
      { id: 'vendedores', label: 'Desempenho por vendedor', descricao: 'Pedidos, clientes e ticket por vendedor.' },
      { id: 'clientes', label: 'Clientes que mais compram', descricao: 'Ranking por faturamento e ticket médio.' },
      { id: 'retencao-clientes', label: 'Retenção de clientes', descricao: 'Novos, recorrentes, reativados, inativos e LTV.' },
    ],
  },
  {
    id: 'produtos', label: 'Produtos e estoque', icon: Package,
    relatorios: [
      { id: 'produtos-top', label: 'Produtos mais vendidos', descricao: 'Quantidade e valor por produto no período.' },
      { id: 'abc', label: 'Movimento ABC', descricao: 'Curva ABC de faturamento: A até 80%, B até 95%, C o resto.' },
      { id: 'estoque-data', label: 'Estoque na data', descricao: 'Posição estimada no início do período e cobertura em dias.' },
    ],
  },
  {
    id: 'financeiro', label: 'Financeiro', icon: CreditCard,
    relatorios: [
      { id: 'dre', label: 'DRE', descricao: 'Receita, descontos, frete, CMV e lucro bruto.' },
      { id: 'apuracao', label: 'Apuração geral', descricao: 'Resumo consolidado do período com DRE e pagamentos.' },
      { id: 'resultado-liquido', label: 'Resultado líquido', descricao: 'Lucro bruto menos as despesas pagas no período.' },
      { id: 'aging-recebiveis', label: 'Aging de recebíveis', descricao: 'Valores a receber por faixa de atraso e por cliente.' },
    ],
  },
];

const FONTES_DO_RELATORIO: Record<RelatorioId, Fonte[]> = {
  'vendas-periodo': ['vendas'],
  'meios-pagamento': ['pagamentos'],
  'vendedores': ['vendedores'],
  'clientes': ['clientes'],
  'retencao-clientes': ['retencao'],
  'produtos-top': ['produtos'],
  'abc': ['estoque'],
  'estoque-data': ['estoque'],
  'dre': ['dre'],
  'apuracao': ['vendas', 'pagamentos', 'dre'],
  'resultado-liquido': ['resultado'],
  'aging-recebiveis': ['aging'],
};

const CHAVE_FILTROS = 'relatorios_filtros_' + (getSlug() || 'default');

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

function periodoAnterior(dataInicio: string, dataFim: string): { dataInicio: string; dataFim: string } {
  const ini = new Date(`${dataInicio}T00:00:00`);
  const fim = new Date(`${dataFim}T00:00:00`);
  const dias = Math.max(1, Math.round((fim.getTime() - ini.getTime()) / 86400000) + 1);
  const fimAnterior = new Date(ini.getTime() - 86400000);
  const iniAnterior = new Date(fimAnterior.getTime() - (dias - 1) * 86400000);
  return { dataInicio: formatDataInput(iniAnterior), dataFim: formatDataInput(fimAnterior) };
}

function diasEntre(dataInicio: string, dataFim: string): number {
  const ini = new Date(`${dataInicio}T00:00:00`);
  const fim = new Date(`${dataFim}T00:00:00`);
  return Math.max(1, Math.round((fim.getTime() - ini.getTime()) / 86400000) + 1);
}

function lerFiltros(): { relatorio: RelatorioId; dataInicio: string; dataFim: string; agrupamento: Agrupamento } {
  const padrao = { relatorio: 'vendas-periodo' as RelatorioId, dataInicio: inicioMes(), dataFim: formatDataInput(new Date()), agrupamento: 'diario' as Agrupamento };
  try {
    const raw = sessionStorage.getItem(CHAVE_FILTROS);
    if (!raw) return padrao;
    const dados = JSON.parse(raw);
    const ids = CATEGORIAS.flatMap(c => c.relatorios.map(r => r.id));
    return {
      relatorio: ids.includes(dados?.relatorio) ? dados.relatorio : padrao.relatorio,
      dataInicio: typeof dados?.dataInicio === 'string' ? dados.dataInicio : padrao.dataInicio,
      dataFim: typeof dados?.dataFim === 'string' ? dados.dataFim : padrao.dataFim,
      agrupamento: ['diario', 'semanal', 'mensal'].includes(dados?.agrupamento) ? dados.agrupamento : padrao.agrupamento,
    };
  } catch {
    return padrao;
  }
}

function Variacao({ atual, anterior }: { atual: number; anterior: number }) {
  if (!anterior || anterior <= 0) return null;
  const pct = ((atual - anterior) / anterior) * 100;
  const subiu = pct >= 0;
  return (
    <span className={`mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold ${subiu ? 'text-emerald-600' : 'text-red-600'}`}>
      {subiu ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
      {Math.abs(pct).toFixed(0)}% vs anterior
    </span>
  );
}

interface KpiAba {
  label: string;
  valor: string;
  cor: string;
  variacao?: { atual: number; anterior: number };
}

const colunaPosicao = <T,>(): ColunaRelatorio<T> => ({
  chave: 'pos', rotulo: '#', valor: () => '', semOrdenacao: true,
  render: (_item, i) => <span className="text-gray-400">{i + 1}</span>,
});

export default function Relatorios() {
  const [filtrosIniciais] = useState(lerFiltros);
  const [relatorio, setRelatorio] = useState<RelatorioId>(filtrosIniciais.relatorio);
  const [dataInicio, setDataInicio] = useState(filtrosIniciais.dataInicio);
  const [dataFim, setDataFim] = useState(filtrosIniciais.dataFim);
  const [agrupamento, setAgrupamento] = useState<Agrupamento>(filtrosIniciais.agrupamento);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const [vendas, setVendas] = useState<VendasPeriodo | null>(null);
  const [vendasAnterior, setVendasAnterior] = useState<VendasPeriodo | null>(null);
  const [topProdutos, setTopProdutos] = useState<TopProduto[]>([]);
  const [clientesTop, setClientesTop] = useState<ClienteTop[]>([]);
  const [vendedores, setVendedores] = useState<DesempenhoVendedor[]>([]);
  const [estoque, setEstoque] = useState<EstoqueMargem[]>([]);
  const [vendasPorPagamento, setVendasPorPagamento] = useState<VendasPorPagamento[]>([]);
  const [dre, setDre] = useState<Dre | null>(null);
  const [resultado, setResultado] = useState<ResultadoLiquido | null>(null);
  const [aging, setAging] = useState<AgingRecebiveis | null>(null);
  const [retencao, setRetencao] = useState<RetencaoClientes | null>(null);

  const cache = useRef(new Map<string, unknown>());
  const montado = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE_FILTROS, JSON.stringify({ relatorio, dataInicio, dataFim, agrupamento }));
    } catch { /* armazenamento indisponível */ }
  }, [relatorio, dataInicio, dataFim, agrupamento]);

  const chaveFonte = (f: Fonte) => `${f}|${dataInicio}|${dataFim}|${agrupamento}`;

  const buscarFonte = async (f: Fonte): Promise<unknown> => {
    const params = { dataInicio, dataFim };
    switch (f) {
      case 'vendas': return relatorioService.getVendasPeriodo({ ...params, agrupamento });
      case 'produtos': return relatorioService.getTopProdutos({ ...params, limite: 20 });
      case 'clientes': return relatorioService.getClientesTop({ ...params, limite: 20 });
      case 'vendedores': return relatorioService.getDesempenhoVendedor(params);
      case 'estoque': return relatorioService.getEstoqueMargem({ ...params, limite: 500 });
      case 'pagamentos': return relatorioService.getVendasPorPagamento(params);
      case 'dre': return relatorioService.getDre(params);
      case 'resultado': return relatorioService.getResultadoLiquido(params);
      case 'aging': return relatorioService.getAgingRecebiveis({ dataReferencia: dataFim });
      case 'retencao': return relatorioService.getRetencaoClientes(params);
    }
  };

  const aplicarFonte = (f: Fonte, dados: unknown) => {
    if (f === 'vendas') setVendas(dados as VendasPeriodo);
    else if (f === 'produtos') setTopProdutos(dados as TopProduto[]);
    else if (f === 'clientes') setClientesTop(dados as ClienteTop[]);
    else if (f === 'vendedores') setVendedores(dados as DesempenhoVendedor[]);
    else if (f === 'estoque') setEstoque(dados as EstoqueMargem[]);
    else if (f === 'pagamentos') setVendasPorPagamento(dados as VendasPorPagamento[]);
    else if (f === 'dre') setDre(dados as Dre);
    else if (f === 'resultado') setResultado(dados as ResultadoLiquido);
    else if (f === 'aging') setAging(dados as AgingRecebiveis);
    else if (f === 'retencao') setRetencao(dados as RetencaoClientes);
  };

  const carregarFonte = async (f: Fonte) => {
    const chave = chaveFonte(f);
    if (cache.current.has(chave)) {
      aplicarFonte(f, cache.current.get(chave));
      return;
    }
    const dados = await buscarFonte(f);
    cache.current.set(chave, dados);
    aplicarFonte(f, dados);
  };

  const carregar = async () => {
    setCarregando(true);
    setErro('');
    try {
      const fontes = FONTES_DO_RELATORIO[relatorio];
      fontes.forEach(f => cache.current.delete(chaveFonte(f)));
      await Promise.all(fontes.map(carregarFonte));
      if (fontes.includes('vendas')) {
        const anterior = periodoAnterior(dataInicio, dataFim);
        setVendasAnterior(await relatorioService.getVendasPeriodo({ ...anterior, agrupamento }));
      }
    } catch {
      setErro('Não foi possível carregar os relatórios. Verifique a conexão e tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => { carregar(); }, []);

  // Troca de relatório: busca sob demanda (o cache evita repetir).
  useEffect(() => {
    if (!montado.current) { montado.current = true; return; }
    setCarregando(true);
    setErro('');
    Promise.all(FONTES_DO_RELATORIO[relatorio].map(carregarFonte))
      .catch(() => setErro('Não foi possível carregar este relatório. Tente novamente.'))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relatorio]);

  const aplicarAtalho = (dias: number | 'mes') => {
    const hoje = new Date();
    if (dias === 'mes') {
      setDataInicio(inicioMes());
      setDataFim(formatDataInput(hoje));
      return;
    }
    const inicio = new Date(hoje);
    inicio.setDate(hoje.getDate() - dias);
    setDataInicio(formatDataInput(inicio));
    setDataFim(formatDataInput(hoje));
  };

  const diasPeriodo = diasEntre(dataInicio, dataFim);

  // ---------- Derivados ----------

  /** Curva ABC sobre a receita de todos os produtos carregados. */
  const curvaAbc = (() => {
    const total = estoque.reduce((s, e) => s + e.receitaTotal, 0);
    let acumulado = 0;
    return [...estoque]
      .sort((a, b) => b.receitaTotal - a.receitaTotal)
      .map(e => {
        acumulado += e.receitaTotal;
        const acumuladoPct = total > 0 ? (acumulado / total) * 100 : 0;
        return { ...e, acumuladoPct, classe: acumuladoPct <= 80 ? 'A' : acumuladoPct <= 95 ? 'B' : 'C' };
      });
  })();

  /** Posição de estoque estimada: o sistema não guarda histórico de movimentação. */
  const estoqueNaData = estoque.map(e => {
    const inicio = e.estoqueAtual + e.quantidadeVendida;
    const consumoDia = e.quantidadeVendida / diasPeriodo;
    const cobertura = consumoDia > 0 ? Math.round(e.estoqueAtual / consumoDia) : null;
    return { ...e, estoqueInicio: inicio, cobertura };
  });

  // ---------- Exportação ----------

  const secaoVendas = (v: VendasPeriodo | null): ExportSection => ({
    title: `Vendas por Período (${dataInicio} a ${dataFim})`,
    headers: ['Período', 'Pedidos', 'Faturamento', 'Ticket Médio'],
    rows: (v?.dados ?? []).map(d => [d.periodo, d.totalPedidos, formatPreco(d.valorFinal), formatPreco(d.ticketMedio)]),
    summary: [
      { label: 'Total de Pedidos', value: String(v?.totalPedidos ?? 0) },
      { label: 'Faturamento', value: formatPreco(v?.valorTotalGeral ?? 0) },
      { label: 'Ticket Médio', value: formatPreco(v?.ticketMedioGeral ?? 0) },
    ],
  });

  const secaoProdutos = (lista: TopProduto[]): ExportSection => ({
    title: `Produtos Mais Vendidos (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Produto', 'Qtd Vendida', 'Valor Total', 'Pedidos', '% do Total'],
    rows: lista.map((p, i) => [i + 1, p.produtoNome, p.quantidadeVendida, formatPreco(p.valorTotal), p.numPedidos, `${p.percentual}%`]),
  });

  const secaoClientes = (lista: ClienteTop[]): ExportSection => ({
    title: `Clientes que Mais Compram (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Cliente', 'CPF/CNPJ', 'Pedidos', 'Faturamento', 'Ticket Médio'],
    rows: lista.map((c, i) => [i + 1, c.clienteNome, c.cpfCnpj, c.totalPedidos, formatPreco(c.valorTotal), formatPreco(c.ticketMedio)]),
  });

  const secaoVendedores = (lista: DesempenhoVendedor[]): ExportSection => ({
    title: `Desempenho por Vendedor (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Vendedor', 'Pedidos', 'Clientes', 'Faturamento', 'Ticket Médio'],
    rows: lista.map((v, i) => [i + 1, v.vendedorNome, v.totalPedidos, v.numClientes, formatPreco(v.valorTotal), formatPreco(v.ticketMedio)]),
  });

  const secaoPagamentos = (lista: VendasPorPagamento[]): ExportSection => ({
    title: `Vendas por Meio de Pagamento (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Meio de Pagamento', 'Pedidos', 'Valor Total', '% do Total', 'Ticket Médio'],
    rows: lista.map((p, i) => [i + 1, p.meioPagamento, p.totalPedidos, formatPreco(p.valorTotal), `${p.percentual}%`, formatPreco(p.ticketMedio)]),
  });

  const secaoAbc = (): ExportSection => ({
    title: `Movimento ABC (${dataInicio} a ${dataFim})`,
    headers: ['#', 'Produto', 'Classe', 'Receita', '% Acumulado', 'Estoque'],
    rows: curvaAbc.map((e, i) => [i + 1, e.produtoNome, e.classe, formatPreco(e.receitaTotal), `${e.acumuladoPct.toFixed(1)}%`, e.estoqueAtual]),
  });

  const secaoEstoqueData = (): ExportSection => ({
    title: `Estoque na data (${dataFim})`,
    headers: ['Produto', 'Estoque atual', 'Vendido no período', 'Estoque estimado no início', 'Cobertura (dias)'],
    rows: estoqueNaData.map(e => [e.produtoNome, e.estoqueAtual, e.quantidadeVendida, e.estoqueInicio, e.cobertura ?? '—']),
  });

  const secaoDre = (d: Dre | null): ExportSection => ({
    title: `DRE (${dataInicio} a ${dataFim})`,
    headers: ['Linha', 'Valor'],
    rows: d ? [
      ['Receita bruta', formatPreco(d.receitaBruta)],
      ['(-) Descontos', formatPreco(d.descontos)],
      ['(+) Acréscimos', formatPreco(d.acrescimos)],
      ['(+) Frete', formatPreco(d.frete)],
      ['= Receita líquida', formatPreco(d.receitaLiquida)],
      ['(-) CMV', formatPreco(d.cmv)],
      ['= Lucro bruto', formatPreco(d.lucroBruto)],
      ['Margem bruta', `${d.margemPercentual}%`],
    ] : [],
  });

  const secaoResultado = (r: ResultadoLiquido | null): ExportSection => ({
    title: `Resultado Líquido (${dataInicio} a ${dataFim})`,
    headers: ['Linha', 'Valor'],
    rows: r ? [
      ['Receita líquida', formatPreco(r.receitaLiquida)],
      ['(-) CMV', formatPreco(r.cmv)],
      ['= Lucro bruto', formatPreco(r.lucroBruto)],
      ['(-) Despesas pagas', formatPreco(r.despesasPagas)],
      ['= Resultado líquido', formatPreco(r.resultadoLiquido)],
      ['Margem líquida', `${r.margemLiquida}%`],
      ['Recebimentos de títulos (informativo)', formatPreco(r.recebimentosTitulos)],
    ] : [],
    summary: [
      { label: 'Resultado líquido', value: formatPreco(r?.resultadoLiquido ?? 0) },
      { label: 'Despesas pagas', value: formatPreco(r?.despesasPagas ?? 0) },
    ],
  });

  const secaoAging = (a: AgingRecebiveis | null): ExportSection => ({
    title: `Aging de Recebíveis (${dataFim})`,
    headers: ['Cliente', 'CPF/CNPJ', 'Telefone', 'Em aberto', 'Vencido', 'Títulos', 'Maior atraso (dias)', 'Bloqueado'],
    rows: (a?.clientes ?? []).map(c => [
      c.clienteNome, c.cpfCnpj ?? '', c.telefone ?? '', formatPreco(c.valorAberto),
      formatPreco(c.valorVencido), c.titulos, c.maiorAtraso, c.bloqueadoFinanceiro ? 'Sim' : 'Não',
    ]),
    summary: [
      { label: 'Total em aberto', value: formatPreco(a?.totalAberto ?? 0) },
      { label: 'Total vencido', value: formatPreco(a?.totalVencido ?? 0) },
      { label: 'Clientes', value: String(a?.clientesEmAberto ?? 0) },
    ],
  });

  const secaoRetencao = (r: RetencaoClientes | null): ExportSection => ({
    title: `Retenção de Clientes (${dataInicio} a ${dataFim})`,
    headers: ['Cliente', 'CPF/CNPJ', 'Situação', 'Pedidos', 'Valor total', 'Ticket médio', 'Última compra', 'Dias sem comprar'],
    rows: (r?.dados ?? []).map(c => [
      c.clienteNome, c.cpfCnpj, c.situacao, c.totalPedidos, formatPreco(c.valorTotal),
      formatPreco(c.ticketMedio), new Date(c.ultimaCompra).toLocaleDateString('pt-BR'), c.diasSemComprar,
    ]),
    summary: [
      { label: 'Taxa de retenção', value: `${r?.taxaRetencao ?? 0}%` },
      { label: 'LTV médio', value: formatPreco(r?.ltvMedio ?? 0) },
    ],
  });

  const secaoDaAba = (): ExportSection => {
    switch (relatorio) {
      case 'vendas-periodo': return secaoVendas(vendas);
      case 'meios-pagamento': return secaoPagamentos(vendasPorPagamento);
      case 'vendedores': return secaoVendedores(vendedores);
      case 'clientes': return secaoClientes(clientesTop);
      case 'retencao-clientes': return secaoRetencao(retencao);
      case 'produtos-top': return secaoProdutos(topProdutos);
      case 'abc': return secaoAbc();
      case 'estoque-data': return secaoEstoqueData();
      case 'dre': return secaoDre(dre);
      case 'apuracao': return secaoDre(dre);
      case 'resultado-liquido': return secaoResultado(resultado);
      case 'aging-recebiveis': return secaoAging(aging);
    }
  };

  const exportarAba = async (formato: 'pdf' | 'xlsx') => {
    const secao = secaoDaAba();
    if (secao.rows.length === 0) {
      alerta('Nenhum dado para exportar neste relatório. Gere-o primeiro.', 'aviso');
      return;
    }
    const base = `relatorio-${relatorio}-${dataInicio}_a_${dataFim}`;
    try {
      if (formato === 'pdf') {
        await exportPdf([secao], `${base}.pdf`);
      } else {
        await exportXlsx([{ name: secao.title, headers: secao.headers, rows: secao.rows }], `${base}.xlsx`);
      }
    } catch {
      alerta('Não foi possível gerar o arquivo. Tente novamente.', 'erro');
    }
  };

  const exportarCompleto = async (formato: 'pdf' | 'xlsx') => {
    setCarregando(true);
    setErro('');
    const base = `relatorio-completo-${dataInicio}_a_${dataFim}`;
    try {
      const [v, p, c, ve, es, vp, d] = await Promise.all(
        (['vendas', 'produtos', 'clientes', 'vendedores', 'estoque', 'pagamentos', 'dre'] as Fonte[]).map(buscarFonte)
      );
      const secoes: ExportSection[] = [
        secaoVendas(v as VendasPeriodo), secaoProdutos(p as TopProduto[]), secaoClientes(c as ClienteTop[]),
        secaoVendedores(ve as DesempenhoVendedor[]), secaoPagamentos(vp as VendasPorPagamento[]), secaoDre(d as Dre),
        {
          title: `Estoque (posição atual)`,
          headers: ['Produto', 'Estoque', 'Vendido', 'Receita', 'Preço Varejo', 'Custo', 'Margem', 'Margem %'],
          rows: (es as EstoqueMargem[]).map(e => [e.produtoNome, e.estoqueAtual, e.quantidadeVendida, formatPreco(e.receitaTotal), formatPreco(e.precoVarejo), formatPreco(e.precoCusto ?? 0), formatPreco(e.margemValor ?? 0), `${e.margemPercentual ?? 0}%`]),
        },
      ];
      if (secoes.every(s => s.rows.length === 0)) {
        alerta('Nenhum dado no período selecionado para exportar.', 'aviso');
        return;
      }
      if (formato === 'pdf') {
        await exportPdf(secoes, `${base}.pdf`);
      } else {
        const nomes = ['vendas', 'produtos', 'clientes', 'vendedores', 'pagamentos', 'dre', 'estoque'];
        const sheets: ExportSheet[] = secoes.map((s, i) => ({ name: nomes[i] ?? s.title, headers: s.headers, rows: s.rows }));
        await exportXlsx(sheets, `${base}.xlsx`);
      }
    } catch {
      setErro('Não foi possível carregar todos os dados para o export completo. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  // ---------- Colunas ----------

  const colunasPeriodos: ColunaRelatorio<{ periodo: string; totalPedidos: number; valorFinal: number; ticketMedio: number }>[] = [
    { chave: 'periodo', rotulo: 'Período', valor: d => d.periodo },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: d => d.totalPedidos },
    { chave: 'valor', rotulo: 'Faturamento', alinhamento: 'right', valor: d => d.valorFinal, render: d => <span className="font-semibold">{formatPreco(d.valorFinal)}</span> },
    { chave: 'ticket', rotulo: 'Ticket Médio', alinhamento: 'right', valor: d => d.ticketMedio, render: d => <span className="text-gray-500">{formatPreco(d.ticketMedio)}</span> },
  ];

  const colunasProdutos: ColunaRelatorio<TopProduto>[] = [
    colunaPosicao<TopProduto>(),
    { chave: 'nome', rotulo: 'Produto', valor: p => p.produtoNome },
    { chave: 'qtd', rotulo: 'Qtd Vendida', alinhamento: 'right', valor: p => p.quantidadeVendida },
    { chave: 'valor', rotulo: 'Valor Total', alinhamento: 'right', valor: p => p.valorTotal, render: p => <span className="font-semibold">{formatPreco(p.valorTotal)}</span> },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: p => p.numPedidos, render: p => <span className="text-gray-500">{p.numPedidos}</span> },
    {
      chave: 'pct', rotulo: '% do Total', alinhamento: 'right', valor: p => p.percentual,
      render: p => (
        <div className="flex items-center justify-end gap-2">
          <div className="h-2 w-16 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-gray-900" style={{ width: `${p.percentual}%` }} /></div>
          <span className="w-10 text-right text-xs text-gray-500">{p.percentual}%</span>
        </div>
      ),
    },
  ];

  const colunasClientes: ColunaRelatorio<ClienteTop>[] = [
    colunaPosicao<ClienteTop>(),
    { chave: 'nome', rotulo: 'Cliente', valor: c => c.clienteNome },
    { chave: 'cpf', rotulo: 'CPF/CNPJ', valor: c => c.cpfCnpj, render: c => <span className="text-gray-500">{c.cpfCnpj}</span> },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: c => c.totalPedidos },
    { chave: 'valor', rotulo: 'Faturamento', alinhamento: 'right', valor: c => c.valorTotal, render: c => <span className="font-semibold">{formatPreco(c.valorTotal)}</span> },
    { chave: 'ticket', rotulo: 'Ticket Médio', alinhamento: 'right', valor: c => c.ticketMedio, render: c => <span className="text-gray-500">{formatPreco(c.ticketMedio)}</span> },
  ];

  const colunasVendedores: ColunaRelatorio<DesempenhoVendedor>[] = [
    colunaPosicao<DesempenhoVendedor>(),
    { chave: 'nome', rotulo: 'Vendedor', valor: v => v.vendedorNome },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: v => v.totalPedidos },
    { chave: 'clientes', rotulo: 'Clientes', alinhamento: 'right', valor: v => v.numClientes },
    { chave: 'valor', rotulo: 'Faturamento', alinhamento: 'right', valor: v => v.valorTotal, render: v => <span className="font-semibold">{formatPreco(v.valorTotal)}</span> },
    { chave: 'ticket', rotulo: 'Ticket Médio', alinhamento: 'right', valor: v => v.ticketMedio, render: v => <span className="text-gray-500">{formatPreco(v.ticketMedio)}</span> },
  ];

  const colunasPagamentos: ColunaRelatorio<VendasPorPagamento>[] = [
    colunaPosicao<VendasPorPagamento>(),
    { chave: 'meio', rotulo: 'Meio de Pagamento', valor: p => p.meioPagamento, render: p => <span className="font-medium text-gray-900">{p.meioPagamento}</span> },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: p => p.totalPedidos },
    { chave: 'valor', rotulo: 'Valor Total', alinhamento: 'right', valor: p => p.valorTotal, render: p => <span className="font-semibold">{formatPreco(p.valorTotal)}</span> },
    { chave: 'pct', rotulo: '% do Total', alinhamento: 'right', valor: p => p.percentual, render: p => <span className="text-gray-500">{p.percentual}%</span> },
    { chave: 'ticket', rotulo: 'Ticket Médio', alinhamento: 'right', valor: p => p.ticketMedio, render: p => <span className="text-gray-500">{formatPreco(p.ticketMedio)}</span> },
  ];

  const colunasAbc: ColunaRelatorio<(typeof curvaAbc)[number]>[] = [
    colunaPosicao<(typeof curvaAbc)[number]>(),
    { chave: 'produto', rotulo: 'Produto', valor: e => e.produtoNome },
    {
      chave: 'classe', rotulo: 'Classe', alinhamento: 'right', valor: e => e.classe,
      render: e => <span className={`rounded px-2 py-0.5 text-xs font-bold ${e.classe === 'A' ? 'bg-emerald-100 text-emerald-700' : e.classe === 'B' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>{e.classe}</span>,
    },
    { chave: 'receita', rotulo: 'Receita', alinhamento: 'right', valor: e => e.receitaTotal, render: e => <span className="font-semibold">{formatPreco(e.receitaTotal)}</span> },
    { chave: 'acumulado', rotulo: '% Acumulado', alinhamento: 'right', valor: e => e.acumuladoPct, render: e => <span className="text-gray-500">{e.acumuladoPct.toFixed(1)}%</span> },
    { chave: 'estoque', rotulo: 'Estoque', alinhamento: 'right', valor: e => e.estoqueAtual },
  ];

  const colunasEstoqueData: ColunaRelatorio<(typeof estoqueNaData)[number]>[] = [
    { chave: 'produto', rotulo: 'Produto', valor: e => e.produtoNome, render: e => <span className="font-medium text-gray-900">{e.produtoNome}</span> },
    {
      chave: 'atual', rotulo: 'Estoque atual', alinhamento: 'right', valor: e => e.estoqueAtual,
      render: e => <span className={`font-semibold ${e.estoqueAtual <= 0 ? 'text-red-600' : e.estoqueAtual <= 5 ? 'text-amber-600' : 'text-gray-900'}`}>{e.estoqueAtual}</span>,
    },
    { chave: 'vendido', rotulo: 'Vendido no período', alinhamento: 'right', valor: e => e.quantidadeVendida },
    { chave: 'inicio', rotulo: 'Estimado no início', alinhamento: 'right', valor: e => e.estoqueInicio, render: e => <span className="text-gray-500">{e.estoqueInicio}</span> },
    {
      chave: 'cobertura', rotulo: 'Cobertura', alinhamento: 'right', valor: e => e.cobertura ?? -1,
      render: e => e.cobertura === null
        ? <span className="text-xs text-gray-400">sem vendas</span>
        : <span className={`rounded px-2 py-0.5 text-xs font-medium ${e.cobertura < 7 ? 'bg-red-100 text-red-700' : e.cobertura < 30 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{e.cobertura} dias</span>,
    },
  ];

  const colunasDespesas: ColunaRelatorio<DespesaTitulo>[] = [
    {
      chave: 'data', rotulo: 'Pagamento', valor: d => d.dataPagamento ?? '',
      render: d => <span className="text-gray-500">{d.dataPagamento ? new Date(d.dataPagamento).toLocaleDateString('pt-BR') : '—'}</span>,
    },
    { chave: 'descricao', rotulo: 'Descrição', valor: d => d.descricao },
    { chave: 'cliente', rotulo: 'Fornecedor/Cliente', valor: d => d.cliente ?? '', render: d => <span className="text-gray-500">{d.cliente ?? '—'}</span> },
    { chave: 'valor', rotulo: 'Valor', alinhamento: 'right', valor: d => d.valor, render: d => <span className="font-semibold">{formatPreco(d.valor)}</span> },
  ];

  const colunasAgingClientes: ColunaRelatorio<ClienteAging>[] = [
    { chave: 'cliente', rotulo: 'Cliente', valor: c => c.clienteNome },
    { chave: 'aberto', rotulo: 'Em aberto', alinhamento: 'right', valor: c => c.valorAberto, render: c => <span className="font-semibold">{formatPreco(c.valorAberto)}</span> },
    {
      chave: 'vencido', rotulo: 'Vencido', alinhamento: 'right', valor: c => c.valorVencido,
      render: c => <span className={c.valorVencido > 0 ? 'font-semibold text-red-600' : 'text-gray-500'}>{formatPreco(c.valorVencido)}</span>,
    },
    { chave: 'titulos', rotulo: 'Títulos', alinhamento: 'right', valor: c => c.titulos },
    { chave: 'atraso', rotulo: 'Maior atraso', alinhamento: 'right', valor: c => c.maiorAtraso, render: c => c.maiorAtraso > 0 ? `${c.maiorAtraso} dias` : '—' },
    {
      chave: 'bloqueio', rotulo: 'Bloqueado', valor: c => c.bloqueadoFinanceiro ? 'Sim' : 'Não',
      render: c => c.bloqueadoFinanceiro
        ? <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Sim</span>
        : <span className="text-gray-400">Não</span>,
    },
  ];

  const colunasAgingTitulos: ColunaRelatorio<TituloAging>[] = [
    { chave: 'titulo', rotulo: 'Título', valor: t => t.tituloId, render: t => <span className="text-gray-500">#{t.tituloId}</span> },
    { chave: 'cliente', rotulo: 'Cliente', valor: t => t.clienteNome },
    { chave: 'descricao', rotulo: 'Descrição', valor: t => t.descricao },
    { chave: 'venc', rotulo: 'Vencimento', valor: t => t.dataVencimento, render: t => new Date(t.dataVencimento).toLocaleDateString('pt-BR') },
    { chave: 'atraso', rotulo: 'Atraso', alinhamento: 'right', valor: t => t.diasAtraso, render: t => t.diasAtraso > 0 ? `${t.diasAtraso} dias` : '—' },
    { chave: 'faixa', rotulo: 'Faixa', valor: t => t.faixa },
    { chave: 'valor', rotulo: 'Em aberto', alinhamento: 'right', valor: t => t.valorAberto, render: t => <span className="font-semibold">{formatPreco(t.valorAberto)}</span> },
  ];

  const colunasRetencao: ColunaRelatorio<ClienteRetencao>[] = [
    { chave: 'cliente', rotulo: 'Cliente', valor: c => c.clienteNome },
    {
      chave: 'situacao', rotulo: 'Situação', valor: c => c.situacao,
      render: c => <span className={`rounded px-2 py-0.5 text-xs font-bold ${
        c.situacao === 'Novo' ? 'bg-blue-100 text-blue-700'
          : c.situacao === 'Recorrente' ? 'bg-emerald-100 text-emerald-700'
          : c.situacao === 'Reativado' ? 'bg-amber-100 text-amber-700'
          : 'bg-gray-100 text-gray-600'
      }`}>{c.situacao}</span>,
    },
    { chave: 'pedidos', rotulo: 'Pedidos', alinhamento: 'right', valor: c => c.totalPedidos },
    { chave: 'valor', rotulo: 'Valor total', alinhamento: 'right', valor: c => c.valorTotal, render: c => <span className="font-semibold">{formatPreco(c.valorTotal)}</span> },
    { chave: 'ticket', rotulo: 'Ticket médio', alinhamento: 'right', valor: c => c.ticketMedio, render: c => formatPreco(c.ticketMedio) },
    { chave: 'ultima', rotulo: 'Última compra', valor: c => c.ultimaCompra, render: c => new Date(c.ultimaCompra).toLocaleDateString('pt-BR') },
    {
      chave: 'dias', rotulo: 'Dias sem comprar', alinhamento: 'right', valor: c => c.diasSemComprar,
      render: c => <span className={c.diasSemComprar > 90 ? 'font-semibold text-red-600' : 'text-gray-500'}>{c.diasSemComprar}</span>,
    },
  ];

  // ---------- KPIs contextuais ----------

  const kpis: KpiAba[] = (() => {
    switch (relatorio) {
      case 'vendas-periodo':
        return [
          { label: 'Total de Pedidos', valor: String(vendas?.totalPedidos ?? '—'), cor: 'bg-blue-50 text-blue-600', variacao: { atual: vendas?.totalPedidos ?? 0, anterior: vendasAnterior?.totalPedidos ?? 0 } },
          { label: 'Faturamento Total', valor: formatPreco(vendas?.valorTotalGeral ?? 0), cor: 'bg-green-50 text-green-600', variacao: { atual: vendas?.valorTotalGeral ?? 0, anterior: vendasAnterior?.valorTotalGeral ?? 0 } },
          { label: 'Ticket Médio', valor: formatPreco(vendas?.ticketMedioGeral ?? 0), cor: 'bg-purple-50 text-purple-600', variacao: { atual: vendas?.ticketMedioGeral ?? 0, anterior: vendasAnterior?.ticketMedioGeral ?? 0 } },
        ];
      case 'meios-pagamento':
        return [
          { label: 'Meios Usados', valor: String(vendasPorPagamento.length), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Faturamento', valor: formatPreco(vendasPorPagamento.reduce((s, p) => s + p.valorTotal, 0)), cor: 'bg-green-50 text-green-600' },
          { label: 'Mais Usado', valor: vendasPorPagamento[0]?.meioPagamento ?? '—', cor: 'bg-purple-50 text-purple-600' },
        ];
      case 'vendedores':
        return [
          { label: 'Vendedores', valor: String(vendedores.length), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Maior Faturamento', valor: formatPreco(vendedores[0]?.valorTotal ?? 0), cor: 'bg-green-50 text-green-600' },
          { label: 'Pedidos do Top', valor: String(vendedores[0]?.totalPedidos ?? 0), cor: 'bg-purple-50 text-purple-600' },
        ];
      case 'clientes':
        return [
          { label: 'Clientes Atendidos', valor: String(clientesTop.length), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Maior Faturamento', valor: formatPreco(clientesTop[0]?.valorTotal ?? 0), cor: 'bg-green-50 text-green-600' },
          { label: 'Ticket Médio Top', valor: formatPreco(clientesTop[0]?.ticketMedio ?? 0), cor: 'bg-purple-50 text-purple-600' },
        ];
      case 'produtos-top':
        return [
          { label: 'Produtos Listados', valor: String(topProdutos.length), cor: 'bg-orange-50 text-orange-600' },
          { label: 'Qtd Vendida', valor: String(topProdutos.reduce((s, p) => s + p.quantidadeVendida, 0)), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Maior Faturamento', valor: formatPreco(topProdutos[0]?.valorTotal ?? 0), cor: 'bg-green-50 text-green-600' },
        ];
      case 'abc': {
        const porClasse = (c: string) => curvaAbc.filter(e => e.classe === c);
        return (['A', 'B', 'C'] as const).map(c => ({
          label: `Classe ${c}`,
          valor: `${porClasse(c).length} produtos`,
          cor: c === 'A' ? 'bg-emerald-50 text-emerald-600' : c === 'B' ? 'bg-amber-50 text-amber-600' : 'bg-gray-100 text-gray-500',
        }));
      }
      case 'estoque-data':
        return [
          { label: 'Produtos', valor: String(estoqueNaData.length), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Sem estoque', valor: String(estoqueNaData.filter(e => e.estoqueAtual <= 0).length), cor: 'bg-red-50 text-red-600' },
          { label: 'Cobertura < 7 dias', valor: String(estoqueNaData.filter(e => e.cobertura !== null && e.cobertura < 7).length), cor: 'bg-amber-50 text-amber-600' },
        ];
      case 'dre':
      case 'apuracao':
        return [
          { label: 'Receita Líquida', valor: formatPreco(dre?.receitaLiquida ?? 0), cor: 'bg-blue-50 text-blue-600' },
          { label: 'CMV', valor: formatPreco(dre?.cmv ?? 0), cor: 'bg-amber-50 text-amber-600' },
          { label: 'Lucro Bruto', valor: formatPreco(dre?.lucroBruto ?? 0), cor: (dre?.lucroBruto ?? 0) >= 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600' },
          { label: 'Margem Bruta', valor: `${dre?.margemPercentual ?? 0}%`, cor: 'bg-purple-50 text-purple-600' },
        ];
      case 'resultado-liquido':
        return [
          { label: 'Lucro Bruto', valor: formatPreco(resultado?.lucroBruto ?? 0), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Despesas Pagas', valor: formatPreco(resultado?.despesasPagas ?? 0), cor: 'bg-amber-50 text-amber-600' },
          { label: 'Resultado Líquido', valor: formatPreco(resultado?.resultadoLiquido ?? 0), cor: (resultado?.resultadoLiquido ?? 0) >= 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600' },
          { label: 'Margem Líquida', valor: `${resultado?.margemLiquida ?? 0}%`, cor: 'bg-purple-50 text-purple-600' },
        ];
      case 'aging-recebiveis':
        return [
          { label: 'Total em Aberto', valor: formatPreco(aging?.totalAberto ?? 0), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Vencido', valor: formatPreco(aging?.totalVencido ?? 0), cor: 'bg-red-50 text-red-600' },
          { label: 'Clientes', valor: String(aging?.clientesEmAberto ?? 0), cor: 'bg-purple-50 text-purple-600' },
          { label: 'Títulos', valor: String(aging?.titulosEmAberto ?? 0), cor: 'bg-gray-100 text-gray-500' },
        ];
      case 'retencao-clientes':
        return [
          { label: 'Taxa de Retenção', valor: `${retencao?.taxaRetencao ?? 0}%`, cor: 'bg-emerald-50 text-emerald-600' },
          { label: 'LTV Médio', valor: formatPreco(retencao?.ltvMedio ?? 0), cor: 'bg-purple-50 text-purple-600' },
          { label: 'Novos', valor: String(retencao?.novos ?? 0), cor: 'bg-blue-50 text-blue-600' },
          { label: 'Inativos', valor: String(retencao?.inativos ?? 0), cor: 'bg-red-50 text-red-600' },
        ];
    }
  })();

  const categoriaAtiva = CATEGORIAS.find(c => c.relatorios.some(r => r.id === relatorio)) ?? CATEGORIAS[0];
  const relatorioAtivo = categoriaAtiva.relatorios.find(r => r.id === relatorio) ?? categoriaAtiva.relatorios[0];
  const tituloPeriodo = agrupamento === 'semanal' ? 'Vendas por Semana' : agrupamento === 'mensal' ? 'Vendas por Mês' : 'Vendas por Dia';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to={`/${getSlug()}`} className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-serif font-bold text-gray-900">Relatórios</h1>
          <p className="text-gray-500 mt-1">Métricas de vendas, produtos e financeiro.</p>
        </div>
      </div>

      {/* Categorias */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIAS.map(c => {
          const ativa = c.id === categoriaAtiva.id;
          return (
            <button
              key={c.id}
              onClick={() => setRelatorio(c.relatorios[0].id)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition-all ${ativa ? 'bg-white shadow-sm text-black ring-1 ring-gray-200/50' : 'text-gray-500 hover:text-gray-700 hover:bg-white/50'}`}
            >
              <c.icon size={16} /> {c.label}
            </button>
          );
        })}
      </div>

      {/* Relatórios da categoria */}
      <div className="flex flex-wrap gap-2">
        {categoriaAtiva.relatorios.map(r => (
          <button
            key={r.id}
            onClick={() => setRelatorio(r.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${relatorio === r.id ? 'border-primary bg-primary text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-primary/40'}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 p-6">
        <div className="mb-5">
          <h2 className="text-sm font-semibold text-gray-800">{relatorioAtivo.label}</h2>
          <p className="text-xs text-gray-400 mt-0.5">{relatorioAtivo.descricao}</p>
        </div>

        <div className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {kpis.map(k => (
              <div key={k.label} className={`rounded-xl p-4 ${k.cor}`}>
                <p className="text-xs uppercase tracking-wider font-semibold">{k.label}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1 truncate" title={k.valor}>{k.valor}</p>
                {k.variacao && <Variacao atual={k.variacao.atual} anterior={k.variacao.anterior} />}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-gray-400" />
            <input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary" />
            <span className="text-gray-400">até</span>
            <input type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary" />
          </div>

          <div className="flex items-center gap-1">
            {([['Hoje', 0], ['7 dias', 6], ['30 dias', 29]] as const).map(([rotulo, dias]) => (
              <button key={rotulo} onClick={() => aplicarAtalho(dias)} className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:bg-gray-100 transition-colors">{rotulo}</button>
            ))}
            <button onClick={() => aplicarAtalho('mes')} className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:bg-gray-100 transition-colors">Este mês</button>
          </div>

          {relatorio === 'vendas-periodo' && (
            <select
              value={agrupamento}
              onChange={e => setAgrupamento(e.target.value as Agrupamento)}
              className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white cursor-pointer outline-none focus:border-primary"
              aria-label="Agrupamento do relatório de vendas"
            >
              <option value="diario">Diário</option>
              <option value="semanal">Semanal</option>
              <option value="mensal">Mensal</option>
            </select>
          )}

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
            {relatorio === 'vendas-periodo' && vendas && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">{tituloPeriodo}</h3>
                  <GraficoLinha dados={vendas.dados.map(d => ({ rotulo: d.periodo, valor: d.valorFinal }))} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Detalhe por período</h3>
                  <TabelaRelatorio colunas={colunasPeriodos} dados={vendas.dados} chave={d => d.periodo} placeholderBusca="Buscar período..." />
                </div>
              </div>
            )}

            {relatorio === 'meios-pagamento' && (
              <div>
                <GraficoRosca dados={vendasPorPagamento.map(p => ({ rotulo: p.meioPagamento, valor: p.valorTotal }))} />
                <div className="mt-4">
                  <TabelaRelatorio colunas={colunasPagamentos} dados={vendasPorPagamento} chave={(_p, i) => i} placeholderBusca="Buscar meio de pagamento..." />
                </div>
              </div>
            )}

            {relatorio === 'vendedores' && (
              <TabelaRelatorio colunas={colunasVendedores} dados={vendedores} chave={v => v.vendedorId} placeholderBusca="Buscar vendedor..." />
            )}

            {relatorio === 'clientes' && (
              <TabelaRelatorio colunas={colunasClientes} dados={clientesTop} chave={c => c.clienteId} placeholderBusca="Buscar cliente..." />
            )}

            {relatorio === 'produtos-top' && (
              <TabelaRelatorio colunas={colunasProdutos} dados={topProdutos} chave={p => p.produtoId} placeholderBusca="Buscar produto..." />
            )}

            {relatorio === 'abc' && (
              <div>
                <div className="mb-4 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-500">
                  Classe A: produtos que somam até 80% da receita · B: até 95% · C: os demais. Ordenado por receita no período.
                </div>
                <TabelaRelatorio colunas={colunasAbc} dados={curvaAbc} chave={e => e.produtoId} placeholderBusca="Buscar produto..." porPagina={20} />
              </div>
            )}

            {relatorio === 'estoque-data' && (
              <div>
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  O sistema não guarda histórico de movimentação de estoque. A posição no início do período é <strong>estimada</strong>: estoque atual + quantidade vendida no período. A cobertura é o estoque atual dividido pelo consumo médio diário.
                </div>
                <TabelaRelatorio colunas={colunasEstoqueData} dados={estoqueNaData} chave={e => e.produtoId} placeholderBusca="Buscar produto..." porPagina={20} />
              </div>
            )}

            {(relatorio === 'dre' || relatorio === 'apuracao') && dre && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 overflow-x-auto">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">DRE do período</h3>
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {[
                        ['Receita bruta', dre.receitaBruta, 'text-gray-900 font-semibold'],
                        ['(-) Descontos', -dre.descontos, 'text-red-600'],
                        ['(+) Acréscimos', dre.acrescimos, 'text-gray-500'],
                        ['(+) Frete', dre.frete, 'text-gray-500'],
                        ['= Receita líquida', dre.receitaLiquida, 'text-gray-900 font-bold border-t'],
                        ['(-) CMV (custo dos produtos vendidos)', -dre.cmv, 'text-red-600'],
                        ['= Lucro bruto', dre.lucroBruto, dre.lucroBruto >= 0 ? 'text-emerald-700 font-bold border-t' : 'text-red-700 font-bold border-t'],
                      ].map(([rotulo, valor, classe]) => (
                        <tr key={String(rotulo)} className="border-b border-gray-100">
                          <td className={`py-2.5 ${classe}`}>{rotulo}</td>
                          <td className={`py-2.5 text-right ${classe}`}>{formatPreco(valor as number)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-2.5 font-semibold text-gray-700">Margem bruta</td>
                        <td className="py-2.5 text-right font-bold text-purple-700">{dre.margemPercentual}%</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="mt-3 text-[11px] text-gray-400">CMV calculado com o custo cadastrado de cada produto no momento do relatório.</p>
                </div>

                {relatorio === 'apuracao' && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Pagamentos</h3>
                    <GraficoRosca dados={vendasPorPagamento.map(p => ({ rotulo: p.meioPagamento, valor: p.valorTotal }))} />
                  </div>
                )}
              </div>
            )}

            {relatorio === 'resultado-liquido' && resultado && (
              <div className="space-y-6">
                <div className="overflow-x-auto">
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Resultado do período</h3>
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {([
                        ['Receita líquida', resultado.receitaLiquida, 'text-gray-900 font-semibold'],
                        ['(-) CMV (custo dos produtos vendidos)', -resultado.cmv, 'text-red-600'],
                        ['= Lucro bruto', resultado.lucroBruto, 'text-gray-900 font-bold border-t'],
                        ['(-) Despesas pagas no período', -resultado.despesasPagas, 'text-red-600'],
                        ['= Resultado líquido', resultado.resultadoLiquido, resultado.resultadoLiquido >= 0 ? 'text-emerald-700 font-bold border-t' : 'text-red-700 font-bold border-t'],
                      ] as const).map(([rotulo, valor, classe]) => (
                        <tr key={rotulo} className="border-b border-gray-100">
                          <td className={`py-2.5 ${classe}`}>{rotulo}</td>
                          <td className={`py-2.5 text-right ${classe}`}>{formatPreco(valor)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-2.5 font-semibold text-gray-700">Margem líquida</td>
                        <td className="py-2.5 text-right font-bold text-purple-700">{resultado.margemLiquida}%</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 text-gray-500">Recebimentos de títulos no período (informativo)</td>
                        <td className="py-2.5 text-right text-gray-500">{formatPreco(resultado.recebimentosTitulos)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="mt-3 text-[11px] text-gray-400">
                    Despesas = parcelas pagas de títulos do tipo “Pagar”. Recebimentos de títulos aparecem só como informação:
                    a receita das vendas já está no lucro bruto e somá-la contaria a mesma venda duas vezes.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Despesas pagas</h3>
                  <TabelaRelatorio colunas={colunasDespesas} dados={resultado.despesas} chave={(d, i) => `${d.tituloId}-${i}`} placeholderBusca="Buscar despesa..." porPagina={10} />
                </div>
              </div>
            )}

            {relatorio === 'aging-recebiveis' && aging && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {aging.faixas.map(f => (
                    <div key={f.faixa} className={`rounded-xl border p-4 ${f.faixa === 'A vencer' ? 'border-blue-100 bg-blue-50' : f.faixa === '90+' ? 'border-red-200 bg-red-50' : 'border-amber-100 bg-amber-50'}`}>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{f.faixa}</p>
                      <p className="mt-1 text-lg font-bold text-gray-900">{formatPreco(f.valor)}</p>
                      <p className="text-[11px] text-gray-400">{f.quantidade} parcela{f.quantidade !== 1 ? 's' : ''}</p>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Clientes com valores em aberto</h3>
                  <TabelaRelatorio colunas={colunasAgingClientes} dados={aging.clientes} chave={c => c.clienteId ?? c.clienteNome} placeholderBusca="Buscar cliente..." porPagina={10} />
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-3">Parcelas em aberto</h3>
                  <TabelaRelatorio colunas={colunasAgingTitulos} dados={aging.dados} chave={t => t.parcelaId} placeholderBusca="Buscar título..." porPagina={10} />
                </div>
              </div>
            )}

            {relatorio === 'retencao-clientes' && retencao && (
              <div className="space-y-4">
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-xs text-gray-500">
                  <strong className="text-gray-700">{retencao.clientesAtivos}</strong> clientes ativos no período · {retencao.novos} novos · {retencao.recorrentes} recorrentes · {retencao.reativados} reativados · {retencao.inativos} inativos há mais de {retencao.diasInatividade} dias.
                  A taxa de retenção compara quem comprou no período anterior e voltou a comprar neste.
                </div>
                <TabelaRelatorio colunas={colunasRetencao} dados={retencao.dados} chave={c => c.clienteId} placeholderBusca="Buscar cliente..." porPagina={20} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
