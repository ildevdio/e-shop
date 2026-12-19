import { alerta } from '../store/alertaStore';
import { useEffect, useState, useCallback } from 'react';
import { Plus, Search, RotateCcw, Loader2, ChevronRight, Wallet, CreditCard, X, ArrowDownLeft, ArrowUpRight, CalendarDays } from 'lucide-react';
import { useSistemaStore } from '../store/sistemaStore';
import titulosService, {
  type Titulo, type TituloListItem, type CriarTituloDto, type CriarParcelaDto, type Parcela,
} from '../services/titulosService';

export default function FinanceiroTitulos() {
  const moduloAtivo = useSistemaStore((s) => s.config.moduloFinanceiroAtivo);

  const [titulos, setTitulos] = useState<TituloListItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroStatus, setFiltroStatus] = useState('');
  const [busca, setBusca] = useState('');
  // Cada tipo tem sua própria aba; a data filtra as duas pelo vencimento.
  const [abaTipo, setAbaTipo] = useState<'Receber' | 'Pagar'>('Receber');
  const [vencimentoDe, setVencimentoDe] = useState('');
  const [vencimentoAte, setVencimentoAte] = useState('');

  // Modais
  const [modalAberto, setModalAberto] = useState(false);
  const [modalTipo, setModalTipo] = useState<'novo' | 'detalhe'>('novo');
  const [tituloSelecionado, setTituloSelecionado] = useState<Titulo | null>(null);
  const [salvando, setSalvando] = useState(false);
  // Baixa de parcela: o formulário abre dentro do detalhe do título.
  const [parcelaBaixando, setParcelaBaixando] = useState<Parcela | null>(null);
  const [formBaixa, setFormBaixa] = useState({ valorPago: 0, dataPagamento: '', observacao: '' });
  const [processandoBaixa, setProcessandoBaixa] = useState(false);

  // Form novo título
  const [novo, setNovo] = useState<CriarTituloDto>({
    tipo: 'Receber',
    descricao: '',
    valorTotal: 0,
    parcelas: [],
  });
  const [novaParcela, setNovaParcela] = useState<CriarParcelaDto>({
    numeroParcela: 1,
    valor: 0,
    dataVencimento: new Date().toISOString().split('T')[0],
  });

  const carregar = useCallback(async () => {
    setCarregando(true);
    const lista = await titulosService.listar({
      status: filtroStatus || undefined,
      busca: busca || undefined,
      vencimentoDe: vencimentoDe || undefined,
      vencimentoAte: vencimentoAte || undefined,
    });
    setTitulos(lista);
    setCarregando(false);
  }, [filtroStatus, busca, vencimentoDe, vencimentoAte]);

  useEffect(() => { carregar(); }, [carregar]);

  if (!moduloAtivo) {
    return (
      <div className="p-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <h2 className="text-lg font-semibold text-amber-900 flex items-center gap-2">
            <X className="w-5 h-5" /> Módulo Financeiro desligado
          </h2>
          <p className="text-amber-800 mt-1 text-sm">
            O módulo Financeiro não está ativo para esta empresa. Peça à Focus para
            habilitá-lo no cadastro da empresa (toggle "Financeiro").
          </p>
        </div>
      </div>
    );
  }

  const adicionarParcela = () => {
    const v = Number(novaParcela.valor) || 0;
    if (!novaParcela.dataVencimento || v <= 0) return;
    setNovo(prev => ({
      ...prev,
      parcelas: [...(prev.parcelas ?? []), { ...novaParcela, valor: v }],
    }));
    setNovaParcela(prev => ({ ...prev, numeroParcela: prev.numeroParcela + 1, valor: 0 }));
  };

  const removerParcela = (idx: number) => {
    setNovo(prev => ({ ...prev, parcelas: (prev.parcelas ?? []).filter((_, i) => i !== idx) }));
  };

  const saldoParcelas = (novo.parcelas ?? []).reduce((s, p) => s + p.valor, 0);
  // O servidor recusa parcela que não fecha com o total; avisar antes evita
  // o operador preencher tudo e só descobrir no clique de criar.
  const parcelasInvalidas = (novo.parcelas ?? []).length > 0 && Math.abs(saldoParcelas - novo.valorTotal) > 0.009;

  const salvarNovoTitulo = async () => {
    if (!novo.descricao.trim()) return;
    if (novo.valorTotal <= 0) return;
    setSalvando(true);
    try {
      const dto: CriarTituloDto = {
        tipo: novo.tipo,
        descricao: novo.descricao,
        numeroDocumento: (novo as any).numeroDocumento || undefined,
        valorTotal: novo.valorTotal,
        clienteId: (novo as any).clienteId || undefined,
        dataEmissao: novo.dataEmissao || new Date().toISOString().split('T')[0],
        dataVencimento: (novo as any).dataVencimento || undefined,
        observacao: (novo as any).observacao || undefined,
        parcelas: (novo.parcelas ?? []).length > 0 ? novo.parcelas : undefined,
      };
      await titulosService.criar(dto);
      setModalAberto(false);
      setNovo({ tipo: 'Receber', descricao: '', valorTotal: 0, parcelas: [] });
      setNovaParcela({ numeroParcela: 1, valor: 0, dataVencimento: new Date().toISOString().split('T')[0] });
      await carregar();
    } catch (e: any) {
      alerta(e?.response?.data?.message || 'Não foi possível criar o título.');
    } finally {
      setSalvando(false);
    }
  };

  const abrirDetalhe = async (id: number) => {
    setModalTipo('detalhe');
    setTituloSelecionado(null);
    setParcelaBaixando(null);
    setModalAberto(true);
    try {
      const t = await titulosService.obter(id);
      setTituloSelecionado(t);
    } catch {
      setModalAberto(false);
    }
  };

  const recarregarDetalhe = async (id: number) => {
    const t = await titulosService.obter(id);
    setTituloSelecionado(t);
  };

  const abrirBaixa = (p: Parcela) => {
    setParcelaBaixando(p);
    setFormBaixa({
      valorPago: p.valor,
      dataPagamento: new Date().toISOString().split('T')[0],
      observacao: '',
    });
  };

  const confirmarBaixa = async () => {
    if (!tituloSelecionado || !parcelaBaixando) return;
    if (formBaixa.valorPago <= 0) {
      alerta('Informe o valor pago.');
      return;
    }
    setProcessandoBaixa(true);
    try {
      await titulosService.baixarParcela(tituloSelecionado.id, parcelaBaixando.id, {
        valorPago: formBaixa.valorPago,
        dataPagamento: formBaixa.dataPagamento || undefined,
        observacao: formBaixa.observacao || undefined,
      });
      await recarregarDetalhe(tituloSelecionado.id);
      setParcelaBaixando(null);
      await carregar();
    } catch (e: any) {
      alerta(e?.response?.data?.message || 'Não foi possível baixar a parcela.');
    } finally {
      setProcessandoBaixa(false);
    }
  };

  const estornarParcela = async (parcelaId: number) => {
    if (!tituloSelecionado || !window.confirm('Estornar esta parcela?')) return;
    try {
      await titulosService.estornarParcela(tituloSelecionado.id, parcelaId);
      await recarregarDetalhe(tituloSelecionado.id);
      await carregar();
    } catch (e: any) {
      alerta(e?.response?.data?.message || 'Não foi possível estornar a parcela.');
    }
  };

  const cancelarTitulo = async (id: number) => {
    if (!window.confirm('Deseja realmente cancelar este título?')) return;
    try {
      await titulosService.cancelar(id);
      if (tituloSelecionado?.id === id) {
        setTituloSelecionado(null);
        setModalAberto(false);
      }
      await carregar();
    } catch (e: any) {
      alerta(e?.response?.data?.message || 'Não foi possível cancelar o título.');
    }
  };

  const listaAba = titulos.filter((t) => t.tipo === abaTipo);

  // Uma linha é usada nas duas abas (a pagar e a receber); o tipo já está
  // na aba ativa, então a coluna "Tipo" sai da tabela.
  const linhaTitulo = (t: TituloListItem) => (
    <tr key={t.id} className="border-b hover:bg-gray-50/50 transition">
      <td className="p-3 text-sm font-medium">{t.id}</td>
      <td className="p-3 text-sm">{t.descricao}</td>
      <td className="p-3 text-sm">{t.clienteNome || '—'}</td>
      <td className="p-3 text-sm">
        {t.parcelasTotal > 0 ? (
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${t.parcelasPagas === t.parcelasTotal ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}
            title={`${t.parcelasPagas} de ${t.parcelasTotal} parcelas pagas`}
          >
            {t.parcelasPagas}/{t.parcelasTotal}
          </span>
        ) : (
          <span className="text-xs text-gray-400">À vista</span>
        )}
      </td>
      <td className="p-3 text-sm text-right font-medium">
        R$ {t.valorTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
      </td>
      <td className="p-3 text-sm text-right font-medium">
        <span className={t.saldoDevedor > 0 ? 'text-rose-600' : 'text-green-600'}>
          R$ {t.saldoDevedor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
        </span>
      </td>
      <td className="p-3 text-sm">
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
          t.status === 'Quitado' ? 'bg-green-100 text-green-800' :
          t.status === 'Vencido' ? 'bg-rose-100 text-rose-800' :
          t.status === 'Cancelado' ? 'bg-gray-100 text-gray-700' :
          t.status === 'Parcial' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'
        }`}>
          {t.status}
        </span>
      </td>
      <td className="p-3 text-sm text-center">
        {(() => {
          // Vencimento da próxima parcela em aberto; sem parcelas, o do título.
          const venc = t.proximoVencimento ?? t.dataVencimento;
          if (!venc) return '—';
          return (
            <>
              {new Date(venc).toLocaleDateString('pt-BR')}
              {t.vencido && <span className="text-rose-600 text-xs ml-1">• Vencido</span>}
            </>
          );
        })()}
      </td>
      <td className="p-3 text-sm text-right">
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => abrirDetalhe(t.id)}
            className="p-2 text-gray-500 hover:text-primary"
            title="Detalhes e parcelas"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {t.status !== 'Quitado' && t.status !== 'Cancelado' && (
            <button
              onClick={() => cancelarTitulo(t.id)}
              className="p-2 text-rose-500 hover:bg-rose-50 rounded"
              title="Cancelar título"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Títulos Financeiros</h1>
          <p className="text-sm text-gray-500">
            Contas a pagar e a receber com parcelas e vencimentos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setModalTipo('novo');
              setTituloSelecionado(null);
              setModalAberto(true);
            }}
            className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" /> Novo Título
          </button>
        </div>
      </div>

      {/* Abas: cada tipo é uma lista própria, com contagem e saldo em aberto. */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(['Receber', 'Pagar'] as const).map((tipo) => {
          const lista = titulos.filter((t) => t.tipo === tipo);
          const saldo = lista.reduce((s, t) => s + t.saldoDevedor, 0);
          const ativa = abaTipo === tipo;
          const receber = tipo === 'Receber';
          return (
            <button
              key={tipo}
              onClick={() => setAbaTipo(tipo)}
              aria-pressed={ativa}
              className={`rounded-xl border p-4 text-left transition ${
                ativa
                  ? receber ? 'border-green-600 bg-green-50/70' : 'border-rose-600 bg-rose-50/70'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-2 text-xs font-bold uppercase ${receber ? 'text-green-800' : 'text-rose-800'}`}>
                  {receber ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  {receber ? 'A receber' : 'A pagar'}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${receber ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'}`}>
                  {lista.length}
                </span>
              </div>
              <div className={`mt-1 text-2xl font-bold ${receber ? 'text-green-700' : 'text-rose-700'}`}>
                R$ {saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-gray-500">saldo em aberto</div>
            </button>
          );
        })}
      </div>

      <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-gray-400" />
            <input
              className="ml-1 text-sm border-gray-300 focused:border-blue-500 rounded-lg block w-full sm:w-auto"
              placeholder="Buscar título, documento ou cliente..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              className="text-sm border-gray-300 rounded-lg px-2 py-1.5"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
            >
              <option value="">Todos os status</option>
              <option value="Aberto">Aberto</option>
              <option value="Parcial">Parcial</option>
              <option value="Quitado">Quitado</option>
              <option value="Vencido">Vencido</option>
              <option value="Cancelado">Cancelado</option>
            </select>
            <button
              onClick={carregar}
              className="text-sm bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg text-gray-700 flex items-center gap-2"
            >
              <RotateCcw className="w-3 h-3" /> Atualizar
            </button>
          </div>
        </div>

        {/* Consulta por data: filtra pelo vencimento nos dois sentidos. */}
        <div className="flex flex-wrap items-center gap-2 border-b bg-gray-50/50 px-4 py-2.5 text-xs text-gray-600">
          <CalendarDays className="h-3.5 w-3.5 text-gray-400" />
          <span className="font-semibold">Vencimento</span>
          <input
            type="date"
            value={vencimentoDe}
            onChange={(e) => setVencimentoDe(e.target.value)}
            className="rounded-lg border-gray-300 px-2 py-1 text-xs"
            aria-label="Vencimento de"
          />
          <span>até</span>
          <input
            type="date"
            value={vencimentoAte}
            onChange={(e) => setVencimentoAte(e.target.value)}
            className="rounded-lg border-gray-300 px-2 py-1 text-xs"
            aria-label="Vencimento até"
          />
          {(vencimentoDe || vencimentoAte) && (
            <button
              onClick={() => { setVencimentoDe(''); setVencimentoAte(''); }}
              className="rounded-lg px-2 py-1 font-medium text-gray-500 hover:bg-gray-200"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b bg-gray-50 text-sm text-gray-600">
                <th className="p-3 font-medium">#</th>
                <th className="p-3 font-medium">Descrição</th>
                <th className="p-3 font-medium">Cliente</th>
                <th className="p-3 font-medium">Parcelas</th>
                <th className="p-3 font-medium text-right">Valor Total</th>
                <th className="p-3 font-medium text-right">Saldo</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium text-center">Vencimento</th>
                <th className="p-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan={9} className="p-4 text-center">
                    <Loader2 className="w-5 h-5 animate-spin" /> Carregando...
                  </td>
                </tr>
              ) : listaAba.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-4 text-center text-gray-500">
                    Nenhum título {abaTipo === 'Receber' ? 'a receber' : 'a pagar'} encontrado.
                  </td>
                </tr>
              ) : (
                listaAba.map(linhaTitulo)
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalAberto && (
        <>
          {/* Modal */}
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setModalAberto(false)} />
            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
              <div className="p-5 border-b flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  {modalTipo === 'novo' ? 'Novo Título' : 'Detalhes do Título'}
                </h2>
                <button onClick={() => setModalAberto(false)} className="text-gray-400 hover:text-gray-700">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto">
                {modalTipo === 'novo' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Tipo</label>
                        <select
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          value={novo.tipo}
                          onChange={(e) => setNovo({ ...novo, tipo: e.target.value as 'Pagar' | 'Receber' })}
                        >
                          <option value="Receber">Receber</option>
                          <option value="Pagar">Pagar</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Data emissão</label>
                        <input
                          type="date"
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          value={novo.dataEmissao || ''}
                          onChange={(e) => setNovo({ ...novo, dataEmissao: e.target.value }) as any}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Descrição</label>
                      <input
                        className="w-full border rounded-lg px-3 py-2 text-sm"
                        placeholder="Ex.: Compra de mercadoria - Fornecedor X"
                        value={novo.descricao}
                        onChange={(e) => setNovo({ ...novo, descricao: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Valor total (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          value={novo.valorTotal}
                          onChange={(e) => setNovo({ ...novo, valorTotal: Number(e.target.value) || 0 })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Cliente (opcional)</label>
                        <input
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          placeholder="ID do cliente"
                          value={String((novo as any).clienteId || '')}
                          onChange={(e) => setNovo({ ...novo, clienteId: Number(e.target.value) || undefined }) as any}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Número do documento (opcional)</label>
                        <input
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          placeholder="Ex.: NF-e 1234"
                          value={(novo as any).numeroDocumento || ''}
                          onChange={(e) => setNovo({ ...novo, numeroDocumento: e.target.value }) as any}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Data vencimento (opcional)</label>
                        <input
                          type="date"
                          className="w-full border rounded-lg px-3 py-2 text-sm"
                          value={(novo as any).dataVencimento || ''}
                          onChange={(e) => setNovo({ ...novo, dataVencimento: e.target.value }) as any}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Observação (opcional)</label>
                      <textarea
                        className="w-full border rounded-lg px-3 py-2 text-sm"
                        rows={2}
                        value={(novo as any).observacao || ''}
                        onChange={(e) => setNovo({ ...novo, observacao: e.target.value }) as any}
                      />
                    </div>

                    <div className="pt-4 border-t">
                      <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                        <Wallet className="w-4 h-4" /> Parcelas
                        <span className="ml-2 text-xs text-gray-500">
                          Saldo: R$ {saldoParcelas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </h3>
                      <div className="space-y-2">
                        {(novo.parcelas ?? []).map((p, i) => (
                          <div key={i} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg border">
                            <span className="text-sm font-medium w-8 text-gray-600">#{p.numeroParcela}</span>
                            <span className="flex-1 text-sm">
                              {new Date(p.dataVencimento).toLocaleDateString('pt-BR')}
                            </span>
                            <span className="text-sm font-mono text-right w-24">
                              R$ {p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                            <button
                              onClick={() => removerParcela(i)}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        {(novo.parcelas ?? []).length === 0 && (
                          <p className="text-xs text-gray-400 text-center py-2">
                            Nenhuma parcela adicionada (título à vista).
                          </p>
                        )}
                        {parcelasInvalidas && (
                          <p className="text-xs text-rose-600 font-medium">
                            A soma das parcelas (R$ {saldoParcelas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) difere do valor total do título.
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-3 pt-2">
                        <input
                          type="number"
                          step="1"
                          min="1"
                          className="border rounded-lg px-3 py-2 text-sm"
                          value={novaParcela.numeroParcela}
                          onChange={(e) =>
                            setNovaParcela({ ...novaParcela, numeroParcela: Number(e.target.value) || 1 })
                          }
                        />
                        <input
                          type="number"
                          step="0.01"
                          className="border rounded-lg px-3 py-2 text-sm"
                          placeholder="Valor"
                          value={novaParcela.valor}
                          onChange={(e) => setNovaParcela({ ...novaParcela, valor: Number(e.target.value) || 0 })}
                        />
                        <input
                          type="date"
                          className="border rounded-lg px-3 py-2 text-sm"
                          value={novaParcela.dataVencimento}
                          onChange={(e) => setNovaParcela({ ...novaParcela, dataVencimento: e.target.value })}
                        />
                        <button
                          onClick={adicionarParcela}
                          className="border border-dashed rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 flex items-center justify-center gap-2"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {modalTipo === 'detalhe' && tituloSelecionado && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Tipo</div>
                        <div className="font-medium">{tituloSelecionado.tipo}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Status</div>
                        <div className="font-medium">{tituloSelecionado.status}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Valor total</div>
                        <div className="font-medium">
                          R$ {tituloSelecionado.valorTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Valor pago</div>
                        <div className="font-medium">
                          R$ {tituloSelecionado.valorPago.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Saldo devedor</div>
                        <div className="font-medium text-rose-600">
                          R$ {tituloSelecionado.saldoDevedor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Cliente</div>
                        <div className="font-medium">{tituloSelecionado.clienteNome || '—'}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Emissão</div>
                        <div className="font-medium">
                          {new Date(tituloSelecionado.dataEmissao).toLocaleDateString('pt-BR')}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500 uppercase">Vencimento</div>
                        <div className="font-medium">
                          {tituloSelecionado.dataVencimento
                            ? new Date(tituloSelecionado.dataVencimento).toLocaleDateString('pt-BR')
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {tituloSelecionado.descricao && (
                      <div>
                        <div className="text-xs text-gray-500 uppercase mb-1">Descrição</div>
                        <div className="text-sm">{tituloSelecionado.descricao}</div>
                      </div>
                    )}

                    {parcelaBaixando && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-blue-900">
                            Baixar parcela #{parcelaBaixando.numeroParcela} — R$ {parcelaBaixando.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </h3>
                          <button onClick={() => setParcelaBaixando(null)} className="text-gray-400 hover:text-gray-700">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Valor pago (R$)</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              className="w-full border rounded-lg px-3 py-2 text-sm"
                              value={formBaixa.valorPago}
                              onChange={(e) => setFormBaixa({ ...formBaixa, valorPago: Number(e.target.value) || 0 })}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Data do pagamento</label>
                            <input
                              type="date"
                              className="w-full border rounded-lg px-3 py-2 text-sm"
                              value={formBaixa.dataPagamento}
                              onChange={(e) => setFormBaixa({ ...formBaixa, dataPagamento: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Observação</label>
                            <input
                              type="text"
                              className="w-full border rounded-lg px-3 py-2 text-sm"
                              value={formBaixa.observacao}
                              onChange={(e) => setFormBaixa({ ...formBaixa, observacao: e.target.value })}
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setParcelaBaixando(null)} className="px-3 py-1.5 rounded-lg text-gray-700 hover:bg-white text-sm">
                            Cancelar
                          </button>
                          <button
                            onClick={confirmarBaixa}
                            disabled={processandoBaixa}
                            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm hover:bg-primary/90 disabled:opacity-50"
                          >
                            {processandoBaixa ? 'Baixando...' : 'Confirmar baixa'}
                          </button>
                        </div>
                      </div>
                    )}

                    <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                      <CreditCard className="w-4 h-4" /> Parcelas
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-gray-50">
                            <th className="p-2 text-left text-gray-600">Parcela</th>
                            <th className="p-2 text-right text-gray-600">Valor</th>
                            <th className="p-2 text-right text-gray-600">Pago</th>
                            <th className="p-2 text-center text-gray-600">Vencimento</th>
                            <th className="p-2 text-center text-gray-600">Pagamento</th>
                            <th className="p-2 text-center text-gray-600">Status</th>
                            <th className="p-2 text-right text-gray-600">Ação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tituloSelecionado.parcelas.map((p) => (
                            <tr key={p.id} className="border-b">
                              <td className="p-2 font-medium">#{p.numeroParcela}</td>
                              <td className="p-2 text-right font-mono">
                                R$ {p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-2 text-right font-mono">
                                {p.valorPago != null
                                  ? 'R$ ' + p.valorPago.toLocaleString('pt-BR', { minimumFractionDigits: 2 })
                                  : '—'}
                              </td>
                              <td className="p-2 text-center">
                                {new Date(p.dataVencimento).toLocaleDateString('pt-BR')}
                              </td>
                              <td className="p-2 text-center">
                                {p.dataPagamento
                                  ? new Date(p.dataPagamento).toLocaleDateString('pt-BR')
                                  : '—'}
                              </td>
                              <td className="p-2 text-center">
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                  p.status === 'Pago' ? 'bg-green-100 text-green-800' :
                                  p.status === 'Atrasado' ? 'bg-rose-100 text-rose-800' :
                                  p.status === 'Cancelado' ? 'bg-gray-100 text-gray-700' :
                                  'bg-yellow-100 text-yellow-800'
                                }`}>
                                  {p.status}
                                </span>
                              </td>
                              <td className="p-2 text-right">
                                {(p.status === 'Pendente' || p.status === 'Atrasado') && (
                                  <button
                                    onClick={() => abrirBaixa(p)}
                                    className="text-xs bg-primary text-primary-foreground px-2 py-1 rounded hover:bg-primary/90"
                                  >
                                    Baixar
                                  </button>
                                )}
                                {p.status === 'Pago' && (
                                  <button
                                    onClick={() => estornarParcela(p.id)}
                                    className="text-xs text-rose-600 hover:underline"
                                  >
                                    Estornar
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t flex justify-end gap-2">
                <button
                  onClick={() => setModalAberto(false)}
                  className="px-4 py-2 rounded-lg text-gray-700 hover:bg-gray-100 text-sm"
                >
                  Cancelar
                </button>
                {modalTipo === 'novo' && (
                  <button
                    onClick={salvarNovoTitulo}
                    disabled={salvando || parcelasInvalidas}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm hover:bg-primary/90 disabled:opacity-50"
                  >
                    {salvando ? 'Salvando...' : 'Criar Título'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
