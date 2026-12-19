import { describe, it, expect } from 'vitest';
import { listSelectableThemes, listThemes, resolveFont, resolveTheme } from './themeRegistry';
import { DESIGNS_ECOMMERCE, FONTES_ECOMMERCE } from '../store/sistemaStore';

/**
 * O registro de temas é o único ponto que decide qual identidade a vitrine
 * usa. Se um tema existir no registro sem o design correspondente, a loja cai
 * silenciosamente no Classic - por isso os dois lados são verificados juntos.
 */
describe('themeRegistry', () => {
  it('mantém o design legado para cada tema do registro', () => {
    for (const tema of listThemes()) {
      expect(DESIGNS_ECOMMERCE[tema.id], `tema ${tema.id}`).toBeDefined();
      expect(tema.tokens.bg).toBe(DESIGNS_ECOMMERCE[tema.id].bg);
      expect(tema.styles.cardClasse).toBe(DESIGNS_ECOMMERCE[tema.id].estilos.cardClasse);
    }
  });

  it('oferece Classic, Pop, Luxury e Natural no editor', () => {
    expect(listSelectableThemes().map((t) => t.id)).toEqual(['claro', 'pop', 'luxury', 'natural']);
  });

  it('mantém Wild resolvível, mas fora das novas escolhas', () => {
    expect(resolveTheme('wild').legacy).toBe(true);
    expect(listSelectableThemes().some((t) => t.id === 'wild')).toBe(false);
  });

  it('cai no Classic para tema ausente ou desconhecido', () => {
    expect(resolveTheme('nao-existe').id).toBe('claro');
    expect(resolveTheme(null).id).toBe('claro');
    expect(resolveTheme(undefined).id).toBe('claro');
  });

  it('resolve fonte desconhecida para a clássica', () => {
    expect(resolveFont('nao-existe')).toBe(FONTES_ECOMMERCE.classica);
    expect(resolveFont('moderna')).toBe(FONTES_ECOMMERCE.moderna);
  });

  it('dá uma variante de card própria a cada tema', () => {
    const variantes = listThemes().map((t) => t.cardVariant);
    expect(new Set(variantes).size).toBe(variantes.length);
  });
});
