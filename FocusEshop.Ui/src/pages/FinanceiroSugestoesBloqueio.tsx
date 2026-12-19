import { alerta } from '../store/alertaStore';
import { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, RotateCcw, Loader2, User, X, ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import { useSistemaStore } from '../store/sistemaStore';
import titulosService, {
  type CriarSugestaoBloqueioDto,
  type AvaliarSugestaoBloqueioDto,
  type SugestaoBloqueio,
} from '../services/titulosService';

export default function FinanceiroSugestoesBloqueio() {
  const moduloAtivo = useSistemaStore((s) => s.config.moduloFinanceiroAtivo);

  const [sugestoes, setSugestoes] = useState<SugestaoBloqueio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroStatus, setFiltroStatus] = useState('');

  // Modal nova sugestão
  const [modalNovaAberto, setModalNovaAberto] = useState(false);
  const [nova, setNova] = useState<CriarSugestaoBloqueioDto>({ clienteId: 0, motivo: '' });

  // Modal avaliar
  const [modalAvaliarAberto, setModalAvaliarAberto] = useState(false);
  const [sugestaoSelecionada, setSugestaoSelecionada] = useState<SugestaoBloqueio | null>(null);
  const [avaliandoId, setAvaliandoId] = useState<number | null>(null);
  const [observacaoAnalise, setObservacaoAnalise] = useState('');

  // Geração automática
  const [gerando, setGerando] = useState(false);
  const [diasVencimento, setDiasVencimento] = useState(60);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const lista = await titulosService.listarSugestoes(filtroStatus || undefined);
    setSugestoes(lista);
    setCarregando(false);
  }, [filtroStatus]);

  useEffect(() => { carregar(); }, [carregar]);

  if (!moduloAtivo) {
    return (
      <div className="p-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <h2 className="text-lg font-semibold text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" /> Módulo Financeiro desligado
          </h2>
          <p className="text-amber-800 mt-1 text-sm">
            O módulo Financeiro não está ativo para esta empresa. Peça à Focus para
            habilitá-lo no cadastro da empresa.
          </p>
        </div>
      </div>
    );
  }

  const salvarNova = async () => {
    if (!nova.clienteId || !nova.motivo.trim()) return;
    try {
      await titulosService.criarSugestao(nova);
      setModalNovaAberto(false);
      setNova({ clienteId: 0, motivo: '' });
      await carregar();
    } catch {
      alerta('Não foi possível criar a sugestão.');
    }
  };

  const abrirAvaliar = (s: SugestaoBloqueio) => {
    setSugestaoSelecionada(s);
    setObservacaoAnalise('');
    setModalAvaliarAberto(true);
  };

  const avaliar = async (novoStatus: 'Aprovada' | 'Rejeitada') => {
    if (!sugestaoSelecionada) return;
    setAvaliandoId(sugestaoSelecionada.id);
    try {
      const dto: AvaliarSugestaoBloqueioDto = {
        status: novoStatus,
        observacaoAnalise: observacaoAnalise || undefined,
      };
      await titulosService.avaliarSugestao(sugestaoSelecionada.id, dto);
      setModalAvaliarAberto(false);
      setSugestaoSelecionada(null);
      setObservacaoAnalise('');
      await carregar();
    } catch {
      alerta('Não foi possível avaliar a sugestão.');
    } finally {
      setAvaliandoId(null);
    }
  };

  const gerarAutomaticas = async () => {
    setGerando(true);
    try {
      const criadas = await titulosService.gerarAutomaticas(diasVencimento);
      if (criadas.length === 0) {
        alerta('Nenhuma nova sugestão gerada (não há clientes com títulos vencidos há mais de ' + diasVencimento + ' dias sem sugestão pendente).');
      } else {
        alerta(criadas.length + ' sugestão(ões) gerada(s) automaticamente.');
      }
      await carregar();
    } catch {
      alerta('Não foi possível gerar sugestões automáticas.');
    } finally {
      setGerando(false);
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Sugestões de Bloqueio de Cliente</h1>
          <p className="text-sm text-gray-500">
            Qualquer setor pode sugerir o bloqueio financeiro de um cliente. O setor
            Financeiro avalia e aprova ou rejeita. Sugestões automáticas são geradas
            para clientes com títulos vencidos há mais de 60 dias.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => { setNova({ clienteId: 0, motivo: '' }); setModalNovaAberto(true); }}
            className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" /> Nova Sugestão
          </button>
          <button
            onClick={gerarAutomaticas}
            disabled={gerando}
            className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50"
          >
            <AlertTriangle className="w-4 h-4" />
            {gerando ? 'Gerando...' : 'Gerar Sugestões Automáticas'}
          </button>
          <label className="text-xs text-gray-500 flex items-center gap-1">
            Dias vencimento:
            <input
              type="number"
              min="1"
              className="w-12 border rounded px-1 py-1 text-xs text-center"
              value={diasVencimento}
              onChange={(e) => setDiasVencimento(Number(e.target.value) || 60)}
            />
          </label>
        </div>
      </div>

      <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-gray-400" />
            <select
              className="ml-1 text-sm border-gray-300 rounded-lg px-2 py-1.5"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
            >
              <option value="">Todas as sugestões</option>
              <option value="Pendente">Pendentes</option>
              <option value="Aprovada">Aprovadas</option>
              <option value="Rejeitada">Rejeitadas</option>
            </select>
            <button
              onClick={carregar}
              className="text-sm bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg text-gray-700 flex items-center gap-2"
            >
              <RotateCcw className="w-3 h-3" /> Atualizar
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b bg-gray-50 text-sm text-gray-600">
                <th className="p-3 font-medium">#</th>
                <th className="p-3 font-medium">Cliente</th>
                <th className="p-3 font-medium">Motivo</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Sugerido por</th>
                <th className="p-3 font-medium">Sugerido em</th>
                <th className="p-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center">
                    <Loader2 className="w-5 h-5 animate-spin" /> Carregando...
                  </td>
                </tr>
              ) : sugestoes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-gray-500">
                    Nenhuma sugestão encontrada.
                  </td>
                </tr>
              ) : (
                sugestoes.map((s) => (
                  <tr key={s.id} className="border-b hover:bg-gray-50/50 transition">
                    <td className="p-3 text-sm font-medium">#{s.id}</td>
                    <td className="p-3 text-sm">
                      <div className="flex items-center gap-2">
                        <User className="w-3 h-3 text-gray-400" />
                        <span className="font-medium">{s.clienteNome}</span>
                      </div>
                      <span className="text-xs text-gray-500 block">{s.clienteCpfCnpj}</span>
                    </td>
                    <td className="p-3 text-sm max-w-[40%] truncate">{s.motivo}</td>
                    <td className="p-3 text-sm">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        s.status === 'Aprovada' ? 'bg-green-100 text-green-800' :
                        s.status === 'Rejeitada' ? 'bg-rose-100 text-rose-800' : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {s.status}
                      </span>
                      {s.clienteBloqueado && s.status === 'Aprovada' && (
                        <span className="ml-2 text-xs text-rose-600 font-medium">Cliente bloqueado</span>
                      )}
                    </td>
                    <td className="p-3 text-sm">{s.sugeridoPorNome || '—'}</td>
                    <td className="p-3 text-sm">
                      {s.sugeridoEm ? new Date(s.sugeridoEm).toLocaleDateString('pt-BR') : '—'}
                    </td>
                    <td className="p-3 text-sm text-right">
                      {s.status === 'Pendente' ? (
                        <button
                          onClick={() => abrirAvaliar(s)}
                          className="text-xs bg-primary text-primary-foreground px-2 py-1 rounded hover:bg-primary/90"
                        >
                          Avaliar
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal nova sugestão */}
      {modalNovaAberto && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setModalNovaAberto(false)} />
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md">
          <div className="p-5 border-b flex items-center justify-between">
            <h2 className="text-lg font-semibold">Nova Sugestão de Bloqueio</h2>
            <button onClick={() => setModalNovaAberto(false)} className="text-gray-400 hover:text-gray-700">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">ID do Cliente</label>
              <input
                type="number"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Ex.: 1"
                value={nova.clienteId}
                onChange={(e) => setNova({ ...nova, clienteId: Number(e.target.value) || 0 })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Motivo</label>
              <textarea
                className="w-full border rounded-lg px-3 py-2 text-sm"
                rows={3}
                placeholder="Ex.: atraso recorrente de pagamento..."
                value={nova.motivo}
                onChange={(e) => setNova({ ...nova, motivo: e.target.value })}
              />
            </div>
          </div>
          <div className="p-4 border-t flex justify-end gap-2">
            <button onClick={() => setModalNovaAberto(false)} className="px-4 py-2 rounded-lg text-gray-700 hover:bg-gray-100 text-sm">
              Cancelar
            </button>
            <button onClick={salvarNova} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm hover:bg-primary/90">
              Criar Sugestão
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Modal avaliar */}
      {modalAvaliarAberto && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setModalAvaliarAberto(false)} />
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md">
          <div className="p-5 border-b flex items-center justify-between">
            <h2 className="text-lg font-semibold">Avaliar Sugestão</h2>
            <button onClick={() => setModalAvaliarAberto(false)} className="text-gray-400 hover:text-gray-700">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 space-y-4">
            {sugestaoSelecionada ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Cliente</label>
                  <p className="font-medium">{sugestaoSelecionada.clienteNome}</p>
                  <p className="text-xs text-gray-500">{sugestaoSelecionada.clienteCpfCnpj}</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Motivo</label>
                  <p className="text-sm text-gray-700 italic">{sugestaoSelecionada.motivo}</p>
                </div>
                <div className="bg-amber-50 p-3 rounded-lg">
                  <label className="block text-xs font-semibold text-amber-800 mb-1">Detalhes</label>
                  <p className="text-xs text-amber-700">
                    Sugestão #{sugestaoSelecionada.id} — status:{" "}
                    <span className="font-medium">
                      {sugestaoSelecionada.status === 'Pendente' ? 'Pendente de análise' : sugestaoSelecionada.status}
                    </span>
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Decisão</label>
                  <p className="text-xs text-gray-500 mb-2">
                    Aprovar bloqueia o cliente financeiramente (BloqueadoFinanceiro = true).
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => avaliar('Aprovada')}
                      className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm hover:bg-green-700 disabled:opacity-50"
                      disabled={avaliandoId !== null}
                    >
                      {avaliandoId !== null ? 'Avaliando...' : 'Aprovar'}
                    </button>
                    <button
                      onClick={() => avaliar('Rejeitada')}
                      className="flex-1 py-2 rounded-lg bg-rose-600 text-white text-sm hover:bg-rose-700 disabled:opacity-50"
                      disabled={avaliandoId !== null}
                    >
                      Rejeitar
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Observação da análise (opcional)</label>
                  <textarea
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                    rows={3}
                    value={observacaoAnalise}
                    onChange={(e) => setObservacaoAnalise(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-4 text-gray-500 text-sm">
                Selecione uma sugestão para avaliar.
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
