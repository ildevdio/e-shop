import { Link } from 'react-router-dom';
import { ClipboardList, MessageSquare, Package, Truck, BarChart3, Settings, ShoppingBag } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { getSlug } from '../services/tenantSetup';

/**
 * Início = aba de boas-vindas.
 *
 * Deliberadamente limpa: saudação, data e bolhas de sugestão. Sem KPIs nem
 * botões complexos - o painel operacional completo mora em /painel.
 */
export default function Inicio() {
  const nome = useAuthStore(state => state.nome);
  const setores = useAuthStore(state => state.setores);
  const base = `/${getSlug()}`;

  const hour = new Date().getHours();
  const saudacao = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const primeiroNome = nome?.split(' ')[0] || 'operador';
  const dataHoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const sugestoes = [
    { label: 'Ver pedidos', to: `${base}/comercial/pedidos`, icon: ClipboardList },
    { label: 'Atendimentos', to: `${base}/comercial`, icon: MessageSquare },
    { label: 'Separação', to: `${base}/separacao`, icon: Package },
    { label: 'Entregas', to: `${base}/entregas`, icon: Truck },
    { label: 'Catálogo', to: `${base}/catalogo`, icon: ShoppingBag },
    { label: 'Relatórios', to: `${base}/relatorios`, icon: BarChart3 },
    { label: 'Configurações', to: `${base}/configuracoes`, icon: Settings },
  ];

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-2xl text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          {setores.length > 0 ? setores.join(' · ') : 'Focus'}
        </p>
        <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
          {saudacao}, {primeiroNome}.
        </h1>
        <p className="mt-3 text-sm capitalize text-muted-foreground">{dataHoje}</p>
        <p className="mx-auto mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">
          Que bom ter você por aqui. Respire, organize o dia e escolha por onde começar -
          cada pedido, entrega e conversa do sistema está a um clique.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {sugestoes.map(s => (
            <Link
              key={s.to}
              to={s.to}
              className="group inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              <s.icon size={15} className="text-muted-foreground transition-colors group-hover:text-primary" />
              {s.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
