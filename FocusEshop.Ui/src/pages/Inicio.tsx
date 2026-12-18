import { Link } from 'react-router-dom';
import { ClipboardList, MessageSquare, Package, Truck, BarChart3, Settings, ShoppingBag } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { getSlug } from '../services/tenantSetup';
import HalftoneInterativo from '../components/HalftoneInterativo';

/**
 * Início = aba de boas-vindas.
 *
 * Fundo em gradiente branco → cinza com trama Halftone que reage ao mouse,
 * e as informações flutuando como bolhas (animação leve, escalonada).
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
    <div className="relative flex min-h-full items-center justify-center overflow-hidden p-8 sm:p-12">
      {/* Fundo: gradiente branco → cinza + Halftone interativo (pontos escuros) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white via-[#f3f1f6] to-[#e2dfe7]" />
      <HalftoneInterativo
        className="inset-0"
        cor="0,0,0"
        base={0.045}
        destaque={0.2}
        raio={240}
        passo={18}
        grade={72}
      />

      <div className="relative z-10 w-full max-w-3xl text-center">
        <p
          className="bolha-flutuante text-[11px] font-semibold uppercase tracking-[0.3em] text-muted-foreground"
          style={{ animationDelay: '0s', animationDuration: '7s' }}
        >
          {setores.length > 0 ? setores.join(' · ') : 'Focus'}
        </p>

        <h1
          className="bolha-flutuante mt-6 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl"
          style={{ animationDelay: '0.4s', animationDuration: '6.5s' }}
        >
          {saudacao}, {primeiroNome}.
        </h1>

        <p
          className="bolha-flutuante mt-4 text-sm capitalize text-muted-foreground"
          style={{ animationDelay: '0.8s', animationDuration: '8s' }}
        >
          {dataHoje}
        </p>

        <p
          className="bolha-flutuante mx-auto mt-8 max-w-lg text-sm leading-relaxed text-muted-foreground"
          style={{ animationDelay: '1.1s', animationDuration: '9s' }}
        >
          Que bom ter você por aqui. Respire, organize o dia e escolha por onde começar -
          cada pedido, entrega e conversa do sistema está a um clique.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          {sugestoes.map((s, i) => (
            <Link
              key={s.to}
              to={s.to}
              className="bolha-flutuante group inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/70 px-6 py-3 text-sm font-medium text-foreground shadow-[0_8px_24px_rgba(85,0,178,0.10)] backdrop-blur-md transition-all hover:border-primary/40 hover:shadow-[0_12px_32px_rgba(85,0,178,0.20)]"
              style={{ animationDelay: `${1.4 + i * 0.35}s`, animationDuration: `${5.5 + (i % 3)}s` }}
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
