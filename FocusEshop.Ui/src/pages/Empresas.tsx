import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Edit3, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { getSlug, tenantHeaders, authHeaders } from '../services/tenantSetup';
import { modulosAtivos } from '../components/ModulosEmpresa';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

interface Empresa {
  id: number;
  slug: string;
  nomeEmpresa: string;
  cnpj: string | null;
  slogan: string | null;
  endereco: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  logoUrl: string | null;
  videoUrl: string | null;
  corPrincipal: string;
  empresaMatrizId?: number | null;
  nomeMatriz?: string | null;
  ativo: boolean;
  moduloFinanceiroAtivo?: boolean;
  moduloMercadoPagoAtivo?: boolean;
  moduloWhatsappAtivo?: boolean;
  moduloIfoodAtivo?: boolean;
  moduloBancoExternoAtivo?: boolean;
}

const headersJson = () => ({
  'Content-Type': 'application/json',
  ...tenantHeaders(),
  ...authHeaders(),
});

export default function Empresas() {
  const navigate = useNavigate();
  const slug = getSlug();
  const eFocus = slug === 'focus';

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [carregandoEmpresas, setCarregandoEmpresas] = useState(false);

  const [excluindo, setExcluindo] = useState<Empresa | null>(null);
  const [salvandoExclusao, setSalvandoExclusao] = useState(false);
  const [erroExclusao, setErroExclusao] = useState('');

  const carregarEmpresas = async () => {
    setCarregandoEmpresas(true);
    try {
      const response = await fetch(`${API_URL}/Configuracoes/empresas`, { headers: headersJson() });
      if (response.ok) {
        setEmpresas(await response.json());
      }
    } catch {
      // mantém lista atual
    } finally {
      setCarregandoEmpresas(false);
    }
  };

  useEffect(() => {
    if (eFocus) carregarEmpresas();
  }, [eFocus]);

  // A edição virou página própria (EmpresaDetalhe), com abas por tipo de
  // configuração - o modal antigo não é mais a porta de entrada.
  const abrirEdicao = (emp: Empresa) => {
    navigate(`/${slug}/empresas/${emp.id}`);
  };

  const excluirEmpresa = async () => {
    if (!excluindo) return;
    setSalvandoExclusao(true);
    setErroExclusao('');

    try {
      const response = await fetch(`${API_URL}/Configuracoes/empresas/${excluindo.id}`, {
        method: 'DELETE',
        headers: headersJson(),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setErroExclusao(data?.message ?? `Erro ${response.status} ao excluir.`);
        return;
      }

      setEmpresas((lista) => lista.filter((emp) => emp.id !== excluindo.id));
      setExcluindo(null);
    } catch {
      setErroExclusao('Falha de conexão com o servidor.');
    } finally {
      setSalvandoExclusao(false);
    }
  };

  if (!eFocus) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
            <Building2 className="h-6 w-6 text-gray-500" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Cadastro de empresas</h2>
          <p className="mt-2 text-sm text-gray-500">
            O cadastro de novas empresas só está disponível na plataforma da Focus.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-gray-900">Empresas cadastradas</h1>
            <p className="text-sm text-gray-500">Gerencie as empresas da plataforma.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={carregarEmpresas}
            disabled={carregandoEmpresas}
            className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 transition-colors hover:bg-gray-50"
            title="Atualizar lista"
          >
            <RefreshCw className={`h-4 w-4 ${carregandoEmpresas ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => navigate(`/${slug}/empresas/nova`)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Nova empresa
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-800">Empresas cadastradas</h2>
          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">{empresas.length}</span>
        </div>

        <div className="overflow-x-auto">
          {carregandoEmpresas && empresas.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-sm text-gray-400">Carregando empresas...</div>
          ) : empresas.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-sm text-gray-400">Nenhuma empresa cadastrada ainda.</div>
          ) : (
            <table className="w-full text-left text-sm text-gray-500">
              <thead className="bg-gray-50 text-xs uppercase text-gray-700">
                <tr>
                  <th className="px-6 py-3 font-semibold">Empresa</th>
                  <th className="px-6 py-3 font-semibold">CNPJ</th>
                  <th className="px-6 py-3 font-semibold">Slug</th>
                  <th className="px-6 py-3 font-semibold">Slogan</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {empresas.map((emp) => (
                  <tr key={emp.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50/50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                          style={{ backgroundColor: emp.corPrincipal || '#5500b2' }}
                        >
                          {emp.slug === 'focus' ? (
                            <img src="/focus-logo-branco.svg" alt="Focus" className="h-5 w-5 object-contain" />
                          ) : (
                            <Building2 className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <span className="font-medium text-gray-800">{emp.nomeEmpresa}</span>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            {emp.empresaMatrizId != null ? (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                                Filial de {emp.nomeMatriz ?? empresas.find((e) => e.id === emp.empresaMatrizId)?.nomeEmpresa ?? 'matriz'}
                              </span>
                            ) : empresas.some((e) => e.empresaMatrizId === emp.id) ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                                Matriz
                              </span>
                            ) : null}
                          </div>
                          {modulosAtivos(emp).length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {modulosAtivos(emp).map((nome) => (
                                <span key={nome} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                  {nome}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">{emp.cnpj || '—'}</td>
                    <td className="px-6 py-4 font-mono text-xs">{emp.slug}</td>
                    <td className="px-6 py-4 max-w-[220px] truncate">{emp.slogan || '—'}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${emp.ativo ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                        {emp.ativo ? 'Ativa' : 'Inativa'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => abrirEdicao(emp)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
                          title="Editar empresa"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setErroExclusao('');
                            setExcluindo(emp);
                          }}
                          disabled={emp.slug === 'focus'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                          title={emp.slug === 'focus' ? 'A plataforma Focus não pode ser excluída' : 'Excluir empresa'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {excluindo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !salvandoExclusao && setExcluindo(null)}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100">
                <Trash2 className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-gray-900">Excluir empresa</h2>
                <p className="text-sm text-gray-500">Esta ação é permanente e não pode ser desfeita.</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
              <strong className="font-semibold">{excluindo.nomeEmpresa}</strong> e todos os dados associados
              (usuários, produtos, pedidos, clientes, catálogo etc.) serão <strong>apagados definitivamente</strong>.
            </div>

            {erroExclusao && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-600">{erroExclusao}</p>}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExcluindo(null)}
                disabled={salvandoExclusao}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={excluirEmpresa}
                disabled={salvandoExclusao}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {salvandoExclusao ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {salvandoExclusao ? 'Excluindo...' : 'Excluir empresa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
