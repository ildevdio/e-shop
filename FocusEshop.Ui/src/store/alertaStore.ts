import { create } from 'zustand';

export type TipoAlerta = 'info' | 'sucesso' | 'erro' | 'aviso';

interface Toast {
  id: number;
  mensagem: string;
  duracaoMs: number;
}

interface AlertaState {
  mensagem: string | null;
  tipo: TipoAlerta;
  toastAtual: Toast | null;
  mostrar: (mensagem: string, tipo?: TipoAlerta) => void;
  fechar: () => void;
  mostrarToast: (mensagem: string, duracaoMs?: number) => void;
  fecharToast: (id?: number) => void;
}

let toastSeq = 0;

export const useAlertaStore = create<AlertaState>((set) => ({
  mensagem: null,
  tipo: 'info',
  toastAtual: null,
  mostrar: (mensagem, tipo = 'info') => set({ mensagem, tipo }),
  fechar: () => set({ mensagem: null }),
  mostrarToast: (mensagem, duracaoMs = 3600) =>
    set({ toastAtual: { id: ++toastSeq, mensagem, duracaoMs } }),
  fecharToast: (id) =>
    set((state) => (!id || state.toastAtual?.id === id ? { toastAtual: null } : state)),
}));

/**
 * Substituto de window.alert().
 *
 * Pode ser chamado de qualquer lugar (componente ou serviço): só empurra a
 * mensagem para o store, e o <AlertaGlobal /> montado no App renderiza.
 */
export function alerta(mensagem: string, tipo: TipoAlerta = 'info') {
  useAlertaStore.getState().mostrar(mensagem, tipo);
}

/** Aviso rápido não bloqueante (canto inferior direito). */
export function toast(mensagem: string, duracaoMs = 3600) {
  useAlertaStore.getState().mostrarToast(mensagem, duracaoMs);
}
