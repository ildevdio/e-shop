import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import {
  TrendingUp, TrendingDown,
  ClipboardList, DollarSign,
  Boxes, PackageCheck, Truck, Route, ScanLine,
  Megaphone, Wheat, ArrowRight, Settings, CalendarDays, BarChart3,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import GrainPattern from '../components/GrainPattern';
import TechGridPattern from '../components/TechGridPattern';
import { pedidoService } from '../services/pedidoService';
import { logisticaService } from '../services/logisticaService';
import { entregaService } from '../services/entregaService';
import { avisoService } from '../services/avisoService';
import type { LucideIcon } from 'lucide-react';
import { useSistemaStore } from '../store/sistemaStore';
import { getSlug } from '../services/tenantSetup';
import { STATUS_PEDIDO_CORES, labelStatusPedido, badgeStatusPedido } from '../constants/statusPedido';

interface Kpi {
  label: string;
  value: string;
  hint: string;
  trend?: { dir: 'up' | 'down'; value: string };
  icon: LucideIcon;
  accent?: string;
}

function getSectorKey(setores: string[]): string {
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (setores.some(s => normalize(s) === normalize('Comercial'))) return 'comercial';
  if (setores.some(s => normalize(s) === normalize('Separação'))) return 'separacao';
  if (setores.some(s => normalize(s) === normalize('Logística'))) return 'logistica';
  return 'admin';
}

const FLOW = [
  'Comercial', 'Produção', 'Separação', 'Expedição',
  'Roteirização', 'Conferência', 'Entrega', 'Entregue',
];

/**
 * Cores dos status vêm do mapa compartilhado (constants/statusPedido) - o
 * Dashboard é a referência visual do sistema, e as demais telas o seguem.
 */

/** Cores das etapas do fluxo (pílulas), na ordem em que aparecem. */
const FLOW_CORES = [
  'border-slate-200 bg-slate-100 text-slate-700',
  'border-amber-200 bg-amber-100 text-amber-700',
  'border-violet-200 bg-violet-100 text-violet-700',
  'border-blue-200 bg-blue-100 text-blue-700',
  'border-sky-200 bg-sky-100 text-sky-700',
  'border-indigo-200 bg-indigo-100 text-indigo-700',
  'border-teal-200 bg-teal-100 text-teal-700',
  'border-emerald-200 bg-emerald-100 text-emerald-700',
];

export default function Dashboard() {
  const nome = useAuthStore(state => state.nome);
  const role = useAuthStore(state => state.role);
  const setores = useAuthStore(state => state.setores);
  const isAdmin = role === 'AdminMaster' || role === 'SuperAdmin';
  const config = useSistemaStore((state) => state.config);
  const base = `/${getSlug()}`;

  const [kpis, setKpis] = useState<Kpi[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [avisos, setAvisos] = useState<any[]>([]);
  const [statusBreakdown, setStatusBreakdown] = useState<{ status: string; label: string; count: number }[]>([]);

  useEffect(() => {
    const carregar = async () => {
      setCarregando(true);
      try {
        const [pedidos, veiculos, entregas, avisos] = await Promise.all([
          pedidoService.getPedidos(),
          logisticaService.getVeiculos(),
          entregaService.getEntregas(),
          avisoService.getAvisos(),
        ]);
        setPedidos(pedidos);
        setAvisos(avisos);

        const pedidosAbertos = pedidos.filter(p => p.status === 'Pendente' || p.status === 'EmProducao').length;
        const pedidosEmSeparacao = pedidos.filter(p => p.status === 'EmSeparacao').length;
        const pedidosProntos = pedidos.filter(p => p.status === 'ProntoEntrega').length;
        const pedidosEntregues = pedidos.filter(p => p.status === 'Entregue').length;
        const faturamento = pedidos.reduce((acc, p) => acc + p.valorTotal, 0);

        const statuses = ['Pendente', 'EmProducao', 'EmSeparacao', 'ProntoEntrega', 'Entregue'];
        setStatusBreakdown(statuses.map(s => ({
          status: s,
          label: labelStatusPedido(s),
          count: pedidos.filter(p => p.status === s).length,
        })));

        const rotas = await logisticaService.getRotas();
        const rotasAtivas = rotas.filter(r => r.status === 'Criada' || r.status === 'EmAndamento').length;

        const entregasPendentes = entregas.filter(e => e.status === 'PendenteConferencia' || e.status === 'EmConferencia' || e.status === 'EmRota').length;

        const sectorKey = isAdmin ? 'admin' : getSectorKey(setores);

        const kpisBySector: Record<string, Kpi[]> = {
          comercial: [
            { label: 'Pedidos abertos', value: String(pedidosAbertos), hint: 'aguardando produção', icon: ClipboardList, accent: 'from-amber-500/20' },
            { label: 'Em separação', value: String(pedidosEmSeparacao), hint: 'sendo separados', icon: Boxes, accent: 'from-violet-500/20' },
            { label: 'Prontos p/ entrega', value: String(pedidosProntos), hint: 'expedidos', icon: PackageCheck, accent: 'from-cyan-500/20' },
            { label: 'Faturamento total', value: `R$ ${(faturamento / 1000).toFixed(1)}k`, hint: 'acumulado', icon: DollarSign, accent: 'from-green-500/20' },
          ],
          separacao: [
            { label: 'Pedidos em aberto', value: String(pedidosAbertos), hint: 'aguardando separação', icon: Boxes, accent: 'from-amber-500/20' },
            { label: 'Itens a separar', value: String(pedidos.reduce((acc, p) => acc + (p.itens?.length ?? 0), 0)), hint: 'distribuídos nos pedidos', icon: ClipboardList, accent: 'from-blue-500/20' },
            { label: 'Concluídos', value: String(pedidosEntregues + pedidosProntos), hint: 'prontos p/ entrega', icon: PackageCheck, accent: 'from-green-500/20' },
          ],
          logistica: [
            { label: 'Entregas pendentes', value: String(entregasPendentes), hint: 'aguardando', icon: Truck, accent: 'from-amber-500/20' },
            { label: 'Rotas ativas', value: String(rotasAtivas), hint: 'veículos em campo', icon: Route, accent: 'from-blue-500/20' },
            { label: 'Veículos', value: String(veiculos.length), hint: 'cadastrados', icon: ScanLine, accent: 'from-cyan-500/20' },
          ],
          admin: [
            { label: 'Avisos publicados', value: String(avisos.length), hint: 'no mural', icon: Megaphone, accent: 'from-amber-500/20' },
            { label: 'Pedidos totais', value: String(pedidos.length), hint: 'no sistema', icon: ClipboardList, accent: 'from-blue-500/20' },
            { label: 'Veículos', value: String(veiculos.length), hint: 'na frota', icon: Truck, accent: 'from-cyan-500/20' },
          ],
        };

        setKpis(kpisBySector[sectorKey] ?? kpisBySector.admin);
      } catch {
        setKpis([
          { label: 'Pedidos', value: '—', hint: 'carregando...', icon: ClipboardList },
        ]);
      }
      setCarregando(false);
    };
    carregar();
  }, [isAdmin, setores]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const ehFocus = getSlug() === 'focus';
  const usarEstiloGraos = !ehFocus && (config.tipoEmpresa === 'naturais' || config.tipoEmpresa === 'distribuidora');

  // Home = ponto de partida do dia: um resumo curto e o que fazer em seguida,
  // montados a partir dos dados que a página já carrega.
  const dataHoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const contagem = (status: string) => statusBreakdown.find(s => s.status === status)?.count ?? 0;
  const pendentes = contagem('Pendente') + contagem('EmProducao');
  const emSeparacao = contagem('EmSeparacao');
  const prontos = contagem('ProntoEntrega');
  const entregues = contagem('Entregue');

  const resumoDoDia = [
    { label: 'aguardando produção', qtd: pendentes },
    { label: 'em separação', qtd: emSeparacao },
    { label: 'prontos p/ entrega', qtd: prontos },
    { label: 'entregues', qtd: entregues },
  ].filter(item => item.qtd > 0);

  const proximosPassos: { to: string; icon: LucideIcon; label: string; hint: string }[] = [];
  if (pendentes > 0) proximosPassos.push({ to: `${base}/comercial/pedidos`, icon: ClipboardList, label: `${pendentes} pedido${pendentes > 1 ? 's' : ''} aguardando produção`, hint: 'Revisar pedidos' });
  if (emSeparacao > 0) proximosPassos.push({ to: `${base}/separacao`, icon: Boxes, label: `${emSeparacao} pedido${emSeparacao > 1 ? 's' : ''} em separação`, hint: 'Retomar separação' });
  if (prontos > 0) proximosPassos.push({ to: `${base}/entregas`, icon: Truck, label: `${prontos} pronto${prontos > 1 ? 's' : ''} para entrega`, hint: 'Organizar entregas' });
  if (avisos.length > 0) proximosPassos.push({ to: `${base}/empresa/avisos`, icon: Megaphone, label: `${avisos.length} aviso${avisos.length > 1 ? 's' : ''} no mural`, hint: 'Ler avisos' });
  proximosPassos.push({ to: `${base}/relatorios`, icon: BarChart3, label: 'Ver relatórios', hint: 'Vendas, produtos e pagamentos' });
  proximosPassos.push({ to: `${base}/configuracoes`, icon: Settings, label: 'Ajustar configurações', hint: 'Identidade, pagamentos e módulos' });

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 p-4 sm:p-6">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-primary p-6 text-primary-foreground anim-fade-in-up sm:p-7">
        {usarEstiloGraos ? (
          <GrainPattern opacity={0.10} color="#fafafa" className="inset-0 w-full h-full" animated />
        ) : (
          <TechGridPattern opacity={0.14} color="#ffffff" size={44} className="inset-0 w-full h-full" />
        )}
        <div className="absolute top-0 right-0 w-52 h-52 bg-white/[0.04] rounded-full -translate-y-1/2 translate-x-1/4" />
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-3">
            {usarEstiloGraos ? (
              <Wheat size={15} className="text-white/40" />
            ) : (
              <img src="/focus-eshop-logo.png" alt="Focus" className="h-4 w-4 object-contain opacity-75" />
            )}
            <span className="text-[10px] font-semibold text-white/60 uppercase tracking-[0.2em]">{config.nomeEmpresa}{config.slogan ? ` — ${config.slogan}` : ''}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-heading font-bold tracking-tight">
            {greeting}, {nome?.split(' ')[0] || 'Operador'}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-white/50 capitalize">
            <CalendarDays size={14} className="shrink-0" /> {dataHoje}
          </p>
          {resumoDoDia.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {resumoDoDia.map(item => (
                <span key={item.label} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85">
                  <strong className="font-bold">{item.qtd}</strong> {item.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {carregando ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 animate-pulse">
              <div className="h-9 w-9 bg-secondary rounded-lg mb-3"></div>
              <div className="h-6 w-14 bg-secondary rounded mb-2"></div>
              <div className="h-3.5 w-24 bg-secondary rounded"></div>
            </div>
          ))
        ) : (
          kpis.map((kpi, i) => (
            <div key={kpi.label} className={`anim-fade-in-up anim-delay-${i + 1}`}>
              <KpiCard kpi={kpi} />
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="lg:col-span-2 relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card p-5 anim-fade-in-up anim-delay-3">
          <GrainPattern opacity={0.04} color="#a3a3a3" className="inset-0 w-full h-full" animated />
          <div className="relative z-10 flex flex-1 flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-heading font-semibold text-foreground">Fluxo do pedido</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Do atendimento comercial até a entrega final ao cliente.</p>
              </div>
              <div className="rounded-lg bg-secondary/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {statusBreakdown.reduce((a, b) => a + b.count, 0)} pedidos
              </div>
            </div>
            <ol className="flex flex-wrap items-center gap-2">
              {FLOW.map((step, i) => (
                <li key={step} className="flex items-center gap-2">
                  <span className={`rounded-full border px-3 py-1 text-xs font-medium ${FLOW_CORES[i % FLOW_CORES.length]}`}>
                    {step}
                  </span>
                  {i < FLOW.length - 1 && (
                    <span className="text-muted-foreground" aria-hidden="true">›</span>
                  )}
                </li>
              ))}
            </ol>

            <div className="mt-5 grid flex-1 content-stretch grid-cols-2 gap-2 sm:grid-cols-5">
              {statusBreakdown.map(s => {
                const cores = STATUS_PEDIDO_CORES[s.status];
                return (
                  <div key={s.status} className={`flex flex-col justify-between rounded-xl border p-3 ${cores?.card ?? 'border-border bg-white/50'}`}>
                    <p className={`text-lg font-heading font-bold ${cores?.numero ?? 'text-foreground'}`}>{s.count}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`h-1.5 w-1.5 rounded-full ${cores?.dot ?? 'bg-muted-foreground/30'}`} />
                      <span className={`text-[11px] leading-tight line-clamp-2 ${cores?.texto ?? 'text-muted-foreground'}`}>{s.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 anim-fade-in-up anim-delay-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-heading font-semibold text-foreground">Próximos passos</h3>
            <span className="rounded-lg bg-secondary/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">sugerido</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {proximosPassos.slice(0, 4).map(item => (
              <Link
                key={item.label}
                to={item.to}
                className="group flex items-center gap-3 rounded-xl border border-border bg-white/50 p-3 transition-all hover:bg-secondary/50 hover:shadow-md hover:border-foreground/10"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <item.icon className="h-4.5 w-4.5 text-muted-foreground group-hover:text-primary-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground leading-tight">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground">{item.hint}</p>
                </div>
                <ArrowRight size={14} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 anim-fade-in-up anim-delay-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-heading font-semibold text-foreground">Pedidos recentes</h3>
            <Link to={`${base}/comercial/pedidos`} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Ver todos <ArrowRight size={12} />
            </Link>
          </div>
          <div className="space-y-2">
            {pedidos.slice(0, 5).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum pedido registrado ainda.</p>
            ) : (
              pedidos.slice(0, 5).map(p => {
                const status = p.status || 'Pendente';
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-white/50 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
                        <PackageCheck className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          #{p.id} · {p.solicitanteNome || p.cliente?.razaoSocialNome || 'Cliente'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {p.itens?.length ?? 0} itens · {new Date(p.dataCriacao ?? Date.now()).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-semibold text-foreground">
                        R$ {Number(p.valorTotal ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${badgeStatusPedido(status)}`}>
                        {labelStatusPedido(status)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 anim-fade-in-up anim-delay-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-heading font-semibold text-foreground">Avisos</h3>
            <Link to={`${base}/empresa/avisos`} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Ver todos <ArrowRight size={12} />
            </Link>
          </div>
          <div className="space-y-2">
            {avisos.slice(0, 4).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum aviso publicado.</p>
            ) : (
              avisos.slice(0, 4).map(a => (
                <div key={a.id} className="flex items-start gap-3 rounded-xl border border-border/60 bg-white/50 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15">
                    <Megaphone className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{a.titulo || 'Aviso'}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{a.conteudo || a.mensagem || ''}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icon = kpi.icon;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card p-4 transition-all hover:shadow-md hover:border-foreground/10">
      <div className={`pointer-events-none absolute -top-6 -right-6 h-20 w-20 rounded-full bg-gradient-to-br ${kpi.accent ?? 'from-primary/10'} to-transparent opacity-70`} />
      <div className="flex items-start justify-between relative">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary transition-colors group-hover:bg-primary/10">
          <Icon className="h-4.5 w-4.5 text-muted-foreground" />
        </div>
        {kpi.trend && (
          <span className={`flex items-center gap-1 text-xs font-medium ${kpi.trend.dir === 'up' ? 'text-success' : 'text-destructive'}`}>
            {kpi.trend.dir === 'up' ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {kpi.trend.value}
          </span>
        )}
      </div>
      <p className="mt-3 text-2xl font-heading font-bold text-foreground">{kpi.value}</p>
      <p className="text-sm font-medium text-foreground">{kpi.label}</p>
      <p className="text-xs text-muted-foreground">{kpi.hint}</p>
    </div>
  );
}
