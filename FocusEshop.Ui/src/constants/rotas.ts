import {
  Home, Settings, MessageSquare, Package, Truck, ClipboardList, Users,
  BarChart3, CreditCard, Tag, BadgePercent, MapPin, Building2, CheckSquare,
  Printer, ArrowRightLeft, Bell, BookOpen, Contact, FileText,
  type LucideIcon,
} from 'lucide-react';

export interface InfoRota {
  titulo: string;
  icone: LucideIcon;
}

/**
 * Título e ícone de cada aba, por caminho sem o slug do tenant.
 *
 * É a fonte única do rótulo que aparece na faixa de abas da Topbar; rotas
 * desconhecidas caem num fallback legível a partir da última parte do path.
 */
const ROTAS: Record<string, InfoRota> = {
  '/': { titulo: 'Início', icone: Home },
  '/dashboard': { titulo: 'Dashboard', icone: BarChart3 },
  '/empresas': { titulo: 'Empresas', icone: Building2 },
  '/empresas/nova': { titulo: 'Nova Empresa', icone: Building2 },
  '/configuracoes': { titulo: 'Configurações', icone: Settings },
  '/chat': { titulo: 'Chat Interno', icone: MessageSquare },
  '/empresa': { titulo: 'Mural da Empresa', icone: Building2 },
  '/empresa/avisos': { titulo: 'Avisos', icone: Bell },
  '/empresa/enquetes': { titulo: 'Enquetes', icone: BookOpen },
  '/comercial': { titulo: 'Atendimento', icone: MessageSquare },
  '/comercial/pedidos': { titulo: 'Pedidos', icone: ClipboardList },
  '/comercial/clientes': { titulo: 'Clientes', icone: Users },
  '/comercial/contatos': { titulo: 'Contatos', icone: Contact },
  '/comercial/lista-atendimentos': { titulo: 'Atendimentos', icone: ClipboardList },
  '/comercial/promocoes': { titulo: 'Promoções', icone: BadgePercent },
  '/comercial/cupons': { titulo: 'Cupons', icone: Tag },
  '/comercial/prospeccao': { titulo: 'Prospecção', icone: MapPin },
  '/relatorios': { titulo: 'Relatórios', icone: BarChart3 },
  '/catalogo': { titulo: 'Catálogo', icone: Package },
  '/separacao': { titulo: 'Separação', icone: Package },
  '/logistica': { titulo: 'Logística', icone: Truck },
  '/conferencia': { titulo: 'Conferência', icone: CheckSquare },
  '/impressao': { titulo: 'Impressão', icone: Printer },
  '/entregas': { titulo: 'Entregas', icone: Truck },
  '/financeiro': { titulo: 'Financeiro', icone: CreditCard },
  '/transferencias': { titulo: 'Transferências', icone: ArrowRightLeft },
};

export function infoDaRota(pathSemSlug: string): InfoRota {
  const direta = ROTAS[pathSemSlug];
  if (direta) return direta;

  // Perfil da empresa: /empresas/123
  if (/^\/empresas\/\d+$/.test(pathSemSlug)) return { titulo: 'Empresa', icone: Building2 };

  const parte = pathSemSlug.split('/').filter(Boolean).pop() ?? 'Início';
  const titulo = parte.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());
  return { titulo, icone: FileText };
}
