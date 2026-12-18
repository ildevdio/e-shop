import { describe, it, expect, beforeEach } from 'vitest';
import { useAbasStore, MAX_ABAS } from './abasStore';

const aba = (n: number) => ({ path: `/teste/pagina-${n}`, titulo: `Página ${n}` });

describe('abasStore', () => {
  beforeEach(() => {
    useAbasStore.setState({ abas: [], ativa: null });
  });

  it('abre uma aba e a torna ativa', () => {
    useAbasStore.getState().abrir(aba(1));
    const { abas, ativa } = useAbasStore.getState();
    expect(abas).toHaveLength(1);
    expect(ativa).toBe('/teste/pagina-1');
  });

  it('não duplica aba já aberta - apenas ativa', () => {
    const { abrir } = useAbasStore.getState();
    abrir(aba(1));
    abrir(aba(2));
    abrir(aba(1));
    const { abas, ativa } = useAbasStore.getState();
    expect(abas).toHaveLength(2);
    expect(ativa).toBe('/teste/pagina-1');
  });

  it('fechar a aba ativa devolve a vizinha da direita', () => {
    const { abrir } = useAbasStore.getState();
    abrir(aba(1));
    abrir(aba(2));
    abrir(aba(3));
    useAbasStore.getState().ativar('/teste/pagina-2');

    const proxima = useAbasStore.getState().fechar('/teste/pagina-2');
    expect(proxima).toBe('/teste/pagina-3');
    expect(useAbasStore.getState().ativa).toBe('/teste/pagina-3');
  });

  it('fechar a última aba ativa cai para a da esquerda', () => {
    const { abrir } = useAbasStore.getState();
    abrir(aba(1));
    abrir(aba(2));

    const proxima = useAbasStore.getState().fechar('/teste/pagina-2');
    expect(proxima).toBe('/teste/pagina-1');
  });

  it('fecha a última aba, voltando ao estado vazio (Início)', () => {
    useAbasStore.getState().abrir(aba(1));
    expect(useAbasStore.getState().fechar('/teste/pagina-1')).toBeNull();
    expect(useAbasStore.getState().abas).toHaveLength(0);
    expect(useAbasStore.getState().ativa).toBeNull();
  });

  it('fecharTodas fecha todas as abas abertas', () => {
    const { abrir } = useAbasStore.getState();
    abrir(aba(1));
    abrir(aba(2));
    useAbasStore.getState().fecharTodas();
    expect(useAbasStore.getState().abas).toHaveLength(0);
    expect(useAbasStore.getState().ativa).toBeNull();
  });

  it('reordena as abas', () => {
    const { abrir } = useAbasStore.getState();
    abrir(aba(1));
    abrir(aba(2));
    abrir(aba(3));
    useAbasStore.getState().reordenar(0, 2);
    expect(useAbasStore.getState().abas.map(a => a.titulo)).toEqual(['Página 2', 'Página 3', 'Página 1']);
  });

  it(`mantém no máximo ${MAX_ABAS} abas, fechando a mais antiga não ativa`, () => {
    const { abrir } = useAbasStore.getState();
    for (let i = 1; i <= MAX_ABAS; i++) abrir(aba(i));
    // Reativa a 2 para ela não ser a "mais antiga não ativa".
    useAbasStore.getState().ativar('/teste/pagina-2');
    abrir(aba(MAX_ABAS + 1));

    const { abas, ativa } = useAbasStore.getState();
    expect(abas).toHaveLength(MAX_ABAS);
    expect(abas.some(a => a.path === '/teste/pagina-1')).toBe(false);
    expect(abas.some(a => a.path === '/teste/pagina-2')).toBe(true);
    expect(ativa).toBe(`/teste/pagina-${MAX_ABAS + 1}`);
  });
});
