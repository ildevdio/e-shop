import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Building2, Palette, Layers, Network, KeyRound, UploadCloud,
  Save, Loader2, Plus, CheckSquare,
} from 'lucide-react';
import { getSlug, tenantHeaders, authHeaders } from '../services/tenantSetup';
import { CORES_DISPONIVEIS } from '../services/cores';
import ColorPicker from '../components/ColorPicker';
import ModulosEmpresa, { MODULOS_PADRAO, DEFINICOES_MODULOS, type ModulosFlags } from '../components/ModulosEmpresa';
import VinculoEmpresa, { VINCULO_PADRAO, type VinculoValor } from '../components/VinculoEmpresa';
import { alerta } from '../store/alertaStore';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

const headersJson = () => ({
  'Content-Type': 'application/json',
  ...tenantHeaders(),
  ...authHeaders(),
});

interface Empresa {
  id: number;
  slug: string;
  nomeEmpresa: string;
  cnpj: string | null;
  slogan: string | null;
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
  evolutionApiUrl?: string | null;
  evolutionApiInstance?: string | null;
  evolutionApiSsl?: boolean;
  evolutionApiKeyConfigurada?: boolean;
  googleMapsApiKey?: string | null;
  mercadoPagoPublicKey?: string | null;
  mercadoPagoAccessTokenConfigurado?: boolean;
  smtpSenhaConfigurada?: boolean;
  moduloFinanceiroAtivo?: boolean;
  moduloMercadoPagoAtivo?: boolean;
  moduloWhatsappAtivo?: boolean;
  moduloIfoodAtivo?: boolean;
  moduloBancoExternoAtivo?: boolean;
}

type Aba = 'dados' | 'aparencia' | 'modulos' | 'vinculo' | 'chaves' | 'importacao';

const ABAS: { id: Aba; label: string; icon: typeof Building2 }[] = [
  { id: 'dados', label: 'Dados', icon: Building2 },
  { id: 'aparencia', label: 'Aparência', icon: Palette },
  { id: 'modulos', label: 'Módulos', icon: Layers },
  { id: 'vinculo', label: 'Vínculo', icon: Network },
  { id: 'chaves', label: 'Chaves de API', icon: KeyRound },
  { id: 'importacao', label: 'Importação em massa', icon: UploadCloud },
];

/**
 * Perfil completo de uma empresa, aberto pela Focus (login 00000).
 *
 * Substitui o modal de edição: uma página com abas para cada tipo de
 * configuração, incluindo as chaves de API (antes editáveis pela própria
 * loja) e ferramentas de operação em massa.
 */
export default function EmpresaDetalhe() {
  const { id } = useParams();
  const empresaId = Number(id);
  const navigate = useNavigate();
  const slug = getSlug();
  const base = `/${slug}`;

  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aba, setAba] = useState<Aba>('dados');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [enviandoLogo, setEnviandoLogo] = useState(false);

  const [form, setForm] = useState({
    nomeEmpresa: '', cnpj: '', slug: '', slogan: '', cep: '', logradouro: '',
    numero: '', bairro: '', cidade: '', estado: '', logoUrl: '', videoUrl: '',
    corPrincipal: '#5500b2', ativo: true,
  });
  const [modulos, setModulos] = useState<ModulosFlags>(MODULOS_PADRAO);
  const [vinculo, setVinculo] = useState<VinculoValor>(VINCULO_PADRAO);
  const [chaves, setChaves] = useState({
    evolutionApiUrl: '', evolutionApiKey: '', evolutionApiInstance: '', evolutionApiSsl: true,
    googleMapsApiKey: '', mercadoPagoPublicKey: '', mercadoPagoAccessToken: '', smtpSenha: '',
  });

  // Importação em massa
  const [csvEmpresas, setCsvEmpresas] = useState('');
  const [importando, setImportando] = useState(false);
  const [selecionadas, setSelecionadas] = useState<number[]>([]);
  const [modulosEmMassa, setModulosEmMassa] = useState<ModulosFlags>(MODULOS_PADRAO);

  const carregar = async () => {
    setCarregando(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/empresas`, { headers: headersJson() });
      if (!resp.ok) return;
      const lista: Empresa[] = await resp.json();
      setEmpresas(lista);
      const emp = lista.find(e => e.id === empresaId) ?? null;
      setEmpresa(emp);
      if (emp) {
        setForm({
          nomeEmpresa: emp.nomeEmpresa, cnpj: emp.cnpj ?? '', slug: emp.slug,
          slogan: emp.slogan ?? '', cep: emp.cep ?? '', logradouro: emp.logradouro ?? '',
          numero: emp.numero ?? '', bairro: emp.bairro ?? '', cidade: emp.cidade ?? '',
          estado: emp.estado ?? '', logoUrl: emp.logoUrl ?? '', videoUrl: emp.videoUrl ?? '',
          corPrincipal: emp.corPrincipal, ativo: emp.ativo,
        });
        setModulos({
          moduloFinanceiroAtivo: emp.moduloFinanceiroAtivo === true,
          moduloMercadoPagoAtivo: emp.moduloMercadoPagoAtivo === true,
          moduloWhatsappAtivo: emp.moduloWhatsappAtivo === true,
          moduloIfoodAtivo: emp.moduloIfoodAtivo === true,
          moduloBancoExternoAtivo: emp.moduloBancoExternoAtivo === true,
        });
        const filiais = lista.filter(e => e.empresaMatrizId === emp.id).map(e => e.id);
        setVinculo({
          ehFilial: emp.empresaMatrizId != null || filiais.length > 0,
          modo: emp.empresaMatrizId != null ? 'filial' : 'matriz',
          matrizId: emp.empresaMatrizId ?? 0,
          filiaisIds: filiais,
        });
        setChaves({
          evolutionApiUrl: emp.evolutionApiUrl ?? '',
          evolutionApiKey: '',
          evolutionApiInstance: emp.evolutionApiInstance ?? '',
          evolutionApiSsl: emp.evolutionApiSsl ?? true,
          googleMapsApiKey: emp.googleMapsApiKey ?? '',
          mercadoPagoPublicKey: emp.mercadoPagoPublicKey ?? '',
          mercadoPagoAccessToken: '',
          smtpSenha: '',
        });
      }
    } catch {
      setErro('Não foi possível carregar a empresa.');
    } finally {
      setCarregando(false);
    }
  };

  // Recarrega só a lista de empresas (para o seletor de vínculo) sem pisar
  // nas edições em andamento do formulário.
  const recarregarEmpresas = async () => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/empresas`, { headers: headersJson() });
      if (!resp.ok) return;
      const lista: Empresa[] = await resp.json();
      setEmpresas(lista);
      setEmpresa(lista.find(e => e.id === empresaId) ?? null);
    } catch {
      // silencioso: mantém a lista atual
    }
  };

  useEffect(() => {
    if (slug === 'focus' && Number.isFinite(empresaId)) carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId]);

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return;
    setEnviandoLogo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const resp = await fetch(`${API_URL}/Upload/imagem`, { method: 'POST', headers: tenantHeaders(), body: formData });
      if (!resp.ok) { alerta('Falha ao enviar a imagem.', 'erro'); return; }
      const data = await resp.json();
      setForm(f => ({ ...f, logoUrl: data.url }));
      alerta('Imagem enviada. Clique em Salvar para gravar na empresa.', 'sucesso');
    } catch {
      alerta('Falha de conexão ao enviar a imagem.', 'erro');
    } finally {
      setEnviandoLogo(false);
    }
  };

  const salvar = async () => {
    if (!empresa) return;
    if (vinculo.ehFilial && vinculo.modo === 'filial' && !vinculo.matrizId) {
      setErro('Selecione a empresa matriz antes de salvar.');
      return;
    }
    setSalvando(true);
    setErro('');
    try {
      const corpo: Record<string, string | number | boolean | null> = {
        ...form,
        ...modulos,
        evolutionApiUrl: chaves.evolutionApiUrl,
        evolutionApiInstance: chaves.evolutionApiInstance,
        evolutionApiSsl: chaves.evolutionApiSsl,
        googleMapsApiKey: chaves.googleMapsApiKey,
        mercadoPagoPublicKey: chaves.mercadoPagoPublicKey,
        empresaMatrizId: vinculo.ehFilial && vinculo.modo === 'filial' ? vinculo.matrizId : 0,
      };
      // Segredos só vão quando o admin digitou algo novo - vazio preserva.
      if (chaves.evolutionApiKey.trim()) corpo.evolutionApiKey = chaves.evolutionApiKey.trim();
      if (chaves.mercadoPagoAccessToken.trim()) corpo.mercadoPagoAccessToken = chaves.mercadoPagoAccessToken.trim();
      if (chaves.smtpSenha.trim()) corpo.smtpSenha = chaves.smtpSenha.trim();
      if (form.logoUrl === (empresa.logoUrl ?? '')) corpo.logoUrl = null;

      const resp = await fetch(`${API_URL}/Configuracoes/empresas/${empresa.id}`, {
        method: 'PUT',
        headers: headersJson(),
        body: JSON.stringify(corpo),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => null);
        setErro(data?.message ?? `Erro ${resp.status} ao salvar.`);
        return;
      }

      // Filiais no modo matriz: aplica a seleção atual.
      if (vinculo.ehFilial && vinculo.modo === 'matriz') {
        const atuais = empresas.filter(e => e.empresaMatrizId === empresa.id).map(e => e.id);
        for (const fid of vinculo.filiaisIds.filter(f => !atuais.includes(f))) {
          await fetch(`${API_URL}/Configuracoes/empresas/${fid}`, { method: 'PUT', headers: headersJson(), body: JSON.stringify({ empresaMatrizId: empresa.id }) });
        }
        for (const fid of atuais.filter(f => !vinculo.filiaisIds.includes(f))) {
          await fetch(`${API_URL}/Configuracoes/empresas/${fid}`, { method: 'PUT', headers: headersJson(), body: JSON.stringify({ empresaMatrizId: 0 }) });
        }
      }

      alerta('Empresa salva com sucesso.', 'sucesso');
      await carregar();
    } catch {
      setErro('Falha de conexão ao salvar.');
    } finally {
      setSalvando(false);
    }
  };

  /** Cadastro em massa: uma empresa por linha no formato nome;cnpj;cidade;estado */
  const importarEmpresas = async () => {
    const linhas = csvEmpresas.split('\n').map(l => l.trim()).filter(Boolean);
    if (linhas.length === 0) return;
    setImportando(true);
    let criadas = 0;
    const falhas: string[] = [];
    for (const linha of linhas) {
      const [nome, cnpj, cidade, estado] = linha.split(';').map(p => p?.trim() ?? '');
      if (!nome) { falhas.push(linha); continue; }
      const resp = await fetch(`${API_URL}/Configuracoes/empresas`, {
        method: 'POST',
        headers: headersJson(),
        body: JSON.stringify({ nomeEmpresa: nome, cnpj: cnpj || null, cidade: cidade || null, estado: estado || null }),
      });
      if (resp.ok) criadas++;
      else falhas.push(nome);
    }
    setImportando(false);
    setCsvEmpresas('');
    await carregar();
    alerta(
      `${criadas} empresa(s) cadastrada(s).${falhas.length ? ` Falharam: ${falhas.join(', ')}.` : ''}`,
      falhas.length ? 'aviso' : 'sucesso'
    );
  };

  /** Aplica os módulos escolhidos às empresas selecionadas. */
  const aplicarModulosEmMassa = async () => {
    if (selecionadas.length === 0) return;
    setImportando(true);
    let ok = 0;
    for (const idEmpresa of selecionadas) {
      const resp = await fetch(`${API_URL}/Configuracoes/empresas/${idEmpresa}`, {
        method: 'PUT',
        headers: headersJson(),
        body: JSON.stringify(modulosEmMassa),
      });
      if (resp.ok) ok++;
    }
    setImportando(false);
    setSelecionadas([]);
    await carregar();
    alerta(`Módulos aplicados em ${ok} de ${selecionadas.length} empresa(s).`, ok === selecionadas.length ? 'sucesso' : 'aviso');
  };

  // A URL pode ser digitada por qualquer usuário logado; o perfil completo é
  // exclusivo da plataforma da Focus (a API também recusaria os dados).
  if (slug !== 'focus') {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
            <Building2 className="h-6 w-6 text-gray-500" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Perfil de empresa</h2>
          <p className="mt-2 text-sm text-gray-500">Disponível apenas na plataforma da Focus.</p>
        </div>
      </div>
    );
  }

  if (carregando) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-gray-400">
        <Loader2 size={18} className="animate-spin" /> Carregando empresa...
      </div>
    );
  }

  if (!empresa) {
    return (
      <div className="p-8 text-center text-sm text-gray-400">
        Empresa não encontrada.
        <button onClick={() => navigate(`${base}/empresas`)} className="ml-2 text-primary hover:underline">Voltar</button>
      </div>
    );
  }

  const inputClasse = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white';
  const rotuloClasse = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 sm:p-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`${base}/empresas`)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors" title="Voltar">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="font-heading text-xl font-bold text-gray-900">{empresa.nomeEmpresa}</h1>
            <p className="text-xs text-gray-400">/{empresa.slug} · perfil da empresa</p>
          </div>
        </div>
        <button
          onClick={salvar}
          disabled={salvando}
          className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition-all ${salvando ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white'}`}
        >
          {salvando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {salvando ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      {erro && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{erro}</div>}

      {/* Abas */}
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-gray-200">
        {ABAS.map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={aba === t.id}
            onClick={() => setAba(t.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-t-xl border border-b-0 px-4 py-2.5 text-sm font-medium transition-colors ${
              aba === t.id ? 'border-gray-200 bg-white text-gray-900' : 'border-transparent text-gray-500 hover:bg-gray-100'
            }`}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-b-2xl rounded-tr-2xl border border-t-0 border-gray-200 bg-white p-5">
        {aba === 'dados' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={rotuloClasse}>Nome da empresa</label>
              <input value={form.nomeEmpresa} onChange={e => setForm(f => ({ ...f, nomeEmpresa: e.target.value }))} className={inputClasse} />
            </div>
            <div>
              <label className={rotuloClasse}>CNPJ</label>
              <input value={form.cnpj} onChange={e => setForm(f => ({ ...f, cnpj: e.target.value }))} className={inputClasse} placeholder="00.000.000/0000-00" />
            </div>
            <div className="sm:col-span-2">
              <label className={rotuloClasse}>Slogan</label>
              <input value={form.slogan} onChange={e => setForm(f => ({ ...f, slogan: e.target.value }))} className={inputClasse} />
            </div>
            {([
              ['cep', 'CEP'], ['logradouro', 'Logradouro'], ['numero', 'Número'],
              ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['estado', 'Estado'],
            ] as const).map(([campo, rotulo]) => (
              <div key={campo}>
                <label className={rotuloClasse}>{rotulo}</label>
                <input value={form[campo]} onChange={e => setForm(f => ({ ...f, [campo]: e.target.value }))} className={inputClasse} />
              </div>
            ))}
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" checked={form.ativo} onChange={e => setForm(f => ({ ...f, ativo: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" />
                Empresa ativa
              </label>
            </div>
          </div>
        )}

        {aba === 'aparencia' && (
          <div className="space-y-5">
            <div>
              <label className={rotuloClasse}>Logo da empresa</label>
              <div className="flex items-center gap-4">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo" className="h-16 w-16 rounded-xl border border-gray-200 bg-white object-contain p-1" />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-gray-300 text-gray-300"><Building2 size={22} /></div>
                )}
                <label className={`flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 ${enviandoLogo ? 'opacity-60' : ''}`}>
                  {enviandoLogo ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
                  {enviandoLogo ? 'Enviando...' : 'Enviar imagem'}
                  <input type="file" accept="image/*" className="hidden" disabled={enviandoLogo} onChange={e => uploadLogo(e.target.files?.[0])} />
                </label>
              </div>
            </div>
            <div>
              <label className={rotuloClasse}>Cor principal</label>
              <div className="flex flex-wrap items-center gap-2">
                {CORES_DISPONIVEIS.map(({ cor, nome }) => (
                  <button
                    key={cor}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, corPrincipal: cor }))}
                    className={`h-9 w-9 rounded-xl transition-all hover:scale-110 ${form.corPrincipal === cor ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : ''}`}
                    style={{ backgroundColor: cor }}
                    title={nome}
                  />
                ))}
                <ColorPicker valor={form.corPrincipal} onChange={cor => setForm(f => ({ ...f, corPrincipal: cor }))} titulo="Cor personalizada" />
              </div>
            </div>
          </div>
        )}

        {aba === 'modulos' && (
          <ModulosEmpresa
            valores={modulos}
            onChange={(chave, ativo) => setModulos(atual => ({ ...atual, [chave]: ativo }))}
            disabled={salvando}
          />
        )}

        {aba === 'vinculo' && (
          <VinculoEmpresa
            empresas={empresas}
            empresaAtualId={empresa.id}
            valor={vinculo}
            onChange={setVinculo}
            onRecarregar={recarregarEmpresas}
          />
        )}

        {aba === 'chaves' && (
          <div className="space-y-5">
            <p className="rounded-xl bg-gray-50 px-4 py-3 text-xs leading-relaxed text-gray-500">
              Credenciais de integração da empresa. Só a Focus vê e altera estes valores - a loja não consegue editá-los.
              Campos de segredo em branco preservam a chave já configurada; digitar um novo valor o substitui.
            </p>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-gray-800">WhatsApp (Evolution API)</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={rotuloClasse}>URL da API</label>
                  <input value={chaves.evolutionApiUrl} onChange={e => setChaves(c => ({ ...c, evolutionApiUrl: e.target.value }))} className={inputClasse} placeholder="https://evolution.exemplo.com" />
                </div>
                <div>
                  <label className={rotuloClasse}>Instância</label>
                  <input value={chaves.evolutionApiInstance} onChange={e => setChaves(c => ({ ...c, evolutionApiInstance: e.target.value }))} className={inputClasse} placeholder="minha-instancia" />
                </div>
                <div>
                  <label className={rotuloClasse}>API Key {empresa.evolutionApiKeyConfigurada && <span className="text-[10px] font-semibold text-emerald-600 uppercase">(configurada)</span>}</label>
                  <input type="password" value={chaves.evolutionApiKey} onChange={e => setChaves(c => ({ ...c, evolutionApiKey: e.target.value }))} className={inputClasse} placeholder={empresa.evolutionApiKeyConfigurada ? '••••••••  (deixe em branco para manter)' : 'Chave da Evolution API'} autoComplete="new-password" />
                </div>
                <label className="flex items-center gap-2 pt-6 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" checked={chaves.evolutionApiSsl} onChange={e => setChaves(c => ({ ...c, evolutionApiSsl: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30" />
                  Usar SSL
                </label>
              </div>
            </div>

            <div className="h-px bg-gray-100" />

            <div>
              <h3 className="mb-3 text-sm font-semibold text-gray-800">Google Maps (prospecção)</h3>
              <div>
                <label className={rotuloClasse}>API Key</label>
                <input value={chaves.googleMapsApiKey} onChange={e => setChaves(c => ({ ...c, googleMapsApiKey: e.target.value }))} className={inputClasse} placeholder="AIza..." />
              </div>
            </div>

            <div className="h-px bg-gray-100" />

            <div>
              <h3 className="mb-3 text-sm font-semibold text-gray-800">Mercado Pago</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={rotuloClasse}>Public Key</label>
                  <input value={chaves.mercadoPagoPublicKey} onChange={e => setChaves(c => ({ ...c, mercadoPagoPublicKey: e.target.value }))} className={inputClasse} placeholder="APP_USR-..." />
                </div>
                <div>
                  <label className={rotuloClasse}>Access Token {empresa.mercadoPagoAccessTokenConfigurado && <span className="text-[10px] font-semibold text-emerald-600 uppercase">(configurado)</span>}</label>
                  <input type="password" value={chaves.mercadoPagoAccessToken} onChange={e => setChaves(c => ({ ...c, mercadoPagoAccessToken: e.target.value }))} className={inputClasse} placeholder={empresa.mercadoPagoAccessTokenConfigurado ? '••••••••  (deixe em branco para manter)' : 'Access Token'} autoComplete="new-password" />
                </div>
              </div>
            </div>

            <div className="h-px bg-gray-100" />

            <div>
              <h3 className="mb-3 text-sm font-semibold text-gray-800">E-mail (SMTP)</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={rotuloClasse}>
                    Senha de app / API key {empresa.smtpSenhaConfigurada && <span className="text-[10px] font-semibold uppercase text-emerald-600">(configurada)</span>}
                  </label>
                  <input
                    type="password"
                    value={chaves.smtpSenha}
                    onChange={e => setChaves(c => ({ ...c, smtpSenha: e.target.value }))}
                    className={inputClasse}
                    placeholder={empresa.smtpSenhaConfigurada ? '••••••••  (deixe em branco para manter)' : 'Senha de app do Gmail ou API key'}
                    autoComplete="new-password"
                  />
                  <p className="mt-1 text-[11px] text-gray-400">
                    No Gmail, é a senha de app (com verificação em duas etapas). Em Resend/SendGrid/SES, é a API key.
                    Host, porta e usuário vêm dos presets em Configurações → E-mail, na própria loja.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {aba === 'importacao' && (
          <div className="space-y-6">
            {/* Cadastro em massa */}
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800"><Plus size={15} /> Cadastro de empresas em massa</h3>
              <p className="mt-1 text-xs text-gray-400">Uma empresa por linha, separada por ponto e vírgula: <span className="font-mono">nome;cnpj;cidade;estado</span> (só o nome é obrigatório).</p>
              <textarea
                value={csvEmpresas}
                onChange={e => setCsvEmpresas(e.target.value)}
                rows={4}
                className={`${inputClasse} mt-2 font-mono text-xs`}
                placeholder={'Empresa Exemplo;12.345.678/0001-00;Recife;PE\nOutra Empresa;;São Paulo;SP'}
              />
              <button
                onClick={importarEmpresas}
                disabled={importando || !csvEmpresas.trim()}
                className={`mt-2 flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${importando || !csvEmpresas.trim() ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white'}`}
              >
                {importando ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                {importando ? 'Importando...' : 'Importar empresas'}
              </button>
            </div>

            <div className="h-px bg-gray-100" />

            {/* Módulos em massa */}
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800"><CheckSquare size={15} /> Aplicar módulos em massa</h3>
              <p className="mt-1 text-xs text-gray-400">Selecione as empresas e os módulos que devem valer para todas elas.</p>

              <div className="mt-3 max-h-44 overflow-y-auto rounded-xl border border-gray-200">
                {empresas.map(emp => (
                  <label key={emp.id} className="flex cursor-pointer items-center gap-2 border-b border-gray-100 px-3 py-2 text-sm text-gray-700 last:border-b-0 hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={selecionadas.includes(emp.id)}
                      onChange={e => setSelecionadas(prev => e.target.checked ? [...prev, emp.id] : prev.filter(x => x !== emp.id))}
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30"
                    />
                    <span className="min-w-0 flex-1 truncate">{emp.nomeEmpresa}</span>
                    <span className="text-[10px] text-gray-400">/{emp.slug}</span>
                  </label>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEFINICOES_MODULOS.map(def => (
                  <label key={def.chave} className="flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:border-primary/40">
                    <input
                      type="checkbox"
                      checked={modulosEmMassa[def.chave]}
                      onChange={e => setModulosEmMassa(prev => ({ ...prev, [def.chave]: e.target.checked }))}
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary/30"
                    />
                    {def.nome}
                  </label>
                ))}
              </div>

              <button
                onClick={aplicarModulosEmMassa}
                disabled={importando || selecionadas.length === 0}
                className={`mt-3 flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${importando || selecionadas.length === 0 ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white'}`}
              >
                {importando ? <Loader2 size={15} className="animate-spin" /> : <CheckSquare size={15} />}
                Aplicar em {selecionadas.length} empresa(s)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
