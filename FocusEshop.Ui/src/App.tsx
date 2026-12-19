import { BrowserRouter, Routes, Route, Navigate, useParams, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { ShieldAlert } from 'lucide-react';
import { tokenExpirado, empresaSessao } from './services/sessao';
import Layout from './components/Layout';
import LayoutPublico from './components/LayoutPublico';
import WakeUpBanner from './components/WakeUpBanner';
import AlertaGlobal from './components/AlertaGlobal';
import Login from './pages/Login';
import LoginEmpresa from './pages/LoginEmpresa';
import Dashboard from './pages/Dashboard';
import Inicio from './pages/Inicio';
import Empresas from './pages/Empresas';
import EmpresaDetalhe from './pages/EmpresaDetalhe';
import NovaEmpresa from './pages/NovaEmpresa';
import Configuracoes from './pages/Configuracoes';
import PersonalizarLoja from './pages/PersonalizarLoja';
import Chat from './pages/Chat';
import Empresa from './pages/Empresa';
import EmpresaAvisos from './pages/EmpresaAvisos';
import EmpresaEnquetes from './pages/EmpresaEnquetes';
import Comercial from './pages/Comercial';
import ComercialPedidos from './pages/ComercialPedidos';
import ComercialClientes from './pages/ComercialClientes';
import ComercialContatos from './pages/ComercialContatos';
import ComercialListaAtendimentos from './pages/ComercialListaAtendimentos';
import ComercialPromocoes from './pages/ComercialPromocoes';
import ComercialCupons from './pages/ComercialCupons';
import ComercialProspeccao from './pages/ComercialProspeccao';
import Relatorios from './pages/Relatorios';
import Catalogo from './pages/Catalogo';
import Tabela from './pages/Tabela';
import Separacao from './pages/Separacao';
import Logistica from './pages/Logistica';
import Entregas from './pages/Entregas';
import Conferencia from './pages/Conferencia';
import Impressao from './pages/Impressao';
import Transferencias from './pages/Transferencias';
import Financeiro from './pages/Financeiro';
import FinanceiroTitulos from './pages/FinanceiroTitulos';
import FinanceiroSugestoesBloqueio from './pages/FinanceiroSugestoesBloqueio';
import Links from './pages/Links';
import RedirectLink from './pages/RedirectLink';
import { useAuthStore } from './store/authStore';
import { useAbasStore } from './store/abasStore';
import { useSistemaStore, CONFIG_PADRAO } from './store/sistemaStore';
import { isShopDomain } from './services/tenantSetup';
import { midiaUrl } from './utils/imageUrl';
import { identityCss } from './storefront/identityCss';
import type { StorefrontIdentity } from './storefront/types';

/**
 * Container da vitrine: aplica a identidade publicada em Personalizar Loja
 * como variáveis CSS escopadas aqui. O painel interno (gestão) não é afetado -
 * ele usa a identidade da empresa, aplicada no documento por aplicarTema.
 */
function VitrineDaLoja() {
  const publicado = useSistemaStore((state) => state.storefrontPublished);
  const config = useSistemaStore((state) => state.config);

  const identidade = publicado && typeof publicado.identity === 'object' && publicado.identity
    ? (publicado.identity as StorefrontIdentity)
    : null;
  // Wild/Naturais deriva a paleta da própria loja: a identidade não se aplica.
  const tema = typeof publicado?.theme === 'string' ? publicado.theme : config.designEcommerce;
  const estilo = identidade && tema !== 'wild' ? identityCss(identidade) : undefined;

  return (
    <div className="sf-storefront" style={estilo}>
      <Tabela />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((state) => state.token);
  const empresas = useAuthStore((state) => state.empresas);
  const { slug } = useParams();
  const location = useLocation();
  // Token vencido = sessão encerrada, mesmo ainda estando no localStorage.
  if (token && tokenExpirado(token)) {
    useAuthStore.getState().logout();
  }
  if (!token || tokenExpirado(token)) {
    // O link da empresa é a porta da vitrine: sem sessão, a raiz do tenant
    // abre a loja pública em vez do login. A equipe continua entrando por
    // /:slug/login. `focus` não tem vitrine, então segue o fluxo antigo.
    const raizDoTenant = slug && slug !== 'focus'
      && (location.pathname === `/${slug}` || location.pathname === `/${slug}/`);
    if (slug && raizDoTenant) return <Navigate to={`/${slug}/commerce`} replace />;
    if (isShopDomain()) return <Navigate to="/login" replace />;
    const destino = slug ?? empresaSessao();
    return <Navigate to={destino ? `/${destino}/login` : '/login'} replace />;
  }
  // Sessão não navega para outro tenant trocando a URL. A API já recusaria as
  // chamadas (403), mas a tela carregaria o tema/configuração alheia antes -
  // bloqueia antes de renderizar o Layout. Lista vazia (sessão antiga) deixa
  // a API decidir, para não trancar ninguém para fora.
  if (slug && empresas.length > 0 && !empresas.some((e) => e.slug === slug)) {
    return <SemAcesso slugPedido={slug} />;
  }
  return <>{children}</>;
}

/** Tela de aviso para URL de empresa à qual o usuário não tem vínculo. */
function SemAcesso({ slugPedido }: { slugPedido: string }) {
  const empresas = useAuthStore((state) => state.empresas);
  const propria = empresas[0]?.slug;
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldAlert size={24} />
        </div>
        <h1 className="mt-4 font-heading text-xl font-bold text-foreground">Sem acesso a esta empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sua conta não tem vínculo com <span className="font-semibold text-foreground">{slugPedido}</span>.
          Entre com um usuário dessa empresa ou volte para a sua.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {propria && (
            <a href={`/${propria}`} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              Ir para {propria}
            </a>
          )}
          <a href="/login" className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted">
            Escolher outra empresa
          </a>
        </div>
      </div>
    </div>
  );
}

function TenantLoginRoute() {
  const { slug } = useParams();
  if (slug === 'login') return <Navigate to="/" replace />;
  return <Login />;
}

function HomeRoute() {
  const { slug } = useParams();
  const token = useAuthStore((state) => state.token);
  if (isShopDomain()) return <Navigate to="/login" replace />;
  // Sem sessão de usuário válida, volta para o login da empresa lembrada
  // (sessão de empresa dura 3 dias).
  if (!slug && (!token || tokenExpirado(token))) {
    const lembrada = empresaSessao();
    if (lembrada) return <Navigate to={`/${lembrada}/login`} replace />;
  }
  return <Navigate to={slug ? `/${slug}` : '/focus-eshop'} replace />;
}

function IndexRoute() {
  const { slug } = useParams();
  const abas = useAbasStore(state => state.abas);
  const ativa = useAbasStore(state => state.ativa);
  if (slug === 'focus') return <Navigate to={`/focus/empresas`} replace />;
  // Início só aparece quando não há nenhuma aba: com abas abertas, volta
  // para a aba ativa.
  if (abas.length > 0 && ativa) return <Navigate to={ativa} replace />;
  return <Inicio />;
}

/** Rota antiga do Painel, agora Dashboard. */
function PainelRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/${slug ?? ''}/dashboard`} replace />;
}

function CommerceRoute({ children }: { children: React.ReactNode }) {
  const { slug } = useParams();
  if (slug === 'focus') return <Navigate to={`/${slug ?? ''}`} replace />;
  return <>{children}</>;
}

function ModuloWhatsAppRoute({ children }: { children: React.ReactNode }) {
  const { slug } = useParams();
  const moduloWhatsAppAtivo = useSistemaStore((state) => state.config.moduloWhatsappAtivo);
  if (!moduloWhatsAppAtivo) {
    return <Navigate to={`/${slug ?? ''}`} replace />;
  }
  return <>{children}</>;
}

function setMeta(selector: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    const attr = selector.startsWith('meta[property') ? 'property' : 'name';
    const match = selector.match(/(?:property|name)="([^"]+)"/);
    if (match) el.setAttribute(attr, match[1]);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function App() {
  const nomeEmpresa = useSistemaStore((state) => state.config.nomeEmpresa);
  const slogan = useSistemaStore((state) => state.config.slogan);
  const logoUrl = useSistemaStore((state) => state.config.logoUrl);

  const titulo = `${nomeEmpresa} - Sistema de Gestão`;
  const descricao = slogan || nomeEmpresa;

  useEffect(() => {
    document.title = titulo;
    setMeta('meta[property="og:title"]', nomeEmpresa || '');
    setMeta('meta[name="description"]', descricao || '');
    setMeta('meta[property="og:description"]', descricao || '');
  }, [titulo, descricao, nomeEmpresa]);

  useEffect(() => {
    const url = logoUrl || CONFIG_PADRAO.logoUrl;
    const usaLogoPadraoFocus = !url
      || url === '/focus-eshop-logo.png'
      || url === '/focus-logo-roxo.png'
      || url === '/focus-logo-roxo.svg'
      || url === '/focus-logo-branco.svg';
    const hrefIcone = usaLogoPadraoFocus ? '/favicon.svg' : midiaUrl(url);
    const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (link && hrefIcone) link.href = hrefIcone;

    // Para og:image (compartilhamento), a versão roxa garante contraste em cards claros.
    const hrefOg = usaLogoPadraoFocus ? '/focus-logo-roxo.svg' : midiaUrl(url);
    if (hrefOg) {
      const absoluto = /^https?:\/\//i.test(hrefOg) ? hrefOg : new URL(hrefOg, window.location.origin).href;
      setMeta('meta[property="og:image"]', absoluto);
    }
  }, [logoUrl]);

  return (
    <BrowserRouter>
      <WakeUpBanner />
      <AlertaGlobal />
      <Routes>
        <Route path="/" element={<HomeRoute />} />

        <Route path="/login" element={<LoginEmpresa />} />

        <Route path="/:slug/login" element={<TenantLoginRoute />} />
        
        <Route path="/:slug" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<IndexRoute />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="painel" element={<PainelRedirect />} />
        <Route path="empresas" element={<Empresas />} />
          <Route path="empresas/nova" element={<NovaEmpresa />} />
        <Route path="empresas/:id" element={<EmpresaDetalhe />} />
          <Route path="configuracoes" element={<Configuracoes />} />
          <Route path="personalizar-loja" element={<PersonalizarLoja />} />
          <Route path="chat" element={<Chat />} />

          <Route path="empresa" element={<Empresa />} />
          <Route path="empresa/avisos" element={<EmpresaAvisos />} />
          <Route path="empresa/enquetes" element={<EmpresaEnquetes />} />

          {/* Só as telas que dependem do WhatsApp ficam atrás do módulo.
              Pedidos, clientes, contatos, promoções, cupons e prospecção
              continuam acessíveis com a integração desligada. */}
          <Route path="comercial" element={<ModuloWhatsAppRoute><Comercial /></ModuloWhatsAppRoute>} />
          <Route path="comercial/pedidos" element={<ComercialPedidos />} />
          <Route path="comercial/clientes" element={<ComercialClientes />} />
          <Route path="comercial/contatos" element={<ModuloWhatsAppRoute><ComercialContatos /></ModuloWhatsAppRoute>} />
          <Route path="comercial/lista-atendimentos" element={<ModuloWhatsAppRoute><ComercialListaAtendimentos /></ModuloWhatsAppRoute>} />
          <Route path="comercial/promocoes" element={<ComercialPromocoes />} />
          <Route path="comercial/cupons" element={<ComercialCupons />} />
          <Route path="comercial/prospeccao" element={<ComercialProspeccao />} />

          <Route path="relatorios" element={<Relatorios />} />

          <Route path="catalogo" element={<Catalogo />} />
          <Route path="separacao" element={<Separacao />} />

          <Route path="logistica" element={<Logistica />} />

          <Route path="conferencia" element={<Conferencia />} />
          <Route path="impressao" element={<Impressao />} />
          <Route path="entregas" element={<Entregas />} />
          <Route path="financeiro" element={<Financeiro />} />
          <Route path="financeiro/titulos" element={<FinanceiroTitulos />} />
          <Route path="financeiro/sugestoes-bloqueio" element={<FinanceiroSugestoesBloqueio />} />
          <Route path="transferencias" element={<Transferencias />} />
        </Route>

        <Route path="/:slug/commerce" element={<CommerceRoute><LayoutPublico /></CommerceRoute>}>
          <Route index element={<VitrineDaLoja />} />
        </Route>
        
        <Route path="/:slug/links" element={<CommerceRoute><Links /></CommerceRoute>} />
        <Route path="/:slug/r/:alias" element={<CommerceRoute><RedirectLink /></CommerceRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
