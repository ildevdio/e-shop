import { create } from 'zustand';
import { getSlug } from '../services/tenantSetup';
import { toast } from './alertaStore';

export interface Aba {
  /** Caminho completo da rota (com o slug do tenant). */
  path: string;
  titulo: string;
}

/** Limite de abas abertas: ao exceder, fecha a mais antiga não ativa. */
export const MAX_ABAS = 10;

const chaveStorage = () => `abas_${getSlug() || 'default'}`;

function carregarInicial(): { abas: Aba[]; ativa: string | null } {
  try {
    if (typeof window === 'undefined') return { abas: [], ativa: null };
    const raw = window.sessionStorage.getItem(chaveStorage());
    if (!raw) return { abas: [], ativa: null };
    const dados = JSON.parse(raw);
    if (!Array.isArray(dados?.abas)) return { abas: [], ativa: null };

    // Início não é aba: descarta abas antigas da página inicial e migra a
    // antiga rota /painel, renomeada para /dashboard.
    const slug = getSlug();
    const home = slug ? `/${slug}` : '/';
    const migrar = (path: string) => path.replace(/\/painel$/, '/dashboard');
    const abas = dados.abas
      .filter((a: unknown): a is Aba =>
        Boolean(a) && typeof (a as Aba).path === 'string' && typeof (a as Aba).titulo === 'string')
      .filter((a: Aba) => a.path !== home && a.path !== '/')
      .map((a: Aba) => a.path.endsWith('/painel')
        ? { ...a, path: migrar(a.path), titulo: 'Dashboard' }
        : a);

    const ativaSalva = typeof dados.ativa === 'string' ? migrar(dados.ativa) : dados.ativa;
    const ativa = abas.some((a: Aba) => a.path === ativaSalva) ? (ativaSalva as string) : (abas[0]?.path ?? null);
    return { abas, ativa };
  } catch {
    return { abas: [], ativa: null };
  }
}

function persistir(abas: Aba[], ativa: string | null) {
  try {
    if (typeof window === 'undefined') return;
    window.sessionStorage.setItem(chaveStorage(), JSON.stringify({ abas, ativa }));
  } catch {
    // armazenamento indisponível - as abas vivem só na memória
  }
}

interface AbasState {
  abas: Aba[];
  ativa: string | null;
  /** Abre a aba (ou só ativa, se já existir). */
  abrir: (aba: Aba) => void;
  ativar: (path: string) => void;
  /** Fecha e, se era a ativa, devolve o caminho da próxima aba. */
  fechar: (path: string) => string | null;
  /**
   * Fecha todas as abas e apaga o que estava salvo no navegador. Usado ao
   * sair da empresa (logout ou troca) e ao clicar na logo, que volta ao Início.
   */
  fecharTodas: () => void;
  reordenar: (de: number, para: number) => void;
}

const inicial = carregarInicial();

export const useAbasStore = create<AbasState>((set, get) => ({
  ...inicial,

  abrir: (aba) => {
    const { abas, ativa } = get();

    if (abas.some(a => a.path === aba.path)) {
      set({ ativa: aba.path });
      persistir(abas, aba.path);
      return;
    }

    let novas = [...abas, aba];
    if (novas.length > MAX_ABAS) {
      // A mais antiga que não é a nova nem a que estava ativa sai, e o
      // usuário é avisado de qual aba foi fechada - fechar em silêncio
      // pareceria perda de trabalho.
      const antiga = novas.find(a => a.path !== aba.path && a.path !== ativa) ?? novas[0];
      novas = novas.filter(a => a.path !== antiga.path);
      toast(`Limite de ${MAX_ABAS} abas. "${antiga.titulo}" foi fechada para abrir "${aba.titulo}".`);
    }

    set({ abas: novas, ativa: aba.path });
    persistir(novas, aba.path);
  },

  ativar: (path) => {
    set({ ativa: path });
    persistir(get().abas, path);
  },

  fechar: (path) => {
    const { abas, ativa } = get();
    const indice = abas.findIndex(a => a.path === path);
    if (indice < 0) return null;

    // A última aba também fecha: sem abas, o Início volta a ser a página
    // padrão (quem decide navegar para ele é quem chama fechar).
    const novas = abas.filter(a => a.path !== path);
    let proxima = ativa;
    if (ativa === path) {
      proxima = (novas[indice] ?? novas[indice - 1])?.path ?? null;
    }
    set({ abas: novas, ativa: proxima });
    persistir(novas, proxima);
    return ativa === path ? proxima : null;
  },

  fecharTodas: () => {
    set({ abas: [], ativa: null });
    try {
      if (typeof window === 'undefined') return;
      // Apaga o estado de todas as empresas, não só o da atual: ao trocar de
      // empresa as abas antigas não devem reaparecer quando ela for reaberta.
      const chaves: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const chave = window.sessionStorage.key(i);
        if (chave?.startsWith('abas_')) chaves.push(chave);
      }
      chaves.forEach(chave => window.sessionStorage.removeItem(chave));
    } catch {
      // armazenamento indisponível - as abas vivem só na memória
    }
  },

  reordenar: (de, para) => {
    const { abas, ativa } = get();
    if (de === para || de < 0 || para < 0 || de >= abas.length || para >= abas.length) return;
    const novas = [...abas];
    const [movida] = novas.splice(de, 1);
    novas.splice(para, 0, movida);
    set({ abas: novas });
    persistir(novas, ativa);
  },
}));
