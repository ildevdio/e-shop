import { useState, useEffect, useCallback, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Settings, MessageSquare, Package, Map, CheckSquare, Truck,
  Bell, Users, ClipboardList, BookOpen, ShieldCheck, Building2, X,
  BadgePercent, Tag, BarChart3, MapPin, ArrowRightLeft, CreditCard,
  ShieldAlert, ChevronDown, Contact, Palette,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import HalftoneInterativo from './HalftoneInterativo';
import { entregaService } from '../services/entregaService';
import { useSistemaStore, CONFIG_PADRAO } from '../store/sistemaStore';
import { useUiStore } from '../store/uiStore';
import { getSlug } from '../services/tenantSetup';
import { useAbasStore } from '../store/abasStore';
import { logoFocusPorFundo } from '../utils/imageUrl';

interface NavItem {
  icon: LucideIcon;
  label: string;
  path: string;
}

interface NavSection {
  label: string;
  icon?: LucideIcon;
  items: NavItem[];
  condition?: boolean;
}

interface SidebarProps {
  role: string | null;
  setores: string[];
  usuarioId: number | null;
  className?: string;
  variant?: 'sidebar' | 'dock';
  onClose?: () => void;
}

export default function Sidebar({ role, setores, usuarioId, className, variant = 'sidebar', onClose }: SidebarProps) {
  const isAdmin = role === 'AdminMaster' || role === 'SuperAdmin';
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hasSetor = (nome: string) => setores.some(s => normalize(s) === normalize(nome));
  const location = useLocation();
  const navigate = useNavigate();
  const fecharTodas = useAbasStore(state => state.fecharTodas);
  const [temEntregasPendentes, setTemEntregasPendentes] = useState(false);
  const config = useSistemaStore((state) => state.config);

  const slug = getSlug();
  const base = slug ? `/${slug}` : '';

  useEffect(() => {
    if (!usuarioId) return;
    entregaService.temEntregasPendentes(usuarioId).then(setTemEntregasPendentes);
  }, [usuarioId]);

  const separacaoAtiva = config.separacaoAtiva ?? true;
  const conferenciaAtiva = config.conferenciaAtiva ?? true;
  const usarRotas = config.usarRotas ?? true;

  const financeiroAtivo = isAdmin || hasSetor('Financeiro');
  const moduloFinanceiro = config.moduloFinanceiroAtivo;
  const moduloWhatsappAtivo = config.moduloWhatsappAtivo;

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const toggleSection = (label: string) => {
    setExpandedSections(prev => ({ ...prev, [label]: !prev[label] }));
  };
  const isExpanded = (label: string) => expandedSections[label] ?? true;

  const buildSections = useCallback((): NavSection[] => {
    const sections: NavSection[] = [];

    if (slug === 'focus') {
      sections.push({
        label: 'FOCUS ADMIN',
        icon: Building2,
        items: [
          { icon: Building2, label: 'Cadastro de Empresas', path: '/empresas' },
          { icon: Settings, label: 'Configurações', path: '/configuracoes' },
        ],
      });
      return sections;
    }

    const geralItems: NavItem[] = [
      { icon: BarChart3, label: 'Dashboard', path: '/dashboard' },
      { icon: BookOpen, label: 'Catálogo', path: '/catalogo' },
    ];
    sections.push({ label: 'GERAL', items: geralItems });

    const atendimentoItems: NavItem[] = [];
    // Todos os itens de ATENDIMENTO vêm do WhatsApp (inclusive os contatos,
    // que são os números das conversas): sem o módulo, a seção some inteira.
    if (moduloWhatsappAtivo) {
      if (isAdmin || hasSetor('Comercial')) {
        atendimentoItems.push(
          { icon: MessageSquare, label: 'Atendimento', path: '/comercial' },
          { icon: ClipboardList, label: 'Atendimentos', path: '/comercial/lista-atendimentos' },
        );
      }
      if (isAdmin || hasSetor('Comercial') || hasSetor('Vendedor')) {
        atendimentoItems.push({ icon: Contact, label: 'Contatos', path: '/comercial/contatos' });
      }
    }
    sections.push({
      label: 'ATENDIMENTO',
      items: atendimentoItems,
    });

    const comercialItems: NavItem[] = [];
    if (isAdmin || hasSetor('Comercial') || hasSetor('Vendedor')) {
      comercialItems.push(
        { icon: BadgePercent, label: 'Promoções', path: '/comercial/promocoes' },
        { icon: Tag, label: 'Cupons', path: '/comercial/cupons' },
        { icon: ClipboardList, label: 'Pedidos', path: '/comercial/pedidos' },
        { icon: Users, label: 'Clientes', path: '/comercial/clientes' },
      );
    }
    if (isAdmin || hasSetor('Comercial')) {
      comercialItems.push({ icon: MapPin, label: 'Prospecção', path: '/comercial/prospeccao' });
    }
    sections.push({
      label: 'COMERCIAL / VENDAS',
      items: comercialItems,
      condition: comercialItems.length > 0,
    });

    if ((isAdmin || hasSetor('Separação')) && separacaoAtiva) {
      sections.push({
        label: 'SEPARAÇÃO',
        items: [{ icon: Package, label: 'Separação', path: '/separacao' }],
      });
    }

    const conferenciaItems: NavItem[] = [];
    if ((isAdmin || hasSetor('Conferência')) && conferenciaAtiva) {
      conferenciaItems.push({ icon: CheckSquare, label: 'Conferência', path: '/conferencia' });
    }
    if (isAdmin || hasSetor('Conferência') || hasSetor('Separação')) {

    }
    if (conferenciaItems.length > 0) {
      sections.push({ label: 'CONFERÊNCIA', items: conferenciaItems });
    }

    const logisticaItems: NavItem[] = [];
    if ((isAdmin || hasSetor('Logística')) && usarRotas) {
      logisticaItems.push({ icon: Map, label: 'Logística', path: '/logistica' });
    }
    if (isAdmin || hasSetor('Entregas') || temEntregasPendentes) {
      if (!logisticaItems.some(i => i.path === '/entregas')) {
        logisticaItems.push({ icon: Truck, label: 'Entregas', path: '/entregas' });
      }
    }
    if (logisticaItems.length > 0) {
      sections.push({ label: 'LOGÍSTICA / ENTREGAS', items: logisticaItems });
    }

    if (isAdmin) {
      sections.push({
        label: 'TRANSFERÊNCIAS',
        items: [{ icon: ArrowRightLeft, label: 'Transferências', path: '/transferencias' }],
      });
    }

    const financeiroItems: NavItem[] = [];
    if (financeiroAtivo && moduloFinanceiro) {
      financeiroItems.push(
        { icon: ShieldCheck, label: 'Financeiro', path: '/financeiro' },
        { icon: CreditCard, label: 'Títulos', path: '/financeiro/titulos' },
        { icon: ShieldAlert, label: 'Bloqueio de Clientes', path: '/financeiro/sugestoes-bloqueio' },
      );
    }
    if (financeiroItems.length > 0) {
      sections.push({ label: 'FINANCEIRO', items: financeiroItems });
    }

    if (isAdmin || hasSetor('Financeiro') || hasSetor('Comercial')) {
      sections.push({
        label: 'RELATÓRIOS',
        items: [{ icon: BarChart3, label: 'Relatórios', path: '/relatorios' }],
      });
    }

    const comItems: NavItem[] = [
      { icon: MessageSquare, label: 'Chat Interno', path: '/chat' },
      { icon: Bell, label: 'Mural da Empresa', path: '/empresa' },
    ];
    sections.push({ label: 'COMUNICAÇÃO', items: comItems });

    const sysItems: NavItem[] = [];
    if (isAdmin || hasSetor('Compras')) {
      sysItems.push({ icon: Settings, label: 'Configurações', path: '/configuracoes' });
      sysItems.push({ icon: Palette, label: 'Personalizar loja', path: '/personalizar-loja' });
    }
    if (sysItems.length > 0) {
      sections.push({ label: 'SISTEMA / CONFIGURAÇÕES', items: sysItems });
    }

    return sections.filter(s => !s.condition || s.items.length > 0);
  }, [isAdmin, hasSetor, separacaoAtiva, conferenciaAtiva, usarRotas, financeiroAtivo, moduloFinanceiro, moduloWhatsappAtivo, slug, temEntregasPendentes, config]);

  const sections = buildSections();

  const isActive = useCallback((path: string) => {
    const full = `${base}${path === '/' ? '' : path}`;
    if (path === '/') return location.pathname === full;
    return location.pathname === full || location.pathname.startsWith(full + '/');
  }, [base, location.pathname]);

  const { sidebarAberta, setSidebarAberta } = useUiStore();

  const isDock = variant === 'dock';
  const logoSidebar = logoFocusPorFundo(config.logoUrl || CONFIG_PADRAO.logoUrl, 'escuro');

  // Clicar na logo fecha todas as abas e volta para o Início.
  const irParaInicio = () => {
    fecharTodas();
    if (isDock) onClose?.(); else setSidebarAberta(false);
    navigate(base || '/');
  };

  // Só fecha o menu quando a rota realmente muda por causa de um clique nele.
  // Comparar com o caminho anterior evita fechar na montagem (e no duplo
  // efeito do StrictMode no desenvolvimento).
  const ultimoCaminho = useRef(location.pathname);
  useEffect(() => {
    if (ultimoCaminho.current === location.pathname) return;
    ultimoCaminho.current = location.pathname;
    if (isDock) {
      onClose?.();
    } else {
      setSidebarAberta(false);
    }
  }, [location.pathname, isDock, setSidebarAberta, onClose]);

  return (
    <>
      {isDock ? (
        <>
          <div
            className="anim-fade-in fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={() => onClose?.()}
            aria-hidden="true"
          />
          <aside
            className={`anim-slide-in-up fixed inset-x-0 bottom-0 z-50 flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-sidebar text-sidebar-foreground shadow-[0_-12px_40px_rgba(0,0,0,0.35)] ${className ?? ''}`.trim()}
          >
            <HalftoneInterativo className="inset-0 w-full h-full" cor="255,255,255" base={0.07} destaque={0.3} />

            <div className="relative z-10 mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-sidebar-muted/40" aria-hidden="true" />

            <div className="relative z-10 flex h-16 items-center border-b border-sidebar-border px-5">
              <button
                type="button"
                onClick={irParaInicio}
                title="Ir para o início"
                className="flex flex-1 items-center gap-3 text-left"
              >
                <img src={logoSidebar} alt={config.nomeEmpresa} className="h-10 w-10 p-1 object-contain" />
                <div className="flex flex-col leading-tight">
                  <span className="font-heading font-semibold tracking-wide text-sidebar-foreground">{config.nomeEmpresa}</span>
                  <span className="text-[10px] text-sidebar-muted uppercase tracking-wider">{config.slogan}</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onClose?.()}
                className="flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-active/60 hover:text-sidebar-foreground"
                title="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="relative z-10 flex-1 overflow-y-auto sidebar-scrollbar px-3 py-4">
              {sections.map((section) => {
                const expanded = isExpanded(section.label);
                const hasActiveChild = section.items.some(i => isActive(i.path));
                return (
                  <div key={section.label} className="mb-2 overflow-hidden">
                    <button
                      onClick={() => toggleSection(section.label)}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-active/60 transition-colors"
                      aria-expanded={expanded}
                      aria-label={section.label}
                    >
                      {section.icon && <section.icon className="w-4 h-4 shrink-0" />}
                      <span className="text-[10px] font-semibold uppercase tracking-wider truncate">
                        {section.label}
                      </span>
                      <ChevronDown className={`w-3 h-3 shrink-0 transition-transform duration-200 ${expanded ? '' : 'rotate-90'}`} />
                    </button>
                    {expanded && (
                      <ul className="flex flex-col gap-0.5">
                        {section.items.map((item, i) => {
                          const active = isActive(item.path);
                          const Icon = item.icon;
                          return (
                            <li key={item.path} className={`anim-slide-in-left anim-delay-${Math.min(i + 1, 6)}`}>
                              <NavLink
                                to={`${base}${item.path === '/' ? '' : item.path}`}
                                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all duration-200 outline-none ${
                                  active
                                    ? 'bg-sidebar-active font-medium text-sidebar-foreground shadow-sm'
                                    : hasActiveChild
                                      ? 'text-sidebar-foreground/70 hover:bg-sidebar-active/60 hover:text-sidebar-foreground'
                                      : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-foreground'
                                }`}
                              >
                                <span className={`flex h-5 w-1 shrink-0 rounded-full transition-all duration-300 ${
                                  active ? 'bg-primary-foreground' : 'bg-transparent'
                                }`} />
                                <Icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </NavLink>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="relative z-10 border-t border-sidebar-border px-5 py-1.5">
              <div className="flex items-center gap-2.5">
                <img src="/focus-logo-branco.svg" alt="Focus" className="h-7 w-7 shrink-0 object-contain" />
                <img src="/focus-wordmark-branco.svg" alt="Focus" className="h-5 w-auto object-contain" />
              </div>
            </div>
          </aside>
        </>
      ) : (
        <>
          <div
            className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
              sidebarAberta ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            onClick={() => setSidebarAberta(false)}
            aria-hidden="true"
          />

          <aside
            className={`fixed left-0 top-0 z-50 flex h-screen w-52 shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-all duration-300 lg:static lg:translate-x-0 ${
              sidebarAberta ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
            } ${className ?? ''}`.trim()}
          >
            <HalftoneInterativo className="inset-0 w-full h-full" cor="255,255,255" base={0.07} destaque={0.3} />

            <div className="relative z-10 flex h-16 items-center border-b border-sidebar-border px-3.5">
              <button
                type="button"
                onClick={irParaInicio}
                title="Ir para o início"
                className="flex min-w-0 items-center gap-2.5 text-left"
              >
                <img src={logoSidebar} alt={config.nomeEmpresa} className="h-9 w-9 shrink-0 p-1 object-contain" />
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate font-heading text-sm font-semibold tracking-wide text-sidebar-foreground">{config.nomeEmpresa}</span>
                  <span className="truncate text-[10px] text-sidebar-muted uppercase tracking-wider">{config.slogan}</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSidebarAberta(false)}
                className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-active/60 hover:text-sidebar-foreground lg:hidden"
                title="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="relative z-10 flex-1 overflow-y-auto sidebar-scrollbar px-2 py-3.5">
              {sections.map((section) => {
                const expanded = isExpanded(section.label);
                const hasActiveChild = section.items.some(i => isActive(i.path));
                return (
                  <div key={section.label} className="mb-2 overflow-hidden">
                    <button
                      onClick={() => toggleSection(section.label)}
                      className="flex w-full items-center gap-1.5 px-2.5 py-2 text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-active/60 transition-colors"
                      aria-expanded={expanded}
                      aria-label={section.label}
                    >
                      {section.icon && <section.icon className="w-3.5 h-3.5 shrink-0" />}
                      <span className="text-[10px] font-semibold uppercase tracking-wider truncate">
                        {section.label}
                      </span>
                      <ChevronDown className={`w-3 h-3 shrink-0 transition-transform duration-200 ${expanded ? '' : 'rotate-90'}`} />
                    </button>
                    {expanded && (
                      <ul className="flex flex-col gap-0.5">
                        {section.items.map((item, i) => {
                          const active = isActive(item.path);
                          const Icon = item.icon;
                          return (
                            <li key={item.path} className={`anim-slide-in-left anim-delay-${Math.min(i + 1, 6)}`}>
                              <NavLink
                                to={`${base}${item.path === '/' ? '' : item.path}`}
                                className={`flex items-center gap-2.5 rounded-lg px-2 py-2.5 text-[13px] transition-all duration-200 outline-none ${
                                  active
                                    ? 'bg-sidebar-active font-medium text-sidebar-foreground shadow-sm'
                                    : hasActiveChild
                                      ? 'text-sidebar-foreground/70 hover:bg-sidebar-active/60 hover:text-sidebar-foreground'
                                      : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-foreground'
                                }`}
                              >
                                <span className={`flex h-4 w-1 shrink-0 rounded-full transition-all duration-300 ${
                                  active ? 'bg-primary-foreground' : 'bg-transparent'
                                }`} />
                                <Icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </NavLink>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="relative z-10 border-t border-sidebar-border px-3.5 pt-1.5 pb-[max(env(safe-area-inset-bottom),6px)]">
              <div className="flex items-center gap-2.5">
                <img src="/focus-logo-branco.svg" alt="Focus" className="h-7 w-7 shrink-0 object-contain" />
                <img src="/focus-wordmark-branco.svg" alt="Focus" className="h-5 w-auto object-contain" />
              </div>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
