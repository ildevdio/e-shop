import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { getSlug } from '../services/tenantSetup';
import { registrarEmpresaSessao } from '../services/sessao';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import BottomNav from './BottomNav';
import FloatingProducts from './FloatingProducts';
import { useAuthStore } from '../store/authStore';

export default function Layout() {
  const { role, setores, usuarioId } = useAuthStore();

  // Sessão da empresa (3 dias): lembra o tenant para onde voltar no login
  // quando o token do usuário (8h) vencer.
  useEffect(() => {
    const slug = getSlug();
    if (slug) registrarEmpresaSessao(slug);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <Sidebar role={role} setores={setores} usuarioId={usuarioId} />

      <div className="flex flex-1 flex-col h-full overflow-hidden min-w-0 lg:ml-3">
        <Topbar />

        <main className="relative flex-1 overflow-hidden">
          <FloatingProducts className="-z-10" />
          <div className="relative h-full overflow-y-auto overflow-x-hidden p-2 pb-24 lg:pb-6 sm:p-4">
            <Outlet />
          </div>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
