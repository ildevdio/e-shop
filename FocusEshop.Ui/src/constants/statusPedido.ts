/**
 * Fonte única de rótulos e cores dos status de pedido.
 *
 * A referência é o Dashboard ("Fluxo do pedido"): qualquer tela que mostre
 * etapa/status de pedido usa este mapa, senão o mesmo status aparece azul
 * numa página e ciano em outra. Status fora do Dashboard recebem a cor da
 * etapa equivalente do fluxo (Conferência = índigo, Entrega = teal, ...).
 */
export interface CoresStatusPedido {
  /** Fundo + texto para badges (quem usa `ring-1` ganha o anel junto). */
  badge: string;
  /** Pílula suave do fluxo. */
  chip: string;
  /** Bolinha indicadora. */
  dot: string;
  /** Card do dashboard: borda + fundo. */
  card: string;
  /** Número em destaque no card. */
  numero: string;
  /** Rótulo no card. */
  texto: string;
}

const PALETA: Record<string, CoresStatusPedido> = {
  amber: { badge: 'bg-amber-100 text-amber-700 ring-amber-300', chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', card: 'border-amber-200 bg-amber-50', numero: 'text-amber-700', texto: 'text-amber-800' },
  orange: { badge: 'bg-orange-100 text-orange-700 ring-orange-300', chip: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500', card: 'border-orange-200 bg-orange-50', numero: 'text-orange-700', texto: 'text-orange-800' },
  blue: { badge: 'bg-blue-100 text-blue-700 ring-blue-300', chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500', card: 'border-blue-200 bg-blue-50', numero: 'text-blue-700', texto: 'text-blue-800' },
  violet: { badge: 'bg-violet-100 text-violet-700 ring-violet-300', chip: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500', card: 'border-violet-200 bg-violet-50', numero: 'text-violet-700', texto: 'text-violet-800' },
  indigo: { badge: 'bg-indigo-100 text-indigo-700 ring-indigo-300', chip: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500', card: 'border-indigo-200 bg-indigo-50', numero: 'text-indigo-700', texto: 'text-indigo-800' },
  cyan: { badge: 'bg-cyan-100 text-cyan-700 ring-cyan-300', chip: 'bg-cyan-50 text-cyan-700', dot: 'bg-cyan-500', card: 'border-cyan-200 bg-cyan-50', numero: 'text-cyan-700', texto: 'text-cyan-800' },
  teal: { badge: 'bg-teal-100 text-teal-700 ring-teal-300', chip: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500', card: 'border-teal-200 bg-teal-50', numero: 'text-teal-700', texto: 'text-teal-800' },
  emerald: { badge: 'bg-emerald-100 text-emerald-700 ring-emerald-300', chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', card: 'border-emerald-200 bg-emerald-50', numero: 'text-emerald-700', texto: 'text-emerald-800' },
  rose: { badge: 'bg-rose-100 text-rose-700 ring-rose-300', chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500', card: 'border-rose-200 bg-rose-50', numero: 'text-rose-700', texto: 'text-rose-800' },
  red: { badge: 'bg-red-100 text-red-700 ring-red-300', chip: 'bg-red-50 text-red-700', dot: 'bg-red-500', card: 'border-red-200 bg-red-50', numero: 'text-red-700', texto: 'text-red-800' },
  slate: { badge: 'bg-slate-100 text-slate-700 ring-slate-300', chip: 'bg-slate-50 text-slate-700', dot: 'bg-slate-400', card: 'border-slate-200 bg-slate-50', numero: 'text-slate-700', texto: 'text-slate-800' },
};

export const STATUS_PEDIDO_LABEL: Record<string, string> = {
  BloqueadoFinanceiro: 'Pendente de Lib. Financeira',
  AguardandoConfirmacao: 'Aguardando Confirmação',
  Pendente: 'Pendente',
  EmProducao: 'Em Produção',
  EmSeparacao: 'Em Separação',
  EmConferencia: 'Em Conferência',
  ProntoEntrega: 'Pronto p/ Entrega',
  ProntoRetirada: 'Pronto p/ Retirada',
  EmEntrega: 'Em Entrega',
  Entregue: 'Entregue',
  Devolvido: 'Devolvido',
  Concluido: 'Concluído',
  Cancelado: 'Cancelado',
};

export const STATUS_PEDIDO_CORES: Record<string, CoresStatusPedido> = {
  // As cinco etapas do Dashboard - são a referência de cor.
  Pendente: PALETA.amber,
  EmProducao: PALETA.blue,
  EmSeparacao: PALETA.violet,
  ProntoEntrega: PALETA.cyan,
  Entregue: PALETA.emerald,
  // Demais status, na mesma família de cor da etapa equivalente do fluxo.
  BloqueadoFinanceiro: PALETA.rose,
  AguardandoConfirmacao: PALETA.orange,
  EmConferencia: PALETA.indigo,
  ProntoRetirada: PALETA.cyan,
  EmEntrega: PALETA.teal,
  Devolvido: PALETA.red,
  Concluido: PALETA.emerald,
  Cancelado: PALETA.red,
};

/** Rótulo amigável do status (cai no próprio valor quando desconhecido). */
export const labelStatusPedido = (status: string) => STATUS_PEDIDO_LABEL[status] ?? status;

/** Classes do badge do status (fundo/texto/anel). */
export const badgeStatusPedido = (status: string) => STATUS_PEDIDO_CORES[status]?.badge ?? PALETA.slate.badge;
