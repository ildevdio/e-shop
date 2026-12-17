import { useState, useEffect } from 'react';
import { Eye, CheckCircle, Bot, User } from 'lucide-react';
import { getSlug, tenantHeaders, authHeaders } from '../services/tenantSetup';
import { useUiStore } from '../store/uiStore';
import { useSistemaStore } from '../store/sistemaStore';
import PageHeader from '../components/PageHeader';
import { STATUS_PEDIDO_LABEL, STATUS_PEDIDO_CORES } from '../constants/statusPedido';

interface Atendimento {
  id: string;
  dataInicio?: string | null;
  atendente?: string | null;
  pedido?: {
    id: number;
    status: string;
    valorFinal: number;
    dataCriacao: string;
  } | null;
  lead: {
    nome: string;
    telefone: string;
    interesse: string;
    origem: string;
    bairro: string;
    quantidade: string;
    embalagem: string;
    pagamento: string;
    tipoCliente: string;
    resumoIA: string;
    vendaFechada: boolean;
  };
  iaActive: boolean;
  messages: Array<{
    id: string;
    text: string;
    sender: string;
    atendente?: string | null;
    timestamp: string;
  }> | null;
}

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

export default function ComercialListaAtendimentos() {
  const { setModalAberto } = useUiStore();
  const moduloWhatsappAtivo = useSistemaStore(state => state.config.moduloWhatsappAtivo);
  const [atendimentos, setAtendimentos] = useState<Atendimento[]>([]);
  const [busca, setBusca] = useState('');
  const [detalhe, setDetalhe] = useState<Atendimento | null>(null);

  useEffect(() => {
    if (!moduloWhatsappAtivo) {
      const slug = getSlug();
      window.location.href = `/${slug}`;
    }
  }, [moduloWhatsappAtivo]);

  useEffect(() => {
    carregarAtendimentos();
  }, []);

  const carregarAtendimentos = async () => {
    try {
      const res = await fetch(`${API_URL}/Atendimento`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (!res.ok) return;
      setAtendimentos(await res.json());
    } catch {
      setAtendimentos([]);
    }
  };

  const filtrados = atendimentos.filter(a =>
    a.lead.nome.toLowerCase().includes(busca.toLowerCase()) ||
    a.lead.telefone.includes(busca) ||
    (a.atendente && a.atendente.toLowerCase().includes(busca.toLowerCase())) ||
    a.lead.interesse.toLowerCase().includes(busca.toLowerCase()) ||
    a.lead.bairro.toLowerCase().includes(busca.toLowerCase())
  );

  const formatarData = (dataStr?: string | null) => {
    if (!dataStr) return '—';
    try {
      const d = new Date(dataStr);
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return dataStr;
    }
  };

  /**
   * Telefone do WhatsApp chega como número cru ("5581999999999").
   * Mostra (81) 99999-9999 quando tem DDI/DDD reconhecível; senão devolve
   * o original para não esconder um formato inesperado.
   */
  const formatarTelefone = (telefone?: string | null) => {
    if (!telefone) return '—';
    const digitos = telefone.replace(/\D/g, '');
    const semPais = digitos.length > 11 && digitos.startsWith('55') ? digitos.slice(2) : digitos;
    if (semPais.length === 11) return `(${semPais.slice(0, 2)}) ${semPais.slice(2, 7)}-${semPais.slice(7)}`;
    if (semPais.length === 10) return `(${semPais.slice(0, 2)}) ${semPais.slice(2, 6)}-${semPais.slice(6)}`;
    return telefone;
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <PageHeader
        titulo="Lista de Atendimentos"
        descricao="Histórico de todos os atendimentos realizados com atendentes responsáveis e conversas."
        voltarPara={`/${getSlug()}/comercial`}
        busca={busca}
        onBuscaChange={setBusca}
      />

      <div className="flex-1 bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-500 min-w-[800px]">
            <thead className="text-xs text-gray-700 uppercase bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 font-semibold">Cliente</th>
                <th className="px-6 py-3 font-semibold">Telefone</th>
                <th className="px-6 py-3 font-semibold">Interesse</th>
                <th className="px-6 py-3 font-semibold">Bairro</th>
                <th className="px-6 py-3 font-semibold">Tipo</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Atendente</th>
                <th className="px-6 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-400">
                    Nenhum atendimento encontrado.
                  </td>
                </tr>
              ) : filtrados.map(a => (
                <tr key={a.id} onDoubleClick={() => { setDetalhe(a); setModalAberto(true); }} className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer">
                  <td className="px-6 py-4 font-medium text-gray-900">{a.lead.nome}</td>
                  <td className="px-6 py-4">{formatarTelefone(a.lead.telefone)}</td>
                  <td className="px-6 py-4">{a.lead.interesse || '—'}</td>
                  <td className="px-6 py-4">{a.lead.bairro || '—'}</td>
                  <td className="px-6 py-4">{a.lead.tipoCliente || '—'}</td>
                  <td className="px-6 py-4">
                    {a.lead.vendaFechada ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300">
                        <CheckCircle size={12} /> Fechado
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 ring-1 ring-blue-300">
                        Aberto
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {a.atendente ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 ring-1 ring-gray-300">
                        <User size={12} className="text-gray-600" /> {a.atendente}
                      </span>
                    ) : a.iaActive ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-black ring-1 ring-black/20">
                        <Bot size={12} /> IA Bot
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-50 text-gray-400 ring-1 ring-gray-200">
                        Não atribuído
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => { setDetalhe(a); setModalAberto(true); }}
                      className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors text-gray-500 hover:text-gray-900"
                      title="Ver detalhes do atendimento"
                    >
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detalhe && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-serif font-bold text-gray-900">Detalhes do Atendimento</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Iniciado em: {formatarData(detalhe.dataInicio)}
                </p>
              </div>
              <button onClick={() => { setDetalhe(null); setModalAberto(false); }} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                <span className="text-gray-500 text-lg">✕</span>
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Cliente</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.nome}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Telefone</span>
                  <p className="text-gray-900 font-medium mt-0.5">{formatarTelefone(detalhe.lead.telefone)}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Atendente Responsável</span>
                  <p className="text-gray-900 font-medium mt-0.5 flex items-center gap-1.5">
                    {detalhe.atendente ? (
                      <><User size={13} className="text-gray-500" /> {detalhe.atendente}</>
                    ) : detalhe.iaActive ? (
                      <><Bot size={13} className="text-gray-500" /> IA Bot (Automático)</>
                    ) : (
                      'Não atribuído'
                    )}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Interesse</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.interesse || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Bairro</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.bairro || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Origem</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.origem || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Quantidade</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.quantidade || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Embalagem</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.embalagem || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <span className="text-gray-400 text-xs uppercase tracking-wider font-semibold">Pagamento</span>
                  <p className="text-gray-900 font-medium mt-0.5">{detalhe.lead.pagamento || '—'}</p>
                </div>
              </div>

              {detalhe.pedido && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4">
                  <span className="text-blue-900 text-xs uppercase tracking-wider font-bold flex items-center gap-1.5">
                    Pedido Vinculado #{detalhe.pedido.id}
                  </span>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-gray-500">Status:</span>{' '}
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${STATUS_PEDIDO_CORES[detalhe.pedido.status]?.badge ?? 'bg-gray-100 text-gray-700'}`}>
                        {STATUS_PEDIDO_LABEL[detalhe.pedido.status] ?? detalhe.pedido.status}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Valor Final:</span>{' '}
                      <span className="font-semibold text-emerald-700">
                        {detalhe.pedido.valorFinal?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Data:</span>{' '}
                      <span className="font-medium text-gray-700">{formatarData(detalhe.pedido.dataCriacao)}</span>
                    </div>
                  </div>
                </div>
              )}

              {detalhe.lead.resumoIA && (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                  <span className="text-gray-700 text-xs uppercase tracking-wider font-bold">Resumo da IA</span>
                  <p className="text-gray-700 mt-1 whitespace-pre-line text-xs leading-relaxed">{detalhe.lead.resumoIA}</p>
                </div>
              )}

              {detalhe.messages && detalhe.messages.length > 0 && (
                <div className="mt-4 pt-3 border-t border-gray-100">
                  <span className="text-gray-500 text-xs uppercase tracking-wider font-bold">Histórico de Mensagens</span>
                  <div className="mt-2 space-y-2 max-h-60 overflow-y-auto p-2 bg-gray-50/50 rounded-xl border border-gray-100">
                    {detalhe.messages.map(m => {
                      const isUser = m.sender === 'user';
                      // Mensagem do cliente não mostra o nome dele: o balão à
                      // esquerda já identifica quem falou, e repetir o nome em
                      // cada mensagem polui a conversa.
                      const remetenteLabel = isUser ? null : (m.atendente || 'Atendente / Bot');
                      return (
                        <div key={m.id} className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}>
                          <span className="text-[10px] text-gray-400 mb-0.5 px-1">
                            {remetenteLabel ? `${remetenteLabel} · ` : ''}{formatarData(m.timestamp)}
                          </span>
                          <div className={`px-3.5 py-2 rounded-2xl text-xs max-w-[85%] leading-relaxed ${
                            isUser ? 'bg-white border border-gray-200 text-gray-800' : 'bg-primary text-white shadow-sm'
                          }`}>
                            {m.text}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
