import { create } from 'zustand';

export type TipoAlerta = 'info' | 'sucesso' | 'erro' | 'aviso';

interface AlertaState {
  mensagem: string | null;
  tipo: TipoAlerta;
  mostrar: (mensagem: string, tipo?: TipoAlerta) => void;
  fechar: () => void;
}

export const useAlertaStore = create<AlertaState>((set) => ({
  mensagem: null,
  tipo: 'info',
  mostrar: (mensagem, tipo = 'info') => set({ mensagem, tipo }),
  fechar: () => set({ mensagem: null }),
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
