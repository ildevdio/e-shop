import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { useEffect } from 'react';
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
import Links from './pages/Links';
import RedirectLink from './pages/RedirectLink';
import { useAuthStore } from './store/authStore';
import { useSistemaStore, CONFIG_PADRAO } from './store/sistemaStore';
import { isShopDomain } from './services/tenantSetup';
import { midiaUrl } from './utils/imageUrl';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((state) => state.token);
  const { slug } = useParams();
  if (!token) {
    if (isShopDomain()) return <Navigate to="/login" replace />;
    return <Navigate to={`/${slug ?? ''}/login`} replace />;
  }
  return <>{children}</>;
}

function TenantLoginRoute() {
  const { slug } = useParams();
  if (slug === 'login') return <Navigate to="/" replace />;
  return <Login />;
}

function HomeRoute() {
  const { slug } = useParams();
  if (isShopDomain()) return <Navigate to="/login" replace />;
  return <Navigate to={slug ? `/${slug}` : '/focus-eshop'} replace />;
}

function IndexRoute() {
  const { slug } = useParams();
  if (slug === 'focus') return <Navigate to={`/focus/empresas`} replace />;
  return <Inicio />;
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
    const usaLogoPadraoFocus = !url || url === '/focus-eshop-logo.png' || url === '/focus-logo-roxo.png';
    const hrefIcone = usaLogoPadraoFocus ? '/favicon.svg' : midiaUrl(url);
    const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (link && hrefIcone) link.href = hrefIcone;

    // Para og:image (compartilhamento), a versão roxa da lupa garante contraste em cards claros.
    const hrefOg = usaLogoPadraoFocus ? '/focus-logo-roxo.png' : midiaUrl(url);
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
          <Route path="painel" element={<Dashboard />} />
        <Route path="empresas" element={<Empresas />} />
          <Route path="empresas/nova" element={<NovaEmpresa />} />
        <Route path="empresas/:id" element={<EmpresaDetalhe />} />
          <Route path="configuracoes" element={<Configuracoes />} />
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
          <Route path="transferencias" element={<Transferencias />} />
        </Route>

        <Route path="/:slug/commerce" element={<CommerceRoute><LayoutPublico /></CommerceRoute>}>
          <Route index element={<Tabela />} />
        </Route>
        
        <Route path="/:slug/links" element={<CommerceRoute><Links /></CommerceRoute>} />
        <Route path="/:slug/r/:alias" element={<CommerceRoute><RedirectLink /></CommerceRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
