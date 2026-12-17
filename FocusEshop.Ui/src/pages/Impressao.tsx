import { useCallback, useEffect, useState } from 'react';
import {
  Printer, AlertTriangle, Loader2, RotateCcw, XCircle, Search, Package, Tag,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import EtiquetaImpressao from './EtiquetaImpressao';
import {
  impressaoService,
  ErroImpressao,
  STATUS_IMPRESSAO,
  type ModeloEtiqueta,
  type StatusImpressao,
  type TrabalhoImpressao,
} from '../services/impressaoService';

/** Situação que a tela precisa reagir, cada uma com uma reação diferente. */
type Aviso =
  | { tom: 'erro' | 'alerta'; texto: string };

const ROTULO: Record<StatusImpressao, string> = {
  Pendente: 'Pendente',
  Processando: 'Imprimindo',
  Impresso: 'Impresso',
  Erro: 'Erro',
  Cancelado: 'Cancelado',
};

const COR: Record<StatusImpressao, string> = {
  Pendente: 'bg-gray-100 text-gray-700',
  Processando: 'bg-blue-50 text-blue-700',
  Impresso: 'bg-emerald-50 text-emerald-700',
  Erro: 'bg-red-50 text-red-700',
  Cancelado: 'bg-gray-100 text-gray-400',
};

function quando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '—';
  return data.toLocaleString('pt-BR');
}

export default function Impressao() {
  const [trabalhos, setTrabalhos] = useState<TrabalhoImpressao[]>([]);
  const [totais, setTotais] = useState<Record<string, number>>({});
  const [modelos, setModelos] = useState<ModeloEtiqueta[]>([]);
  const [status, setStatus] = useState<StatusImpressao | ''>('');
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  // O motivo é por trabalho, e não um texto só na tela. Com um campo
  // compartilhado, três trabalhos impressos mostravam o mesmo texto nos três
  // campos, e reimprimir um preenchia o motivo que o operador estava digitando
  // para o outro - que é como um trabalho acaba reimpresso com o motivo do
  // vizinho.
  const [motivos, setMotivos] = useState<Record<number, string>>({});
  const [reimprimindo, setReimprimindo] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroLista(null);
    try {
      const fila = await impressaoService.getFila(status ? { status } : {});
      setTrabalhos(fila.trabalhos);
      setTotais(fila.totais ?? {});
    } catch (erro) {
      // Antes virava lista vazia: servidor fora do ar e fila sem trabalho
      // apareciam igual na tela, e o operador achava que não tinha o que fazer.
      setTrabalhos([]);
      setErroLista(
        erro instanceof ErroImpressao ? erro.message : 'Não foi possível carregar a fila.'
      );
    } finally {
      setCarregando(false);
    }
  }, [status]);

  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    impressaoService
      .getModelos()
      .then(setModelos)
      .catch(() => setModelos([]));
  }, []);

  const filtrados = trabalhos.filter(t => {
    if (!busca) return true;
    const termo = busca.trim().toLowerCase();
    return (
      String(t.id) === termo ||
      String(t.pedidoId).includes(termo) ||
      (t.modeloNome ?? '').toLowerCase().includes(termo)
    );
  });

  const atualizar = (mudado: TrabalhoImpressao) =>
    setTrabalhos(lista => lista.map(t => (t.id === mudado.id ? mudado : t)));

  const reimprimir = async (trabalho: TrabalhoImpressao) => {
    const motivo = (motivos[trabalho.id] ?? '').trim();
    if (motivo.length < 3) {
      setAviso({
        tom: 'alerta',
        texto: 'Reimpressão exige motivo: as duas etiquetas do mesmo item são indistinguíveis no papel.',
      });
      return;
    }

    setReimprimindo(trabalho.id);
    try {
      const novo = await impressaoService.reimprimir(trabalho.id, motivo);
      setAviso({ tom: 'alerta', texto: `Reimpressão #${novo.id} entrou na fila.` });
      setMotivos(atual => {
        const proximo = { ...atual };
        delete proximo[trabalho.id];
        return proximo;
      });
      await carregar();
      setAberto(novo.id);
    } catch (erro) {
      setAviso({
        tom: 'erro',
        texto: erro instanceof ErroImpressao ? erro.message : 'Não foi possível reimprimir.',
      });
    } finally {
      setReimprimindo(null);
    }
  };

  const cancelar = async (trabalho: TrabalhoImpressao) => {
    try {
      const atualizado = await impressaoService.cancelar(trabalho.id);
      atualizar(atualizado);
      await carregar();
    } catch (erro) {
      setAviso({
        tom: 'erro',
        texto: erro instanceof ErroImpressao ? erro.message : 'Não foi possível cancelar.',
      });
    }
  };

  if (aberto !== null) {
    return (
      <EtiquetaImpressao
        trabalhoId={aberto}
        onVoltar={() => setAberto(null)}
        onAtualizado={atualizar}
      />
    );
  }

  return (
    <div className="space-y-6 h-full flex flex-col">
      <PageHeader
        titulo="Impressão de etiquetas"
        descricao="Fila de etiquetas emitidas. Cada trabalho é uma etiqueta; reimpressão exige motivo."
        busca={busca}
        onBuscaChange={setBusca}
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {STATUS_IMPRESSAO.map(s => (
          <button
            key={s}
            onClick={() => setStatus(status === s ? '' : s)}
            className={`bg-white rounded-2xl p-4 shadow-sm ring-1 text-left transition-all ${
              status === s ? 'ring-primary' : 'ring-gray-100/50 hover:ring-gray-200'
            }`}
          >
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.12em]">
              {ROTULO[s]}
            </p>
            <h3 className="text-2xl font-serif font-bold text-gray-900">{totais[s] ?? 0}</h3>
          </button>
        ))}
      </div>

      {modelos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {modelos.map(m => (
            <span
              key={m.id}
              title={m.doCatalogoComum ? 'Catálogo comum — serve para todas as lojas' : 'Modelo desta loja'}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 flex items-center gap-1"
            >
              <Tag size={11} /> {m.nome} · {m.dimensao.larguraMm}×{m.dimensao.alturaMm}mm ·{' '}
              {m.dimensao.caracteresPorLinha} col × {m.dimensao.linhasPorEtiqueta} lin
            </span>
          ))}
        </div>
      )}

      {aviso && (
        <div
          role="alert"
          className={`flex items-start gap-2 text-sm px-4 py-3 rounded-xl ${
            aviso.tom === 'erro' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'
          }`}
        >
          {aviso.tom === 'erro' ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
          <span className="flex-1">{aviso.texto}</span>
          <button onClick={() => setAviso(null)} aria-label="Fechar" className="shrink-0">
            <XCircle size={16} />
          </button>
        </div>
      )}

      <div className="flex-1 bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col min-h-0">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-4">
          <h2 className="font-semibold text-gray-800">
            {status ? `Trabalhos ${ROTULO[status].toLowerCase()}` : 'Trabalhos'}
          </h2>
          {status && (
            <button
              onClick={() => setStatus('')}
              className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1"
            >
              <Search size={12} /> Limpar filtro
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {carregando ? (
            <div className="flex items-center justify-center py-16 text-gray-400 text-sm gap-2">
              <Loader2 size={18} className="animate-spin" /> Carregando fila...
            </div>
          ) : erroLista ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3">
              <XCircle size={32} className="text-red-400" />
              <p className="text-sm text-gray-600">{erroLista}</p>
              <button
                onClick={carregar}
                className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition-colors"
              >
                Tentar de novo
              </button>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Package size={28} className="text-gray-300" />
              </div>
              <h3 className="text-base font-bold text-gray-700">
                {status || busca ? 'Nenhum trabalho com esse filtro' : 'Nenhuma etiqueta na fila'}
              </h3>
              <p className="text-sm text-gray-400 mt-1 max-w-sm">
                {status || busca
                  ? 'Ajuste o filtro ou volte a ver tudo.'
                  : 'As etiquetas aparecem aqui quando a conferência as emite.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {filtrados.map(t => (
                <li key={t.id} className="p-5 space-y-3">
                  <div className="flex items-start gap-4 flex-wrap">
                    <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-gray-700">#{t.id}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-900">
                          Pedido #{t.pedidoId} · item #{t.itemPedidoId}
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${COR[t.status]}`}>
                          {ROTULO[t.status]}
                        </span>
                        {t.reimpressao && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                            reimpressão de #{t.reimpressaoDeJobId}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {t.tipo} · {t.modeloNome ?? `modelo ${t.etiquetaModeloId}`} · pedido de{' '}
                        {quando(t.solicitadoEm)}
                        {t.canal ? ` · via ${t.canal}` : ''}
                        {t.impressora ? ` · impressora ${t.impressora}` : ''}
                      </p>
                      {t.reimpressaoMotivo && (
                        <p className="text-xs text-amber-800 mt-1">Motivo: {t.reimpressaoMotivo}</p>
                      )}
                      {t.erro && <p className="text-xs text-red-700 mt-1">Erro: {t.erro}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setAberto(t.id)}
                        disabled={t.status === 'Cancelado'}
                        className="bg-primary text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-primary transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Printer size={14} /> Ver / imprimir
                      </button>
                      {t.status === 'Pendente' && (
                        <button
                          onClick={() => cancelar(t)}
                          className="bg-gray-100 text-gray-700 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-gray-200 transition-colors"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  {t.status === 'Impresso' && (
                    <form
                      onSubmit={e => { e.preventDefault(); reimprimir(t); }}
                      className="flex flex-col sm:flex-row gap-2 sm:items-center"
                    >
                      <input
                        value={motivos[t.id] ?? ''}
                        onChange={e =>
                          setMotivos(atual => ({ ...atual, [t.id]: e.target.value }))
                        }
                        placeholder="Motivo da reimpressão"
                        maxLength={120}
                        className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-gray-300"
                      />
                      <button
                        type="submit"
                        disabled={reimprimindo === t.id}
                        className="bg-gray-100 text-gray-700 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-gray-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <RotateCcw size={14} />
                        {reimprimindo === t.id ? 'Enfileirando...' : 'Reimprimir'}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
