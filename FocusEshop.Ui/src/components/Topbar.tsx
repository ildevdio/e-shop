import { useEffect, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, LogOut, X } from 'lucide-react';
import { useAuthStore, type EmpresaInfo } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { useNavigate, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import { getSlug, isShopDomain, tenantHeaders, authHeaders } from '../services/tenantSetup';
import { useAbasStore } from '../store/abasStore';
import { infoDaRota } from '../constants/rotas';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

interface TopbarProps {
  className?: string;
}

export default function Topbar({ className }: TopbarProps) {
  const { nome, role, empresas, setSessaoEmpresa, logout } = useAuthStore();
  const { modalAberto } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [trocando, setTrocando] = useState(false);

  // Gestor de abas estilo navegador: cada rota visitada vira uma aba.
  const { abas, ativa, abrir, ativar, fechar, fecharTodas, reordenar } = useAbasStore();
  const abaAtivaRef = useRef<HTMLDivElement>(null);
  const faixaRef = useRef<HTMLDivElement>(null);
  const [arrastando, setArrastando] = useState<number | null>(null);

  const puxarAbas = (dir: 'esq' | 'dir') => {
    const el = faixaRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'dir' ? 180 : -180, behavior: 'smooth' });
  };

  useEffect(() => {
    const sincronizarEmpresas = async () => {
      if (!useAuthStore.getState().token) return;
      try {
        const resp = await fetch(`${API_URL}/Auth/minhas-empresas`, {
          headers: { ...authHeaders(), ...tenantHeaders() },
        });
        if (!resp.ok) return;
        const data: EmpresaInfo[] = await resp.json();
        if (Array.isArray(data) && data.length > 0) {
          setSessaoEmpresa(useAuthStore.getState().token!, data);
        }
      } catch {
        // mantém lista atual
      }
    };
    sincronizarEmpresas();
  }, [setSessaoEmpresa]);

  const initials = (nome || 'U')
    .split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

  const slug = getSlug();
  const pathSemSlug = slug ? location.pathname.replace(`/${slug}`, '') || '/' : location.pathname;

  // Abre (ou ativa) a aba da rota atual a cada navegação. O Início não vira
  // aba: ele é a página padrão quando não há nenhuma aba aberta.
  useEffect(() => {
    if (pathSemSlug === '/') return;
    abrir({ path: location.pathname, titulo: infoDaRota(pathSemSlug).titulo });
  }, [location.pathname, pathSemSlug, abrir]);

  // Mantém a aba ativa visível quando a faixa rola.
  useEffect(() => {
    abaAtivaRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [ativa]);

  const fecharAba = (path: string) => {
    const proxima = fechar(path);
    if (proxima) {
      navigate(proxima);
      return;
    }
    // Sem abas restantes, o Início é a página padrão.
    if (useAbasStore.getState().abas.length === 0) navigate(slug ? `/${slug}` : '/');
  };

  const empresaAtual = empresas.find(e => e.slug === slug) ?? null;
  const matrizIdAtual = empresaAtual ? (empresaAtual.empresaMatrizId ?? empresaAtual.id) : null;
  const grupoEmpresas = matrizIdAtual == null
    ? empresas
    : empresas.filter(e => e.id === matrizIdAtual || e.empresaMatrizId === matrizIdAtual);
  const outrasEmpresas = grupoEmpresas.filter(e => e.slug !== slug);

  const trocarEmpresa = async (empresa: EmpresaInfo) => {
    if (trocando) return;
    setTrocando(true);
    try {
      const resp = await fetch(`${API_URL}/Auth/trocar-empresa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(), ...tenantHeaders() },
        body: JSON.stringify({ empresaId: empresa.id }),
      });
      if (!resp.ok) throw new Error('falha ao trocar de empresa');
      const data = await resp.json();
      setSessaoEmpresa(data.token, data.empresas);
      // Saiu da empresa atual: as abas abertas dela (e de qualquer outra)
      // fecham para a próxima empresa começar sem abas antigas.
      fecharTodas();
      const destino = pathSemSlug === '/' ? '' : pathSemSlug;
      window.location.assign(`/${data.slug}${destino}`);
    } catch {
      setTrocando(false);
      setSeletorAberto(false);
    }
  };

  const handleLogout = () => {
    fecharTodas();
    logout();
    navigate(isShopDomain() ? '/login' : `/${slug}/login`);
  };

  return (
    <>
    <header className={`sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b px-3 backdrop-blur transition-all duration-300 sm:px-6 ${modalAberto ? 'pointer-events-none border-transparent bg-transparent' : 'border-border bg-secondary/50'} ${className ?? ''}`.trim()}>
      {/* Faixa de abas: substitui o título da página atual. Rola na
          horizontal quando passa da largura disponível. */}
      <div className="flex h-full min-w-0 flex-1 items-end gap-1 self-stretch pt-2">
        <div
          ref={faixaRef}
          role="tablist"
          aria-label="Abas abertas"
          className="flex h-full min-w-0 flex-1 items-end gap-1 overflow-x-auto pr-2 [scrollbar-width:none]"
        >
        {abas.map((aba, i) => {
          const pathAba = slug ? aba.path.replace(`/${slug}`, '') || '/' : aba.path;
          const Icone = infoDaRota(pathAba).icone;
          const ehAtiva = aba.path === ativa;
          return (
            <div
              key={aba.path}
              ref={ehAtiva ? abaAtivaRef : undefined}
              role="tab"
              aria-selected={ehAtiva}
              tabIndex={ehAtiva ? 0 : -1}
              draggable
              onDragStart={() => setArrastando(i)}
              onDragEnd={() => setArrastando(null)}
              onDragOver={e => e.preventDefault()}
              onDrop={() => {
                if (arrastando !== null) reordenar(arrastando, i);
                setArrastando(null);
              }}
              onClick={() => { ativar(aba.path); navigate(aba.path); }}
              onAuxClick={e => {
                if (e.button === 1) { e.preventDefault(); fecharAba(aba.path); }
              }}
              onKeyDown={e => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const vizinha = abas[e.key === 'ArrowRight' ? i + 1 : i - 1];
                  if (vizinha) { ativar(vizinha.path); navigate(vizinha.path); }
                }
                if (e.key === 'Delete') { e.preventDefault(); fecharAba(aba.path); }
              }}
              title={aba.titulo}
              className={`group relative flex h-9 min-w-[110px] max-w-[180px] shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 text-xs transition-colors ${
                arrastando === i ? 'opacity-50' : ''
              } ${
                ehAtiva
                  ? 'border-border bg-background text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              }`}
            >
              <Icone className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{aba.titulo}</span>
              <button
                type="button"
                onClick={e => { e.stopPropagation(); fecharAba(aba.path); }}
                className={`ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] hover:bg-muted ${
                  ehAtiva ? 'opacity-70 hover:opacity-100' : 'opacity-0 group-hover:opacity-70 group-hover:hover:opacity-100'
                }`}
                title="Fechar aba"
                aria-label={`Fechar aba ${aba.titulo}`}
              >
                <X className="h-3 w-3" strokeWidth={2.75} />
              </button>
            </div>
          );
        })}
        </div>
        {abas.length > 5 && (
          <div className="flex shrink-0 items-center gap-0.5 self-center pb-1 pr-1">
            <button
              type="button"
              onClick={() => puxarAbas('esq')}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Abas anteriores"
              aria-label="Rolar abas para a esquerda"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => puxarAbas('dir')}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Próximas abas"
              aria-label="Rolar abas para a direita"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-l border-border pl-2 sm:gap-3 sm:pl-4">
        {outrasEmpresas.length > 0 && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setSeletorAberto(v => !v)}
              disabled={trocando}
              className={`flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:max-w-[220px] ${
                modalAberto
                  ? 'border-white/20 bg-white/10 text-white'
                  : 'border-border bg-muted/60 text-foreground hover:bg-muted'
              }`}
              title="Trocar filial"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden truncate sm:inline">{empresaAtual?.nomeEmpresa ?? 'Empresa'}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </button>

            {seletorAberto && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setSeletorAberto(false)} />
                <div className="absolute right-0 top-full z-50 mt-1.5 w-64 overflow-hidden rounded-lg border border-border bg-white shadow-lg">
                  <p className="border-b border-border px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {trocando ? 'Trocando...' : 'Empresas e filiais'}
                  </p>
                  <ul className="max-h-72 overflow-y-auto py-1">
                    {[...(empresaAtual ? [empresaAtual] : []), ...outrasEmpresas].map((emp) => {
                      const isAtual = emp.slug === slug;
                      return (
                        <li key={emp.id}>
                          <button
                            type="button"
                            onClick={() => !isAtual && trocarEmpresa(emp)}
                            disabled={isAtual || trocando}
                            className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
                              isAtual
                                ? 'bg-accent/50 font-medium text-foreground'
                                : 'text-foreground hover:bg-muted'
                            }`}
                          >
                            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">{emp.nomeEmpresa}</span>
                            {!isAtual && emp.empresaMatrizId != null && (
                              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">Filial</span>
                            )}
                            {isAtual && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            )}
          </div>
        )}

        <NotificationBell className={modalAberto ? 'text-white/70' : undefined} />
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground sm:h-8 sm:w-8">
          {initials}
        </div>
        <div className="hidden text-right md:block">
          <p className={`text-sm font-medium transition-colors leading-tight ${modalAberto ? 'text-white' : 'text-foreground'}`}>{nome}</p>
          <p className={`text-[10px] uppercase tracking-wider transition-colors ${modalAberto ? 'text-white/70' : 'text-muted-foreground'}`}>{role}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground sm:h-8 sm:w-8 ${modalAberto ? 'text-white/70' : 'text-muted-foreground'}`}
          title="Sair"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>

    {trocando && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
        <div className="flex items-center gap-3 rounded-2xl border border-white/40 bg-white px-5 py-4 shadow-xl">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <div>
            <p className="text-sm font-semibold text-gray-800">Trocando de empresa...</p>
            <p className="text-xs text-gray-500">Carregando os dados da base consultada.</p>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
