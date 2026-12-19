import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import { useSistemaStore } from '../store/sistemaStore';
import { ensureStorefrontConfig } from './adapter';
import { resolveTheme } from './themeRegistry';
import type { StorefrontConfig, ThemeDefinition } from './types';

/**
 * Configuração publicada da vitrine, normalizada.
 *
 * `null` quando a loja nunca personalizou: a vitrine deve manter o layout
 * antigo em vez de aplicar os padrões do editor.
 */
export function useStorefrontConfig(): StorefrontConfig | null {
  const config = useSistemaStore((s) => s.config);
  const publicado = useSistemaStore((s) => s.storefrontPublished);
  return useMemo(
    () => (publicado ? ensureStorefrontConfig(publicado, config) : null),
    [publicado, config],
  );
}

/**
 * Tema do rascunho em edição.
 *
 * A prévia do editor mostra o tema escolhido no estado local, antes de
 * publicar; sem este provider ela leria o tema publicado e ficaria um passo
 * atrás do que o lojista está vendo no painel.
 */
const StorefrontThemeContext = createContext<ThemeDefinition | null>(null);

export function StorefrontThemeProvider({ themeId, children }: { themeId: string; children: ReactNode }) {
  const tema = useMemo(() => resolveTheme(themeId), [themeId]);
  return createElement(StorefrontThemeContext.Provider, { value: tema }, children);
}

/**
 * Tema efetivo da vitrine: o do rascunho em edição quando há provider, senão
 * o publicado, senão o campo legado `designEcommerce`. É o único ponto que
 * decide isso - a vitrine e os cards não devem comparar ids de tema.
 */
export function useTemaEcommerce(): ThemeDefinition {
  const doEditor = useContext(StorefrontThemeContext);
  const designEcommerce = useSistemaStore((s) => s.config.designEcommerce);
  const publicado = useSistemaStore((s) => s.storefrontPublished);
  return useMemo(() => {
    if (doEditor) return doEditor;
    const temaId = typeof publicado?.theme === 'string' ? publicado.theme : designEcommerce;
    return resolveTheme(temaId);
  }, [doEditor, publicado, designEcommerce]);
}
