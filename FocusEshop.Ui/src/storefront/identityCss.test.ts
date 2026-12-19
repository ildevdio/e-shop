import { describe, expect, it } from 'vitest';
import { identityCss } from './identityCss';
import type { StorefrontIdentity } from './types';

/**
 * A identidade é a única fonte das cores da vitrine. Estes casos existem
 * porque o "forte" da loja já veio da cor do texto: botões e etiquetas ficavam
 * pretos mesmo com uma cor principal configurada.
 */

const identidade: StorefrontIdentity = {
  primaryColor: '#526B45',
  secondaryColor: '#BD795B',
  backgroundColor: '#F6F3E9',
  surfaceColor: '#EFEAD9',
  textColor: '#1A1917',
  mutedTextColor: '#5F685C',
  buttonColor: '#526B45',
  buttonTextColor: '#FFFFFF',
  borderColor: 'rgba(26, 25, 23, 0.09)',
  accentColor: '#BD795B',
  headingFont: 'serifa',
  bodyFont: 'minimalista',
  titleWeight: 600,
  bodyWeight: 400,
  titleSize: 'lg',
  bodySize: 'md',
  lineHeight: 'relaxed',
  radius: 'md',
  buttonStyle: 'solid',
  shadow: 'soft',
  spacing: 'comfortable',
  contentWidth: 'normal',
  cardStyle: 'bordered',
  productImageRatio: '4:5',
};

function css(): Record<string, string | number | undefined> {
  return identityCss(identidade) as Record<string, string | number | undefined>;
}

describe('identityCss', () => {
  it('usa a cor de ação no "forte", não a cor do texto', () => {
    expect(css()['--color-ecom-strong']).toBe('#526B45');
    expect(css()['--color-ecom-strong']).not.toBe('#1A1917');
  });

  it('mantém primária e secundária exatamente como configuradas', () => {
    expect(css()['--color-primary']).toBe('#526B45');
    expect(css()['--color-ecom-secondary']).toBe('#BD795B');
    expect(css()['--color-ecom-warn']).toBe('#BD795B');
  });

  it('preserva os neutros da identidade', () => {
    expect(css()['--color-ecom-bg']).toBe('#F6F3E9');
    expect(css()['--color-ecom-text']).toBe('#1A1917');
    expect(css()['--color-ecom-border']).toBe('rgba(26, 25, 23, 0.09)');
  });
});
